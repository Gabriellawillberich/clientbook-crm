"""Sales records and explicit, local file exchanges. No external CRM credentials."""
import datetime as dt
import json
import re
import uuid
from copy import deepcopy
from functools import lru_cache
from vault import is_account, STATE, atomic, Conflict, dump, iso, valstr

def new_id(prefix):
    return prefix+'-'+uuid.uuid4().hex[:16]

def now():
    return dt.datetime.now().astimezone().isoformat(timespec='seconds')

def valid_day(value):
    try:
        return bool(value and dt.date.fromisoformat(value[:10]))
    except (ValueError, TypeError):
        return False

def payload(r):
    return [r.get(k,'') for k in ('date','channel','summary','next','due','target','external')]+[
        '' if r.get('summary') else r.get('text','')]

def revise(r):
    r.pop('identity',None)
    if r.get('status') in ('已登记','待更新'):
        r['status']='待更新'
    elif r.get('sentBatch') and r.get('status') not in ('失败','待补录'):
        r['status']='待核对'
    r['version']=str(int(r.get('version') or 0)+1)

def sync_projects(old,ch):
    """Keep an activity and its own tasks together in the same Markdown write."""
    if 'logs' not in ch:
        return
    projects={d.get('uid') for d in ch.get('deals',old.get('deals',[]))}
    previous={r['uid']:r.get('project','') for r in old.get('logs',[]) if r.get('uid')}
    moved={}
    for r in ch['logs']:
        uid=r['uid']
        project=r.get('project','')
        if project==previous.get(uid,''):
            continue
        if project and project not in projects:
            raise Conflict('商机不存在或不属于该企业，请重新选择')
        if uid in previous:
            moved[uid]=(previous[uid],project)
    if not moved:
        return
    tasks=ch.get('tasks',old.get('tasks',[]))
    for i,t in enumerate(tasks):
        link=moved.get(t.get('activity'))
        if link and t.get('project','')==link[0]:
            if 'tasks' not in ch:
                ch['tasks']=deepcopy(tasks)
            ch['tasks'][i]['project']=link[1]
    # Clear the old source only when this log was explicitly its linked origin.
    deals=ch.get('deals',old.get('deals',[]))
    for i,d in enumerate(deals):
        link=moved.get(d.get('source'))
        if link and link[0] and d.get('uid')==link[0]:
            if 'deals' not in ch:
                ch['deals']=deepcopy(deals)
            ch['deals'][i]['source']=''

def validate_quotes(raw):
    if not raw:
        return
    try:
        options=json.loads(raw)
        assert_valid=isinstance(options,list) and len(options)<=30
        if not assert_valid: raise ValueError()
        years=set()
        primary=0
        for option in options:
            if not isinstance(option,dict): raise ValueError()
            term=str(option.get('years',''))
            if not re.fullmatch(r'[1-9][0-9]?',term) or term in years: raise ValueError()
            years.add(term)
            if 'primary' in option and not isinstance(option['primary'],bool):raise ValueError()
            primary+=int(option.get('primary') is True)
            if primary>1:raise ValueError()
            for key in ('amount','arr','fee'):
                if key!='amount' and option.get(key) in ('',None): continue
                if not re.fullmatch(r'[0-9]{1,13}(?:\.[0-9]{1,2})?',str(option.get(key,''))):
                    raise ValueError()
    except (TypeError, ValueError):
        raise ValueError('请核对报价。年限须为不重复的正整数，总价和 ARR 按元填写，最多两位小数。')

