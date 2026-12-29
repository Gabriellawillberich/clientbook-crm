"""Local Markdown records, rebuildable index and reversible writes."""
from pathlib import Path
import os, sys, time, re, json, gzip, hashlib, tempfile, threading, html, uuid, shutil, datetime as dt
from collections import defaultdict
from copy import deepcopy
sys.path.insert(0,str(Path(__file__).parent/'vendor'))
import yaml
ROOT=Path(__file__).resolve().parent.parent
HOME=Path(os.environ.get('GA_HOME',str(ROOT))).resolve()
VAULT=HOME/'ClientBook'
STATE=HOME/'.ga-local'
ARCHIVE=STATE/'history'
ACCS,BOARDS,INBOX,TRASH,META='01-企业','02-面板','00-待关联','90-回收站','03-管理'
AREAS=[ACCS,BOARDS,INBOX,TRASH]
KEY={'id':'id','name':'名称','legal':'工商全称','aliases':'aliases','brand':'品牌','website':'官网','industry':'行业','city':'城市','address':'办公地址','hq':'总部地址','registered':'注册地址','factory':'工厂地址','headcount':'企业人数','scope':'人数口径','asof':'人数日期','im':'IM','hr':'人事系统','ats':'招聘系统','pay':'薪酬系统','oa':'OA','rival':'竞品公司','rivalStatus':'竞品状态','renew':'合同到期','other':'其他系统','stage':'跟进阶段','priority':'优先级','tags':'共性','sources':'来源','review':'待核','related':'关联ID','state':'客户状态','resume':'恢复日期','oldIds':'历史ID','checkAt':'动态检查','successAt':'动态成功','created':'建档日期','signedRefs':'签约归档','signedYear':'签约年度'}
RKEY={v:k for k,v in KEY.items()}
LISTS={'tags','sources','aliases','review','related','oldIds','signedRefs'}
BODY={'tasks':'待办','logs':'跟进','contacts':'联系人','systems':'业务系统明细','news':'企业动态','notes':'笔记'}
TABLES={
 'contacts':('name title phone mobile email status source notes pid direct origin referrer focus interests sourceRole sourceTime','姓名 职位 电话 手机 邮箱 状态 来源 备注 人员ID 直接联系 记录归属 渠道或介绍人 主要关注点 个人信息与爱好 原始角色 原始时间'),
 'feedbacks':('uid activity project label promised remind state reply answer events','编号 来源跟进 商机 等待事项 客户约定 提醒我 状态 反馈或原因 回复跟进 处理历史'),
 'deals':('uid name kind stage amount currency due owner risk product base source events next date quotes dueLog delay approval checklist reviewAt closedAs unit reason sponsor confirmedAt','编号 项目 类型 阶段 金额 币种 预计日期 关键人 障碍 产品 关联合同 来源跟进 变化记录 下次行动 行动日 多年报价 日期变化 延期原因 审批联系人 推进条件 复查日 关闭分类 使用主体 关闭原因 需求发起人 需求确认日'),
 'agreements':('uid name number signed start expiry status users lines deal risk','编号 合同名称 合同号 签约日 生效日 到期日 状态 使用单位 明细 成交商机 风险'),
 'jobs':('uid pid company employer title start end current source verified status','编号 人员ID 企业ID 企业 职务 开始 结束 在职 来源 核实日 可信度'),
 'ties':('uid pid other relation confirmed intro scope verified notes','编号 介绍人 对方 关系 已核实 引荐意愿 适用事项 核实日 说明'),
 'signals':('uid name reason date status until','编号 机会 触发原因 日期 状态 稍后提醒'),
 'receipts':('uid activity target version external status confirmed by batch error account','编号 跟进ID 系统 版本 回执 结果 确认时间 经办 批次 信息 目标企业'),
 'systems':('type vendor product scope status date expiry notes','类型 厂商 产品 范围 状态 核实日期 到期日 备注'),
 'news':('date type title url verified read published origin','日期 类别 标题 链接 已核实 已读 发布日期 来源')}
