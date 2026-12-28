"""Focused regressions with a synthetic initial import and disposable vault."""
import os
import tempfile
from pathlib import Path

tmp = tempfile.TemporaryDirectory(prefix='crm-bd-')
os.environ['GA_HOME'] = tmp.name
from vault import Store, STATE, VAULT, dump, emit, iso
from sales import validate_quotes

def test():
    store = Store()
    uid = 'GA-000001'
    initial = dict(id=uid, name='既有档案', contacts=[dict(name='历史联系人')],
                   logs=[dict(date=iso(), text='历史跟进')],
                   tasks=[dict(date=iso(), title='历史待办')])
    (STATE/'initial-source.json').write_text(dump(dict(accounts=[initial], unmatched=[])))
    (VAULT/'01-企业'/'old.md').write_text(emit(initial))
    store.scan()
    def update(i, **fields):
        store.change([dict(id=i, rev=store.get(i)['rev'], changes=fields)])
    def activity(i):
        return next(a['modifiedUs'] for a in store.delta()['records'] if a['id']==i)
    for key in ('logs','tasks','contacts'):
        assert store.get(uid)[key][0]['origin']=='seed'
    newer = store.change([store.create(dict(name='新抬头'))])[0]['id']
    old_time = activity(uid)
    assert activity(newer) >= old_time
    update(uid, checkAt=iso(), successAt=iso())
    store = Store()
    assert activity(uid)==old_time
    update(uid, logs=[dict(store.get(uid)['logs'][0], text='修正历史跟进'),
                      dict(date=iso(),text='我的跟进',kind='对客沟通',bdWait='报价反馈')])
    store = Store()
    assert activity(uid)>=activity(newer)
    old, own = store.get(uid)['logs']
    assert old['origin']=='seed' and own.get('origin')!='seed' and own['bdWait']=='报价反馈'
    store.undo()
    store = Store()
    assert activity(uid)==old_time
    terms=dump([dict(years=1,amount=40000,arr=10000),dict(years=3,amount=80000,arr=9000)])
    update(newer,deals=[dict(name='新签商机',kind='新签',stage='阶段待核',quotes=terms)])
    assert Store().get(newer)['deals'][0]['quotes']==terms
    for values in ([dict(years=1,amount=1)]*2,[dict(years=3,amount=-1)],[dict(years=1,amount=1000,arr='1.009')]):
        try:validate_quotes(dump(values))
        except ValueError:continue
        raise AssertionError('invalid quote')
    update(uid,stage='已签约',signedYear='2026',signedRefs=['首份归档','另一份归档'])
    row=Store().get(uid)
    assert len(row['agreements'])==1 and not row['agreements'][0]['signed'] and len(row['signedRefs'])==2
    print('PASS BD · row attribution, activity order, automated refresh, restart, undo, quotes, signed pool')

if __name__=='__main__':
    test()
