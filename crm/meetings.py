"""Meeting notes are separate from the dashboard index. Link only after a successful write."""
import json
import re
from functools import lru_cache
from vault import STATE, VAULT, Conflict, atomic, dump, safe, is_account, enc, rev
from sales import new_id, private_meeting

def location(uid):
    if not re.fullmatch('MT-[0-9a-f]{16}',uid):
        raise ValueError('附件编号异常')
    return safe(VAULT/'04-会议记录'/(uid+'.md'))


# Only explicitly saved colleagues can be reused across accounts. Never pool
# numbered speakers or return notes, quotes or contact details from other firms.
ROLE_TITLES={'self':'我方本人','team':'我方同事','customer':'客户方','unknown':'待核对'}

def identity():
    path=STATE/'meeting-identity.json'
    if not path.exists():return dict(name='',aliases=[])
    if path.resolve()!=path:raise Conflict('会议身份配置路径异常')
    data=json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(data,dict) or not isinstance(data.get('name'),str) or not isinstance(data.get('aliases',[]),list):
        raise ValueError('请检查会议身份配置')
    return dict(name=data['name'],aliases=[v for v in data.get('aliases',[]) if isinstance(v,str)])

@lru_cache(maxsize=512)
def speaker_header(path,stamp,size,inode):
    with path.open(encoding='utf-8-sig') as stream:
        for line in stream:
            if line.startswith('<!--meeting '):
                meta=json.loads(line.partition('<!--meeting ')[2].partition(' -->')[0])
                if isinstance(meta,dict):
                    return {k:meta.get(k) for k in ('account','activity','speakers')}
                break
            if line.startswith('## 逐字稿'):break
    return {}

def roster(store,account):
    company=store.get(account)
    if not is_account(account) or company['trash']:raise Conflict('请核对企业')
    names,team={},{}
    for a in store.data.values():
        if not is_account(a['id']) or a['trash']:continue
        for log in a.get('logs',[]):
            if not log.get('meeting'):continue
            try:
                path=location(log['meeting'])
                st=path.stat()
                meta=speaker_header(path,st.st_mtime_ns,st.st_size,st.st_ino)
            except (OSError,ValueError):continue
            if (not isinstance(meta,dict) or meta.get('activity')!=log.get('uid')
                    or meta.get('account') not in [a['id'],*a.get('oldIds',[])]
                    or not isinstance(meta.get('speakers'),list)):continue
            for x in meta['speakers']:
                if not isinstance(x,dict):continue
                if x.get('role')=='team' and isinstance(x.get('name'),str) and x['name'] and x['name']!='我方同事':
                    team[x['name']]=None
                elif a['id']==account and x.get('pid','') not in ('team','self'):
                    name=x.get('name') or x.get('label')
                    if isinstance(name,str) and name and not x.get('pid'):
                        names[name]=None
    return dict(owner=identity(),names=list(names),team=list(team))

def check_speakers(speakers,contacts):
    pids={p.get('pid') for p in contacts if p.get('pid')}
    for x in speakers:
        if not isinstance(x,dict) or not isinstance(x.get('label'),str) or not x['label'].strip():
            raise ValueError('请核对原文发言人')
        role=x.get('role')
        if role is None:continue  # Legacy TXT import has only label, pid and name.
        pid=x.get('pid','')
        if role not in ROLE_TITLES or not isinstance(x.get('name',''),str):
            raise ValueError('请核对发言人身份')
        if role=='customer' and pid and pid not in pids:
            raise Conflict('此联系人不在当前抬头，请重新关联或只保留客户方身份')
        if role!='customer' and pid!=('' if role=='unknown' else role):
            raise ValueError('角色和联系人不一致')


def meeting(store,d):
    with store.lock:
        if d.get('op')=='roster':return roster(store,d['account'])
        if d.get('op') in ('read','remove'):
            path=location(d['id'])
            if not path.exists():
                return private_meeting(store,d)
            if d['op']=='remove':
                if any(l.get('meeting')==d['id'] for a in store.data.values() for l in a.get('logs',[])):
                    raise Conflict('请先解除关联')
                path.unlink()
                return dict(removed=True)
            raw=path.read_bytes()
            head,sep,text=raw.decode('utf-8-sig').replace('\r\n','\n').partition('\n## 逐字稿\n')
            if not sep or '<!--meeting ' not in head:
                raise Conflict('会议笔记格式已变化，请在 Obsidian 核对原文')
            meta=json.loads(head.partition('<!--meeting ')[2].partition(' -->')[0])
            return dict(**meta,text=text,rev=rev(raw))
        if d.get('op')!='link':
            if not d.get('account'):return private_meeting(store,d)
            raise ValueError('请同时保存跟进')
        a=store.get(d['account'],d['rev'])
        if not is_account(a['id']) or a['trash'] or not d['rev']:raise Conflict('请核对企业')
        ch={k:v for k,v in d['changes'].items() if k in ('logs','contacts','tasks','deals','feedbacks')}
        r=next((r for r in ch['logs'] if r.get('uid')==d['activity']),None)
        text=d.get('text')
        if not r or not isinstance(text,str) or not text.strip():raise ValueError('请填写会议原文')
        if d.get('priorRev') and rev(location(r['meeting']).read_bytes())!=d['priorRev']:
            raise Conflict('会议已在 Obsidian 修改，请重新打开')
        check_speakers(d.get('speakers',[]),ch.get('contacts',a.get('contacts',[])))
        uid=new_id('MT')
        path=location(uid)
        if path.exists():raise Conflict('请重试')
        r['meeting']=uid
        meta=dict(id=uid,activity=r['uid'],account=a['id'],date=r.get('date',''),project=r.get('project',''),
                  speakers=d.get('speakers',[]),analysis=d.get('analysis',[]))
        if d.get('speakerLinks'):meta['speakerLinks']=d['speakerLinks']
        lines=['# '+enc(a['name'])+' · '+enc(meta['date']), '', '企业 [['+a['path'][:-3]+'|'+enc(a['name'])+']]',
               '跟进 '+r['uid']+'  '+enc(r.get('text')),'项目 '+enc(next((x.get('name') for x in ch.get('deals',a.get('deals',[])) if x.get('uid')==meta['project']),meta['project'])),'','## 对话人']
        for x in meta['speakers']:
            title=ROLE_TITLES.get(x.get('role'),'')
            person=x.get('name','')
            parts=[title] if person in (title,x['label']) and title else [title,person]
            lines.append('- '+enc(x['label'])+' → '+enc(' · '.join(filter(None,parts)) or '待核对'))
        if meta['analysis']:lines.extend(['','## 决策链与待核实事项'])
        for x in meta['analysis']:
            lines.append('- L'+enc(x.get('at'))+' '+ ' · '.join(enc(x.get(k)) for k in ('person','issue','ppvc','role','authority','stance','support','source','state','interest','question')))
        lines.extend(['','<!--meeting '+dump(meta).replace('<',r'\u003c').replace('>',r'\u003e')+' -->','','## 逐字稿',text])
        atomic(path,'\n'.join(lines).encode())
        try:
            store.change([dict(id=a['id'],rev=a['rev'],changes=ch)])
        except Exception:
            if not any(x.get('meeting')==uid for x in store.get(a['id']).get('logs',[])):path.unlink(missing_ok=True)
            raise
        return dict(id=uid)