BODY.update(feedbacks='反馈事项',deals='商机',agreements='签约合同',jobs='任职经历',ties='人脉关系',signals='增购信号',receipts='登记历史')
def is_account(uid):return bool(re.fullmatch(r'GA-[A-Za-z0-9]{1,35}|[0-9]{6,12}',uid or ''))
LOG_KEYS='category sourcePerson sourceLabel question reply strength improve uid kind channel participants people project response outcome summary required target external status version sentVersion sentBatch externalId confirmed error meeting sourceKey createdAt updatedAt due next identity batch origin bdWait fit intent buyingDate ownVerified referral fitNote'.split()
TASK_KEYS='time uid activity sourceKey project origin planned'.split()
ALLOWED=set(KEY)|set(BODY)|{'custom'}
BOARDKEY={'id':'id','name':'名称','mode':'类型','sections':'分区','pinned':'置顶','archived':'归档','expiry':'到期日','rule':'筛选条件','exclude':'排除ID'}
class Conflict(ValueError): pass
def iso():return dt.date.today().isoformat()
def dump(o):return json.dumps(o,ensure_ascii=False,separators=(',',':'))
def rev(data):return hashlib.sha256(data).hexdigest()[:24]
def atomic(path,b):
 path.parent.mkdir(exist_ok=True,parents=True)
 fd,tmp=tempfile.mkstemp(dir=path.parent,prefix='.ga-')
 try:
  with os.fdopen(fd,'wb') as f:f.write(b)
  os.replace(tmp,path)
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
def valstr(v):
 if isinstance(v,list):return '、'.join(str(x) for x in v)
 return str(v if v is not None else '').strip()
def strings(v):
 if not isinstance(v,list):v=[v]
 return list(dict.fromkeys(valstr(x) for x in v if valstr(x)))
def clean(a):
 out={}
 for k,v in a.items():
  if k in LISTS:out[k]=strings(v)
  elif k in KEY or k=='notes':out[k]=valstr(v)
  elif k=='custom':out[k]={str(x):valstr(y) for x,y in v.items() if x not in ['__proto__','constructor','prototype']}
  elif k in BODY:
   if not isinstance(v,list):raise ValueError('请检查 '+BODY[k]+' 格式')
   fields=TABLES[k][0].split() if k in TABLES else (['date','title','done']+TASK_KEYS if k=='tasks' else ['date','text']+LOG_KEYS)
   out[k]=[{f:(row.get(f) in (1,True,'true','是','1') if f in ['done','verified','read'] else valstr(row.get(f,''))) for f in fields} for row in v if isinstance(row,dict)]
 for k in ['tasks','logs','contacts','deals','agreements','jobs','ties','signals','receipts','feedbacks']:
  seen=set()
  for r in out.get(k,[]):
   key='pid' if k=='contacts' else 'uid'
   uid=r.get(key)
   if uid:
    if not re.fullmatch('[A-Za-z0-9_-]{1,72}',uid) or uid in seen:raise ValueError(BODY[k]+'编号重复或无效')
    seen.add(uid)
   if k in ['tasks','logs','contacts']:
    for f in (LOG_KEYS if k=='logs' else TASK_KEYS if k=='tasks' else ['pid','direct','origin','referrer','focus','interests','sourceRole','sourceTime']):
     if not r.get(f):r.pop(f,None)
 if not out.get('name'):raise ValueError('请填写抬头名称')
 return out
def enc(v):
 if type(v)==bool:return '是' if v else '否'
 return html.escape(str(v or ''),quote=False).replace('|','&#124;').replace('\r','').replace('\n','<br>').replace('\\','&#92;').replace('[','&#91;').replace(']','&#93;').replace('!','&#33;').replace(chr(96),'&#96;')
def dec(v):return html.unescape(v.strip().replace('<br>','\n').replace('<br/>','\n'))
def table(cols,rows):
 h=cols.split()
 return '| '+' | '.join(h)+' |\n|'+'---|'*len(h)+'\n'+''.join('| '+' | '.join(enc(x) for x in r)+' |\n' for r in rows)
def rows(body,n):
 data=[l.strip() for l in body.splitlines() if l.strip()]
 if not data:return []
 if len(data)<2 or not re.match(r'^\|?\s*:?-+',data[1]):raise ValueError('表格缺少表头或分隔行')
 out=[]
 for l in data[2:]:
  parts=[dec(x.replace('\\|','|')) for x in re.split(r'(?<!\\)\|',l.removeprefix('|').removesuffix('|'))]
  if len(parts)>n:raise ValueError('表格列数有误，请检查竖线')
  if any(parts):out.append(parts+['']*(n-len(parts)))
 return out
