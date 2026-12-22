from vault import *
from intake import parse_text,parse_upload,_key
from schema import read_schema,validate_custom
import base64
def preview(s,d):
 custom={_key(f['label']):'@'+f['key'] for f in read_schema()['schema']['fields'] if f['enabled']}
 if 'row' in d:rows=[d['row']]
 elif 'filename' in d:rows=parse_upload(d['filename'],base64.b64decode(d['data'],validate=True),custom)
 else:rows=parse_text(d.get('text',''),custom)
 return {'items':s.match(rows)}
def combine(a,row,overwrite):
 x=deepcopy(a)
 for k,v in row.items():
  if not v or k in ['id','created','checkAt','successAt','oldIds']:continue
  prev=x.get(k)
  if k in LISTS:x[k]=strings((prev or [])+v)
  elif k=='name':
   if v!=a['name'] and not v.startswith('未提供企业名') and not re.fullmatch(r'GA-\d+',v):
    x['aliases']=strings(x.get('aliases',[])+[v])
  elif k=='custom':
   x[k]=dict(prev or {})
   for key,value in v.items():
    if value and (not x[k].get(key) or '@'+key in overwrite):x[k][key]=value
  elif k=='notes':
   if v not in (prev or ''):x[k]=((prev or '')+'\n\n'+v).strip()
  elif k in BODY:
   x[k]=list({dump(el):el for el in (prev or [])+v}.values())
  elif not prev or k in overwrite:
   if prev and prev!=v:x['logs']=x.get('logs',[])+[dict(date=iso(),kind='资料维护',required='无需登记',text=KEY[k]+'由「'+prev+'」更新为「'+v+'」')]
   x[k]=v
 return {k:v for k,v in x.items() if v!=a.get(k)}
def commit(s,d):
 with s.lock:
  schema=read_schema()['schema']
  ops={};members=[];targets={};held=0
  def old(uid,version=None):
   a=s.get(uid,version)
   if a['trash']:raise Conflict('目标已移入回收站')
   return ops.setdefault(uid,dict(id=uid,rev=a['rev'],changes={}))['changes']
  def cur(uid):
   return {**s.data.get(uid,{}),**ops.get(uid,{}).get('changes',{})}
  def board(uid):
   if not uid.startswith('PN-'):raise ValueError('面板 ID 无效')
   if uid not in ops:old(uid,d.get('panelRevs',{}).get(uid))
   return ops[uid]['changes']
  origin=d.get('originId')
  if origin:
   if len(d['items'])!=1 or not d.get('originRev') or not origin.startswith(('GA-','IN-')):raise ValueError('请单独处理一份档案')
   old(origin,d['originRev'])
  for entry in d['items']:
   act=entry['action'];t=entry.get('target')
   if act=='skip' and not origin:continue
   if act not in ('hold','link','update','new'):raise ValueError('请确认每条记录的处理方式')
   raw=entry['row'];r={**raw}
   if origin:
    if origin.startswith('GA-') and act!='update':raise ValueError('请选择合并目标')
    r={**s.data[origin],**raw}
   if not r.get('name'):
    if act=='hold':r['name']='未提供企业名'
    elif act=='update':r['name']=s.get(t)['name']
    else:raise ValueError('请补充抬头名称')
   if r.get('name','').startswith('未提供企业名') and act in ('link','new'):raise ValueError('请补充公司名称')
   if not origin and raw.get('id') and act!='hold':
    matches=[a['id'] for a in s.data.values() if not a['trash'] and (a['id']==raw['id'] or raw['id'] in a.get('oldIds',[]))]
    if matches and (act!='update' or t not in matches):raise ValueError('编号已存在，请更新原档案或暂存核对')
   validate_custom(r,schema,s.data.get(origin))
   r=clean(r);r.pop('id',None);r.pop('oldIds',None);r.pop('created',None)
   if 'notes' in r:r['notes']=re.sub(r'(?m)^## ',r'### ',r['notes'])
   if not origin and not r.get('sources'):r['sources']=['手动录入']
   if not origin:
    for log in r.get('logs',[]):log.setdefault('kind','待归类')
   if act in ('update','link'):
    if not t or not t.startswith('GA-') or not entry.get('rev') or t==origin:raise ValueError('请选择其他有效抬头')
    ch=old(t,entry['rev'])
   if act=='update':
    uid=t;ch.update(combine(cur(t),r,entry.get('overwrite',[])))
    if origin and origin.startswith('GA-'):
     ch['oldIds']=strings(cur(t).get('oldIds',[])+[origin]+s.data[origin].get('oldIds',[]))
     for pid,p in list(s.data.items()):
      if p['trash']:continue
      if pid.startswith('PN-') and (origin in p['ids'] or origin in p['exclude']):
       pc=board(pid)
       for k in ['ids','exclude']:pc[k]=strings([t if i==origin else i for i in p[k]])
       for k in ['places','memos']:
        vals=dict(p[k]);v=vals.pop(origin,'')
        if v:vals.setdefault(t,v)
        pc[k]=vals
      if pid.startswith('GA-') and (origin in p.get('related',[]) or pid==t):
       old(pid)['related']=strings([t if i==origin else i for i in cur(pid).get('related',[]) if i!=pid and not (pid==t and i==origin)])
   else:
    if act=='hold' and origin:raise ValueError('记录已暂存')
    if act!='hold' and ((raw.get('id') in s.data and raw.get('id')!=origin) or re.fullmatch('GA-[0-9]+',r['name'])):raise ValueError('已有 ID 请补充至原抬头')
    item=s.create(r,act=='hold');uid=item['id'];ops[uid]=item
    if act=='hold':held+=1;continue
    if act=='link':
     ch['related']=strings(cur(t).get('related',[])+[uid])
     r['related']=strings(r.get('related',[])+[t])
   members.append(uid)
   for pid in entry.get('panels',[]):targets.setdefault(pid,[]).append(uid)
   if origin:ops[origin]['trash']=True
  if members and d.get('mode')!='fields':
   for pid in d.get('panels',[]):targets.setdefault(pid,[]).extend(members)
   for title in strings(d.get('newPanels',[])):
    obj=panel(title,strings(members));ops[obj['id']]=dict(id=obj['id'],new=True,changes=obj)
   for pid,ids in targets.items():
    ch=board(pid);p=cur(pid);replace=d.get('mode')=='replace'
    if replace and p.get('mode')!='手选':raise ValueError('规则或混合面板请使用追加模式')
    if replace and not d.get('panelRevs',{}).get(pid):raise Conflict('请先核对当前面板成员')
    ch['ids']=strings(ids if replace else p['ids']+ids)
    keep=set(ids);ch['exclude']=[i for i in p.get('exclude',[]) if i not in keep]
  if not ops:raise ValueError('没有要保存的内容')
  saved=s.change(list(ops.values()))
  return dict(count=len(set(members)),held=held,ids=strings(members),changed=len(saved))