def prepare(old,ch):
    """Called within Store.change. Never rewrite untouched company notes."""
    for key,prefix in [('logs','ACT'),('tasks','TSK'),('contacts','PER'),('deals','OP'),
                       ('agreements','CT'),('jobs','JOB'),('ties','REL'),('signals','SIG'),('feedbacks','WAIT')]:
        if key not in ch:
            continue
        rows=ch[key]=deepcopy(ch[key])
        idkey='pid' if key=='contacts' else 'uid'
        before={r[idkey]:r for r in old.get(key,[]) if r.get(idkey)}
        for r in rows:
            if not r.get(idkey):
                r[idkey]=new_id(prefix)
            prev=before.get(r[idkey])
            if prev and prev.get('origin')=='seed':
                r['origin']='seed'
            if key=='contacts' and prev:
                # Older editors may submit only the original contact columns.
                for field in ('referrer','focus','interests','sourceRole','sourceTime'):
                    if field in prev:r.setdefault(field,prev[field])
            if key=='logs':
                if not r.get('text','').strip():
                    raise ValueError('请填写沟通内容')
                if prev and payload(prev)!=payload(r):
                    if prev.get('sentBatch') and any(prev.get(k,'')!=r.get(k,'') for k in ('target','external')):
                        raise Conflict('已交接记录的目标不可更换，请核对登记历史')
                    revise(r)
                r.setdefault('version','1')
                if not r.get('kind'):
                    r['kind']='批量触达' if r['text'].startswith('[邮件已联系]') else '待归类' if old.get('logs') else '对客沟通'
                r.setdefault('required','未判断' if r['kind']=='待归类' else '无需登记')
                r.setdefault('createdAt',now())
                if r!=prev:r['updatedAt']=now()
            if key=='deals':
                validate_quotes(r.get('quotes'))
                from commitments import deal_history
                deal_history(r,prev)
            if key=='deals' and (prev or {}).get('stage')!=r.get('stage'):
                events=json.loads((prev or {}).get('events') or r.get('events') or '[]')
                events.append(dict(day=iso(),stage=r.get('stage',''),was=(prev or {}).get('stage',''),closedAs=r.get('closedAs','') if r.get('stage')=='已关闭' else ''))
                r['events']=dump(events)
    sync_projects(old,ch)
    from commitments import sync
    sync(old,ch)
    if ch.get('stage')=='已签约' and not ch.get('agreements',old.get('agreements')):
        ch['agreements']=[dict(uid=new_id('CT'),name='签约资料待补',status='已签约')]
    if 'agreements' in ch:
        numbers=set()
        for row in ch['agreements']:
            num=row.get('number','').strip()
            if num and num in numbers:raise ValueError('合同号重复，请核对')
            if num:numbers.add(num)
            if row.get('start') and row.get('expiry') and row['start']>row['expiry']:
                raise ValueError('合同到期日不能早于生效日')

# Origin is derived at load time. Persist a marker only on later edits of that section.
# This keeps the initial vault intact and keeps later activity on an old account visible.
_ORIGIN_KEYS={'logs':('date','text'),'tasks':('date','title'),
              'contacts':('source','name','phone','mobile','email')}

def _signature(kind,row):
    return tuple(valstr(row.get(k)).strip() for k in _ORIGIN_KEYS[kind])

@lru_cache(maxsize=2)
def initial_index(path):
    if not path.exists():
        return {}
    data=json.loads(path.read_text(encoding='utf-8'))
    result={}
    for items,inbox in ((data['accounts'],False),(data['unmatched'],True)):
        for n,company in enumerate(items,1):
            key='IN-%06d'%n if inbox else company['id']
            result[key]={k:{_signature(k,row) for row in company.get(k,[])}
                         for k in _ORIGIN_KEYS if company.get(k)}
    return result

def label_initial(record):
    if record['id'].startswith('PN-'):
        return
    index=initial_index(STATE/'initial-source.json')
    for account in [record['id']]+record.get('oldIds',[]):
        for kind,keys in index.get(account,{}).items():
            for row in record.get(kind,[]):
                if row.get('origin') or row.get('sourceKey') or row.get('activity'):
                    continue
                if _signature(kind,row) in keys:
                    row['origin']='seed'

def after_disk_edit(record):
    label_initial(record)
    # Edited directly in Obsidian after an export. A stale acknowledgement
    # must not mark a different summary as registered.
    for r in record.get('logs',[]):
        if r.get('identity') and r['identity']!=dump(payload(r)):
            revise(r)
            r.pop('identity',None)
    return record