def meeting_link(r):
 return ' [['+r['meeting']+'|会议原文]]' if re.fullmatch('MT-[0-9a-f]{16}',r.get('meeting','')) else ''
def mark(r,keys):
 # Keep the visible Markdown list editable. Technical attributes follow the text.
 attrs={k:r[k] for k in keys if r.get(k)}
 return ' <!--cb '+enc(dump(attrs)).replace('--','&#45;&#45;')+' -->' if attrs else ''
def render_body(k,v):
 if k=='notes':return v
 if k=='tasks':return '\n'.join(('- ['+('x' if r.get('done') else ' ')+'] '+(r.get('date') or '')+' '+enc(r.get('title'))).replace(']  ','] ')+mark(r,TASK_KEYS) for r in v)
 if k=='logs':return '\n'.join('- '+(r.get('date') or '')+' '+enc(r.get('text'))+meeting_link(r)+mark(r,LOG_KEYS) for r in v)
 keys,cols=TABLES[k];return table(cols,[[r.get(f,'') for f in keys.split()] for r in v]).rstrip()
def read_body(k,s):
 if k=='notes':return s.strip('\n')
 if k in TABLES:
  keys=TABLES[k][0].split()
  return [{f:(v in ('是','1','true','True','已核实','已读') if f in ('verified','read') else v) for f,v in zip(keys,r)} for r in rows(s,len(keys))]
 out=[]
 for line in s.splitlines():
  if not line.strip():continue
  m=re.match(r'^\s*[-*]\s+(?:\[([ xX])\]\s*)?(?:(\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?)(?:\s+|$))?(.*)$',line)
  dest='title' if k=='tasks' else 'text'
  if not m:
   if out:out[-1][dest]+='\n'+dec(line)
   else:out.append({dest:dec(line),'date':''})
   continue
  text,sep,attrs=m[3].rpartition(' <!--cb ')
  obj={'date':m[2] or '',dest:dec(text if sep else m[3])}
  if sep:
   if not attrs.endswith(' -->'):raise ValueError('记录属性不完整')
   extra=json.loads(dec(attrs[:-4]))
   if not isinstance(extra,dict):raise ValueError('请检查记录属性')
   for key in LOG_KEYS if k=='logs' else TASK_KEYS:
    if key in extra:obj[key]=valstr(extra[key])
  if k=='logs' and meeting_link(obj):obj[dest]=obj[dest].removesuffix(meeting_link(obj))
  if k=='tasks':obj['done']=m[1] in ('x','X')
  if obj[dest] or obj['date']:out.append(obj)
 return out
def front(raw):
 try:
  o={}
  for l in raw.splitlines():
   key,x=l.split(': ',1)
   if key!=key.strip() or key in o:raise ValueError()
   o[key]=json.loads(x)
  return o
 except Exception:
  obj=yaml.safe_load(raw)
  if not isinstance(obj,dict):raise ValueError('属性格式不正确')
  return obj
def parts(txt):
 m=re.match(r'\A---\n(.*?)\n---(?:\n|$)',txt,re.S)
 if not m:raise ValueError('缺少 Markdown 顶部属性')
 return m[1],txt[m.end():]
def sections(body):
 matches=list(re.finditer(r'^## (.+?)\s*?$',body,re.M))
 result={}
 for i,h in enumerate(matches):
  title=h[1].strip()
  if title in result and title in BODY.values():raise ValueError('重复章节 '+title)
  result[title]=(h.end()+1,matches[i+1].start() if i+1<len(matches) else len(body))
 return result
