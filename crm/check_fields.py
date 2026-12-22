"""Test field configuration and account edits only in a disposable vault."""
import os
import tempfile
tmp = tempfile.TemporaryDirectory(prefix='ga-fields-test-')
os.environ['GA_HOME'] = tmp.name
from actions import commit, preview
from vault import Store, Conflict, VAULT
from schema import save_schema, read_schema, validate_custom

def run():
    store=Store()
    schema=dict(mode='general',fields=[
        dict(key='预算',label='采购预算（万）',type='number',show=True),
        dict(key='地区分类',label='大区',type='select',options=['华东','华北']),
        dict(key='品类',label='品类',type='multi',options=['服装','宠物']),
        dict(key='预计日期',label='预计签约',type='date'),
        dict(key='补充',label='补充',type='text')])
    saved=save_schema(store,dict(rev='',schema=schema))
    assert read_schema()==saved
    try:
        save_schema(store,dict(rev='',schema=schema))
        raise AssertionError('stale field revision accepted')
    except Conflict:
        pass
    records=preview(store,{'text':'公司名称,采购预算（万）,大区,品类,预计签约,补充\n示例公司,57.5,华东,服装、宠物,2027-02-01,验收\n示例第二公司,25,华北,服装,2027-02-02,其他'})['items']
    assert len(records)==2
    assert records[0]['row']['custom']=={'预算':'57.5','地区分类':'华东','品类':'服装、宠物','预计日期':'2027-02-01','补充':'验收'}
    for key,val in [('预算','abc'),('预计日期','2027-02-29'),('地区分类','华南'),('品类','电脑、宠物')]:
        try:
            validate_custom({'custom':{key:val}},saved['schema'])
            raise AssertionError('bad field value accepted')
        except ValueError:pass
    result=commit(store,{'items':[dict(action='new',row=item['row']) for item in records]})
    ids=result['ids']
    originals=[store.get(uid) for uid in ids]
    assert len(originals)==2
    before=[(VAULT/a['path']).read_bytes() for a in originals]
    store.change([dict(id=a['id'],rev=a['rev'],changes=dict(custom={**a['custom'],'预算':'890'})) for a in originals])
    assert all(store.get(uid)['custom']['预算']=='890' for uid in ids)
    store.undo()
    assert [(VAULT/a['path']).read_bytes() for a in originals]==before
    schema['fields'][0].update(label='新预算',enabled=False)
    save_schema(store,dict(rev=saved['rev'],schema=schema))
    store=Store()
    assert store.get(ids[0])['custom']==originals[0]['custom']
    assert not read_schema()['schema']['fields'][0]['enabled']
    assert [(VAULT/a['path']).read_bytes() for a in originals]==before
    a=store.get(ids[0])
    commit(store,{'items':[dict(action='update',row={'name':a['name'],'custom':{'补充':'新说明'}},target=a['id'],rev=a['rev'],overwrite=['@补充'])]})
    assert store.get(ids[0])['custom']['补充']=='新说明'
    print('PASS field schema, conflicts, CSV headers, types, batch undo, rename, disable, reload, targeted overwrite')

if __name__=='__main__':run()
