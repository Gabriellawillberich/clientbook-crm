"""Run with a temporary ClientBook vault and synthetic contacts only."""
import os
import tempfile
from copy import deepcopy

sandbox = tempfile.TemporaryDirectory()
os.environ['GA_HOME'] = sandbox.name
from vault import Store, VAULT, Conflict, iso
from meetings import meeting


def check():
    store = Store()
    assert not store.data and VAULT.name == 'ClientBook'
    old = 'GA-000001'
    store.change([dict(id=old, new=True, changes=dict(name='历史示例'))])
    store = Store()
    item = store.create(dict(name='新建示例', contacts=[dict(name='示例联系人')]))
    assert item['id'] == '000002'
    store.change([item])
    account = store.get(item['id'])
    pid = account['contacts'][0]['pid']
    activity = 'ACT-sample'
    row = dict(uid=activity, date=iso(), text='确认评估范围', kind='对客沟通',
               channel='会议', category='初访', sourcePerson=pid, people=pid,
               question='由谁确认？', reply='业务负责人', improve='补充时间')
    tasks = [dict(activity=activity, date=iso(), time=time, title=title, done=False)
             for title, time in [('准备材料', '10:30'), ('确认会议', '15:00')]]
    text = '示例会议\n\n发言人 1  00:00:03\n' + '测试内容' * 750000
    request = dict(op='link', account=account['id'], rev=account['rev'],
                   activity=activity, changes=dict(logs=[row], tasks=tasks),
                   text=text, speakers=[dict(label='发言人 1', name='示例联系人', pid=pid)],
                   analysis=[dict(person='示例联系人', at=4, issue='业务需求')])
    saved = meeting(store, deepcopy(request))
    reopened = Store()
    assert not reopened.errors
    account = reopened.get(item['id'])
    assert len(account['logs']) == 1 and account['logs'][0]['text'] == row['text']
    assert account['logs'][0]['sourcePerson'] == pid
    assert [x['time'] for x in account['tasks']] == ['10:30', '15:00']
    assert all(x['activity'] == activity for x in account['tasks'])
    note = (VAULT / account['path']).read_text()
    assert saved['id'] in note and len(note) < 10000
    loaded = meeting(reopened, dict(op='read', id=saved['id']))
    assert loaded['text'] == text and loaded['speakers'][0]['pid'] == pid
    try:
        meeting(reopened, request)
    except Conflict:
        pass
    else:
        raise AssertionError('stale update accepted')
    assert len(list((VAULT / '04-会议记录').glob('*.md'))) == 1
    print('PASS v3 · empty vault, legacy IDs, numeric IDs, tasks, 9 MB transcript, restart, stale writes')


if __name__ == '__main__':
    check()