def agent(store,d):
    with store.lock:
        op=d.get('op')
        if op=='draft':return draft(store,d)
        if op not in ('export','receipt','manual'):raise ValueError('未知操作')
        rows=d.get('items')
        if not isinstance(rows,list) or not rows or len(rows)>500:raise ValueError('每次选择 1 至 500 条')
        batch=new_id('B') if op=='export' else d.get('batchId','')
        target=d.get('targetSystem','company-crm')
        if not isinstance(target,str) or not target.strip():raise ValueError('请选择目标系统')
        hits={}
        for a in store.data.values():
            if a.get('trash') or not is_account(a['id']):continue
            for r in a.get('logs',[]):
                if r.get('uid'):hits.setdefault(r['uid'],[]).append(a)
        edits={};sent=[];ignored=0;seen=set()
        for item in rows:
            uid=item.get('activityId')
            if len(hits.get(uid,[]))!=1 or uid in seen:raise Conflict('跟进不存在或编号重复，请核对')
            seen.add(uid)
            a=hits[uid][0]
            if op!='receipt' and (a['rev']!=item.get('rev') or a['id']!=item.get('accountId')):
                raise Conflict('企业档案已变化，请刷新后再操作')
            ch=edits.setdefault(a['id'],dict(id=a['id'],rev=a['rev'],changes=dict(
                logs=deepcopy(a['logs']),receipts=deepcopy(a.get('receipts',[])))))['changes']
            r=next(x for x in ch['logs'] if x.get('uid')==uid)
            external=r.get('external','')
            version=r.get('version','1')
            if target!=(r.get('target') or 'company-crm'):raise Conflict('目标系统不一致')
            if op=='export':
                if not external or not valid_day(r.get('date')) or not r.get('summary','').strip():
                    raise ValueError('请先补齐日期、公司 CRM 企业编号和可外送摘要')
                if r.get('required')!='需登记' or r.get('status') in ('已登记','待核对'):
                    raise Conflict('请选择需登记且未确认的记录。结果未知请先核对')
                if r.get('sentVersion') and r['sentVersion']!=version and not r.get('externalId') and r.get('status')!='失败':
                    raise Conflict('前一版本未核对，请先确认目标记录')
                if not r.get('externalId') and r.get('status')=='待更新':
                    raise ValueError('更新前请通过手动核对补齐原回执编号')
                sent.append(dict(accountId=a['id'],externalAccountId=external,activityId=uid,
                    payloadVersion=int(version),idempotencyKey=f'{target}:{uid}:{version}',
                    operation='update_activity' if r.get('externalId') else 'create_activity',
                    externalActivityId=r.get('externalId',''),occurredAt=r['date'],channel=r.get('channel',''),
                    summary=r['summary'],nextAction=r.get('next',''),dueDate=r.get('due','')))
                r.update(status='已导出',sentVersion=version,sentBatch=batch,identity=dump(payload(r)))
                who='本人'
            elif op=='manual':
                rid=valstr(item.get('externalActivityId'))
                if r.get('externalId') and rid and r['externalId']!=rid:raise Conflict('回执编号冲突')
                r.update(status='已登记',required='需登记',externalId=rid or r.get('externalId',''),
                         confirmed=now(),error='',identity=dump(payload(r)))
                who='本人'
            else:
                v=str(item.get('payloadVersion',''))
                known=any(x['activity']==uid and x['batch']==batch and x['version']==v and x['status']=='已导出' and x['target']==target and x['account']==external for x in ch['receipts'])
                if not batch or not known or item.get('externalAccountId')!=external or item.get('idempotencyKey')!=f'{target}:{uid}:{v}':
                    raise Conflict('回执与导出批次、版本或企业不匹配')
                rid=valstr(item.get('externalActivityId'))
                success=item.get('status')=='success' and bool(rid)
                if success and r.get('externalId') and r['externalId']!=rid:raise Conflict('外部记录编号有冲突')
                if any(x['activity']==uid and x['version']==v and x['status']=='已登记' for x in ch['receipts']):
                    ignored+=1;continue
                version=v
                if success:
                    r.update(status='已登记' if r['version']==v else '待更新',externalId=rid,confirmed=now(),error='')
                    if r['version']==v:r['identity']=dump(payload(r))
                elif r.get('sentVersion')==v and r.get('status')!='已登记':
                    r.update(status='失败' if item.get('status')=='failed' else '待核对',error=valstr(item.get('error'))[:300])
                else:ignored+=1;continue
                who='Agent'
            ch['receipts'].append(dict(uid=new_id('LOG'),activity=uid,target=target,version=version,
                external=r.get('externalId',''),account=external,status='已登记' if op=='receipt' and success else r['status'],
                confirmed=now(),by=who,batch=batch,error=r.get('error','')))
        if len(rows)>ignored:store.change(list(edits.values()))
        return dict(schemaVersion=1,batchId=batch,targetSystem=target,items=sent,count=len(rows)-ignored,ignored=ignored)

