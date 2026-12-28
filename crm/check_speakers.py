"""Exercise meeting role persistence with synthetic contacts and a disposable vault."""
import os
import tempfile
from copy import deepcopy
tmp = tempfile.TemporaryDirectory(prefix='ga-meeting-roles-')
os.environ['GA_HOME'] = tmp.name
from vault import Store, STATE, Conflict, dump, iso
from meetings import meeting, location


def test():
    store = Store()
    (STATE/'meeting-identity.json').write_text(dump(dict(name='示例本人', aliases=['示例别名'])))
    a, b = store.change([store.create(dict(name=n)) for n in ['示例企业甲', '示例企业乙']])
    person = dict(name='示例客户', pid='PER-1', title='经理')
    log = dict(date=iso(), uid='ACT-1', text='示例', people=person['pid'], participants=person['name'])
    text = '发言人 1 [00:00:01]：你好\n示例客户：好\n'
    speakers = [
        dict(label='发言人 1', role='self', pid='self', name='示例本人'),
        dict(label='示例客户', role='customer', pid='PER-1', name='示例客户'),
        dict(label='发言人 2', role='customer', pid='', name=''),
        dict(label='同事', role='team', pid='team', name='示例同事'),
        dict(label='仅甲方有的姓名', role='unknown', pid='', name='仅甲方有的姓名')
    ]
    def save(account, **changes):
        return meeting(store,dict(op='link', account=account['id'], rev=account['rev'],
            activity=log['uid'], text=text, speakers=deepcopy(speakers), changes=deepcopy(changes),
            speakerLinks=dict(people=['PER-1'],participants=['示例客户'])))
    def roster(account):
        return meeting(store,dict(op='roster',account=account['id']))
    def reject(account):
        try:save(account,logs=[log])
        except Conflict:return
        raise AssertionError('should reject stale or foreign contact')
    reject(b)
    assert not store.get(b['id']).get('logs')
    uid=save(a,logs=[log],contacts=[person])['id']
    reject(a)
    store=Store()
    old=meeting(store,dict(op='read',id=uid))
    assert old['text']==text and old['speakers']==speakers
    assert old['speakerLinks']['people']==[person['pid']]
    assert '发言人 2 → 客户方' in location(uid).read_text()
    assert store.get(a['id'])['contacts'][0]['pid']==person['pid']
    assert '仅甲方有的姓名' in roster(a)['names'] and '仅甲方有的姓名' not in roster(b)['names']
    assert roster(b)['team']==['示例同事'] and roster(b)['owner']['name']=='示例本人'
    assert text not in dump(store.delta()) and text not in dump(roster(a))
    store.undo()
    assert not store.get(a['id']).get('contacts') and not roster(a)['names'] and not roster(b)['team']
    # Legacy imports may carry a real name in label only.
    speakers[:]=[dict(label='原文署名',pid='',name='')]
    save(store.get(a['id']),logs=[dict(uid='ACT-1',text='导入',date=iso())])
    assert roster(a)['names']==['原文署名'] and not roster(b)['names']
    print('PASS meeting roles, account boundaries, persisted IDs, conflict, undo, previous import')


if __name__=='__main__':test()
