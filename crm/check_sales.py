"""Regression checks use only synthetic records inside a disposable vault."""
import os
import tempfile
import zipfile
from copy import deepcopy
tmp=tempfile.TemporaryDirectory(prefix='sales-v2-')
os.environ['GA_HOME']=tmp.name
from vault import Store,VAULT,STATE,Conflict,iso,snapshot,parse,emit
from actions import commit
from sales import agent, private_meeting
from meetings import meeting, location

def test_projects():
    store=Store()
    def create(name):
        return commit(store,dict(items=[dict(action='new',row=dict(name=name))]))['ids'][0]
    a,b=create('商机测试甲'),create('商机测试乙')
    def update(uid,**changes):
        store.change([dict(id=uid,rev=store.get(uid)['rev'],changes=changes)])
    activity=dict(uid='ACT-one',date=iso(),text='首次沟通',project='OP-one')
    deals=[dict(uid='OP-one',name='一期扩容',stage='需求确认',source='ACT-one'),
           dict(uid='OP-two',name='续约',stage='方案沟通')]
    tasks=[dict(title='发送报价',activity='ACT-one',project='OP-one'),
           dict(title='独立提醒',project='OP-one')]
    linked=meeting(store,dict(op='link',account=a,rev=store.get(a)['rev'],text='测试原文',
        activity='ACT-one',changes=dict(logs=[activity],deals=deals,tasks=tasks)))
    assert '项目 一期扩容' in location(linked['id']).read_text()
    first=store.get(a)
    assert first['deals'][0]['source']==first['logs'][0]['uid']
    assert first['logs'][0]['project']==first['tasks'][0]['project']=='OP-one'
    try:update(b,logs=[activity])
    except Conflict:pass
    else:raise AssertionError('cross-company link accepted')
    assert not store.get(b).get('logs')
    update(a,logs=[dict(first['logs'][0],project='OP-two')])
    second=store.get(a)
    assert [t['project'] for t in second['tasks']]==['OP-two','OP-one']
    assert not second['deals'][0]['source']
    update(a,logs=[dict(second['logs'][0],project='')])
    assert not store.get(a)['tasks'][0].get('project') and len(store.get(a)['deals'])==2
    store.undo()
    assert Store().get(a)==second
    print('PASS follow-up projects · meeting, source, account isolation, reassign, unlink, undo')

def test():
    store=Store()
    def create(name):
        return commit(store,dict(items=[dict(action='new',row=dict(name=name))]))['ids'][0]
    account=create('示例公司')
    def row():
        return store.get(account)
    def update(**kw):
        store.change([dict(id=account,rev=row()['rev'],changes=kw)])
    def expect(fn):
        try:fn()
        except (Conflict,ValueError):return
        raise AssertionError('should refuse')
    def export():
        return agent(store,dict(op='export',items=[dict(accountId=account,rev=row()['rev'],activityId=r['uid']) for r in row()['logs'] if r['required']=='需登记' and r.get('status')!='已登记']))
    def accept(pack,results):
        return agent(store,dict(op='receipt',targetSystem=pack['targetSystem'],batchId=pack['batchId'],items=results))
    update(stage='已签约')
    assert len(row()['agreements'])==1 and not row()['agreements'][0]['signed']
    update(stage='方案沟通')
    assert len(row()['agreements'])==1
    update(stage='已签约')
    assert len(row()['agreements'])==1
    old=dict(id=account,name='示例公司',logs=[dict(date='2020-02-02',text='一条记录')])
    assert parse(emit(old))['logs']==old['logs']
    logs=[dict(text='内部\n文字 | # <tag> &',date=iso(),channel='电话',kind='对客沟通',required='需登记',summary='可外送 -- ] & '+s,external='AC1') for s in ['甲','乙']]
    update(logs=logs,contacts=[dict(name='甲'),dict(name='甲')],deals=[dict(name='扩容',stage='需求确认')])
    assert len(set(c['pid'] for c in row()['contacts']))==2
    one,two=row()['logs']
    assert one['uid']!=two['uid'] and one['summary']==logs[0]['summary']
    pkt=export()
    assert '内部' not in str(pkt) and row()['logs'][0]['status']=='已导出'
    repeated=export()
    assert pkt['items']==repeated['items']
    good=dict(pkt['items'][0],status='success',externalActivityId='ext1')
    bad=dict(pkt['items'][1],status='failed',error='retry')
    expect(lambda:accept(pkt,[dict(good,externalAccountId='mismatch')]))
    accept(pkt,[good,bad])
    assert [l['status'] for l in row()['logs']]==['已登记','失败']
    assert accept(pkt,[good])['ignored']==1
    update(logs=[dict(row()['logs'][0],summary='新外送'),row()['logs'][1]])
    assert row()['logs'][0]['status']=='待更新' and row()['logs'][0]['version']=='2'
    pkt=export()
    assert pkt['items'][0]['operation']=='update_activity'
    a,b=row()['logs']
    update(logs=[b,dict(a,summary='第三版')])
    accept(pkt,[dict(pkt['items'][0],status='success',externalActivityId='ext1'),dict(pkt['items'][1],status='timeout')])
    assert row()['logs'][1]['status']=='待更新' and row()['logs'][0]['status']=='待核对'
    expect(export)
    agent(store,dict(op='manual',items=[dict(activityId=b['uid'],accountId=account,rev=row()['rev'],externalActivityId='ext2')]))
    updated=export()
    assert len(updated['items'])==1
    accept(updated,[dict(updated['items'][0],status='success',externalActivityId='ext1')])
    file=VAULT/row()['path']
    file.write_text(file.read_text().replace('第三版','第四版',1))
    store.scan()
    assert row()['logs'][1]['status']=='待更新'
    draft=dict(sourceAgent='mock',sourceRecordId='A',operation='suggest_task',title='核实',relatedActivityId=b['uid'])
    def receive(d):
        return agent(store,dict(op='draft',accountId=account,rev=row()['rev'],draft=d))
    receive(draft)
    expect(lambda:receive(draft))
    expect(lambda:receive(dict(draft,sourceRecordId='B',operation='sign')))
    expect(lambda:receive(dict(draft,sourceRecordId='C',accountId='GA-000009')))
    receive(dict(sourceAgent='mock',sourceRecordId='D',operation='suggest_activity',summary='新线索'))
    assert row()['logs'][-1]['kind']=='待归类'
    mt=private_meeting(store,dict(op='store',text='SECRET_MEETING',analysis=[dict(person='甲')]))
    update(logs=[dict(row()['logs'][0],meeting=mt['id']),*row()['logs'][1:]])
    expect(lambda:private_meeting(store,dict(op='remove',**mt)))
    snapshot()
    with zipfile.ZipFile(next(STATE.glob('*.zip'))) as z:
        assert not any(b'SECRET_MEETING' in z.read(n) for n in z.namelist())
    before=row()
    store=Store()
    assert row()==before and private_meeting(store,dict(op='read',**mt))['text']=='SECRET_MEETING'
    alt=create('目标企业')
    commit(store,dict(items=[dict(action='update',target=alt,rev=store.get(alt)['rev'],row={})],originId=account,originRev=row()['rev']))
    assert store.get(alt)['agreements'] and store.get(alt)['logs'][0]['meeting']==mt['id']
    store.undo()
    assert row()==before
    print('PASS sales · signed pool, IDs, legacy Markdown, batch status, retries, stale receipts, manual, drafts, merge, private TXT, snapshots, restart')
if __name__=='__main__':
    test()
    test_projects()
