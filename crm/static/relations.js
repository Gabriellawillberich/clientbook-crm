'use strict';
((S)=>{
 const {btn,line,tag,info,input,grid,data,form,uid,replace,match}=S;
 const label=p=>(p.c.name||p.c.title||'未署名')+' · '+p.a.name;
 const available=p=>!!p&&facts(p.a).active&&!/暂停|停联|归档/.test(p.a.state)&&!/停联|离职|退订|禁发/.test(p.c.status);
 function index(){
  const persons=[],lookup=new Map(),companiesByID=new Map(),jobs=[],paths=[];
  for(let a of companies){
   for(let key of [a.id,...A(a.oldIds)])companiesByID.set(key,a);
   for(let [i,c] of A(a.contacts).entries()){
    const p={a,i,c,key:a.id+':'+i,jobs:[],edges:[],routes:[]};persons.push(p);
    if(c.pid)lookup.set(c.pid,lookup.has(c.pid)?null:p)
   }
  }
  for(let a of companies){
   A(a.jobs).forEach((r,i)=>{
    const p=lookup.get(r.pid);if(!p)return;
    const job={r,i,a,p,company:companiesByID.get(r.company)};jobs.push(job);p.jobs.push(job)
   });
   A(a.ties).forEach((r,i)=>{
    const x=lookup.get(r.pid),y=lookup.get(r.other);if(!x||!y)return;
    x.edges.push({r,i,a,p:y});y.edges.push({r,i,a,p:x,reverse:true});
    if(r.confirmed!=='已确认'||!available(x)||!available(y))return;
    for(const [from,to] of [[x,y],[y,x]]){
     if(from.c.direct!=='是'||to.c.direct==='是')continue;
     const route={from,to,r,intro:from===x?r.intro:'未询问'};
     if(route.intro==='不便引荐')continue;
     to.routes.push(route);paths.push(route)
    }
   })
  }
  return {persons,lookup,jobs,paths}
 }
 function contactPatch(p,updates,edits){
  let ch=edits.get(p.a.id);
  if(!ch){ch={id:p.a.id,rev:p.a.rev,changes:{contacts:p.a.contacts.map(c=>({...c}))}};edits.set(p.a.id,ch)}
  const c=ch.changes.contacts[p.i];Object.assign(c,updates);if(!c.pid)c.pid=uid('PER');return c
 }
 async function flush(edits,p){
  await mass([...edits.values()]);close();await reload();person(get(p.a.id),p.i)
 }
 const pathText=p=>p.routes.map(x=>'我 → '+x.from.c.name+' → '+p.c.name+' · '+x.intro+(x.from.c.pid===x.r.pid&&x.r.scope?' / '+x.r.scope:'')).join('\n');
 function person(a,i){
  const {persons}=index(),p=persons.find(x=>x.a===a&&x.i===+i);if(!p)return toast('联系人已变化，请重新打开');
  const {c,key}=p;
  form(label(p),info([c.pid,c.title,c.source,c.status].filter(Boolean).join(' / '))+
   '<div class="sale-choice">'+btn('direct:'+key,c.direct==='是'?'取消直接联系标记':'我已直接认识','tint')+btn('job:'+key,'＋ 曾任职 / 兼职','primary')+btn('movePerson:'+key,'变更任职')+btn('tie:'+key,'＋ 认识谁','primary')+btn('editPerson:'+a.id,'联系方式')+'</div>'+
   '<h3>任职经历</h3>'+line(E(a.name),E(c.title||'职务待补'),tag(c.status||'企业联系人'))+
   p.jobs.map(({r,i,company})=>line(E(company?.name||r.employer),E([r.title,r.start,r.end,r.source,r.verified].filter(Boolean).join(' / '))+info(r.status),btn('job:'+key+':'+i,r.current))).join('')+
   '<h3>认识的人与引荐意愿</h3>'+p.edges.map(({r,i,p:other,reverse,a:owner})=>line(E(label(other)),E([r.relation,r.confirmed,r.notes,r.verified].filter(Boolean).join(' · '))+info((reverse?'对方引荐我方联系人':'向对方引荐')+' / '+r.intro+' '+r.scope),btn('tie:'+owner.id+':'+owner.contacts.findIndex(t=>t.pid===r.pid)+':'+i,'编辑'))).join('')+
   '<h3>二度引荐路径</h3><div class="wrap">'+E(pathText(p)||'暂无已确认路径')+'</div>'+
   '<h3>参与项目与当时身份</h3>'+companies.flatMap(x=>A(x.logs).filter(r=>c.pid&&split(r.people||'').includes(c.pid)).map(r=>line(E(x.name),E(r.date+' · '+(A(x.deals).find(d=>d.uid===r.project)?.name||'未关联项目')+' · '+r.participants)))).join(''),null,'',980)
 }
 function choose(el,collection,display,key,initial,field='lookup'){
  let chosen=initial,box=$('.picklist',el),search=S.getX(el,field);
  const draw=()=>{
   const text=norm(search.value);
   box.innerHTML=collection.filter(x=>norm(display(x)).includes(text)).slice(0,12).map(x=>'<button type="button" class="navline" data-opt="'+E(key(x))+'">'+E(display(x))+'</button>').join('')
  };
  search.oninput=()=>{chosen=null;draw()};search.onfocus=draw;
  box.onclick=e=>{const k=e.target.closest('[data-opt]')?.dataset.opt;if(!k)return;chosen=collection.find(x=>key(x)===k);search.value=display(chosen);box.innerHTML='';dirty=true};
  return ()=>chosen
 }
 function movePerson(a,i){
  const c=a.contacts[i],old={a,i:+i};
  const el=form('变更任职 · '+c.name,'<p>保留原公司历史身份和旧联系方式。新公司不沿用旧工作邮箱或电话。已存在同名人员时请先核对。</p>'+
   input('lookup','新单位 · 点击候选关联')+'<div class="picklist"></div>'+
   grid(input('title','新职务'),input('start','新入职年月'),input('end','原公司离职年月',today().slice(0,7)),input('source','来源','本人确认')),async v=>{
    const target=selected();if(!target)throw Error('请选择新单位');
    if(A(target.contacts).some(t=>c.pid&&c.pid===t.pid||t.name&&t.name===c.name))throw Error('新单位存在同名人员或相同编号，请先核实');
    const edits=new Map(),person=contactPatch(old,{status:/停联|退订/.test(c.status)?'已离职 · 停联':'已离职',direct:'否'},edits);
    const prior=edits.get(a.id).changes;
    prior.contacts[i]={...person,pid:uid('PER')};
    const changes={contacts:[...A(target.contacts),{pid:person.pid,name:c.name,title:v.title,status:/停联|退订/.test(c.status)?'停联':'待核实',direct:c.direct,source:v.source}]};
    for(const k of ['jobs','ties']){
     prior[k]=A(a[k]).filter(x=>x.pid!==person.pid);
     changes[k]=[...A(target[k]),...A(a[k]).filter(x=>x.pid===person.pid)]
    }
    const current=changes.jobs.find(j=>j.pid===person.pid&&j.company===a.id&&j.current==='现任');
    const previous={pid:person.pid,company:a.id,employer:a.name,title:c.title,end:v.end,current:'曾任职',source:v.source,verified:today(),status:'已确认'};
    if(current)changes.jobs[changes.jobs.indexOf(current)]={...current,...previous};else changes.jobs.push(previous);
    changes.jobs.push({pid:person.pid,company:target.id,employer:target.name,title:v.title,start:v.start,current:'现任',source:v.source,verified:today(),status:'已确认'});
    edits.set(target.id,{id:target.id,rev:target.rev,changes});await flush(edits,{a:target,i:changes.contacts.length-1})
   });
  const selected=choose(el,companies.filter(x=>x.id!==a.id),x=>x.name+' · '+x.id,x=>x.id)
 }
 function job(a,i,n=-1){
  n=+n;const p={a,i:+i},r=A(a.jobs)[n]||{},old=companies.find(x=>x.id===r.company),display=a=>a.name+' · '+a.id;
  const el=form('任职经历 · '+a.contacts[i].name,input('lookup','企业名称或编号 · 点击候选关联，未建档时可只留名称',old?display(old):r.employer)+'<div class="picklist"></div>'+
   grid(input('title','职务',r.title),input('current','任职关系',r.current,['曾任职','现任','兼职','待核实']),input('status','核实情况',r.status,['待核实','已确认']),input('start','入职年月',r.start),input('end','离职年月',r.end),input('source','来源或领英链接',r.source||'领英'),input('verified','获知日期',r.verified||today(),'date')),async v=>{
    const target=selected();
    if(!v.lookup)throw Error('请填写任职企业');
    if([v.start,v.end].some(t=>t&&!/^\d{4}(-(?:0[1-9]|1[0-2]))?$/.test(t))||v.start&&v.end&&v.start.slice(0,4)>v.end.slice(0,4))throw Error('任职年月请填 YYYY 或 YYYY-MM');
    let edits=new Map(),c=contactPatch(p,{},edits);
    edits.get(a.id).changes.jobs=replace(a,'jobs',n,{...r,...v,pid:c.pid,company:target?.id||'',employer:target?.name||v.lookup});
    await flush(edits,p)
   });
  const selected=choose(el,companies,display,x=>x.id,old)
 }
 function tie(a,i,n=-1){
  n=+n;const {persons,lookup}=index(),p={a,i:+i},r=A(a.ties)[n]||{},old=lookup.get(r.other);
  const title=p=>label(p)+' · '+p.c.title+' · '+p.key;
  const el=form('认识谁 · '+a.contacts[i].name,input('lookup','姓名、企业或职位 · 从候选中选人',old?title(old):'')+'<div class="picklist"></div>'+
   grid(input('relation','关系',r.relation||'认识'),input('confirmed','认识关系',r.confirmed,['待核实','已确认']),input('intro','能否向对方引荐',r.intro,['未询问','愿意引荐','可代转','不便引荐']),input('scope','引荐范围',r.scope),input('verified','核实日期',r.verified||today(),'date'),input('notes','关系说明',r.notes,'area')),async v=>{
    const other=selected();if(!other)throw Error('请从候选中选择具体联系人');
    const edits=new Map(),x=contactPatch(p,{},edits),y=contactPatch(other,{},edits);
    if(x.pid===y.pid)throw Error('不能关联本人');
    if(A(a.ties).some((t,j)=>j!==n&&t.pid===x.pid&&t.other===y.pid))throw Error('已有关系，请编辑原记录');
    edits.get(a.id).changes.ties=replace(a,'ties',n,{...r,...v,pid:x.pid,other:y.pid});
    await flush(edits,p)
   });
  const selected=choose(el,persons.filter(x=>x.a!==a||x.i!==+i),title,x=>x.key,old)
 }
 S.views.network=(root,tools,f)=>{
  const {persons,jobs}=index();
  tools.innerHTML=input('mode','人脉类型',f.mode,['全部','直接认识','二度联系人','可引荐','曾任职','可能共事'])+btn('scopeNet','按企业查看','tint')+btn('network','全部企业')+btn('addPerson','＋ 联系人','primary');
  S.bindTools(tools);
  const scope=f.id&&get(f.id);
  if(f.mode==='可能共事')overlap();
  const choices=persons.filter(p=>{
   const former=p.jobs.filter(j=>j.r.current==='曾任职'&&(!scope||j.company===scope));
   const target=!scope||p.a===scope;
   if(!match(label(p),p.c.title,p.c.pid,p.c.phone,p.c.mobile,...p.jobs.map(j=>j.r.employer),...p.edges.map(x=>x.p.c.name)))return false;
   if(f.mode==='直接认识')return target&&p.c.direct==='是'&&available(p);
   if(f.mode==='二度联系人')return target&&p.routes.length;
   if(f.mode==='可引荐')return target&&p.routes.some(x=>['愿意引荐','可代转'].includes(x.intro));
   if(f.mode==='曾任职')return former.length;
   if(f.mode==='可能共事')return former.some(j=>j.overlaps?.length);
   return target||p.jobs.some(j=>j.company===scope)
  });
  function overlap(){
   const known=jobs.filter(j=>j.company&&j.r.start);
   for(let j of known){
    const end=j.r.end||(j.r.current==='曾任职'?'':today());if(!end)continue;
    j.overlaps=known.filter(k=>k.company===j.company&&k.p!==j.p&&k.r.start.slice(0,7)<=(end.length===4?end+'-12':end.slice(0,7))&&(k.r.end||(k.r.current==='曾任职'?'':today())).slice(0,4)>=j.r.start.slice(0,4)&&(!k.r.end||k.r.end.length===4||k.r.end>=j.r.start.slice(0,7))).map(k=>k.p.c.name)
   }
  }
  choices.sort((a,b)=>Number(!!b.routes.length)-Number(!!a.routes.length));
  root.innerHTML=(scope?'<div class="sale-choice">'+tag(scope.name)+btn('business:'+scope.id,'项目与合同')+btn('editPerson:'+scope.id,'当前企业联系人')+'</div>':'')+
   '<p>任职经历只提供线索。二度路径要求已直接认识引荐人，且双方确认相识。停联、离职及暂停对象不作推荐。</p>'+
   S.list(choices,p=>line('<strong>'+E(p.c.name||'未署名')+'</strong>'+info(p.c.title+' · '+p.a.name),
    (p.c.direct==='是'?tag('直接认识'):'')+E(pathText(p))+
    info(p.jobs.map(j=>j.r.current+' · '+(j.company?.name||j.r.employer)+(j.overlaps?.length?' 与 '+j.overlaps.join('、')+' 任职年份重叠，待核实':'')).join(' / ')||p.c.status),
    btn('person:'+p.key,'联系人详情','tint')+btn('job:'+p.key,'＋ 任职')+btn('tie:'+p.key,'认识谁')),'人')
 };
 Object.assign(S.actions,{job,tie,movePerson,person,editPerson:a=>openContacts(a),addPerson:()=>S.picker('新增联系人',a=>{openCard(a.id,'联系人');$('[data-add="contacts"]').click()}),
  network:a=>{close();go('network');if(a){S.filters.id=a.id;render()}},
  scopeNet:()=>S.picker('企业人脉',S.actions.network),
  direct:async(a,i)=>{const p={a,i:+i},edits=new Map();contactPatch(p,{direct:a.contacts[i].direct==='是'?'否':'是'},edits);await flush(edits,p)}
 });
 S.peopleIndex=index
})(Sales);

