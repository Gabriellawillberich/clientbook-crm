'use strict';
((S)=>{
 const {btn,input,form,tag,info,line,status,pending,grid,download,csv}=S;
 const selected=S.selection=new Map(), send=body=>api('/api/agent',body);
 function detail(a,i){
  const r=a.logs[i],history=A(a.receipts).filter(x=>x.activity===r.uid);
  form(a.name+' · 核对登记',tag(status(r),pending(r))+' '+E(r.uid||'请先编辑并保存跟进')+'<div class="proof">'+E(r.text)+'</div>'+
   info([r.confirmed,r.error].filter(Boolean).join(' · '))+grid(input('rid','公司 CRM 记录编号或链接',r.externalId))+
   btn('log:'+a.id+':'+i,'编辑跟进与外送摘要','tint')+history.slice().reverse().map(x=>line(E(x.status),E([x.confirmed,x.external,x.error,x.batch].filter(Boolean).join(' · ')))).join(''),
   r.uid?async v=>{
    if(!confirm('已在目标系统核对当前内容，确认登记？'))return;
    await send({op:'manual',targetSystem:r.target||'company-crm',items:[{accountId:a.id,rev:a.rev,activityId:r.uid,externalActivityId:v.rid}]});
    selected.clear();close();await reload();toast('已记录手动确认')
   }:null,'确认已登记')
 }
 function pack(){
  const records=[...selected.values()];if(!records.length)return toast('请先勾选需要登记的跟进');
  if(records.some(x=>!x.r.uid||!pending(x.r)||!x.r.external||!x.r.summary))return toast('请逐条核对需登记状态、外部企业编号和外送摘要');
  const systems=uniq(records.map(({r})=>r.target||'company-crm'));if(systems.length!==1)return toast('每次交接一个目标系统');
  form('交给 Agent · '+systems[0],'<p>请核对外送内容。导出后仍需导回回执，目标系统的实际写入需要另行授权。</p>'+
   records.map(({a,r})=>line(E(a.name)+info([a.id,r.external||'缺外部企业编号',r.uid].join(' · ')),E([r.date,r.channel,r.summary||'请先填写允许外送的摘要',r.next,r.due].filter(Boolean).join('\n')))).join('')+
   input('format','文件格式','JSON',['JSON','CSV']),async v=>{
    const batch=await send({op:'export',targetSystem:systems[0],items:records.map(({a,r})=>({activityId:r.uid,accountId:a.id,rev:a.rev}))});
    if(v.format==='JSON')download(batch.batchId+'.json',JSON.stringify(batch,null,2));
    else download(batch.batchId+'.csv',csv([['batchId','targetSystem',...Object.keys(batch.items[0])],...batch.items.map(r=>[batch.batchId,batch.targetSystem,...Object.values(r)])]),'text/csv;charset=utf-8');
    selected.clear();close();await reload();toast('已导出，等待逐条回执')
   },'确认并导出')
 }
 function receive(){
  const el=form('导入 Agent 文件','<p>支持逐条登记回执、跟进草稿或待办草稿。只在本机解析，预览确认后才写入。</p><input id="jsonFile" type="file" accept=".json">'+input('json','粘贴 JSON','','area')+
   '<details><summary>查看草稿样例</summary><pre class="wrap">'+E(JSON.stringify({schemaVersion:1,operation:'suggest_activity',accountId:'GA-000001',sourceAgent:'assistant',sourceRecordId:'note-01',occurredAt:today(),summary:'已约下周交流'},null,2))+'</pre></details>',
   v=>{
    let packet;try{packet=JSON.parse(v.json)}catch{throw Error('JSON 格式有误')}
    if(packet.schemaVersion!==1)throw Error('需要 schemaVersion 1');
    if(Array.isArray(packet.results)){
     form('核对回执 · '+packet.batchId,info(packet.targetSystem)+packet.results.map(x=>line(E(x.activityId),E([x.externalAccountId,x.status,x.externalActivityId,x.error].filter(Boolean).join(' / ')))).join(''),
      async()=>{const r=await send({op:'receipt',batchId:packet.batchId,targetSystem:packet.targetSystem,items:packet.results});selected.clear();close();await reload();toast('已处理 '+r.count+' 条，忽略重复 '+r.ignored+' 条')},'确认回执');return
    }
    if(!['suggest_task','suggest_activity'].includes(packet.operation))throw Error('仅接受新增跟进或待办草稿');
    const show=a=>form('确认追加 · '+a.name,info(a.id+' / '+packet.sourceAgent+' / '+packet.sourceRecordId)+
     '<div class="block">最近跟进　'+E(val(a,'last')||'无')+'</div><div class="proof">'+E(JSON.stringify(packet,null,2))+'</div>',
     async()=>{await send({op:'draft',accountId:a.id,rev:a.rev,draft:packet});close();await reload();toast('已追加草稿，原记录已保留')},packet.operation==='suggest_task'?'确认新增待办':'确认新增跟进');
    const hits=companies.filter(a=>a.id===packet.accountId||A(a.oldIds).includes(packet.accountId));
    if(hits.length===1)return show(hits[0]);
    if(packet.accountId)throw Error('企业编号不存在或冲突，请先核对编号');
    S.picker('关联草稿',show)
   },'预览差异');
  $('#jsonFile').onchange=async e=>{const f=e.target.files[0];if(f)S.getX(el,'json').value=await f.text()}
 }
 S.views.pending=(root,tools,f)=>{
  f.mode??='待处理';
  tools.innerHTML=input('mode','登记状态',f.mode,['待处理','全部','未判断','待补录','已导出','待核对','已登记','失败','待更新','无需登记'])+
   input('from','开始',f.from,'date')+input('to','结束',f.to,'date')+input('default','新跟进默认',read('defaultCRM','需登记'),S.required)+
   btn('receive','导入回执 / 草稿','tint')+btn('pack','交给 Agent','primary')+btn('pending','重置范围');
  S.bindTools(tools);tools.addEventListener('change',()=>selected.clear(),true);S.getX(tools,'default').onchange=e=>remember('defaultCRM',e.target.value);
  const data=companies.filter(a=>!f.id||f.id===a.id).flatMap(a=>A(a.logs).map((r,i)=>({a,r,i}))).filter(({a,r})=>
   S.match(a.name,a.id,r.text,r.target,r.external,r.uid)&&(!f.from||r.date.slice(0,10)>=f.from)&&(!f.to||r.date&&r.date.slice(0,10)<=f.to)&&
   (f.mode==='全部'||f.mode==='待处理'&&pending(r)||f.mode===status(r))).sort((x,y)=>y.r.date.localeCompare(x.r.date));
  root.innerHTML='<div class="sale-choice">'+(f.id?tag(get(f.id)?.name):'')+btn('pickReady','选择可交接项')+btn('clearReady','清空选择')+btn('classify','批量归类')+'<span id="selCount">已选 '+selected.size+'</span></div><p>没有编号的旧记录请先核对并保存。已导出仍计入待处理。外送只取明确填写的摘要和约定事项。</p>'+
   S.list(data,({a,r,i})=>line('<label class="check"><input type="checkbox" data-agent="'+a.id+':'+i+'" '+(selected.has(a.id+':'+i)?'checked':'')+'>'+E(a.name)+'</label>'+info(r.date+' · '+(r.external||'外部编号待补')),E(r.text)+info([r.summary&&'外送 · '+r.summary,r.error,r.confirmed].filter(Boolean).join(' / ')),tag(status(r),pending(r))+btn('log:'+a.id+':'+i,'编辑')+btn('reg:'+a.id+':'+i,'核对登记','tint')),'条','当前没有匹配记录。选择「全部」可检查历史记录。');
  root.onchange=e=>{
   const key=e.target.dataset.agent;if(!key)return;const [id,i]=key.split(':'),a=companies.find(x=>x.id===id),r=a.logs[i];
   if(e.target.checked)selected.set(key,{a,r,i:+i});else selected.delete(key);
   $('#selCount').textContent='已选 '+selected.size
  };
  S.actions.pickReady=()=>{selected.clear();for(let x of data)if(pending(x.r)&&x.r.summary&&x.r.external&&x.r.uid&&status(x.r)!=='待核对')selected.set(x.a.id+':'+x.i,x);render()}
 };
 Object.assign(S.actions,{reg:detail,pack,receive,clearReady:()=>{selected.clear();render()},
  classify:()=>{
   if(!selected.size)return toast('请先勾选记录');
   form('归类 '+selected.size+' 条跟进',grid(input('kind','类型','对客沟通',S.kinds),input('required','公司 CRM','需登记',S.required)),async v=>{
    const groups=new Map();
    for(let {a,r,i} of selected.values()){
     if(r.sentBatch||r.confirmed||get(a.id)?.rev!==a.rev)throw Error('包含已交接或已变化的记录，请重新核对');
     if(!groups.has(a.id))groups.set(a.id,{id:a.id,rev:a.rev,changes:{logs:a.logs.slice()}});
     groups.get(a.id).changes.logs[i]={...r,...v}
    }
    await mass([...groups.values()]);selected.clear();close();await reload();toast('已更新跟进归类')
   })
  },
  pending:a=>{close();go('pending');if(a){S.filters={id:a.id,mode:'全部'};render()}}
 })
})(Sales);
