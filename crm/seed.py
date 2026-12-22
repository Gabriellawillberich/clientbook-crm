"""One-time import. Stage/validate before publishing. Never overwrite a populated vault."""
from vault import *
from collections import Counter
def main(src,install=False):
 os.umask(0o077)
 d=json.loads(Path(src).read_text());report=d['report']
 top=HOME/'.ga-local'/('stage-'+rev(Path(src).read_bytes()))
 stage=top/'ClientBook'
 stage.mkdir(parents=True,exist_ok=True)
 seen=set(); counts=Counter()
 def save(o):
  uid=o['id']
  if uid in seen:raise ValueError('重复编号 '+uid)
  seen.add(uid);f=stage/calcfile(o).relative_to(VAULT)
  b=emit(o).encode()
  if not f.exists():atomic(f,b)
  read=f.read_bytes()
  if b!=read:raise ValueError('暂存文件已被改动 '+uid)
  decoded=parse(read.decode())
  for k,v in o.items():
   if k=='places':continue
   if k not in decoded or decoded[k]!=v:raise ValueError('回读不一致 '+uid+' '+k)
  counts[uid[:2]]+=1;counts['contacts']+=len(decoded.get('contacts',[]))
  counts['tasks']+=len(decoded.get('tasks',[]))
  counts['logs']+=len(decoded.get('logs',[]))
 for i,group in enumerate([d['accounts'],d['unmatched']]):
  for j,raw in enumerate(group,1):
   if i:
    raw['id']='IN-%06d'%j
    raw['name']=raw['name'] or '未提供企业名 '+str(j).zfill(3)
   raw['created']=iso()
   raw['notes']=re.sub(r'(?m)^## ',r'### ',raw.get('notes',''))
   o=clean(raw);save(o)
  print('已校验',dict(counts),flush=True)
 for j,(srcname,data) in enumerate(report['sources'].items(),1):
  ids=[a['id'] for a in d['accounts'] if srcname in a['sources']]
  assert len(ids)==data['accounts']
  p=panel(srcname,ids,'PN-%03d'%j)
  if srcname=='智能工厂':
   p['sections']=['领航级培育','卓越级公示','待核对']
   p['places']={a['id']:next((k for k in p['sections'] if k in a['tags']),'待核对') for a in d['accounts'] if srcname in a['sources']}
  save(p)
 p=panel('闵行制造业',[],'PN-007');p.update(mode='混合',rule={'address':'闵行','industry':'制造'})
 save(p)
 assert counts['GA']==report['accounts'] and counts['contacts']==report['contacts']+report['unmatched_contacts']
 assert counts['IN']==report['unmatched'] and counts['tasks']==report['tasks'] and counts['logs']==report['logs']
 print(dump(report));print('STAGE',stage,flush=True)
 if not install:return
 for area in [ACCS,BOARDS,INBOX]:
  if (VAULT/area).exists():raise ValueError('已存在 '+area+'，为防止重复导入，未覆盖')
 VAULT.mkdir(parents=True,exist_ok=True)
 for area in [ACCS,BOARDS,INBOX]:(stage/area).rename(VAULT/area)
 (VAULT/TRASH).mkdir(exist_ok=True);(VAULT/META).mkdir(exist_ok=True)
 atomic(STATE/'import.json',dump(report).encode())
 lines=['# 初始名单对账','',iso()+'  ·  ClientBook','','| 来源 | 原始业务行 | 已归入企业 | 待关联行 | 覆盖抬头 |','|---|---:|---:|---:|---:|']
 for name,x in report['sources'].items():
  lines.append('| '+name+' | '+ ' | '.join(str(x[k]) for k in ('raw','kept','unmatched','accounts'))+' |')
 lines+=['',f"合计 {report['raw']:,} 条业务行，按主体整理为 {report['accounts']:,} 份企业档案、{report['contacts']:,} 条关联联系人记录。跨来源共用同一抬头，各面板数量不可相加。",f"另有 {report['unmatched_rows']} 条记录以 {report['unmatched']} 组暂存在待关联，未纳入总表。",f"已导入 {report['tasks']} 项待办，其中 {report['dated_tasks']} 项填写了跟进日期。",f"含 {report['review_accounts']:,} 份有待核项的企业档案。", '', '## 初始核对项目','']
 lines.extend('- '+k+'  '+str(v) for k,v in report['review_counts'].items())
 lines+=['','## 待关联原因','']
 for name,x in report['sources'].items():lines.extend('- '+name+' · '+k+'  '+ str(v) for k,v in x.get('reasons',{}).items())
 lines+=['','联系方式状态表示表内质量及跟进情况，不表示已授权发信。历史通讯录 的通讯城市只作线索，未认定为办公地址。未从订单中带入税号、付款信息和收件地址。']
 atomic(VAULT/META/'初始名单对账.md','\n'.join(lines).encode())
 snapshot()
 print('已写入并创建本机备份')
if __name__=='__main__':main(sys.argv[1],'--install' in sys.argv)