((S)=>{
 const {btn,input,grid,data,form,info,line,tag}=S;
 const rules=[
  [/预算|费用|成本|付款|价格|报价|折扣/,'预算与成本','预算参与人','明确费用归属及投入产出','谁确认额度、资金来源和最终审批？'],
  [/接口|安全|权限|技术|数据|维护|集成/,'技术评估','技术评估人','控制接口、数据或维护风险','验收条件是什么，谁负责维护，谁签字？'],
  [/采购|招标|合同|比价|框架/,'采购流程','采购参与人','明确采购条件与流程','是否需要比价，合同由哪个主体签？'],
  [/批准|审批|决策|拍板|领导|汇报/,'决策权限','决策相关人','明确决策或汇报路径','谁有最终决定权，是否已直接确认？'],
  [/希望|需要|效率|人效|工时|人工|加班|换班|痛点|使用/,'业务需求','业务使用人','减少工作成本或满足实际业务需求','目前耗时多少，谁能提供样本？'],
  [/安排|会议|下周|时间|提供|发送|承诺/,'承诺与时间','项目协调人','协调材料或时间','具体由谁在何时完成？']
 ];
 function analyze(text){
  const output=[];
  text.split(/\r?\n/).forEach((raw,i)=>{
   const v=raw.trim();if(!v||output.length>=100)return;
   const m=v.match(/^(?:\[?\d{1,2}:\d\d(?::\d\d)?\]?\s*)?([^：:\n]{1,24})[：:]\s*(.+)$/);
   const quote=m?m[2]:v,person=m?m[1]:'未识别';
   const matched=rules.filter(([re])=>re.test(quote));
   if(!matched.length&&(!m||output.length>=30))return;
   for(const [,issue,role,interest,question] of matched.length?matched:[[null,'待归类','待核实','','发言对应的诉求是什么？']]){
    if(output.length>=100)break;
    const indirect=/听说|转述|他说|她说|领导说|财务说|表示|据说/.test(quote);
    output.push({at:i+1,person,issue,role,interest,question,authority:'未知',source:indirect?'他人转述':'分析假设',stance:/反对|不同意|不接受/.test(quote)?'提出异议':/担心|风险|先|如果|但|要求|能否/.test(quote)?'提出条件':/同意|支持|愿意/.test(quote)?'表达支持':'待核实',state:'待确认'})
   }
  });
  return output
 }
 const request=(op,obj)=>api('/api/meeting',{op,...obj});
 function assessment(x,text){
  const quote=(Array.isArray(text)?text:text.split(/\r?\n/))[+x.at-1]||'';
  return '<details class="assessment"><summary>'+E('L'+x.at+' · '+x.person+' / '+x.issue+' · '+x.stance)+'</summary><div class="proof">'+E(quote)+'</div>'+
   grid(input('at','原文行号',x.at,'number'),input('person','说话人',x.person),input('issue','议题',x.issue),
    input('role','可能角色',x.role),input('stance','立场',x.stance),input('authority','实际权限',x.authority),
    input('source','依据类型',x.source,['分析假设','本人明说','他人转述','已核实','未知']),input('state','进展',x.state,['待确认','已确认','已解决','存在分歧']),
    input('interest','业务诉求与顾虑',x.interest,'area'),input('question','需要核实的问题',x.question,'area'))+
   '<button class="flat removeAssessment">移除此判断</button></details>'
 }
 async function meeting(a,i){
  const r=a.logs[i],old=r.meeting?await request('read',{id:r.meeting}):{};
  if(get(a.id)?.rev!==a.rev)throw Error('记录已更新，请重新打开');
  const el=form(a.name+' · 本地会议 TXT',info([r.date,r.text].join(' · '))+
   (old.missing?'<div class="note">原文缺失，请重新选择附件。</div>':'')+
   '<div class="sale-choice"><input id="meetingFile" type="file" accept=".txt,text/plain"><select id="encoding"><option>UTF-8</option><option>GB18030</option></select><button id="analyze" class="tint">本机分析</button></div>'+
   '<p>仅选择获准处理的内容。按关键词提取前 100 条候选，角色、立场和权限请逐项核实。原文和判断只保存在本机私有目录。</p>'+
   '<textarea class="wrap" id="transcript" rows="7" style="width:100%" placeholder="粘贴转写稿，建议每行写 说话人：原话">'+E(old.text||'')+'</textarea>'+
   '<div class="between"><h3 id="findings">议题与角色</h3><button id="addAssessment">＋ 人工判断</button></div><div id="assessments"></div>'+
   grid(input('project','关联商机',r.project,S.projectOpts(a)),input('action','确认新增待办（可选）'),input('day','待办日','','date'))+
   (r.meeting?'<button id="detach" class="danger">解除关联 / 删除副本</button>':''),async v=>{
    const text=$('#transcript',el).value;
    if(!text.trim())throw Error('请先选择 TXT 或粘贴原文');
    if(text!==analyzed)throw Error('原文已变化，请先重新分析以校对行号');
    const rows=$$('.assessment',el).map(data);const lineCount=text.split('\n').length;
    if(rows.some(x=>!Number.isInteger(+x.at)||+x.at<1||+x.at>lineCount))throw Error('原文行号超出范围');
    if(old.text===text&&JSON.stringify(old.analysis)===JSON.stringify(rows)&&!v.action&&v.project===(r.project||'')){close();return}
    if(!r.meeting){
     for(let rec of a.logs.filter(l=>l.meeting)){
      if((await request('read',{id:rec.meeting})).text===text&&!confirm('本企业已有相同转写，仍需为本次沟通另存副本？'))return
     }
    }
    const saved=await request('store',{text,analysis:rows}),item={...r,project:v.project,meeting:saved.id,uid:r.uid||S.uid('ACT')};
    const ch={logs:S.replace(a,'logs',+i,item)};
    if(v.action)ch.tasks=[...A(a.tasks),{title:v.action,date:v.day,done:false,activity:item.uid,project:v.project}];
    try{await patch(a,ch)}catch(e){await request('remove',{id:saved.id});throw e}
    await reload();close();toast('会议已关联，未增加沟通次数')
   },'保存会议与确认项',960);
  let analyzed=old.text||'',raw=null;
  const display=(rows)=>{
   $('#findings',el).textContent='议题与角色 · '+rows.length+' 条';
   const parts=analyzed.split('\n');$('#assessments',el).innerHTML=rows.map(x=>assessment(x,parts)).join('')||'<p>可添加人工判断，或按行补齐说话人后再分析。</p>'
  };
  display(old.analysis||[]);
  function decode(){
   if(!raw)return;
   try{$('#transcript',el).value=new TextDecoder($('#encoding',el).value,{fatal:true}).decode(raw);dirty=true}
   catch{$('#transcript',el).value='';toast('解码失败，请切换编码')}
  }
  $('#meetingFile',el).onchange=async e=>{
   const file=e.target.files[0];if(!file)return;
   if(!file.name.toLowerCase().endsWith('.txt')||file.size>8*1024*1024)return toast('请选择 8 MB 以内的 TXT');
   raw=await file.arrayBuffer();decode()
  };
  $('#encoding',el).onchange=decode;
  $('#analyze',el).onclick=()=>{
   if($('.assessment',el)&&!confirm('重新分析会替换当前判断，继续吗？'))return;
   analyzed=$('#transcript',el).value;display(analyze(analyzed));dirty=true
  };
  $('#addAssessment',el).onclick=()=>{if($('.assessment',el)&&analyzed!==$('#transcript',el).value)return toast('请先重新分析已修改的原文');analyzed=$('#transcript',el).value;$('#assessments',el).insertAdjacentHTML('afterbegin',assessment({at:1,person:'待核实',issue:'业务需求',stance:'待确认'},analyzed));$('.assessment',el).open=true;dirty=true};
  el.onclick=e=>{if(e.target.classList.contains('removeAssessment')){e.target.closest('.assessment').remove();dirty=true}};
  if(r.meeting)$('#detach',el).onclick=async()=>{
   if(!confirm('解除本次关联？原始 TXT 文件不受影响。'))return;
   const remove=confirm('同时永久清除本次受管副本和分析？删除后撤销也无法恢复原文。取消仅解除关联。');
   await save(a,{logs:S.replace(a,'logs',+i,{...r,meeting:''})});close();if(remove)await request('remove',{id:r.meeting});toast('已解除关联')
  }
 }
 async function compare(a,i){
  const d=a.deals[i],logs=A(a.logs).filter(r=>r.meeting&&r.project===d.uid).sort((x,y)=>x.date.localeCompare(y.date));
  const groups=new Map();let missing=0;
  for(let r of logs){
   const m=await request('read',{id:r.meeting});if(m.missing)missing++;
   for(let x of A(m.analysis)){
    const k=x.issue+' · '+x.person;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push({...x,date:r.date,r,quote:m.text.split('\n')[x.at-1]})
   }
  }
  form(d.name+' · 跨会议对比',info(logs.length+' 场会议 / 缺少原文 '+missing+' 场。未再提及的条件仍保留，须明确确认已解决。')+
   ([...groups].map(([k,items])=>'<h3>'+E(k)+'　'+tag(items.at(-1).state,items.at(-1).state!=='已解决')+'</h3>'+items.map((x,n)=>line(E(x.date)+info(x.source+' · L'+x.at),E((n&&items[n-1].stance!==x.stance?items[n-1].stance+' → ':'')+x.stance+' · '+x.role+' · '+x.interest)+info(x.quote)+info(x.question),btn('meeting:'+a.id+':'+a.logs.indexOf(x.r),'核对原文'))).join('')).join('')||'<div class="empty">请在该商机的跟进里添加会议并保存判断。</div>'),null,'',1000)
 }
 Object.assign(S.actions,{meeting,compare});S.analyze=analyze
})(Sales);
