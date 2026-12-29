"""Validate activity-scoped follow-ups and retain a dated history without rewriting old notes."""
import datetime
import json
from vault import Conflict, dump, iso

STATES = ('等待中','部分反馈','已改期','已完成','已取消')

def date(value):
    if value and datetime.date.fromisoformat(value).isoformat()!=value:
        raise ValueError('请检查日期')

def history(raw):
    v=json.loads(raw or '[]')
    if not isinstance(v,list):raise ValueError('历史记录格式不正确')
    return v

def deal_history(r,prev):
    if not prev:return
    # Keep fields unknown to an older tab when it updates an unrelated property.
    for k in ('dueLog','delay','approval','checklist','reviewAt','closedAs','unit','reason','sponsor','confirmedAt'):
        if k in prev:r.setdefault(k,prev[k])
    r['dueLog']=prev.get('dueLog','')
    if prev.get('due','')!=r.get('due',''):
        date(r.get('due'))
        trail=history(r['dueLog'])
        trail.append(dict(day=iso(),was=prev.get('due',''),due=r.get('due',''),source=r.get('source',''),reason=r.get('delay') or '原因待补'))
        r['dueLog']=dump(trail)

def sync(old,ch):
    if not set(ch).intersection(('logs','tasks','deals','feedbacks')):return
    deals={r.get('uid'):r for r in ch.get('deals',old.get('deals',[]))}
    if 'deals' in ch:
        active={}
        prior={r.get('uid'):r for r in old.get('deals',[])}
        for d in ch['deals']:
            if d.get('kind')!='续约' or not d.get('base') or d.get('stage')=='已关闭':continue
            k=d['base']
            prev=prior.get(d.get('uid'),{})
            changed=prev.get('base')!=k or prev.get('kind')!='续约' or prev.get('stage')=='已关闭'
            if changed and k not in {x.get('uid') for x in ch.get('agreements',old.get('agreements',[]))}:
                raise Conflict('续约合同不属于当前企业')
            if k in active and (changed or active[k]):raise Conflict('此合同已有续约商机，请打开原项目')
            active[k]=changed
    acts={r.get('uid'):r for r in ch.get('logs',old.get('logs',[]))}
    before={x.get('uid'):x for x in old.get('feedbacks',[])}
    tasks={x.get('uid'):x for x in old.get('tasks',[])}
    for t in ch.get('tasks',[]):
        p=t.get('project','')
        if p and p not in deals and tasks.get(t.get('uid'),{}).get('project')!=p:
            raise Conflict('待办只能关联本企业的商机')
    if not before and not ch.get('feedbacks'):return
    rows=[dict(x) for x in ch.get('feedbacks',old.get('feedbacks',[]))]
    if not set(before).issubset(x.get('uid') for x in rows):
        raise Conflict('请逐项完成或取消反馈，保留处理历史')
    for row in rows:
        prev=before.get(row.get('uid'))
        activity=row.get('activity')
        if not activity or activity not in acts:
            raise Conflict('反馈事项的来源跟进不存在，请保留原跟进')
        if prev and activity!=prev.get('activity'):raise Conflict('不能更换原始反馈记录')
        project=acts[activity].get('project','')
        if row.get('project','')!=project and (not prev or prev.get('project','')!=row.get('project','')):
            raise Conflict('反馈与来源跟进的商机不一致')
        row['project']=project
        if project and project not in deals:raise Conflict('反馈项目不属于本企业')
        if not row.get('label','').strip() or row.get('state') not in STATES:
            raise ValueError('请填写待反馈内容并核对状态')
        if row['state']=='已取消' and not row.get('reply','').strip():raise ValueError('请填写取消原因')
        for k in ('promised','remind'):date(row.get(k))
        if row['state']=='已改期' and not row.get('promised'):raise ValueError('请填写新的约定日')
        changed={k:row.get(k,'') for k in ('label','state','promised','remind','reply','project','answer')}
        if not prev or any(prev.get(k,'')!=v for k,v in changed.items()):
            if row.get('answer') and (not prev or prev.get('answer')!=row['answer']):
                reply=acts.get(row['answer'])
                if not reply or reply.get('project','')!=project:raise Conflict('答复与当前事项不属于同一项目')
            trail=history((prev or {}).get('events',row.get('events')))
            trail.append(dict(day=iso(),**changed))
            row['events']=dump(trail)
        else:row['events']=prev.get('events','')
    if rows!=old.get('feedbacks',[]):ch['feedbacks']=rows

