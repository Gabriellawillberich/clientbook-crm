"""Meeting notes are separate from the dashboard index. Link only after a successful write."""
import json
import re
from vault import VAULT, Conflict, atomic, dump, safe, is_account, enc, rev
from sales import new_id, private_meeting

def location(uid):
    if not re.fullmatch('MT-[0-9a-f]{16}',uid):
        raise ValueError('附件编号异常')
    return safe(VAULT/'04-会议记录'/(uid+'.md'))

def meeting(store,d):
    with store.lock:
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
        ch={k:v for k,v in d['changes'].items() if k in ('logs','contacts','tasks','deals')}
        r=next((r for r in ch['logs'] if r.get('uid')==d['activity']),None)
        text=d.get('text')
        if not r or not isinstance(text,str) or not text.strip():raise ValueError('请填写会议原文')
        if d.get('priorRev') and rev(location(r['meeting']).read_bytes())!=d['priorRev']:
            raise Conflict('会议已在 Obsidian 修改，请重新打开')
        uid=new_id('MT')
        path=location(uid)
        if path.exists():raise Conflict('请重试')
        r['meeting']=uid
        meta=dict(id=uid,activity=r['uid'],account=a['id'],date=r.get('date',''),project=r.get('project',''),
                  speakers=d.get('speakers',[]),analysis=d.get('analysis',[]))
        lines=['# '+enc(a['name'])+' · '+enc(meta['date']), '', '企业 [['+a['path'][:-3]+'|'+enc(a['name'])+']]',
               '跟进 '+r['uid']+'  '+enc(r.get('text')),'项目 '+enc(next((x.get('name') for x in ch.get('deals',a.get('deals',[])) if x.get('uid')==meta['project']),meta['project'])),'','## 对话人']
        for x in meta['speakers']:lines.append('- '+enc(x['label'])+' → '+enc(x.get('name') or '待核对'))
        if meta['analysis']:lines.extend(['','## 决策链与待核实事项'])
        for x in meta['analysis']:
            lines.append('- L'+enc(x.get('at'))+' '+ ' · '.join(enc(x.get(k)) for k in ('person','issue','ppvc','role','authority','stance','source','state','interest','question')))
        lines.extend(['','<!--meeting '+dump(meta).replace('<',r'\u003c').replace('>',r'\u003e')+' -->','','## 逐字稿',text])
        atomic(path,'\n'.join(lines).encode())
        try:
            store.change([dict(id=a['id'],rev=a['rev'],changes=ch)])
        except Exception:
            if not any(x.get('meeting')==uid for x in store.get(a['id']).get('logs',[])):path.unlink(missing_ok=True)
            raise
        return dict(id=uid)