def parse(txt):
 head,body=parts(txt);o=front(head)
 uid=valstr(o.get('id'))
 if not re.fullmatch(r'[0-9]{6,12}|(?:GA|IN|PN)-[A-Za-z0-9]{1,35}',uid):raise ValueError('编号无效或缺失')
 if uid.startswith('PN-'):
  obj={k:o[v] for k,v in BOARDKEY.items() if v in o}
  obj['name']=valstr(obj.get('name'))
  if not obj['name']:raise ValueError('面板缺少名称')
  if isinstance(obj.get('rule'),str):obj['rule']=json.loads(obj['rule'] or '{}')
  for k in ('sections','exclude'):obj[k]=strings(obj.get(k,[]))
  obj['expiry']=valstr(obj.get('expiry'))
  obj['ids']=[];obj['places']={};obj['memos']={}
  block=body.partition('## 成员\n')[2]
  for i,g,n in rows(block,3):
   if not is_account(i):raise ValueError('面板成员 ID 有误')
   obj['ids'].append(i)
   if g:obj['places'][i]=g
   if n:obj['memos'][i]=n
  obj['ids']=strings(obj['ids'])
  return obj
 a={RKEY[k]:v for k,v in o.items() if k in RKEY}
 a['custom']={k[3:]:v for k,v in o.items() if isinstance(k,str) and k.startswith('自定_')}
 fields=sections(body)
 for k,title in BODY.items():
  if title in fields:
   start,end=fields[title];a[k]=read_body(k,body[start:end])
 return clean(a)
def emit(a,old='',changed=None):
 if a['id'].startswith('PN-'):
  attrs={v:(dump(a[k]) if k=='rule' else a[k]) for k,v in BOARDKEY.items() if k in a}
  body='\n# '+enc(a['name'])+'\n\n## 成员\n'+table('企业ID 分区 面板备注',[(i,a.get('places',{}).get(i,''),a.get('memos',{}).get(i,'')) for i in dict.fromkeys(a.get('ids',[]))])
  return '---\n'+''.join(k+': '+dump(v)+'\n' for k,v in attrs.items())+'---\n'+body
 changed=set(changed) if changed is not None else ALLOWED
 a=clean(a)
 attrs={v:a.get(k,[] if k in LISTS else '') for k,v in KEY.items() if k in changed and (not old or k in a)}
 for k,v in a.get('custom',{}).items():
  if 'custom' in changed:
   if re.search(r'[\r\n:#\[\]{}]',k):raise ValueError('自定义字段名不支持此符号')
   attrs['自定_'+k]=v
 if old:
  head,body=parts(old)
  keys=list(re.finditer(r'(?m)^([^\s#:\n][^:\n]*):(?:[ \t]|$)',head+'\n'))
  for j,key in reversed(list(enumerate(keys))):
   name=key[1].strip().strip('\'"')
   if name in attrs or ('custom' in changed and name.startswith('自定_')):
    end=keys[j+1].start() if j+1<len(keys) else len(head)
    head=head[:key.start()]+(name+': '+dump(attrs.pop(name))+'\n' if name in attrs else '')+head[end:]
  if 'name' in changed:body=re.sub(r'^# .*$',lambda _: '# '+enc(a['name']),body,count=1,flags=re.M)
 else:head='';body='\n# '+enc(a['name'])+'\n\n'
 head=(head.rstrip()+'\n' if head.strip() else '')+''.join(k+': '+dump(v)+'\n' for k,v in attrs.items())
 for k,title in BODY.items():
  if k not in changed:continue
  if k in ('deals','agreements','jobs','ties','signals','receipts','feedbacks') and not a.get(k) and title not in sections(body):continue
  frag=render_body(k,a.get(k,'' if k=='notes' else []))
  fields=sections(body)
  if title in fields:
   start,end=fields[title];body=body[:start]+frag+'\n\n'+body[end:]
  else:body=body.rstrip()+'\n\n## '+title+'\n'+frag+'\n'
 return '---\n'+head+'---\n'+body
def calcfile(a,trash=False):
 uid=a['id'];name=re.sub(r'[\x00-\x1f\\/:*?"<>|#\[\]^]',' ',a['name']).strip().strip('.')[:65]
 area=TRASH if trash else BOARDS if uid.startswith('PN-') else INBOX if uid.startswith('IN-') else ACCS
 return VAULT/area/(uid+' '+name+'.md')
def panel(name,ids=None,uid=None):
 return dict(id=uid or ('PN-'+uuid.uuid4().hex[:12]),name=name,ids=ids or [],sections=['待补资料','重点跟进','已沟通'],mode='手选',places={},memos={},rule={},exclude=[],pinned=False,archived=False,expiry='')


def safe(path):
 if path.resolve()!=path or VAULT not in path.parents:raise Conflict('文件不在本机笔记库，或路径含符号链接')
 return path
