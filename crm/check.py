"""Regression checks use a temporary, isolated vault."""
import os,tempfile
from pathlib import Path
tmp=tempfile.TemporaryDirectory(prefix='ga-crm-check-')
os.environ['GA_HOME']=tmp.name
from actions import *
from feed import articles
def test():
 s=Store()
 p=panel('A');q=panel('B')
 s.change([dict(id=b['id'],changes=b,new=True) for b in (p,q)])
 ids=[p['id'],q['id']]
 row=preview(s,{'text':'青屿智造在上海闵行，办公在星浦路 28 号。上海团队约 820 人，做精密制造，用飞书，人事系统自研。林女士提到云栖软件也在接洽，暂时没定。加入闵行制造业。'})['items'][0]['row']
 assert row['hr']=='自研' and row['rival']=='云栖软件（接洽中）' and '闵行' in row['address']
 row.update(tasks=[dict(date='2026-11-02',title='电话回访',done=False)],logs=[dict(date='2026-11-01 17:01:22',text='A|B\n甲 & 乙')],news=[])
 uid=commit(s,{'items':[dict(action='new',row=row)],'panels':ids})['ids'][0]
 a=s.get(uid)
 assert a['im']=='飞书' and a['contacts'][0]['name']=='林女士' and a['tasks'][0]['title']=='电话回访'
 assert all(uid in s.get(i)['ids'] for i in ids)
 assert s.match([{'name':'青屿智造'}])[0]['matches'][0]['id']==uid
 s.change([dict(id=uid,rev=a['rev'],changes={'tags':['制造','重点'],'headcount':'905','custom':{'阶段备注':'A'}})])
 b=s.get(uid);f=VAULT/b['path']
 assert b['headcount']=='905' and b['custom']['阶段备注']=='A' and b['logs']==a['logs']
 f.write_text(f.read_text().replace('企业人数: "905"','企业人数: 930').replace('- [ ]','- [x]')+'\n自由段落\n')
 try:s.change([dict(id=uid,rev=b['rev'],changes={'tags':[]})]);raise AssertionError('conflict missed')
 except Conflict:pass
 s.scan();a=s.get(uid);assert a['headcount']=='930' and a['tasks'][0]['done']
 res=commit(s,{'items':[dict(action='update',row={'name':'青屿','headcount':'940','im':'钉钉'},overwrite=['headcount'],target=uid,rev=a['rev'])]})
 a=s.get(uid)
 assert '青屿' in a['aliases'] and a['im']=='飞书' and a['headcount']=='940' and '自由段落' in f.read_text()
 to=commit(s,{'items':[dict(action='new',row={'name':'青屿工厂'})]})['ids'][0]
 commit(s,{'items':[dict(action='update',target=to,rev=s.get(to)['rev'],row={})],'originId':uid,'originRev':a['rev']})
 assert s.get(uid)['trash'] and uid in s.get(to)['oldIds'] and all(to in s.get(i)['ids'] for i in ids)
 s.undo();assert not s.get(uid)['trash'] and all(uid in s.get(i)['ids'] for i in ids)
 for bit in (True,False):
  s.change([{'id':uid,'rev':s.get(uid)['rev'],'trash':bit}])
  assert s.get(uid)['trash']==bit
 f2=f.with_name('copy.md');f2.write_bytes(f.read_bytes());s.scan();assert uid in s.bad and uid not in s.data
 f2.unlink();s.scan();assert s.get(uid)
 note=VAULT/INBOX/'待核实.md';note.write_text("青屿文创在上海闵行，用飞书。")
 s.scan();draft=next(x for x in s.data.values() if x.get('rawInbox'))
 newco=commit(s,{'originId':draft['id'],'originRev':draft['rev'],'items':[dict(action='new',row=draft)]})
 assert s.get(newco['ids'][0])['im']=='飞书' and s.get(draft['id'])['trash']
 s.undo();assert note.exists() and not s.get(draft['id'])['trash']
 before=s.data.copy();s=Store();assert s.data==before
 from email.utils import formatdate
 xml='<rss><channel><item><title>青屿智造完成融资</title><link>https://example.org/news</link><pubDate>'+formatdate()+'</pubDate></item></channel></rss>'
 assert articles(xml.encode(),'青屿智造')[0]['type']=='投融资'
 print('PASS · isolated vault, parsing, matching, batch, sharing, markdown roundtrip, conflicts, merge, undo, restore, duplicate id, restart, RSS fixture')
if __name__=='__main__':test()

