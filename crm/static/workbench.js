'use strict';
((S)=>{
 const {form,btn,info,grid,input,uid,getX,parse}=S;
 const end=d=>['已关闭','已签约','暂缓'].includes(d.stage);
 const pending=w=>!['已完成','已取消'].includes(w.state);
 const project=(a,id)=>id&&A(a.deals).find(d=>d.uid===id);
 const projectName=(a,id)=>project(a,id)?.name||(id?'原商机待核':'企业跟进');
 const states=['等待中','部分反馈','已改期','已完成','已取消'];
 const human=r=>personal(r)&&r.kind==='对客沟通'&&S.dayValid(r.date)&&r.date.slice(0,10)<=today();
 const progressed=r=>split(r.outcome||'').some(k=>!['无进展','暂缓'].includes(k));
 const dayOf=r=>r.date.slice(0,10);
 const when=w=>w.remind||w.promised||'';
 const options=()=>({home:'priority',near:7,days:30,touches:3,stage:30,...read('workbench33',{})});
 const blocked=a=>!facts(a).active||/停联|归档/.test(a.state||'');
 function preferences(){
  const x=options();
  form('工作台偏好',grid(input('home','默认首页',x.home,[['priority','今日优先'],['active','在谈新签']]),input('near','临近签约 · 天',x.near,'number'),input('days','复查沟通范围 · 天',x.days,'number'),input('touches','多次无进展 · 次',x.touches,'number'),input('stage','阶段停留提醒 · 天',x.stage,'number'))+info('仅改变当前浏览器的显示与提醒方式，客户约定和档案保持原值。'),v=>{
   for(const k of ['near','days','touches','stage']){
    if(!/^[1-9]\d{0,2}$/.test(v[k]))throw Error('请输入 1 至 999 的整数');
    v[k]=+v[k]
   }
   remember('workbench33',v);S.filters.lane=v.home;S.offset=0;close();repaint()
  },'保存偏好',560)
 }
 // Old single labels are read-only candidates until individually confirmed.
 function waits(a){
  const out=A(a.feedbacks).map(w=>({...w}));
  const cleared=new Set();
  for(const {r,i} of A(a.logs).map((r,i)=>({r,i})).filter(x=>human(x.r)).sort(S.newest)){
   const p=r.project||'';
   if(r.bdWait==='已反馈'){cleared.add(p);continue}
   if(!r.bdWait)continue;
   out.push({uid:'legacy-'+i,legacy:i,label:r.bdWait,project:p,activity:r.uid||'',state:'等待中',ambiguous:cleared.has(p),promised:'',remind:''})
  }
  return out
 }
 function waitCard(a,w){
  const prev=w.legacy!=null?'旧记录 · 待核对':w.state;
  return '<strong>'+E(w.label)+'</strong>'+info([projectName(a,w.project),prev,w.promised&&'约定 '+w.promised,w.remind&&'提醒 '+w.remind].filter(Boolean).join(' · '))
 }
 function waitField(a,r){
  return '<div class="wb-feedback"><div class="bd-wait"><b>等客户反馈</b>'+
   ['报价反馈','试用结果','内部评审','采购安排','自定义'].map(k=>'<button type="button" data-add-wait="'+k+'">＋ '+k+'</button>').join('')+'</div>'+
   '<div class="wb-new"></div><div class="wb-existing"></div></div>'
 }
 function bindWait(el,a,r){
  if(!$('.wb-feedback',el))return;
  const all=waits(a).filter(pending);
  const scope=()=>{
   const mode=$('.project-choice input:checked',el)?.value;
   return mode==='create'?'$new':mode==='link'?getX($('.project-choice',el),'project').value:''
  };
  const refresh=()=>{
   const group=scope(),box=$('.wb-existing',el);
   const selected=new Set($$('[data-answer]:checked',box).map(t=>t.dataset.answer));
   const related=all.filter(w=>(w.project||'')===group&&(!r.uid||r.uid!==w.activity));
   const own=all.filter(w=>r.uid&&w.activity===r.uid);
   box.innerHTML=(own.length?info('本条已有等待项：'+own.map(w=>w.label).join('、')+'。请在“等客户反馈”中逐项核对。'):'')+
    (related.length?'<details open><summary>本次已解决 · 仅勾选收到明确答复的事项</summary>'+related.map(w=>'<label class="check"><input type="checkbox" data-answer="'+E(w.uid)+'" '+(selected.has(w.uid)?'checked':'')+'>'+E([w.label,w.promised||w.remind,w.legacy!=null?'旧记录待核':''].filter(Boolean).join(' · '))+'</label>').join('')+'</details>':'')
  };
  $('.project-choice',el).addEventListener('change',()=>queueMicrotask(refresh));refresh();
  for(const b of $$('[data-add-wait]',el))b.onclick=()=>{
   const k=b.dataset.addWait,box=$('.wb-new',el);
   box.insertAdjacentHTML('beforeend','<div class="wb-entry">'+
    '<label class="field">等待事项<input data-w="label" value="'+(k==='自定义'?'':k)+'" placeholder="填写具体内容"></label>'+
    '<label class="field">客户约定日<input type="date" data-w="promised"></label><label class="field">提醒我<input type="date" data-w="remind"></label>'+
    '<button type="button" class="link" data-del-wait>移除</button><div class="wb-after">'+[3,7,14].map(n=>'<button type="button" class="link" data-w-after="'+n+'">'+n+' 天后提醒</button>').join('')+'</div></div>');
   const row=box.lastElementChild;
   $('[data-del-wait]',row).onclick=()=>{row.remove();dirty=true};
   for(const link of $$('[data-w-after]',row))link.onclick=()=>{$('[data-w=remind]',row).value=day(+link.dataset.wAfter);dirty=true};
   $('input',row).focus();dirty=true
  };
 }
 function persistWait(a,w,values,ch){
  const next={...w,...values};delete next.ambiguous;
  if(!['已完成','部分反馈'].includes(next.state))next.answer='';
  if(!ch.feedbacks)ch.feedbacks=A(a.feedbacks).slice();
  if(w.legacy!=null){
   const logs=ch.logs||A(a.logs).slice(),r=logs[w.legacy];
   if(!r||r.bdWait!==w.label)throw Error('原记录有变化，请重新打开');
   const activity=r.uid||uid('ACT');
   logs[w.legacy]={...r,uid:activity,bdWait:''};ch.logs=logs;
   delete next.legacy;next.uid=uid('WAIT');next.activity=activity;ch.feedbacks.push(next)
  }else{
   const i=ch.feedbacks.findIndex(t=>t.uid===w.uid);
   if(i<0)throw Error('事项已变化，请重新打开');
   ch.feedbacks[i]=next
  }
 }
 function readWait(el,a,r,item,ch){
  if(r.uid&&String(r.project||'')!==String(item.project||'')){
   const tasks=A(a.tasks).filter(t=>t.activity===r.uid).length,ws=waits(a).filter(w=>w.activity===r.uid).length;
   if((tasks||ws)&&!confirm('本次变更将一并调整 '+tasks+' 项同源待办、'+ws+' 项反馈的商机归属。继续吗？'))throw Error('已保留编辑内容')
  }
  for(const t of $$('[data-answer]:checked',el)){
   const w=waits(a).find(w=>w.uid===t.dataset.answer);
   if(!w||!pending(w)||(w.project||'')!==(item.project||''))throw Error('请重新核对答复所属的商机');
   persistWait(a,w,{state:'已完成',reply:item.text,answer:item.uid},ch)
  }
  for(const row of $$('.wb-entry',el)){
   const w=Object.fromEntries($$('[data-w]',row).map(t=>[t.dataset.w,t.value.trim()]));
   if(!w.label||$$('input',row).some(t=>!t.validity.valid))throw Error('请检查等待事项和日期');
   if(!ch.feedbacks)ch.feedbacks=A(a.feedbacks).slice();
   if(ch.feedbacks.some(x=>x.activity===item.uid&&pending(x)&&x.label===w.label&&(x.remind||'')===w.remind&&(x.promised||'')===w.promised))throw Error('同一条跟进有重复等待事项，请区分名称或日期');
   ch.feedbacks.push({...w,uid:uid('WAIT'),state:'等待中',activity:item.uid,project:item.project||''})
  }
 }
 function handleWait(a,id){
  const w=waits(a).find(t=>t.uid===id);
  if(!w)throw Error('事项已变化，请重新选择');
  const src=A(a.logs).findIndex((r,i)=>w.legacy===i||w.activity&&r.uid===w.activity);
  const source=A(a.logs)[src];
  form(a.name+' · 核对反馈',waitCard(a,w)+(source?'<p>'+E(source.date+' · '+source.text)+'</p>':'')+
   grid(input('label','等待事项',w.label),input('state','本次处理',w.state,states),input('promised','客户约定日',w.promised,'date'),input('remind','个人复查日',w.remind,'date'),input('reply','客户回复 / 变更说明 / 取消原因',w.reply,'area'))+
   info('个人复查日优先于约定日。改期时同步调整复查日，完成或取消后从待处理清单移出。')+
   parse(w.events).slice().reverse().map(e=>info([e.day,e.state,e.label,e.promised&&'约定 '+e.promised,e.remind&&'复查 '+e.remind,e.reply].filter(Boolean).join(' · '))).join('')+
   (source?btn('log:'+a.id+':'+src,'查看来源跟进','link'):''),
   async v=>{
    if(!v.label)throw Error('请填写等待事项');
    if(v.state==='已取消'&&w.state!=='已取消'&&(!v.reply||v.reply===w.reply))throw Error('请填写本次取消原因');
    if(v.state==='已改期'&&(!v.promised||v.promised===w.promised&&w.state!=='已改期'))throw Error('请填写新的约定日');
    if(v.state==='已改期'&&v.promised!==w.promised&&v.remind===w.remind)v.remind='';
    const ch={};persistWait(a,w,v,ch);await save(a,ch);close();toast('反馈已更新 · 可撤销')
   },'保存反馈',700)
 }
 function waitHistory(a,p){
  const ws=waits(a).filter(w=>p===undefined||w.project===p);
  if(!ws.length)return '';
  return '<details class="wb-history"><summary>反馈事项 · '+ws.filter(pending).length+' 项待处理 / 共 '+ws.length+' 项</summary>'+
   ws.map(w=>S.line(waitCard(a,w),E(w.reply||'尚无答复内容'),btn('waitItem:'+a.id+':'+w.uid,'查看与处理','tint'))).join('')+'</details>'
 }
 function taskEdit(a,i=-1,project='',entry=null){
  const t=+i===-1?{uid:uid('TSK'),title:entry?(entry.verified?'跟进':'核实')+' · '+entry.title.slice(0,380):'',project,date:today()}:A(a.tasks)[i];if(!t)throw Error('当前待办已变化');
  const r=t.activity&&A(a.logs).find(x=>x.uid===t.activity);
  const el=form(a.name+(+i<0?' · 安排待办':' · 处理待办'),(entry?info('企业动态 · '+(entry.verified?'已核实':'待核实')+' · '+entry.title):'')+grid(input('title','我的待办',t.title),input('date','截止日',t.date,'date'),input('time','时间',t.time,'time'),input('project','所属商机',t.project,S.projectOpts(a)),input('status','处理状态',t.done?'已完成':'未完成',['未完成','已完成']))+
   (r?info('来源跟进')+S.logLink(a,r):'')+(+i>=0&&!t.done&&!blocked(a)?'<div class="sale-choice">'+btn('taskLog:'+a.id+':'+i,'记跟进并处理此项','tint')+info('在跟进中勾选完成，保存后一起更新。')+'</div>':''),
   async v=>{
    if(!v.title||v.time&&!v.date)throw Error('请填写内容，指定时间时请同时填写日期');
    const next={...t,title:v.title,time:v.time,date:v.date,project:v.project,done:v.status==='已完成'};
    if(r&&(v.project||'')!==(r.project||'')&&!confirm('只调整本条待办的归属，保留原跟进。继续吗？'))return;
    if(+i<0&&A(a.tasks).some(t=>!t.done&&t.title===next.title&&t.date===next.date&&(t.project||'')===(next.project||'')))throw Error('此商机或企业已有相同日期和内容的待办');
    const ch={tasks:S.replace(a,'tasks',+i,next)};
    if(entry)ch.news=S.replace(a,'news',a.news.indexOf(entry),{...entry,read:true});
    await save(a,ch);close();toast('待办已更新 · 可撤销')
   },'保存待办',620);
  window.SmartFill?.form($('.sales',el),'tasks',{defaults:+i<0?{date:t.date}:{}})
 }
 const prompts={'初步接触':'确认对方希望解决的具体问题与评估时间','阶段待核':'确认使用范围与当前评估进度','需求确认':'确认现行做法、业务痛点和评估人','方案沟通':'确认评审方式与对方尚未接受的条件','技术评估':'确认关键验证场景、验收结论和签字人','商务谈判':'确认预算审批、采购流程和签约安排'};
 const conditions=['业务需求','方案范围','技术验证','预算','决策权限','采购流程'];
 const needs={'初步接触':[0],'阶段待核':[0],'需求确认':[0,1],'方案沟通':[1,4],'技术评估':[2,4],'商务谈判':[3,4,5]};
 function missingFor(d){
  const marks=parse(d.checklist);
  return (needs[d.stage]||[]).filter(n=>!['已确认','不适用'].includes(marks[n])).map(n=>conditions[n])
 }
 function requirements(d){
  const marks=parse(d.checklist);
  return '<details class="bd-more"><summary>推进条件、延期与结单信息</summary>'+grid(
   ...conditions.map((label,i)=>input('check'+i,label,marks[i]||'待核实',['待核实','进行中','已确认','不适用'])),
   input('approval','审批或验收人',d.approval),input('unit','使用主体 / 部门',d.unit),input('reviewAt','稍后复查至',d.reviewAt,'date'),
   input('sponsor','需求发起人',d.sponsor),input('confirmedAt','需求确认日',d.confirmedAt,'date'),input('delay','本次调整预计签约日的原因',''),input('closedAs','关闭分类',d.closedAs,['','输单','采购取消','重复','其他']),input('reason','关闭原因 / 竞品',d.reason))+
   parse(d.dueLog).map(v=>info(v.day+'　'+(v.was||'待定')+' → '+(v.due||'待定')+'　'+v.reason+(v.source?' · 关联 '+v.source:''))).join('')+'</details>'
 }
 function dealInfo(a,d){
  const ws=waits(a).filter(w=>w.project===d.uid&&pending(w));
  const gaps=missingFor(d);
  const dated=A(a.logs).filter(r=>human(r)&&r.project===d.uid&&r.response==='有回应').map(dayOf).sort().at(-1);
  return '<div class="wb-summary"><strong>'+E(end(d)?d.stage+(d.closedAs?' · '+d.closedAs:''):gaps.length?'当前待核实 · '+gaps.join('、'):'当前阶段无待核条件')+'</strong>'+
   info([d.risk,!end(d)&&prompts[d.stage],d.approval&&'审批人 '+d.approval,'最近明确回应 '+(dated||'未记录'),ws.length+' 项在等反馈'].filter(Boolean).join('　'))+'</div>'+waitHistory(a,d.uid)
 }


 function clock(){const now=new Date();return [now.getHours(),now.getMinutes()].map(v=>String(v).padStart(2,'0')).join(':')}
 const late=(v,t='',now=clock())=>!!v&&(v<today()||v===today()&&!!t&&t<now);
 const cmp=(x,y)=>x.rank-y.rank||((x.date||'9999')+(x.time||'24:00')).localeCompare((y.date||'9999')+(y.time||'24:00'))||(x.a.priority||'Z').localeCompare(y.a.priority||'Z')||x.a.id.localeCompare(y.a.id);
 function tier(a,logs){
  const last=k=>logs.slice().reverse().find(r=>r[k])?.[k]||'';
  const intent=last('intent')||'未知',fit=last('fit')||'未知',buy=last('buyingDate');
  const dates=uniq(logs.map(dayOf)).slice(-2);
  const silent=dates.length===2&&dates.every(d=>logs.some(r=>dayOf(r)===d&&r.response==='无回应')&&!logs.some(r=>dayOf(r)===d&&r.response==='有回应'));
  const suggested=blocked(a)?'已暂停主动联系':silent?'调整触达方式，暂不建商机':buy>today()?'采购窗口 '+buy:intent==='明确'?(fit==='高'?'确认评估范围':'核实人数与采购条件'):intent==='暂缓'?'维护关系，约定复查日':fit==='高'?'确认需求及时间':'先了解现行做法';
  return {intent,fit,buy,suggested,silent,referral:last('referral'),why:last('fitNote'),contact:A(a.contacts).filter(c=>personal(c)&&!/离职|停联|退订|拒联/.test(c.status)).map(c=>c.name||c.title).filter(Boolean).slice(0,3).join('、')}
 }
 function classify(r){
  return '<details class="wb-fit"><summary>客户匹配与意向 · 可选</summary>'+grid(input('fit','企业匹配度',r.fit,['','高','一般','低','未知']),input('intent','购买意向',r.intent,['','明确','了解中','暂缓','未知']),input('buyingDate','采购窗口 / 复查日',r.buyingDate,'date'),input('referral','渠道进展',r.referral,['','愿意引荐','已引荐','客户已回应']),input('fitNote','匹配理由 / 需求依据',r.fitNote,'area'))+info('按最近一次已填写的对客记录显示。保留原有 A / B / C，不从联系次数猜测购买意向。')+'</details>'
 }
 function schedule(source,settings=options()){
  const now=today(),time=clock(),renew=+read('renewDays',90);
  const agenda=[],renewals=[],feedback=[],hints=[],urgent=[],weekly=[],tasks=[],ideas=[];
  for(const a of source){
   if(!A(a.logs).length&&!A(a.tasks).length&&!A(a.deals).length&&!A(a.agreements).length&&!A(a.feedbacks).length&&!A(a.signals).length)continue;
   const stop=blocked(a),logs=A(a.logs).filter(human).sort((x,y)=>x.date.localeCompare(y.date));
   const base={a,stop},resolved=waits(a),ws=resolved.filter(pending);
   const accountTasks=[],accountFeedback=[];
   const put=(type,p,date,title,reason,more={},rank=3)=>{
    const d=project(a,p),i=A(a.deals).indexOf(d);
    const x={...base,type,p,d,i,date,title,reason,rank,...more};
    if(type==='task'||type==='wait')x.rank=!date||date>now?4:late(date,x.time,time)?0:1;
    agenda.push(x);return x
   };
   for(const t of facts(a).tasks){
    const n=a.tasks.indexOf(t);
    accountTasks.push(put('task',t.project,t.date,t.title,stop?'仅处理内部承诺 · 暂停主动触达':'我方待办',{n,time:t.time,t}))
   }
   tasks.push(...accountTasks);
   for(const w of ws){
    const x=put('wait',w.project,when(w),w.label,[w.legacy!=null?'旧记录 · 待核对':w.state,w.promised?'约定 '+w.promised:'未约日期',w.remind&&'提醒 '+w.remind].filter(Boolean).join(' · '),{w});
    if(stop||w.ambiguous||end(x.d||{})){x.rank=4;x.reason+=' · 仅供核实'}
    else if(x.rank===0&&w.promised&&w.promised<now)x.reason+=' · 约定已过，待核实';
    feedback.push(x);accountFeedback.push(x)
   }
   if(stop)continue;
   const segment=tier(a,logs);
   const seen=new Set();
   for(const r of logs.slice().reverse()){
    const k=r.project||'';
    if(seen.has(k))continue;
    seen.add(k);
    if(r.bdWait||r.response==='有回应'||resolved.some(w=>(w.project||'')===k&&(pending(w)||w.activity===r.uid||w.answer===r.uid))||end(project(a,k)||{}))continue;
    if(/等(?:待)?(?:客户|对方|回复|反馈)|待(?:回复|反馈|评审|审批)|发(?:送|了|过)?(?:报价|方案).{0,8}未回/.test((r.summary||'')+' '+r.text))
     hints.push({a,r,i:a.logs.indexOf(r)})
   }
   if(logs.length&&(segment.fit!=='未知'||segment.intent!=='未知'||segment.buy||segment.silent||segment.referral)){
    ideas.push({...base,logs,segment});
    if(segment.buy&&segment.buy<=now&&segment.buy>=dayOf(logs.at(-1)))weekly.push(put('window','',segment.buy,'采购窗口已到','核对需求是否仍然有效'))
   }
   for(const d of A(a.deals)){
    const i=a.deals.indexOf(d);
    if(d.stage==='暂缓'&&d.reviewAt&&d.reviewAt<=now)weekly.push(put('review',d.uid,d.reviewAt,'暂缓项目复查','核实是否恢复沟通'));
    if(end(d)||d.reviewAt>now)continue;
    const mine=accountTasks.filter(x=>x.p===d.uid),actions=mine.filter(x=>x.date).concat(accountFeedback.filter(x=>x.p===d.uid&&x.date&&!x.w.ambiguous)).sort(cmp);
    const ds=logs.filter(r=>r.project===d.uid),gaps=missingFor(d);
    const reasons=[];
    if(d.due&&d.due<=day(+settings.near)){
     if(d.due<now)reasons.push('预计签约日已过');
     if(!actions.length)reasons.push('未安排有日期的行动');
     else if(actions[0].date>d.due)reasons.push('行动晚于预计签约日');
     if(gaps.length)reasons.push('待核实 '+gaps.join('、'));
     if(d.risk)reasons.push(d.risk)
    }
    if(reasons.length){
     const x=actions.find(t=>t.rank<=1);
     if(x){x.risk=true;x.reason+=' · 临签 '+d.due+' · '+reasons.join('，');urgent.push(x)}
     else urgent.push(put('sign',d.uid,d.due,'预计签约 '+d.due,reasons.join(' · '),{},2));
     continue
    }
    const recent=ds.filter(r=>dayOf(r)>=day(1-settings.days));
    const entered=parse(d.events).at(-1)?.day;
    const signals=[];
    if(recent.length>=settings.touches&&!recent.some(progressed))signals.push('近 '+settings.days+' 天 '+recent.length+' 次沟通未标记进展');
    if(entered&&entered<=day(-settings.stage))signals.push('当前阶段已停留 '+(-dateDiff(entered))+' 天');
    if(d.owner&&A(a.contacts).some(x=>x.name===d.owner&&/离职|停联/.test(x.status)))signals.push('关键人状态有变化');
    if(signals.length)weekly.push(put('review',d.uid,d.due,signals.join(' · '),prompts[d.stage]||'核实项目状态'))
   }
   for(const c of A(a.agreements)){
    if(!c.uid||!c.expiry||c.expiry<now||c.expiry>day(renew)||['解约','终止','到期'].includes(c.status))continue;
    const r=A(a.deals).find(d=>d.kind==='续约'&&d.base===c.uid&&!['已关闭','暂缓'].includes(d.stage));
    if(r?.stage==='已签约')continue;
    const x=put('renew',r?.uid,c.expiry,c.name+' · 距到期 '+dateDiff(c.expiry)+' 天',c.risk||(r?'查看已有续约项目':'确认续约流程和联系人'),{contract:c});
    renewals.push(x);weekly.push(x)
   }
   for(const s of A(a.signals).filter(s=>['已确认','待验证'].includes(s.status)&&(!s.until||s.until<=now)))
    weekly.push(put('signal','',s.until||s.date,s.name||'增购线索',s.status+' · '+s.reason,{signal:s}))
  }
  agenda.sort(cmp);
  const due=agenda.filter(x=>x.rank<=1);
  const priority=agenda.filter(x=>x.rank<4);
  const spotlight=uniq([...[0,1,2].map(n=>priority.find(x=>x.rank===n)),...priority]).slice(0,3);
  const byAccount=new Map();
  for(const x of due){if(!byAccount.has(x.a))byAccount.set(x.a,{a:x.a,items:[]});byAccount.get(x.a).items.push(x)}
  const dueGroups=Array.from(byAccount.values());
  const actions=agenda.filter(x=>x.type==='task'||x.type==='wait'&&!x.stop&&!x.w.ambiguous&&!end(x.d||{}));
  const upcoming=actions.filter(x=>x.date>now&&x.date<=day(7));
  const byCompany=new Map();
  for(const v of actions){if(!byCompany.has(v.a))byCompany.set(v.a,[]);byCompany.get(v.a).push(v)}
  return {upcoming,byCompany,hints,allPriority:priority,priority,spotlight,due,dueGroups,tasks:tasks.sort(cmp),feedback:feedback.sort(cmp),urgent:urgent.sort(cmp),weekly:weekly.sort(cmp),renewals:renewals.sort(cmp),ideas}
 }
 let cache;
 function companyActions(a){return (cache?.plan||libraryAgenda()).byCompany.get(a)||[]}
 function libraryAgenda(){
  const key=[epoch,ver,today(),clock(),read('renewDays',90),JSON.stringify(options())].join('/');
  if(cache?.key!==key||cache.source!==companies)cache={key,source:companies,plan:schedule(companies)};
  return cache.plan
 }
 function row(x){
  const {a,d,p,n,i,type,w,rank,date,time,title,reason,stop}=x;
  const stamp=[date,time||rank===1&&!time&&'今日内'].filter(Boolean).join(' ');
  const status=rank===0?(type==='wait'?'待核':'逾期'):rank===1?'今日':rank===2?'临签':type==='renew'?'续约':type==='wait'?'待核':type==='task'?'计划':'复查';
  const css=type==='wait'&&rank===0?'risk':['over','now','risk','later','later'][rank];
  const detail=d?btn('deal:'+a.id+':'+i,'编辑商机','link'):'';
  let actions='';
  if(type==='task')actions=btn('taskDone:'+a.id+':'+n,'完成待办','tint');
  else if(w)actions=btn('waitItem:'+a.id+':'+w.uid,'核对反馈','tint');
  else if(type==='renew')actions=d?btn('overview:'+a.id+':'+i,'续约详情','tint'):btn('renewFrom:'+a.id+':'+a.agreements.indexOf(x.contract),'管理续约','tint');
  else if(type==='signal')actions=btn('signal:'+a.id+':'+a.signals.indexOf(x.signal),'核实线索','tint');
  else actions=detail;
  if(!stop)actions+=btn(type==='task'?'taskLog:'+a.id+':'+n:'log:'+a.id+':-1:'+(p||''),'记跟进','link');
  const lead=type==='task'||w?btn(S.itemAction(x),title,'link entity-name',w?'核对客户反馈':'查看来源、改期或完成待办'):type==='renew'?btn('contract:'+a.id+':'+a.agreements.indexOf(x.contract),title,'link entity-name'):type==='signal'?btn('signal:'+a.id+':'+a.signals.indexOf(x.signal),title,'link entity-name'):'<strong>'+E(title)+'</strong>';
  return '<article class="wb-row"><div><span class="wb-badge '+css+'">'+status+'</span>'+S.accountLink(a)+(d?'<small>'+S.projectButton(a,d,'related-project')+'</small>':info(type==='renew'&&!p?'签约合同':projectName(a,p)))+'</div><div>'+lead+info(reason)+'</div><div class="wb-date">'+E(stamp||'日期未定')+info(type==='task'?'我方截止':type==='wait'?(w.remind?'个人复查':'客户约定'):type==='renew'?'合同到期':type==='sign'?'预计签约':'')+'</div><div class="wb-act">'+actions+'</div></article>'
 }
 const label={late:'已逾期',today:'今天',undated:'日期待定',upcoming:'未来 7 天',allPriority:'全部优先事项',priority:'今日优先',due:'到期与逾期',feedback:'等客户反馈',urgent:'临签待核',renewals:'续约待核',weekly:'本周关注',tasks:'全部待办',ideas:'客户分层'};
 function board(root,tools,m,lanes,f,legacy){
  const home=options().home,key=f.lane||(current==='today'?'due':home),x=m.plan;
  const nav=(k,t,n)=>'<button data-sale="lane::'+k+'" aria-pressed="'+(key===k||key==='allPriority'&&k==='priority')+'">'+E(t)+(n==null?'':' <b>'+N(n)+'</b>')+'</button>';
  if(current==='today'){
   const all=x.tasks.concat(x.feedback.filter(v=>!v.stop&&!v.w.ambiguous&&!end(v.d||{}))).sort(cmp);
   x.late=x.due.filter(t=>t.rank===0);x.today=x.due.filter(t=>t.rank===1);
   x.undated=all.filter(t=>!t.date);
   const lanes=['due','late','today','upcoming','undated','tasks','feedback'];
   const group=key==='due'&&f.group==='yes';
   const items=group?x.dueGroups:x[key]||x.due;
   const byAccount=g=>'<details open><summary>'+E(g.a.name)+' · '+g.items.length+' 项</summary>'+g.items.map(row).join('')+'</details>';
   root.innerHTML='<div class="bd-lanes wb-tabs">'+lanes.map(k=>nav(k,k==='tasks'?'我方待办':label[k],x[k].length)).join('')+nav('active','在谈新签 ↗')+'</div>'+
    '<div class="wb-heading"><h3>'+label[key]+'</h3>'+info(key==='feedback'?'含无日期和暂停联系的待核事项。':key==='tasks'?'我方所有未完成待办，含未设日期的事项。':'按待办截止时间、反馈复查日或客户约定日排序。')+
    (key==='due'?btn('groupDue',group?'逐项列出':'按企业分组','link'):'')+'</div>'+
    S.list(items,group?byAccount:row,group?'家':'项',q?'当前筛选没有结果，可重置本页。':'此范围内暂无事项，可调整日期范围或安排待办。');
   return
  }
  const tabs='<div class="bd-lanes wb-tabs">'+nav('priority','今日优先')+nav('active','在谈新签',m.active.length)+nav('weekly','本周关注',x.weekly.length)+nav('tasks','全部待办',x.tasks.length)+nav('ideas','客户分层',x.ideas.length)+
   Object.keys(lanes).filter(k=>!['active','wait','due'].includes(k)).map(k=>nav(k,lanes[k][0],m[k].length)).join('')+'</div>';
  const metric=(k,unit)=>'<button class="wb-metric" data-sale="lane::'+k+'" aria-pressed="'+(key===k)+'">'+label[k]+'<b>'+N(x[k].length)+' <small>'+unit+'</small></b></button>';
  const head=tabs+'<div class="wb-strip">'+metric('due','项')+metric('feedback','项')+metric('urgent','个商机')+metric('renewals','份合同')+'</div>';
  if(!Object.hasOwn(label,key)){root.innerHTML=head+legacy(key);return}
  let data=x[key],renderRow=row,unit='项';
  const group=key==='due'&&f.group==='yes';
  if(group){
   data=x.dueGroups;unit='家';
   renderRow=g=>'<details open><summary>'+E(g.a.name)+' · '+g.items.length+' 项</summary>'+g.items.map(row).join('')+'</details>'
  }
  if(key==='ideas'){
   unit='家';renderRow=({a,logs,segment:s})=>S.line(S.accountLink(a)+info('手动优先级 '+(a.priority||'未填')),E('匹配 '+s.fit+' · 意向 '+s.intent+'　'+s.suggested)+info([s.why||logs.at(-1).text,s.referral,s.contact?'可核对联系人 '+s.contact:'联系人待补'].filter(Boolean).join(' · ')),btn('log:'+a.id,'记跟进','tint')+btn('timeline:'+a.id,'查记录','link'))
  }
  let extra=key==='due'?info('共 '+x.dueGroups.length+' 家 / '+x.due.length+' 项 · 包含已签客户')+btn('groupDue',group?'逐项列出':'按企业分组','link'):'';
  if(key==='priority'){
   extra=info('逾期、今日、临签各优先展示一件，空位依次补齐。')+btn('lane::due','全部到期事项','link');
   data=x.spotlight;unit='项优先事项'
  }
  if(key==='feedback')extra=info('按事项核对。没有约定日也可保留，旧记录只作待核提示。')+btn('waitArchive','已完成与已取消','link');
  if(key==='feedback'&&x.hints.length)extra+=btn('scanHints','待核线索 '+x.hints.length,'tint');
  S.actions.scanHints=()=>form('待核线索 · 尚未计为等待事项',info('按每个项目最近一条沟通中的关键词提示，请核对原文后再添加事项。')+x.hints.map(({a,r,i})=>S.line(S.accountLink(a)+info(projectName(a,r.project)),E(r.text)+info(r.date),btn('log:'+a.id+':'+i,'查看原记录','tint'))).join(''),null,'',900);
  if(key==='ideas')extra=info('在跟进中选填匹配度和购买意向后进入此处。未标记的客户仍在“全部抬头”。');
  const heading='<div class="wb-heading"><h3>'+label[key]+'</h3>'+extra+'</div>';
  root.innerHTML=head+heading+S.list(data,renderRow,unit,q?'当前搜索无匹配 · 清空搜索查看更多':'暂无'+label[key]+'事项')+
   (key==='priority'&&x.priority.length>3?'<div class="wb-more">'+btn('allPriority','查看全部优先事项 · 共 '+x.priority.length+' 项','tint')+'</div>':'')+
   (key==='priority'&&x.upcoming.length?'<div class="wb-heading"><h3>未来 7 天</h3>'+info('已安排 '+x.upcoming.length+' 项')+(x.upcoming.length>3?btn('lane::upcoming','查看全部','link'):'')+'</div>'+x.upcoming.slice(0,3).map(row).join(''):'')+
   '<details class="bd-more"><summary>今年的再次沟通情况</summary>'+S.cohortPanel(m.annual,today().slice(0,4)+'-01-01',today())+'</details>'
 }
 Object.assign(S.actions,{preferences,waitItem:handleWait,taskEdit,
  newsTask:(a,i)=>taskEdit(a,-1,'',a.news[i]),
  taskNew:(a,p)=>taskEdit(a,-1,p),
  taskLog:(a,n)=>S.quickLog(a,-1,a.tasks[n].project||'',-1,'log',+n),
  newTask:()=>S.picker('安排待办',a=>taskEdit(a)),
  accountAgenda:a=>{
   const todo=companyActions(a).filter(x=>x.type==='task');
   const done=A(a.tasks).filter(t=>t.done&&personal(t));
   form(a.name+' · 待办与反馈','<div class="sale-choice">'+btn('taskNew:'+a.id,'＋ 安排待办','primary')+btn('log:'+a.id,'记跟进','tint')+'</div>'+
    (todo.map(row).join('')||info('暂无未完成待办'))+waitHistory(a)+
    (done.length?'<details><summary>已完成待办 · '+done.length+'</summary>'+done.map(t=>btn('taskEdit:'+a.id+':'+a.tasks.indexOf(t),[t.date,t.title].filter(Boolean).join(' · '),'link entry-task')).join('')+'</details>':''),null,'',1020)
  },
  companyTasks:a=>form(a.name+' · 本组事项',taskRows(a,quick).map(row).join('')||info('本组已处理完毕。')+btn('accountAgenda:'+a.id,'查看该企业全部事项','tint'),null,'',1020),
  taskDone:async(a,n)=>{
   const t=A(a.tasks)[n];if(!t||t.done)return;
   await save(a,{tasks:S.replace(a,'tasks',+n,{...t,done:true})});
   if(!$('#overlay').hidden){const b=get(a.id);if($('#content').reopen)$('#content').reopen();else if(taskRows(b,quick).length)S.actions.companyTasks(b);else close()}toast('已完成 · 可从底部撤销')
  },
  groupDue:()=>{S.filters.group=S.filters.group==='yes'?'no':'yes';S.offset=0;repaint()},
  allPriority:()=>{S.filters.lane='allPriority';S.offset=0;repaint()},
  waitArchive:()=>form('已完成与已取消的反馈',companies.flatMap(a=>A(a.feedbacks).filter(w=>!pending(w)&&S.match(a.name,w.label,w.reply)).map(w=>S.line(S.accountLink(a),waitCard(a,w),btn('waitItem:'+a.id+':'+w.uid,'查看记录')))).join('')||'暂无已处理的反馈',null,'',850)
 });
 Object.assign(S,{schedule,companyActions,libraryAgenda,waits,bindWait,readWait,waitField,waitHistory,requirements,dealInfo,tier,classify,board,options,late,missingFor,blocked,progressed})
})(Sales);