def to_obj(path,b):
 text=b.decode('utf-8-sig').replace('\r\n','\n')
 if path.parent==VAULT/INBOX and not text.startswith('---\n') and not re.match(r'^IN-[a-zA-Z0-9]+ ',path.name):
  from intake import parse_text
  rows=parse_text(text) if text.strip() else []
  a=rows[0].copy() if len(rows)==1 else {}
  a['name']=a.get('name') or path.stem
  a['notes']=re.sub(r'(?m)^## ',r'### ',text.strip())
  a['id']='IN-'+rev(path.name.encode());a['sources']=['Obsidian 手记']
  obj=clean(a);obj['rawInbox']=True
 else:obj=parse(text)
 from sales import after_disk_edit
 after_disk_edit(obj)
 obj.update(rev=rev(b),path=str(path.relative_to(VAULT)),trash=TRASH in path.parts)
 return obj
def snapshot():
 target=STATE/('快照-'+iso()+'.zip')
 if target.exists():return
 import zipfile
 tmp=target.with_suffix('.tmp')
 with zipfile.ZipFile(tmp,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=3) as z:
  for folder in AREAS+[META,'04-会议记录']:
   for f in (VAULT/folder).glob('*.md'):
    if f.is_file() and not f.is_symlink():z.write(safe(f),str(f.relative_to(VAULT)))
 os.replace(tmp,target)
