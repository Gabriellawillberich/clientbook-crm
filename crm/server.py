"""ClientBook single-user localhost service."""
from vault import *
from actions import preview,commit
from feed import Feed
import ocr
from sales import agent
from meetings import meeting
from schema import read_schema, save_schema, validate_custom
import base64, fcntl, traceback, mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit,parse_qs
STATIC=Path(__file__).parent/'static'
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def sendit(self,status,o,mime='application/json; charset=utf-8'):
  data=o if isinstance(o,bytes) else dump(o).encode()
  self.send_response(status)
  self.send_header('Content-Type',mime)
  self.send_header('Cache-Control','no-store')
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Referrer-Policy','no-referrer')
  self.send_header('Content-Security-Policy',"default-src 'self'; base-uri 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; img-src 'self' data:")
  if 'gzip' in self.headers.get('Accept-Encoding','') and len(data)>2048:
   data=gzip.compress(data,compresslevel=2);self.send_header('Content-Encoding','gzip')
  self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def do_POST(self):self.route(True)
 def do_GET(self):self.route(False)
 def route(self,post):
  host='127.0.0.1:'+str(self.server.server_port)
  if self.headers.get('Host')!=host or self.headers.get('Origin','http://'+host)!='http://'+host or (post and self.headers.get('X-GA')!='1'):
   return self.sendit(403,{'error':'请从本机看板访问'})
  try:
   u=urlsplit(self.path);path=u.path;q=parse_qs(u.query)
   if not post and path in ('/','/index.html','/app.js','/style.css','/extras.js','/extras.css','/editor.js','/print.js','/intake.js','/settings.js','/grid.js','/workspace.css','/sales.js','/reports.js','/relations.js','/sales.css','/handoff.js','/speakers.js','/bd.js','/bd.css','/workbench.css','/workbench.js','/smartfill.js','/recognize.js'):
    f=STATIC/(path[1:] or 'index.html')
    if f.is_file():return self.sendit(200,f.read_bytes(),mimetypes.guess_type(f.name)[0]+'; charset=utf-8')
   d={}
   if post:
    size=int(self.headers.get('Content-Length','0'))
    if path=='/api/ocr' and size>ocr.MAX_REQUEST:raise ValueError('请使用 8 MB 内的截图')
    if size<=0 or (path!='/api/meeting' and size>=48*1024*1024):raise ValueError('请按较小批次导入')
    d=json.loads(self.rfile.read(size))
   s=self.server.store;feed=self.server.feed
   if not post and path=='/api/health':result=dict(app='ClientBook',ready=True,release='3.4.0',version=s.version)
   elif not post and path=='/api/state':
    result=s.delta(int(q.get('v',['0'])[0]),q.get('epoch',[''])[0])
    try:result['schemaRev']=read_schema()['rev']
    except (ValueError,KeyError,TypeError,OSError):result['schemaError']=True
   elif path=='/api/fields':
    result=save_schema(s,d) if post else read_schema()
   elif not post and path=='/api/job':
    result=feed.jobs.get(q['id'][0])
    if not result:raise ValueError('服务已重启，查询已结束')
   elif path=='/api/schedule':result=feed.schedule(d if post else None)
   elif not post:return self.sendit(404,{'error':'页面不存在'})
   elif path=='/api/ocr':result=ocr.recognize(d)
   elif path=='/api/agent':result=agent(s,d)
   elif path=='/api/meeting':result=meeting(s,d)
   elif path=='/api/job/stop':
    if d['id'] in feed.jobs:feed.jobs[d['id']]['stop']=True
    result={}
   elif path=='/api/refresh':result=feed.start(d['ids'])
   elif path=='/api/undo':result=s.undo()
   elif path=='/api/scan':s.scan();result={}
   elif path=='/api/preview':result=preview(s,d)
   elif path=='/api/intake':result=commit(s,d)
   elif path=='/api/panel':
    p=panel(d['name'].strip(),d.get('ids',[]))
    for k in ('mode','sections','expiry','rule','pinned','archived'):
     if k in d:p[k]=d[k]
    result={'records':s.change([dict(id=p['id'],changes=p,new=True)])}
   elif path=='/api/mass':
    if any(i.get('new') for i in d['items']):raise ValueError('请从新增入口创建记录')
    with s.lock:
     custom=[i for i in d['items'] if 'custom' in i.get('changes',{})]
     if custom:
      schema=read_schema()['schema']
      for i in custom:validate_custom(i['changes'],schema,s.get(i['id'],i.get('rev')))
     result={'records':s.change(d['items'])}
   else:return self.sendit(404,{'error':'操作不存在'})
   self.sendit(200,result)
  except (BrokenPipeError,ConnectionResetError):return
  except (ValueError,KeyError,TypeError) as e:self.sendit(409 if isinstance(e,Conflict) else 400,{'error':str(e)[:200] or '字段有误'})
  except Exception as e:
   traceback.print_exc(limit=3);self.sendit(500,{'error':'操作失败，请检查输入和本机文件状态。'+type(e).__name__})
def main():
 os.umask(0o077)
 STATE.mkdir(parents=True,exist_ok=True)
 lock=(STATE/'service.lock').open('a')
 try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 except BlockingIOError:print('ClientBook 已在运行');return
 port=int(os.getenv('GA_PORT','17862'))
 http=ThreadingHTTPServer(('127.0.0.1',port),Handler)
 print('正在读取企业档案…',flush=True)
 s=http.store=Store();http.feed=Feed(s)
 for f in (s.watch,http.feed.timer):threading.Thread(target=f,daemon=True).start()
 print('ClientBook  ·  http://127.0.0.1:%s/  ·  %d 份记录  ·  %d 个格式问题'%(port,len(s.data),len(s.errors)),flush=True)
 print('请保持本窗口打开，按 Control+C 停止服务。',flush=True)
 try:http.serve_forever()
 except KeyboardInterrupt:pass
 finally:http.server_close()
if __name__=='__main__':main()

