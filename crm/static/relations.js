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
 // Link a communication to its actual participants. A company entry without
 // participants stays separate, even when the account has only one contact.
 function activityIndex({persons,lookup}){
  const local=new Map(),companyOnly=new Map(),now=today();
  for(const p of persons){
   if(!local.has(p.a))local.set(p.a,[]);
   local.get(p.a).push(p);
   p.history=[]
  }
  for(const a of companies){
   const people=local.get(a)||[];
   for(const [i,r] of A(a.logs).entries()){
    if(!personal(r))continue;
    const ids=split(r.people||''),names=split(r.participants||'');
    const linked=new Set();
    for(const id of ids){
     const p=lookup.get(id);
     if(p)linked.add(p)
    }
    // Legacy entries can have a typed participant but no contact ID. Only
    // use exact, unique names in that account, never mentions in free text.
    if(!ids.length)for(const name of names){
     const candidates=people.filter(p=>p.c.name&&[p.c.name,S.contactName(p.c)].some(v=>norm(v)===norm(name)));
     if(candidates.length===1)linked.add(candidates[0])
    }
    const communication=!['内部工作','资料维护','批量触达'].includes(r.kind)&&(!r.date||S.dayValid(r.date)&&r.date.slice(0,10)<=now);
    const entry={a,r,i,communication};
    for(const p of linked)p.history.push(entry);
    if(!ids.length&&!names.length&&communication&&people.length){
     const old=companyOnly.get(a);
     if(!old||S.newest(entry,old)<0)companyOnly.set(a,entry)
    }
   }
  }
  return companyOnly
 }
 function activity(p,companyOnly){
  const entries=p.history.sort(S.newest).filter(x=>x.communication);
  const latest=entries[0],fallback=latest?null:companyOnly.get(p.a);
  // An earlier conversation can still own the nearest open task or reminder.
  const pending=[];
  for(const {a,r,i} of entries){
   for(const x of S.companyActions(a)){
    if(x.w?.legacy!=null?x.w.legacy===i:r.uid&&(x.w||x.t).activity===r.uid)pending.push(x)
   }
  }
  pending.sort((x,y)=>((x.date||'9999')+(x.time||'24:00')).localeCompare((y.date||'9999')+(y.time||'24:00')));
  const next=pending[0];
  // A completed task overrides any older copy of its title on the log.
  const legacy=!next&&latest?.r.next&&!S.tasksFor(latest).length?latest.r:null;
  return {latest,fallback,next,legacy}
 }
 const useful=value=>value&&!/^(手动录入|会议逐字稿|钉钉听记|待核实|待补充|未知|未填写|无|[-—])$/.test(value.trim())?value:'';
 function channel(p){
  const {c,a}=p;
  if(useful(c.referrer))return ['渠道',c.referrer];
  const ref=useful(a.custom?.['渠道/介绍人']);
  if(ref)return ['企业渠道',ref];
  if(useful(c.source))return ['来源',c.source];
  const sources=A(a.sources).filter(useful);
  return sources.length?['企业来源',sources.join('、')]:null
 }
 function contextLines(p,details=false){
  const {c,a}=p,{latest,fallback,next,legacy}=p.activity;
  const entry=latest||fallback;
  const parts=[];
  const row=(key,body,style='')=>'<div class="contact-fact '+style+'"><span>'+E(key)+'</span>'+body+'</div>';
  if(entry){
   const {a:owner,r,i}=entry;
   const prefix=[r.date?.slice(0,10),r.channel,owner!==a&&owner.name].filter(Boolean).join(' · ');
   const content=[prefix,r.text||r.summary].filter(Boolean).join('　');
   parts.push(row(latest?'最近沟通':'企业跟进',btn('log:'+owner.id+':'+i,content,'link contact-open',
    latest?'查看或编辑这次沟通':'这条企业跟进未指定参与人，点击打开原记录'),latest?'contact-last':'contact-company'))
  }
  if(next||legacy){
   const key=next?S.itemAction(next):'log:'+latest.a.id+':'+latest.i;
   const date=next?next.date:legacy.due,time=next?.time;
   const title=next?next.title:legacy.next;
   const text=[[date,time].filter(Boolean).join(' '),title].filter(Boolean).join('　');
   parts.push(row(next?.w?'等反馈':'下一步',btn(key,text,'link contact-open',next?'查看或处理这项跟进':'查看原跟进'),
    'contact-next'+(S.late(date,time)?' contact-late':'')))
  }
  const source=channel(p);
  const fields=[source,['原始角色',c.sourceRole],details&&['原始时间',c.sourceTime],['关注',c.focus],['个人',c.interests]];
  if(details&&source?.[1]!==c.source)fields.push(['资料来源',c.source]);
  if(details||!c.focus&&!c.interests&&personal(c)&&![a.name,a.legal].includes(c.notes))fields.push(['备注',c.notes]);
  const extra=fields.filter(f=>f&&useful(f[1])).map(([k,v])=>'<span><b>'+k+'</b>'+E(v)+'</span>');
  if(extra.length)parts.push('<div class="contact-facts">'+extra.join('')+'</div>');
  if(!parts.length&&!details)parts.push(btn('contactEdit:'+p.key,'补充渠道、关注点或爱好','link contact-add'));
  return '<div class="contact-context'+(details?' contact-expanded':'')+'">'+parts.join('')+'</div>'
 }
 function contactPatch(p,updates,edits){
  let ch=edits.get(p.a.id);
  if(!ch){ch={id:p.a.id,rev:p.a.rev,changes:{contacts:p.a.contacts.map(c=>({...c}))}};edits.set(p.a.id,ch)}
  const c=ch.changes.contacts[p.i];Object.assign(c,updates);if(!c.pid)c.pid=S.contactId(p.a.contacts[p.i]);return c
 }
 async function flush(edits,p,refresh=false){
  await mass([...edits.values()]);await reload();
  if(!refresh&&desk.depth())close();else person(get(p.a.id),p.i);
  toast('已更新联系人')
 }
 const pathText=p=>p.routes.map(x=>'我 → '+x.from.c.name+' → '+p.c.name+' · '+x.intro+(x.from.c.pid===x.r.pid&&x.r.scope?' / '+x.r.scope:'')).join('\n');
 function person(a,i){
  const graph=index(),p=graph.persons.find(x=>x.a===a&&x.i===+i);if(!p)return toast('联系人已变化，请重新打开');
  const {c,key}=p;
  const companyOnly=activityIndex(graph);
  p.activity=activity(p,companyOnly);
  const page=form(label(p),'<div class="person-info">'+E([c.title,c.mobile,c.phone,c.email].filter(Boolean).join('　')||'联系方式待补')+'</div>'+contextLines(p,true)+
   '<div class="sale-choice">'+btn('contactLog:'+key,'＋ 记跟进','primary')+btn('contactEdit:'+key,'编辑联系人','tint')+btn('direct:'+key,c.direct==='是'?'取消直接联系标记':'我已直接认识','tint')+btn('job:'+key,'补充任职')+btn('movePerson:'+key,'变更任职')+btn('tie:'+key,'添加关系')+'</div>'+
   '<h3>任职经历</h3>'+line(S.accountLink(a),E(c.title||'职务待补'),tag(c.status||'企业联系人'))+
   p.jobs.map(({r,i,company})=>line(company?S.accountLink(company):E(r.employer),E([r.title,r.start,r.end,r.source,r.verified].filter(Boolean).join(' / '))+info(r.status),btn('job:'+key+':'+i,r.current))).join('')+
   '<h3>认识的人与引荐意愿</h3>'+p.edges.map(({r,i,p:other,reverse,a:owner})=>line(S.personButton(other.a,other.i)+info(other.a.name),E([r.relation,r.confirmed,r.notes,r.verified].filter(Boolean).join(' · '))+info((reverse?'对方引荐我方联系人':'向对方引荐')+' / '+r.intro+' '+r.scope),btn('tie:'+owner.id+':'+owner.contacts.findIndex(t=>t.pid===r.pid)+':'+i,'编辑'))).join('')+
   '<h3>二度引荐路径</h3><div class="wrap">'+E(pathText(p)||'暂无已确认路径')+'</div>'+
   '<h3>参与的沟通和商机</h3>'+(p.history.map(({a:x,r})=>line(S.accountLink(x)+info(r.date),S.logLink(x,r)+info(r.participants),S.projectLink(x,r))).join('')||info('暂无关联记录，记跟进时可勾选本次参与人。')),null,'',980);
  desk.describe(page,'联系人',S.context(a),()=>{
   const b=get(a.id),pid=S.contactId(c);
   const n=A(b?.contacts).findIndex(t=>t.pid===pid);
   if(isLive(a.id)&&n>=0)return person(b,n);
   const moved=index().lookup.get(pid);
   if(moved)return person(moved.a,moved.i);
   const same=A(b?.contacts).filter(t=>!t.pid&&JSON.stringify(t)===JSON.stringify(c));
   if(!isLive(a.id)||same.length!==1)throw Error('联系人信息有变动，请重新选择');
   person(b,b.contacts.indexOf(same[0]))
  })
 }
 function contactEdit(a,i=-1){
  i=+i;const c=A(a.contacts)[i]||{status:'待核实',source:'手动录入'};
  const field=k=>input(k,model.contacts[1][k],c[k],['focus','interests','notes'].includes(k)?'area':'text');
  const fields=grid(...['name','title','status','mobile','phone','email'].map(field))+
   '<div class="grid two contact-profile">'+['referrer','source','sourceRole','sourceTime','focus','interests','notes'].filter(k=>model.contacts[1][k]).map(field).join('')+'</div>';
  const el=form(a.name+(i<0?' · 新增联系人':' · 编辑联系人'),fields,async v=>{
   if(![v.name,v.title,v.phone,v.mobile,v.email].some(Boolean))throw Error('请至少填写姓名、职务或一种联系方式');
   const person={...c,...v,pid:S.contactId(c)};
   await save(a,{contacts:replace(a,'contacts',i,person)});close();toast('联系人已保存')
  },'保存联系人',740);
  window.SmartFill?.form($('.sales',el),'contacts',{defaults:i<0?{source:c.source}:{},existing:()=>A(a.contacts).filter((_,j)=>i!==j)});
  valuePicker.attach(S.getX(el,'status'),['待核实','已核实','已建联','已回复','停联','已离职','疑似退信','归属待核','退订']);
  S.getX(el,'referrer').placeholder='谁介绍的，或在哪里认识的';
  S.getX(el,'focus').placeholder='对方最在意的问题、需求或顾虑';
  S.getX(el,'interests').placeholder='兴趣爱好、沟通偏好等';
  S.getX(el,'notes').rows=2
 }
 function accountNetwork(a){
  const data=index().persons.filter(p=>p.a===a||p.jobs.some(j=>j.company===a));
  form(a.name+' · 企业人脉','<div class="sale-choice">'+btn('personNew:'+a.id,'＋ 新增联系人','primary')+btn('editPerson:'+a.id,'管理企业联系人','tint')+'</div>'+
   (data.map(p=>line(S.personButton(p.a,p.i)+info([p.c.title,p.a===a?(p.c.status!=='待核实'&&p.c.status):p.a.name].filter(Boolean).join(' · ')),
    E(pathText(p)||p.jobs.map(j=>[j.r.current,j.company?.name||j.r.employer].join(' · ')).join(' / ')||'尚未记录引荐关系'),
    btn('contactLog:'+p.key,'记跟进','tint')+btn('tie:'+p.key,'添加关系'))).join('')||info('暂无关联联系人。可新增联系人，或在会议原文中核对发言人。')),null,'',880)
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
    const changes={contacts:[...A(target.contacts),{pid:person.pid,name:c.name,title:v.title,status:/停联|退订/.test(c.status)?'停联':'待核实',direct:c.direct,source:v.source,referrer:c.referrer,focus:c.focus,interests:c.interests}]};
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
  n=+n;const p={a,i:+i},r=A(a.jobs)[n]||{},old=companies.find(x=>x.id===r.company),display=a=>a.name+' · '+displayId(a.id);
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
  const graph=index(),{persons,jobs}=graph,companyOnly=activityIndex(graph);
  const statuses=uniq(['全部','待核实','已核实','已建联',...persons.map(p=>p.c.status),f.contactStatus]);
  tools.innerHTML=input('origin','范围',f.origin,['个人联系人','全部资料','初始导入'])+input('mode','人脉类型',f.mode,['全部','直接认识','二度联系人','可引荐','曾任职','可能共事'])+
   input('contactStatus','联系状态',f.contactStatus,statuses)+btn('scopeNet','按企业查看','tint')+btn('network','全部企业')+btn('addPerson','＋ 联系人','primary');
  S.bindTools(tools);
  const scope=f.id&&get(f.id);
  if(f.mode==='可能共事')overlap();
  function matchesMode(p){
   const former=p.jobs.filter(j=>j.r.current==='曾任职'&&(!scope||j.company===scope));
   const target=!scope||p.a===scope;
   if(f.mode==='直接认识')return target&&p.c.direct==='是'&&available(p);
   if(f.mode==='二度联系人')return target&&p.routes.length;
   if(f.mode==='可引荐')return target&&p.routes.some(x=>['愿意引荐','可代转'].includes(x.intro));
   if(f.mode==='曾任职')return former.length;
   if(f.mode==='可能共事')return former.some(j=>j.overlaps?.length);
   return target||p.jobs.some(j=>j.company===scope)
  }
  const choices=persons.filter(p=>{
   if(f.origin!=='全部资料'&&(f.origin==='初始导入'?personal(p.c):!personal(p.c)))return false;
   if((f.contactStatus&&f.contactStatus!=='全部'&&p.c.status!==f.contactStatus)||!matchesMode(p))return false;
   if(!q)return true;
   const {c,a}=p;
   p.activity=activity(p,companyOnly);
   const {latest,fallback,next,legacy}=p.activity;
   return match(label(p),a.id,displayId(a.id),a.brand,...A(a.aliases),c.email,c.title,c.pid,c.phone,c.mobile,c.source,c.referrer,
    c.focus,c.interests,c.notes,c.sourceRole,c.sourceTime,channel(p)?.[1],(latest||fallback)?.r.text,next?.title,legacy?.next,...p.jobs.map(j=>j.r.employer),...p.edges.map(x=>x.p.c.name))
  });
  function overlap(){
   const known=jobs.filter(j=>j.company&&j.r.start);
   for(let j of known){
    const end=j.r.end||(j.r.current==='曾任职'?'':today());if(!end)continue;
    j.overlaps=known.filter(k=>k.company===j.company&&k.p!==j.p&&k.r.start.slice(0,7)<=(end.length===4?end+'-12':end.slice(0,7))&&(k.r.end||(k.r.current==='曾任职'?'':today())).slice(0,4)>=j.r.start.slice(0,4)&&(!k.r.end||k.r.end.length===4||k.r.end>=j.r.start.slice(0,7))).map(k=>k.p.c.name)
   }
  }
  choices.sort((a,b)=>Number(!!b.routes.length)-Number(!!a.routes.length));
  const jobMode=['曾任职','可能共事'].includes(f.mode);
  const help=jobMode?'任职年份重叠只表示可能共事。':['二度联系人','可引荐'].includes(f.mode)?'只显示双方已确认相识的路径，停联、离职及暂停对象不作推荐。':'';
  root.classList.add('contact-list');
  root.innerHTML=(scope?'<div class="sale-choice">'+S.accountLink(scope)+btn('business:'+scope.id,'项目与合同')+btn('editPerson:'+scope.id,'当前企业联系人')+'</div>':'')+
   (help?'<p>'+help+'</p>':'')+
   S.list(choices,p=>{
    const {c,a}=p;
    p.activity ||= activity(p,companyOnly);
    const jobs=jobMode||scope&&p.a!==scope?p.jobs.map(j=>[j.r.current!=='待核实'&&j.r.current,j.company?.name||j.r.employer,j.overlaps?.length&&'与 '+j.overlaps.join('、')+' 任职年份重叠'].filter(Boolean).join(' · ')).join(' / '):'';
    const caution=/停联|离职|退订|禁发|拒联|退信/.test(c.status)?tag(c.status,true):'';
    return line(S.personButton(a,p.i)+caution+(c.title&&c.name?info(c.title):'')+'<small>'+S.accountLink(a)+'</small>',
     contextLines(p)+(p.routes.length?info(pathText(p)):'')+(jobs?info(jobs):'')+(c.direct==='是'?info('直接认识'):''),
     btn('contactLog:'+p.key,'＋ 记跟进','tint')+btn('contactEdit:'+p.key,'编辑联系人')+btn('tie:'+p.key,'添加关系','link'))
   },'人')
 };
 Object.assign(S.actions,{job,tie,movePerson,person,accountNetwork,contactEdit,personNew:a=>contactEdit(a),editPerson:a=>openContacts(a),addPerson:()=>S.filters.id&&isLive(S.filters.id)?S.openDestination('personNew',get(S.filters.id),[]):S.picker('新增联系人',a=>contactEdit(a)),
  network:a=>{close();go('network');if(a){S.filters.id=a.id;S.filters.origin='全部资料';render()}},
  scopeNet:()=>S.picker('企业人脉',S.actions.network),
  direct:async(a,i)=>{const p={a,i:+i},edits=new Map();contactPatch(p,{direct:a.contacts[i].direct==='是'?'否':'是'},edits);await flush(edits,p,true)}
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
  const output=[],seen=new Set();let speaker='未识别';
  text.split(/\r?\n/).forEach((raw,i)=>{
   const v=raw.trim();if(!v)return;
   const m=S.speech(v);if(m)speaker=m.label;
   const person=speaker,quote=m?m.quote:v;
   if(!quote)return;
   const matched=rules.filter(([re])=>re.test(quote));
   for(const [,issue,role,interest,question] of matched){
    const stance=/反对|不同意|不接受/.test(quote)?'提出异议':/担心|风险|先|如果|但|要求|能否/.test(quote)?'提出条件':/同意|支持|愿意/.test(quote)?'表达支持':'待核实';
    const key=JSON.stringify([person,issue,stance]);if(seen.has(key))continue;seen.add(key);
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
    input('ppvc','PPVC 角色',x.ppvc),input('role','可能角色',x.role),input('stance','立场',x.stance),input('authority','实际权限',x.authority),
    input('source','依据类型',x.source,['分析假设','本人明说','客户本人表达','他人转述','我方判断','已核实','未知']),input('state','进展',x.state,['待确认','已确认','已解决','存在分歧']),
    input('support','推动行为',x.support,['','表达认可','愿意引荐','已引荐','提供内部资料','组织关键会议','待核实']),input('interest','业务诉求与顾虑',x.interest,'area'),input('question','需要核实的问题',x.question,'area'))+
   '<button type="button" class="link locate-line">定位原文</button><button type="button" class="flat removeAssessment">移除此判断</button></details>'
 }
 // One activity, one set of inputs and a single save. Moving between panes never
 // dispatches a modal action, so it can't replace a draft or lose a selected TXT.
 function meetingPanes(r){
  return '<section data-log-pane="review" hidden><div class="review-layout"><div>'+
   grid(input('category','会议类型',r.category,['','初访','需求调研','方案演示','技术评估','商务谈判','其他']),
    input('ownVerified','本人发言核对',r.ownVerified,['','已核对本人原话','待核对','非本人']),input('question','我的提问',r.question,'area'),input('reply','客户原话与反馈',r.reply,'area'),
    input('strength','做得好的地方',r.strength,'area'),input('improve','遗漏与下次改进',r.improve,'area'))+
   '</div><div class="review-source"><div class="between"><strong>会议原文</strong>'+
   '<div class="line"><button type="button" id="quoteReply" class="tint" title="在右侧选中客户原话，追加到反馈中" disabled>选中原文填入反馈</button>'+
   '<button type="button" class="link" data-show="raw">'+(r.meeting?'展开原文':'补充原文')+'</button></div></div>'+
   '<textarea id="reviewRaw" aria-label="会议原文对照" readonly placeholder="还没有原文。可以先写复盘，也可以上传 TXT 或粘贴原文。"></textarea></div></div></section>'+
   '<section data-log-pane="raw" class="meeting-asset" hidden><div id="rawStatus" role="status"></div>'+
   '<div id="rawFields" hidden>'+S.meetingFields+'</div>'+
   (r.meeting?'<details class="unlink"><summary>原文管理</summary><button id="detach" class="danger">解除原文关联</button></details>':'')+'</section>'+
   '<section data-log-pane="chain" class="meeting-asset" hidden>'+
   '<div class="between"><h3>本场决策链</h3><button class="link" data-show="raw">核对原文与发言人</button></div>'+
   '<div id="chainStatus" role="status"></div><div id="chainTools" hidden>'+
   '<div class="sale-choice"><button id="analyze" class="tint">提取决策链线索</button><button id="addAssessment" class="flat">＋ 人工判断</button></div>'+
   '<small>按原文关键词提取线索，跳过已标记的我方发言。发言涉及某个议题，不代表发言人有决策权。</small>'+
   '<h3 id="findings"></h3><div id="chainPreview"></div><div id="assessments"></div></div>'+
   '<div id="projectComparison"></div></section>'
 }
 function bindMeeting(el,a,r,i,ps,book,showStart){
  const box=$('#transcript',el),preview=$('#reviewRaw',el),raw=$('#rawFields',el),tools=$('#chainTools',el);
  const choice=$('.project-choice',el),compareBox=$('#projectComparison',el);
  const quote=$('#quoteReply',el),reply=S.getX(el,'reply'),scrollPositions=new Map();
  const selectedText=()=>preview.value.slice(preview.selectionStart,preview.selectionEnd).trim();
  preview.onselect=preview.onselectionchange=()=>{quote.disabled=!selectedText()};
  quote.onclick=()=>{
   const text=selectedText();if(!text)return;
   reply.value+=(reply.value.trim()?'\n':'')+text;
   reply.dispatchEvent(new Event('input',{bubbles:true}));
   reply.focus();reply.scrollTop=reply.scrollHeight;
   preview.setSelectionRange(preview.selectionEnd,preview.selectionEnd);quote.disabled=true
  };
  let old,attachment,loading,ready,analyzed='',changed=false,failed='',projectKey;
  const take=()=>{changed=true;dirty=true};
  const mark=e=>{if(e.target.closest('#rawFields,#assessments'))take()};
  // Speaker controls rebuild their own rows when a role is selected.
  el.addEventListener('input',mark,true);
  el.addEventListener('change',mark,true);
  el.addEventListener('click',e=>{
   if(e.target.closest('[data-take-self],[data-apply-person]')&&e.target.closest('#rawFields'))take()
  },true);
  function status(){
   const msg=failed||(!attachment?'正在读取会议原文…':old.missing&&!box.value.trim()?'原文文件缺失，请重新上传 TXT 或粘贴原文。':'');
   const retry=failed?'<button class="link" data-retry>重新读取</button>':'';
   $('#rawStatus',el).innerHTML=E(msg)+retry;
   raw.hidden=!attachment;
   tools.hidden=!attachment||!box.value.trim()&&!$('.assessment',el);
   $('#chainStatus',el).innerHTML=tools.hidden?(msg?E(msg)+retry:'本场还没有原文。')+
    (attachment?'<button class="link" data-show="raw">补充原文后提取线索</button>':''):'';
   if(!$('[data-log-pane="review"]',el).hidden&&preview.value!==box.value){
    preview.value=box.value;quote.disabled=true
   }
   $('[data-log-pane="review"] [data-show="raw"]',el).textContent=box.value.trim()||!attachment?'展开原文':'补充原文';
   if(!tools.hidden&&!tools.closest('[data-log-pane]').hidden)count();
   if(msg)preview.placeholder=msg;
   else preview.placeholder='还没有原文。可以先写复盘，也可以上传 TXT 或粘贴原文。'
  }
  function candidates(){
   const speakers=new Map(attachment.speakers().map(x=>[x.label,x]));
   return analyze(box.value).filter(x=>!['self','team'].includes(speakers.get(x.person)?.role))
    .map(x=>{
     const who=speakers.get(x.person);
     return {...x,person:who?S.speakerName(who):x.person,...(who?.role==='customer'?{}:{source:'分析假设',stance:'待核实',role:'身份待核',support:'待核实'})}
    })
  }
  // Previewing a match never creates an assessment or marks the form dirty.
  function count(){
   const n=$$('.assessment',el).length;
   const title=$('#findings',el),dest=$('#chainPreview',el);
   dest.replaceChildren();
   if(n){title.textContent='议题与角色 · '+n+' 条';return}
   if(tools.hidden||tools.closest('[data-log-pane]').hidden)return;
   let rows;
   try{rows=candidates()}catch(e){title.textContent=e.message;return}
   if(!rows.length){title.textContent='未找到明确线索，可根据原文手动添加判断。';return}
   const lines=box.value.split('\n'),used=new Set(),sample=[];
   for(const issue of ['决策权限','预算与成本','采购流程','技术评估','业务需求','承诺与时间']){
    const x=rows.find(r=>r.issue===issue&&!used.has(r.at));
    if(x){used.add(x.at);sample.push(x)}
    if(sample.length===3)break
   }
   title.textContent='原文线索预览 · '+sample.length+' 条，尚未写入判断';
   dest.innerHTML=sample.map(x=>'<div class="chain-excerpt"><div><strong>'+E(x.issue)+'</strong>'+info(x.person)+'</div>'+
    '<span>'+E(lines[x.at-1])+'</span><button type="button" class="link locate-line" data-at="'+x.at+'">原文 L'+x.at+'</button></div>').join('')
  }
  function display(rows){
   const parts=analyzed.split('\n');
   $('#assessments',el).innerHTML=rows.map(x=>assessment(x,parts)).join('');
   count()
  }
  async function load(){
   if(attachment||loading)return;
   loading=true;failed='';status();
   try{
    let roster;
    if(r.meeting)[old,roster]=await Promise.all([request('read',{id:r.meeting}),S.rosterFor(a)]);
    else old={};
    if(!el.isConnected||!el.contains(box))return;
    if(get(a.id)?.rev!==a.rev)throw Error('记录已更新，请重新打开');
    attachment=S.attach(el,a,ps,book,old,roster);
    analyzed=box.value;
    display(A(old.analysis));
   }catch(e){failed='读取失败 · '+e.message}
   finally{loading=false;if(el.isConnected&&el.contains(box))status()}
  }
  // Cross-meeting evidence is scoped to the saved opportunity, never to every
  // meeting of an account or to an empty project ID.
  function comparison(){
   const mode=$('input:checked',choice).value,id=mode==='link'?S.getX(choice,'project').value:'';
   const key=mode+':'+id;if(projectKey===key)return;
   projectKey=key;
   const d=id&&A(a.deals).find(x=>x.uid===id);
   if(!d||id!==r.project){
    const hint=mode==='create'||d?'保存关联后，可对比同一商机的多场会议。':
     id?'原商机待核对。重新关联后可对比多场会议。':'本场未关联商机，仍可记录决策链。关联后可对比同一商机的多场会议。';
    compareBox.innerHTML='<div class="meeting-scope">'+E(hint)+'<button class="link" data-show="project">'+(mode==='none'?'关联商机':'查看关联')+'</button></div>';
    return
   }
   compareBox.innerHTML='<details><summary>商机决策链 · 跨会议对比　'+E(d.name)+'</summary><div class="comparison">读取中…</div></details>';
   const details=$('details',compareBox),result=$('.comparison',details);
   details.ontoggle=async()=>{
    if(!details.open||result.dataset.loaded)return;
    result.dataset.loaded='1';
    try{result.innerHTML=await compareBody(a,d,true)}
    catch(e){result.textContent='读取失败 · '+e.message+'。收起后重试。';delete result.dataset.loaded}
   }
  }
  function show(tab){
   const project=tab==='project';if(project)tab='log';
   const currentTab=$('[data-log-tab][aria-pressed="true"]',el)?.dataset.logTab;
   if(currentTab)scrollPositions.set(currentTab,el.scrollTop);
   for(const pane of $$('[data-log-pane]',el))pane.hidden=pane.dataset.logPane!==tab;
   for(const button of $$('[data-log-tab]',el))button.setAttribute('aria-pressed',String(button.dataset.logTab===tab));
   const title=$('#activityContext',el);
   title.hidden=tab==='log';
   title.textContent=[S.getX(el,'date').value,S.getX(el,'text').value].filter(Boolean).join('　');
   if(tab!=='log'){
    if(!attachment&&!failed&&!loading)ready=load();
    status();
    if(tab==='chain')comparison()
   }
   el.scrollTop=scrollPositions.get(tab)||0;
   if(project){
    const selection=$('input:checked',choice);
    selection.focus({preventScroll:true});choice.scrollIntoView({block:'center'})
   }
  }
  el.addEventListener('click',e=>{
   const b=e.target.closest('[data-log-tab],[data-show],[data-retry]');
   if(b){if(b.hasAttribute('data-retry'))load();else show(b.dataset.logTab||b.dataset.show)}
   if(e.target.closest('.removeAssessment')){e.target.closest('.assessment').remove();count();take()}
   const locate=e.target.closest('.locate-line');
   if(locate){
    if(!locate.dataset.at&&analyzed!==box.value)return toast('原文已变化，请重新提取线索并核对行号');
    const n=Number(locate.dataset.at||S.getX(locate.closest('.assessment'),'at').value);
    const lines=box.value.split('\n');
    if(!Number.isInteger(n)||n<1||n>lines.length)return toast('原文行号超出范围');
    const start=n>1?lines.slice(0,n-1).join('\n').length+1:0;
    show('raw');box.scrollIntoView({block:'center'});box.focus();box.setSelectionRange(start,start+lines[n-1].length)
   }
  });
  el.addEventListener('input',e=>{
   const entry=e.target.closest('.assessment');if(!entry)return;
   const x=data(entry);
   $('summary',entry).textContent='L'+x.at+' · '+x.person+' / '+x.issue+' · '+x.stance;
   if(e.target.dataset.x==='at')$('.proof',entry).textContent=analyzed.split('\n')[+x.at-1]||'请核对行号'
  });
  $('#analyze',el).onclick=()=>{
   if($('.assessment',el)&&!confirm('重新提取会替换本场当前的判断，继续吗？'))return;
   let rows;
   try{rows=candidates()}catch(e){fail(e);return}
   analyzed=box.value;
   display(rows);take();
   if(!rows.length)toast('本场未匹配到线索，可手动补充判断')
  };
  $('#addAssessment',el).onclick=()=>{
   if($('.assessment',el)&&analyzed!==box.value)return toast('原文已修改，请先重新提取线索并核对行号');
   analyzed=box.value;
   $('#assessments',el).insertAdjacentHTML('afterbegin',assessment({at:1,person:'待核实',issue:'业务需求',stance:'待确认'},analyzed));
   $('.assessment',el).open=true;count();take()
  };
  if(r.meeting)$('#detach',el).onclick=async()=>{
   if(dirty)return toast('请先保存本次修改，再解除原文关联');
   if(!confirm('解除本次原文关联？原始 TXT 文件不受影响。'))return;
   const remove=confirm('同时永久清除本次受管副本和分析？删除后撤销也无法恢复原文。取消仅解除关联。');
   await save(a,{logs:S.replace(a,'logs',i,{...r,meeting:''})});close();if(remove)await request('remove',{id:r.meeting});toast('已解除关联')
  };
  function prepare(){
   const pending=$('.inline-contact',el);
   if(pending){
    show(pending.closest('[data-log-pane]').dataset.logPane);
    book.ready();throw Error('请先确认或取消正在编辑的联系人')
   }
   // Viewing a transcript or editing only the review must not create a new
   // attachment, change speaker labels, or overwrite an external note edit.
   if(!attachment||!changed&&box.value===(old.text||''))return {};
   const text=box.value;
   try{attachment.speakers()}catch(e){show('raw');throw e}
   if(!text.trim()){
    if(!r.meeting&&!$('.assessment',el))return {};
    show('raw');throw Error('请保留会议原文，或单独解除原文关联')
   }
   const rows=$$('.assessment',el).map(data),lineCount=text.split('\n').length;
   if(rows.length&&text!==analyzed){show('chain');throw Error('原文已变化，请重新提取并核对行号')}
   if(rows.some(x=>!Number.isInteger(+x.at)||+x.at<1||+x.at>lineCount)){
    show('chain');throw Error('原文行号超出范围')
   }
   return {attachment,analysis:rows,priorRev:old.rev}
  }
  if(!r.meeting)ready=load();
  show(showStart);
  return {prepare,show,ready,refresh:p=>attachment?.refresh(p)}
 }
 async function compareBody(a,d,inline=false){
  if(!d?.uid)throw Error('请先选择有效商机');
  const logs=A(a.logs).filter(r=>personal(r)&&r.meeting&&r.project===d.uid).sort((x,y)=>x.date.localeCompare(y.date));
  const groups=new Map(),notes=[];let missing=0;
  for(let r of logs){
   const m=await request('read',{id:r.meeting});if(m.missing)missing++;
   const state=m.missing?'原文缺失':A(m.analysis).length?m.analysis.length+' 条判断':'待补充判断';
   notes.push('<div class="compared-note">'+info(r.date)+S.logLink(a,r)+info(state)+'</div>');
   const raw=(m.text||'').split('\n');for(let x of A(m.analysis)){
    const k=x.issue+' · '+x.person;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push({...x,date:r.date,r,quote:raw[x.at-1]})
   }
  }
  return info('已关联 '+logs.length+' 场会议 · 缺失原文 '+missing+' 份。以下仅显示已保存的记录。')+
   '<div class="comparison">'+notes.join('')+'</div>'+
   ([...groups].map(([k,items])=>'<h3>'+E(k)+'　'+tag(items.at(-1).state,items.at(-1).state!=='已解决')+'</h3>'+items.map((x,n)=>line(E(x.date)+info([x.source,'L'+x.at,x.support,x.authority].filter(Boolean).join(' · ')),E((n&&items[n-1].stance!==x.stance?items[n-1].stance+' → ':'')+x.stance+' · '+(x.ppvc||x.role)+' · '+x.interest)+info(x.quote)+info(x.question),inline?'':btn('meeting:'+a.id+':'+a.logs.indexOf(x.r),'核对原文'))).join('')).join('')||'<p>该商机下还没有保存过决策链判断。</p>')
 }
 async function compare(a,i){
  const d=a.deals[i],origin=form(d.name+' · 商机决策链 · 跨会议对比',info('正在读取关联会议…'),null,'',1000);
  try{$('.sales',origin).innerHTML=await compareBody(a,d)}
  catch(e){$('.sales',origin).textContent='读取失败 · '+e.message}
 }
 const openAt=tab=>async(a,i)=>S.quickLog(a,+i,'',-1,tab);
 Object.assign(S.actions,{meeting:openAt('raw'),review:openAt('review'),chain:openAt('chain'),linkProject:openAt('project'),compare,
  newMeeting:()=>S.picker('记会议',a=>S.quickLog(a,-1,'',-1,'newMeeting'))});
 Object.assign(S,{analyze,meetingPanes,bindMeeting})
})(Sales);