class Store:
 def __init__(self):
  self.lock=threading.RLock()
  for a in AREAS+[META]:safe(VAULT/a).mkdir(exist_ok=True,parents=True)
  ARCHIVE.mkdir(exist_ok=True,parents=True)
  self.version=0;self.data={};self.errors={};self.bad=set();self.files={};self.serial=STATE/'sequence'
  self.matcher=None;self.epoch=uuid.uuid4().hex[:10]
  self.changes=[];self.broken=set()
  self.order_path=STATE/'activity-order.json'
  try:
   self.order=json.loads(self.order_path.read_text())
   if not isinstance(self.order,dict):self.order={}
  except (OSError,ValueError):self.order={}
  self.scan()
  self.last=max([int(self.serial.read_text()) if self.serial.exists() else 0]+[int(i.split('-')[-1]) for i in self.data if re.fullmatch(r'(?:GA-)?\d+',i)])
  if not self.serial.exists() or self.last>int(self.serial.read_text()):atomic(self.serial,str(self.last).encode())
  self.hist=sorted(ARCHIVE.glob('*.json.gz'))
 def uid(self):
  self.last+=1
  while any(i in self.data or i in self.bad for i in ('GA-%06d'%self.last,'%06d'%self.last)):self.last+=1
  atomic(self.serial,str(self.last).encode());return '%06d'%self.last
 def bump(self,ids):
  self.version+=1;self.matcher=None
  self.changes.append((self.version,tuple(ids)));self.changes=self.changes[-250:]
 def scan(self):
  with self.lock:
   found={};touched=set();all_paths=[]
   for a in AREAS:
    base=safe(VAULT/a)
    if not base.exists():return
    with os.scandir(base) as files:
     for f in files:
      if f.name.startswith('.') or not f.name.endswith('.md') or not f.is_file(follow_symlinks=False):continue
      st=f.stat(follow_symlinks=False);path=Path(f.path);sig=(st.st_mtime_ns,st.st_size,st.st_ino)
      prev=self.files.get(path)
      if prev and prev[0]==sig:found[path]=prev;continue
      try:
       raw=path.read_bytes();obj=to_obj(path,raw)
       if prev and prev[1] and obj['id']!=prev[1]['id']:raise ValueError('请勿手改永久编号，请还原原 ID')
       found[path]=(sig,obj,None)
      except Exception as exc:
       found[path]=(sig,None,str(exc)[:140] if isinstance(exc,ValueError) else '笔记格式异常，请检查顶部属性和表格')
   for f in self.files.keys()|found.keys():
    if self.files.get(f) is not found.get(f):all_paths.append(f)
   if not all_paths:return
   before=self.data
   data={};errors={};bad=set()
   for f,(_,o,err) in found.items():
    if err:errors[str(f.relative_to(VAULT))]=err;continue
    uid=o['id']
    if uid in data:
     errors[o['path']]='重复编号 '+uid+'，请核对两个文件';bad.add(uid)
    else:data[uid]=o
   for uid in bad:
    errors[data[uid]['path']]='重复编号 '+uid+'，请核对两个文件'
    data.pop(uid,None)
   for uid in data.keys()|before.keys():
    if data.get(uid) is not before.get(uid):touched.add(uid)
   for uid in before.keys()-data.keys():
    if uid not in bad: self.broken.add(before[uid]['path'])
   self.broken.difference_update(o['path'] for o in data.values())
   self.files=found;self.data=data;self.errors=errors;self.bad=bad
   self.bump(touched)
 def get(self,uid,version=None):
  a=self.data.get(uid)
  if not a:raise Conflict('记录已移动、被删除或编号有冲突，请刷新')
  if version!=None and a['rev']!=version:raise Conflict('这份记录已更新，当前编辑没有覆盖它。请对照新旧内容。')
  return a
 def watch(self):
  while True:
   time.sleep(5)
   try:
    self.scan()
    if not (STATE/('快照-'+iso()+'.zip')).exists():snapshot()
   except Exception as e:print('监测稍后重试',type(e).__name__,flush=True)
 def modified_us(self,a):
  # File writes in the CRM and Obsidian share the same clock. News refreshes
  # and undo are exceptions, keyed to a specific file revision and timestamp.
  stamp=self.files[VAULT/a['path']][0][0]
  entry=self.order.get(a['id'])
  if isinstance(entry,list) and len(entry)==3 and entry[:2]==[a['rev'],stamp] and isinstance(entry[2],int):return entry[2]
  return stamp//1000
 def keep_order(self,previous):
  if not previous:return
  for uid,us in previous.items():
   a=self.data.get(uid)
   if a and is_account(uid) and us:
    self.order[uid]=[a['rev'],self.files[VAULT/a['path']][0][0],us]
  try:atomic(self.order_path,dump(self.order).encode())
  except OSError:print('排序时间仅本次生效',flush=True)
 def client_row(self,a):
  return dict(a,modifiedUs=self.modified_us(a)) if is_account(a['id']) else a
 def delta(self,after=0,epoch=''):
  with self.lock:
   full=epoch!=self.epoch or not after or (self.changes and after<self.changes[0][0]-1)
   ids=self.data.keys() if full else {i for v,keys in self.changes if v>after for i in keys}
   return dict(epoch=self.epoch,version=self.version,full=bool(full),records=[self.client_row(self.data[i]) for i in ids if i in self.data],removed=[i for i in ids if i not in self.data],errors=self.errors,missing=sorted(self.broken),canUndo=bool(self.hist))
 def update_cache(self,src,dest,b):
  if src:self.files.pop(src,None)
  if dest:
   obj=to_obj(dest,b);st=dest.stat()
   self.files[dest]=((st.st_mtime_ns,st.st_size,st.st_ino),obj,None)
   self.data[obj['id']]=obj
 def apply(self,ops,history=True,restore_order=None):
  # An operation carries the exact before-image for rollback and external edit checks.
  if not ops:return []
  pending=STATE/'pending.json.gz'
  if pending.exists():raise Conflict('发现上次意外中断的写入，请先检查本地恢复日志')
  path=ARCHIVE/(str(time.time_ns())+'.json.gz')
  undo=[];done=[];ids=[]
  for uid,src,prev,dest,new in ops:
   if src and safe(src).read_bytes()!=prev:raise Conflict('Obsidian 已修改了这份笔记，请先刷新核对')
   if dest and safe(dest)!=src and dest.exists():raise Conflict('目标文件已存在，已停止写入')
   if dest and to_obj(dest,new)['id']!=uid:raise Conflict('编号不一致')
   prior_time=self.modified_us(self.data[uid]) if src and is_account(uid) else None
   undo.append([uid,str(src.relative_to(VAULT)) if src else '',prev.decode('utf8'),str(dest.relative_to(VAULT)) if dest else '',rev(new),prior_time])
  atomic(pending,gzip.compress(dump(undo).encode(),compresslevel=2))
  try:
   for uid,src,prev,dest,new in ops:
    if src and src.read_bytes()!=prev:raise Conflict('发现并发修改，请核对')
    if dest:atomic(dest,new)
    if src and src!=dest:src.unlink()
    done.append((uid,src,prev,dest,new))
    self.update_cache(src,dest,new)
    if dest is None:self.data.pop(uid,None)
    ids.append(uid)
  except Exception:
   for uid,src,prev,dest,new in reversed(done):
    if dest and dest.read_bytes()!=new:raise Conflict('回退中遇到外部写入，已保留恢复日志')
    if src:atomic(src,prev)
    if dest and dest!=src:dest.unlink()
    self.update_cache(dest,src,prev)
    if not src:self.data.pop(uid,None)
   self.keep_order({row[0]:row[5] for row in undo if row[5]})
   pending.unlink();raise
  if history:
   pending.replace(path);self.hist.append(path)
  else:pending.unlink()
  self.keep_order(restore_order)
  self.bump(ids)
  return [self.data[i] for i in ids if i in self.data]
 def undo(self):
  with self.lock:
   if not self.hist:raise ValueError('暂无可撤销的网页操作')
   p=self.hist[-1];ops=[];restore={}
   for uid,old,pre,current,expected,*times in json.loads(gzip.decompress(p.read_bytes())):
    if times and times[0]:restore[uid]=times[0]
    src=safe(VAULT/current) if current else None
    dest=safe(VAULT/old) if old else None
    b=src.read_bytes() if src else b''
    if rev(b)!=expected:raise Conflict('此记录已被再次修改，保留新内容，未撤销')
    ops.append((uid,src,b,dest,pre.encode()))
   self.apply(ops,False,restore)
   p.rename(p.with_suffix('.undone'));self.hist.pop()
   return {'count':len(ops)}
 def change(self,items,history=True):
  with self.lock:
   ops=[];seen=set();preserve={}
   for item in items:
    uid=item['id']
    if uid in seen:raise ValueError('重复操作同一条记录')
    seen.add(uid)
    current=self.data.get(uid);fields=item.get('changes',{})
    ispanel=uid.startswith('PN-')
    if item.get('new'):
     if current or uid in self.bad:raise Conflict('编号已存在')
     src=None;prev=b'';o={'id':uid,'created':iso()}
    else:
     if not item.get('rev'):raise Conflict('缺少记录版本')
     current=self.get(uid,item['rev']);src=safe(VAULT/current['path']);prev=src.read_bytes()
     if rev(prev)!=item['rev']:raise Conflict('Obsidian 中的记录已变更，请先刷新核对')
     o=dict(current)
    if not re.fullmatch(r'[0-9]{6,12}|(GA|IN|PN)-[A-Za-z0-9]+',uid):raise ValueError('编号不正确')
    allow=set(BOARDKEY)|{'ids','memos','places'} if ispanel else ALLOWED
    ch={k:v for k,v in fields.items() if k in allow and k!='id'}
    if not ispanel and 'name' in ch and o.get('name') and o['name']!=ch['name']:
     ch['aliases']=strings(list(ch.get('aliases',o.get('aliases',[])))+[o['name']])
    if is_account(uid):
     from sales import prepare
     if current and 'checkAt' in ch and set(ch)<={'checkAt','successAt','news'}:
      preserve[uid]=self.modified_us(current)
     prepare(o,ch)
    o.update(ch)
    if ispanel:
     if not valstr(o.get('name')):raise ValueError('面板名称不能为空')
     o['ids']=strings(o.get('ids',[]))
     if any(not is_account(s) for s in o['ids']):raise ValueError('成员编号错误')
    if src and current.get('rawInbox'):new=emit(o).encode()
    elif src and not ch:new=prev
    else:new=emit(o,prev.decode('utf-8-sig').replace('\r\n','\n'),ch if src else None).encode()
    trash=bool(item.get('trash',o.get('trash',False)))
    dest=calcfile(o,trash) if not src or trash!=o.get('trash') else src
    ops.append((uid,src,prev,dest,new))
   return self.apply(ops,history,preserve)
 def create(self,fields,inbox=False):
  return {'id':('IN-'+uuid.uuid4().hex[:12] if inbox else self.uid()),'changes':fields,'new':True}
 def match(self,rows):
  from intake import Matcher
  with self.lock:
   if not self.matcher:self.matcher=Matcher([o for uid,o in self.data.items() if is_account(uid) and not o['trash']])
   m=self.matcher
  return [{'row':r,'matches':m.match(r,limit=5)} for r in rows]

