import os,tempfile,sys,json
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from copy import deepcopy
tmp=tempfile.TemporaryDirectory(prefix='meeting-ui-')
os.environ['GA_HOME']=tmp.name
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from vault import Store,dump,iso,VAULT,STATE
from actions import preview,commit
from schema import read_schema
from meetings import meeting,location
s=Store()
def add(name):
 return s.change([s.create(dict(name=name))])[0]['id']
uid=add('甲 & 乙 <企业>')
def row():return s.get(uid)
def update(**changes):s.change([dict(id=uid,rev=row()['rev'],changes=changes)])
logs=[dict(uid=f'ACT-{i}',date=iso()+' '+str(17-i).zfill(2)+':20',text='商谈'+str(i),channel='会议',kind='对客沟通',project=z) for i,z in enumerate(['','OP-1','OP-1','OP-2','','',''])]
logs[2]['channel']='拜访'
logs[5]['meeting']='MT-0123456789abcdef'
logs[6]['channel']='电话'
logs[0]['question']='预算如何？'
update(logs=logs,contacts=[dict(name='张经理',pid='PER-1')],tasks=[dict(title='核对时间',uid='TSK-1',date=iso(),activity='ACT-0')],deals=[dict(uid='OP-'+str(n),name='项目'+str(n),stage='商务谈判',kind='新签') for n in (1,2)])
for i in range(4):
 m=meeting(s,dict(op='link',account=uid,rev=row()['rev'],activity=f'ACT-{i}',changes=dict(logs=deepcopy(row()['logs'])),text=f'张经理：预算要审批，项目{i}\n王经理：我负责采购合同。',speakers=[dict(label='张经理',name='张经理',pid='PER-1')],analysis=[dict(at=1,person='张经理',issue='决策权限',stance='待核实',interest=f'测试条件{i}',question='谁签字？',source='分析假设',state='待确认')]))
other=add('没有商机')
s.change([dict(id=other,rev=s.get(other)['rev'],changes=dict(logs=[dict(text='首次到访'+str(i),date=iso(),kind='对客沟通',channel='会议') for i in range(42)]))])
for msg in sys.stdin:
 try:
    url,b=json.loads(msg);p=urlsplit(url);q=parse_qs(p.query)
    if p.path=='/api/state':
        out=s.delta(int(q['v'][0]),q.get('epoch',[''])[0]);out['schemaRev']=read_schema()['rev']
    elif url=='/api/preview':out=preview(s,b)
    elif url=='/api/intake':out=commit(s,b)
    elif url=='/api/fields':out=read_schema()
    elif url=='/api/mass':out=dict(records=s.change(b['items']))
    elif url=='/api/undo':out=s.undo()
    elif url=='/api/meeting':out=meeting(s,b)
    elif url=='verify':
        st=Store();assert not st.errors
        out=dict(notes=len(list((VAULT/'04-会议记录').glob('MT-*.md'))),a=st.get(uid))
    elif url=='concurrent':
        path=location(row()['logs'][0]['meeting']);path.write_text(path.read_text()+'外部笔记')
        out={}
    else: raise ValueError(url)
    print(dump(out),flush=True)
 except Exception as e:
    print(dump({'error':str(e)}),flush=True)
