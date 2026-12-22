"""On-demand public news. Never run until an explicit request or opt-in."""
from vault import *
from urllib.request import Request,build_opener,HTTPRedirectHandler
from urllib.parse import urlencode,urlsplit,parse_qs
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree as ET
class NoRedirect(HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
def same_story(a,b):
 if a.get('url') and a['url']==b['url']:return True
 def key(x):return re.sub(r'[^a-z0-9\u4e00-\u9fff]','',x['title'].split(' - ')[0].lower())
 return key(a)==key(b) and a.get('type')==b.get('type')
def articles(data,name):
 if len(data)>1800000 or b'<!ENTITY' in data.upper() or b'<!DOCTYPE' in data.upper():raise ValueError('响应无效')
 root=ET.fromstring(data)
 if root.tag!='rss':raise ValueError('订阅源未返回 RSS')
 out=[]
 for i in root.iter('item'):
  title=html.unescape(i.findtext('title') or '').strip()
  url=i.findtext('link') or ''
  if not title or name.casefold().replace(' ','') not in title.casefold().replace(' ',''):continue
  if urlsplit(url).hostname in ('www.bing.com','cn.bing.com'):url=parse_qs(urlsplit(url).query).get('url',[url])[0]
  if urlsplit(url).scheme not in ('http','https') or not urlsplit(url).hostname:continue
  try:date=parsedate_to_datetime(i.findtext('pubDate')).astimezone().date()
  except Exception:continue
  if not 0<=(dt.date.today()-date).days<=90:continue
  kind=next((k for k,r in [('投融资','轮投|融资|投资|IPO|上市|收购|并购|增资'),('扩张投产','扩建|扩张|投产|开工|工厂|新建|落户|扩产'),('招聘变化','扩招|招聘|裁员|引才|校招'),('组织与经营','任命|高管|董事|总裁|战略|财报|签约|合作|发布|增速|营收')] if re.search(r,title,re.I)),None)
  if kind:out.append(dict(date=str(date),title=title[:400],type=kind,url=url,verified=False,read=False,published=str(date),origin=(i.findtext('source') or urlsplit(url).hostname)[:100]))
 return out[:8]
def fetch(name):
 url='https://news.google.com/rss/search?'+urlencode({'q':'"'+name+'" when:90d','hl':'zh-CN','gl':'CN','ceid':'CN:zh-Hans'})
 with build_opener(NoRedirect).open(Request(url,headers={'User-Agent':'ClientBook/1.0 RSS'}),timeout=9) as resp:
  return articles(resp.read(1800001),name)

class Feed:
 def __init__(self,store):
  self.s=store;self.jobs={};self.lock=threading.RLock()
  self.path=STATE/'schedule.json'
 def schedule(self,x=None):
  with self.lock:
   if x is not None:
    ids=strings(x.get('ids',[]))
    if x.get('period') not in ['daily','weekly','monthly'] or (x.get('enabled') and not ids):raise ValueError('请选择企业和检查周期')
    atomic(self.path,dump(dict(ids=ids,enabled=bool(x.get('enabled')),period=x['period'],name=str(x.get('name','')),last=iso())).encode())
   return json.loads(self.path.read_bytes()) if self.path.exists() else {'enabled':False}
 def timer(self):
  while True:
   try:
    c=self.schedule()
    if c.get('enabled') and (dt.date.today()-dt.date.fromisoformat(c['last'])).days>={'daily':1,'weekly':7,'monthly':30}[c['period']]:
     self.start(c['ids']);self.schedule(c)
   except Exception:pass
   time.sleep(600)
 def start(self,ids):
  with self.lock:
   if any(not j['finished'] for j in self.jobs.values()):raise ValueError('已有任务在查询中')
   ids=strings(ids)
   if not ids:raise ValueError('未选企业')
   k=uuid.uuid4().hex
   j=dict(total=len(ids),done=0,added=0,skipped=0,failed=0,failedIds=[],finished=False,message='正在查询公开新闻',stop=False)
   self.jobs[k]=j
   threading.Thread(target=self.run,args=(ids,j),daemon=True).start()
   return {'job':k}
 def run(self,ids,j):
  failures=0
  for uid in ids:
   if j['stop']:break
   try:
    a=self.s.get(uid);name=(a.get('legal') or a['name']).strip()
    if not uid.startswith('GA-') or a['trash'] or '归档' in a.get('state','') or not re.fullmatch(r'[\u4e00-\u9fffA-Za-z0-9 ·&.（）()\-]{3,85}',name) or re.search(r'\d{7}|先生|女士|老师|未提供|联系人',name) or (not a.get('legal') and len(name)<4):
     j['skipped']+=1;continue
    incoming=fetch(name);failures=0
    with self.s.lock:
     b=self.s.get(uid,a['rev']);news=list(b.get('news',[]));n=len(news)
     for r in incoming:
      if not any(same_story(x,r) for x in news):news.append(r)
     changes={'checkAt':iso(),'successAt':iso()}
     if len(news)>n:changes['news']=news
     if any(b.get(k)!=v for k,v in changes.items()):self.s.change([dict(id=uid,rev=b['rev'],changes=changes)],False)
     j['added']+=len(news)-n
   except Exception:
    failures+=1;j['failed']+=1;j['failedIds'].append(uid)
   finally:j['done']+=1
   if failures>=4:break
   if len(ids)>1:time.sleep(1.1)
  j.update(finished=True,message='已停止' if j['stop'] else '连续查询失败，已暂停，请检查网络与新闻源' if failures>=4 else '已完成，新增动态需核实')