def draft(store,d):
    entry=d.get('draft',{})
    op=entry.get('operation')
    if op not in ('suggest_task','suggest_activity'):raise ValueError('只接收待办或跟进草稿')
    source=[entry.get(k) for k in ('sourceAgent','sourceRecordId')]
    if not all(isinstance(i,str) and i.strip() for i in source):raise ValueError('缺少来源或来源编号')
    source=dump(source)
    for a in store.data.values():
        for key in ('tasks','logs'):
            for row in a.get(key,[]):
                if row.get('sourceKey')==source:raise Conflict('来源记录已处理，未重复写入。原记录：'+a['id']+' '+(row.get('title') or row.get('text',''))[:140])
    a=store.get(d.get('accountId'),d.get('rev'))
    if a.get('trash') or not is_account(a['id']) or not d.get('rev'):raise Conflict('请确认关联企业')
    if entry.get('accountId') and entry['accountId'] not in [a['id']]+a.get('oldIds',[]):raise Conflict('草稿企业与所选企业不符')
    project=entry.get('opportunityId') or ''
    related=entry.get('relatedActivityId') or ''
    if project and not any(r['uid']==project for r in a.get('deals',[])):raise Conflict('商机不属于该企业')
    if related and not any(r.get('uid')==related and (not project or project==r.get('project')) for r in a.get('logs',[])):
        raise Conflict('原跟进与项目不匹配')
    if op=='suggest_task':
        key='tasks'; row=dict(title=valstr(entry.get('title')),date=entry.get('dueDate') or '',activity=related)
        if not row['title']:raise ValueError('待办内容为空')
    else:
        if related:raise Conflict('已有跟进，请关联待办或编辑原记录，避免重复')
        key='logs';row=dict(text=valstr(entry.get('summary') or entry.get('text')),date=valstr(entry.get('occurredAt'))[:16].replace('T',' '),kind='待归类')
    if row['date'] and not valid_day(row['date']):raise ValueError('请核对日期')
    row.update(project=project,sourceKey=source)
    store.change([dict(id=a['id'],rev=a['rev'],changes={key:a.get(key,[])+[row]})])
    return dict(count=1)

def private_meeting(store,d):
    """TXT and private assessments never enter shared note snapshots or state feeds."""
    with store.lock:
        root=STATE/'meetings'
        root.mkdir(mode=0o700,exist_ok=True)
        if root.is_symlink():raise Conflict('会议目录异常')
        uid=d.get('id') or new_id('MT')
        if not re.fullmatch('MT-[0-9a-f]{16}',uid):raise ValueError('附件编号异常')
        path=root/(uid+'.json')
        if path.is_symlink():raise Conflict('附件路径异常')
        if d.get('op')=='read':
            if not path.exists():return dict(missing=True)
            return json.loads(path.read_text(encoding='utf8'))
        if d.get('op')=='remove':
            if any(l.get('meeting')==uid for a in store.data.values() for l in a.get('logs',[])):
                raise Conflict('请先解除跟进中的附件关联')
            path.unlink(missing_ok=True)
            return dict(removed=True)
        if d.get('op')!='store' or path.exists():raise ValueError('请保存为新版本')
        text=d.get('text','')
        if not isinstance(text,str) or not text.strip():raise ValueError('请选择非空 TXT')
        atomic(path,dump(dict(id=uid,text=text,analysis=d.get('analysis',[]),date=now())).encode())
        return dict(id=uid)
