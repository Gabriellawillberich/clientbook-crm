'use strict';
((S)=>{
 const {btn,info,tag,input}=S;
 const endState=new Set(['暂缓','已关闭','已签约']);
 const openDeal=d=>d.kind==='新签'&&!endState.has(d.stage);
 const openDeals=a=>A(a.deals).filter(openDeal);
 const dayOf=r=>r.date.slice(0,10);
 const gap=(b,a)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
 const dated=r=>personal(r)&&r.kind==='对客沟通'&&S.dayValid(r.date);
 const byDate=(x,y)=>x.date.localeCompare(y.date);
 const followups=a=>A(a.logs).filter(dated).sort(byDate);
 const knownResponse=r=>['有回应','无回应'].includes(r.response);
 const soleProject=a=>{
  const active=A(a.deals).filter(d=>!endState.has(d.stage));
  return active.length===1&&openDeal(active[0])?active[0].uid:''
 };
 function wonIn(a,year){
  const cs=S.entries(a);
  return cs.length>0&&(cs.some(c=>S.dayValid(c.signed)&&c.signed.startsWith(year+'-'))||
    (!cs.some(c=>S.dayValid(c.signed))&&a.signedYear===year)||
    A(a.deals).some(d=>d.stage==='已签约'&&S.parse(d.events).some(e=>e.stage==='已签约'&&e.day?.startsWith(year+'-'))&&!cs.some(c=>c.deal===d.uid&&S.dayValid(c.signed))))
 }
 function terms(d){
  return S.parse(d.quotes).slice().sort((a,b)=>Number(a.years)-Number(b.years))
 }
 const known=v=>v!==''&&v!=null&&Number.isFinite(+v);
 const wan=v=>known(v)?N(+v/10000)+' 万':'未填';
 const total=xs=>xs.reduce((sum,v)=>sum+Math.round(Number(v)*100),0)/100;
 const forecast=(d,mode='short')=>terms(d).at(mode==='long'?-1:0)||{amount:d.amount};
 function quoteLabel(d){
  const cur=d.currency||'CNY',cost=v=>cur==='CNY'?wan(v):N(v)+' '+cur;
  return terms(d).map(t=>t.years+' 年 '+cost(t.amount)+' · ARR '+(known(t.arr)?cost(t.arr):'未填')).join('　/　')||
    (known(d.amount)?cost(d.amount):'金额待定')
 }
 function quoteRow(t={}){
  return '<div class="bd-term">'+[['years','年限'],['amount','合同总价（元）'],['arr','ARR（元）']].map(([k,label])=>
   '<label class="field">'+label+'<input type="number" min="'+(k==='years'?1:0)+'" step="'+(k==='years'?1:0.01)+'" data-term="'+k+'" value="'+E(t[k])+'"></label>').join('')+
   '<button class="link" type="button" data-remove-term>移除</button></div>'
 }
 function quoteFields(d){
  return '<details class="bd-quotes" '+(terms(d).length?'open':'')+'><summary>报价方案 · 合同总价与 ARR</summary>'+
   info('同一商机按年限分别记录，工作台可切换短约和长约。报价优先于预计金额，ARR 单独填写。')+
   '<div id="quoteRows">'+terms(d).map(quoteRow).join('')+'</div><button type="button" class="tint" id="addTerm">＋ 添加年限</button></details>'
 }
 function bindQuotes(el){
  $('#addTerm',el).onclick=()=>{$('#quoteRows',el).insertAdjacentHTML('beforeend',quoteRow());dirty=true};
  el.addEventListener('click',e=>{if(e.target.hasAttribute('data-remove-term')){e.target.closest('.bd-term').remove();dirty=true}})
 }
 function readQuotes(el){
  const used=new Set(),out=[];
  for(const row of $$('.bd-term',el)){
   const inputs=$$('input',row),[years,amount,arr]=inputs.map(i=>i.value);
   if(inputs.some(i=>!i.validity.valid)||!years||!amount||+years>99||used.has(+years))throw Error('年限须为不同正整数，总价必填，金额最多两位小数');
   used.add(+years);out.push({years:+years,amount:+amount,arr:arr===''?'':+arr})
  }
  return out.length?JSON.stringify(out):''
 }
 function comparison(items,mode){
  const deals=items.map(x=>x.d),currency=d=>(d.currency||'CNY')==='CNY';
  const multi=deals.filter(d=>currency(d)&&terms(d).length>1);
  const rest=deals.filter(d=>currency(d)&&terms(d).length<=1);
  const sum=(ds,m,k)=>{
   const vals=ds.map(d=>forecast(d,m)[k]).filter(known);
   return !vals.length?'未填':wan(total(vals))+(vals.length<ds.length?'（'+vals.length+' 项）':'')
  };
  const scenario=(m,caption)=>'<button class="bd-option '+(mode===m?'on':'')+'" data-sale="scenario::'+m+'" aria-pressed="'+(mode===m)+'"><span>'+caption+' · '+multi.length+' 项</span><strong>'+sum(multi,m,'amount')+'</strong><span>ARR '+sum(multi,m,'arr')+'</span></button>';
  const extra=deals.filter(d=>!currency(d)).length;
  if(!deals.length)return '';
  return '<div class="bd-compare">'+(multi.length?scenario('short','各取最短期')+scenario('long','各取最长期'):'')+
   '<div class="bd-option bd-total"><span>在谈合计 · 人民币</span><strong>'+sum(deals.filter(currency),mode,'amount')+'</strong><span>已知 ARR '+sum(deals.filter(currency),mode,'arr')+'</span></div></div>'+
   '<p class="bd-explain">'+E([rest.length?'另含 '+rest.length+' 项单一预估或报价，金额 '+sum(rest,mode,'amount'):'',extra?extra+' 项其他币种单列':'','同一商机只取一个方案，未填金额不按零元处理'].filter(Boolean).join('。'))+'。</p>'
 }
 const waits=['报价反馈','试用结果','内部评审','采购安排','已反馈'];
 function waitField(r){
  return '<div class="bd-wait"><span>等客户反馈</span><input type="hidden" data-x="bdWait" value="'+E(r.bdWait)+'">'+
   waits.map(t=>'<button type="button" data-wait="'+t+'" aria-pressed="'+(t===r.bdWait)+'">'+t+'</button>').join('')+'</div>'
 }
 function initWait(el){
  const state=S.getX(el,'bdWait');if(!state)return;
  for(const b of $$('[data-wait]',el))b.onclick=()=>{
   state.value=state.value===b.dataset.wait?'':b.dataset.wait;
   for(const x of $$('[data-wait]',el))x.setAttribute('aria-pressed',String(x.dataset.wait===state.value));
   dirty=true
  };
  $('#withTasks',el).closest('.sale-choice').insertAdjacentHTML('beforeend',[3,7,14].map(n=>'<button class="link" type="button" data-after="'+n+'">'+n+' 天后提醒</button>').join(''));
  for(const b of $$('[data-after]',el))b.onclick=()=>{
   const check=$('#withTasks',el);
   if(!check.checked)check.click();
   let row=$('[data-bd-reminder]',el);
   if(!row){
    if($$('.taskRow',el).every(x=>S.getX(x,'task').value||S.getX(x,'deadline').value))$('#moreTask',el).click();
    row=$$('.taskRow',el).find(x=>!S.getX(x,'task').value&&!S.getX(x,'deadline').value);
    row.dataset.bdReminder='1';S.getX(row,'task').value=state.value&&state.value!=='已反馈'?'确认'+state.value:'跟进客户反馈'
   }
   S.getX(row,'deadline').value=day(+b.dataset.after);dirty=true
  }
 }
 function cohort(accounts,from,to){
  const result={all:0,soon:0,later:0,once:0,newer:0};
  const end=to<today()?to:today();
  for(const a of new Set(accounts)){
   const ds=uniq(followups(a).map(dayOf).filter(d=>d<=end));
   if(!ds.length||ds[0]<from)continue;
   if(gap(end,ds[0])<30){result.newer++;continue}
   result.all++;
   if(!ds[1])result.once++;
   else if(gap(ds[1],ds[0])<=30)result.soon++;
   else result.later++
  }
  return result
 }
 function cohortPanel(accounts,from,to){
  const c=cohort(accounts,from,to);
  const share=c.all?N(Math.round(c.soon*1000/c.all)/10)+'%':'待观察';
  return '<section class="bd-cohort"><strong>首次记录后的 30 天</strong>　'+share+' 在 30 天内再次沟通'+
   '<p>完整观察 '+c.all+' 家　·　30 天内 '+c.soon+' 家　·　较晚再谈 '+c.later+' 家　·　仅一天 '+c.once+' 家　·　观察未满 '+c.newer+' 家</p>'+
   info('只看本期首次出现的企业。按自然日去重，含签约客户，首次记录可能晚于实际首访。')+'</section>'
 }
 const clues=[
  [/试用|培训|试跑|测试|POC/i,'试用结果','哪项验证已经完成，哪些条件会影响采购？'],
  [/报价|价格|折扣|费用|合同|收费/,'报价反馈','谁在比较方案，还需要解释哪一项费用？'],
  [/评审|汇报|老板|领导|预算|审批/,'内部评审','谁会参与评审，何时能知道结果？'],
  [/供应商入库|采购|招标|合规/,'采购安排','何时进入采购，还需要准备什么？']
 ];
 function suggestion(logs){
  const last=logs.at(-1);let guessed;
  if(!last)return {};
  for(let i=logs.length-1;i>=0;i--){
   const r=logs[i];
   if(r.bdWait==='已反馈')break;
   if(waits.includes(r.bdWait))return {label:r.bdWait,note:clues.find(x=>x[1]===r.bdWait)?.[2],manual:true};
   if(r.response==='有回应'||split(r.outcome||'').some(k=>['暂缓','签约'].includes(k)))break;
   if(gap(dayOf(last),dayOf(r))<=7){
    const hit=clues.find(x=>x[0].test([r.text,r.summary,r.outcome].join(' ')));
    if(hit&&!guessed)guessed={label:hit[1],note:hit[2]}
   }
  }
  return guessed||{}
 }
 function model(source,span){
  const now=today(),start=day(1-span);
  const year=now.slice(0,4),referrals=new Set();
  for(const b of boards)if(!b.archived&&/渠道推荐|渠道引荐/.test(b.name))for(const id of panelIndex.get(b.id)||[])referrals.add(id);
  const m={active:[],review:[],wait:[],once:[],channel:[],recent:[],due:[],won:[],annual:[],multi:0,logCount:0};
  for(const a of source){
   const logs=followups(a).filter(r=>dayOf(r)<=now);
   const signed=S.entries(a).length>0;
   const channel=referrals.has(a.id)||a.custom?.['渠道/介绍人'];
   const active=openDeals(a),ds=uniq(logs.map(dayOf));
   const yearLogs=logs.filter(r=>r.date.startsWith(year));
   if(yearLogs.length){m.annual.push(a);m.logCount+=yearLogs.length}
   if(!logs.length&&!active.length&&!signed&&!channel&&!A(a.tasks).some(t=>personal(t)&&!t.done))continue;
   const last=logs.at(-1),days=ds.filter(v=>v>=start).length;
   const x={a,logs,last,days,ds,suggest:suggestion(logs),task:facts(a).tasks[0],active};
   if(wonIn(a,year))m.won.push(x);
   if(facts(a).due&&!signed)m.due.push(x);
   if(!facts(a).active)continue;
   for(const d of active){
    const relevant=logs.filter(r=>r.project===d.uid);
    const item=active.length===1?logs.filter(r=>!r.project||r.project===d.uid):relevant;
    const task=facts(a).tasks.find(t=>t.project===d.uid||(!t.project&&active.length===1));
    m.active.push({...x,d,task,logs:item,last:item.at(-1),suggest:suggestion(item)})
   }
   if(signed||['暂缓','已关闭','已签约'].includes(a.stage)&&!active.length)continue;
   if(channel)m.channel.push(x);
   if(days)m.recent.push(x);
   if(days>=2)m.multi++;
   const closing=A(a.deals).length&&!active.length&&A(a.deals).every(d=>endState.has(d.stage)||d.kind!=='新签');
   if(closing)continue;
   if(x.suggest.label&&(days||x.suggest.manual||active.length))m.wait.push(x);
   if(!active.length&&days>=2)m.review.push(x);
   if(!active.length&&ds.length===1&&gap(now,ds[0])>=30)m.once.push(x)
  }
  const recent=(a,b)=>(b.last?.date||'').localeCompare(a.last?.date||'');
  for(const key of ['review','once','channel','recent','won'])m[key].sort(recent);
  m.active.sort((x,y)=>(x.task?.date||'9999').localeCompare(y.task?.date||'9999')||recent(x,y));
  m.wait.sort((a,b)=>Number(!!b.suggest.manual)-Number(!!a.suggest.manual)||recent(a,b));
  m.due.sort((x,y)=>x.task.date.localeCompare(y.task.date));
  return m
 }
 const lanes={
  active:['在谈新签','只看进行中的新签商机。单个新签项目会同时展示本企业尚未关联的最近沟通。'],
  due:['到期待办','只列未签企业已到期的个人待办，勾选前请核对实际完成情况。'],
  review:['多日未建商机','同一客户在所选天数内至少有两个沟通日，尚无在谈新签商机。'],
  wait:['等客户反馈','手动标记优先。其余根据最近沟通及此前一周的标题和摘要提示，标为“待核”不代表客户尚未回复。'],
  once:['待二次沟通','首次记录距今满 30 天，且只在一天有记录。按需求和采购时间选择性回访。'],
  channel:['渠道引荐','来自渠道推荐面板或填写了渠道介绍人。权限申请、介绍人转述均不能证明客户已回复。'],
  recent:['近期沟通','尚未签约且仍在跟进的企业，每家只计一次。'],
  won:['本年签约','按企业去重，收录有年度确认或签约日期的客户。归档月份不作为具体签约日。']
 };
 function renderRow(x,key,mode){
  const {a,d,last,task,suggest,days,ds}=x,id=a.id,i=A(a.deals).indexOf(d);
  const isWon=key==='won';
  const lastIndex=last?A(a.logs).indexOf(last):-1;
  const stage=d?.stage||x.active[0]?.stage||a.stage||'';
  const quote=d&&forecast(d,mode);
  const summary=isWon?A(a.signedRefs).join(' / '):d?d.name:'';
  const message=d?quoteLabel(d):last?.summary||last?.text||'暂无个人对客记录';
  const content=d&&last?dayOf(last)+'　'+(last.summary||last.text):'';
  const taskText=task?[task.date,task.title].filter(Boolean).join('　'):'';
  const aid=':'+id;
  const context=suggest.label?tag((suggest.manual?'':'待核 · ')+suggest.label,false):'';
  const fallback=key==='channel'?'确认是否已完成客户引荐':key==='review'?'确认评估范围和决策人':key==='once'?'确认需求是否仍在，核对采购窗口':'尚未安排下次沟通';
  const action=isWon?info(S.cooperation(a)):(context+
    (taskText?'<div class="'+(task.date&&task.date<=today()?'bd-late':'')+'">'+E(taskText)+'</div>':'')+
    (d?.risk?info(d.risk):info(suggest.note||(!taskText?fallback:''))));
  const detail=last?.meeting?btn('meeting'+aid+':'+lastIndex,'查看原文','link'):btn('timeline'+aid,'全部跟进','link');
  return '<article class="bd-row"><div>'+btn('profile'+aid,a.name,'link bd-name')+
   info([stage,ds.length+' 个沟通日',last&&dayOf(last)].filter(Boolean).join(' · '))+
   (quote?.years?'<b>'+E(quote.years+' 年 · '+(d.currency==='CNY'?wan(quote.amount):N(quote.amount)+' '+d.currency))+'</b>':'')+'</div>'+
   '<div>'+(summary?'<strong>'+E(summary)+'</strong>':'')+'<div>'+E(message)+'</div>'+info(content.slice(0,82))+'</div><div>'+action+'</div>'+
   '<div class="bd-actions">'+(isWon?btn('business'+aid,'签约详情','tint'):btn('log'+aid+(d?':-1:'+d.uid:''),'记跟进','tint'))+
   (d?btn('deal'+aid+':'+i,'编辑商机','link'):!isWon&&!x.active.length?btn('deal'+aid,'建商机','link'):'')+
   (isWon?btn('timeline'+aid,'全部跟进','link'):detail)+
   (!isWon&&last&&key==='wait'?btn('log'+aid+':'+lastIndex,'核对反馈','link'):'')+'</div></article>'
 }
 S.views.bd=(root,tools,f)=>{
  const span=Number(f.days)||30;
  const mode=f.scenario==='long'?'long':'short';
  const m=model(companies.filter(a=>!q||S.match(a.name,a.legal,a.id,...A(a.aliases),...A(a.deals).map(d=>d.name))),span);
  const lane=Object.hasOwn(lanes,f.lane)?f.lane:'active';
  $('#query').placeholder='查客户、别名或商机';
  tools.innerHTML=input('days','近期沟通范围',String(span),[['30','近 30 天'],['60','近 60 天'],['90','近 90 天']])+
    '<div class="bd-note">'+today()+'　·　本年个人对客 '+m.logCount+' 条，覆盖 '+m.annual.length+' 家　·　已排除初始导入</div>'+
    btn('newDeal','新建商机','tint')+btn('reportNew','＋ 记跟进','primary');
  S.bindTools(tools);
  const card=(k,title,text)=>'<button class="bd-kpi '+(lane===k?'on':'')+'" data-sale="lane::'+k+'"><span>'+title+'</span><strong>'+m[k].length+'</strong><small>'+E(text)+'</small></button>';
  const list=S.list(m[lane],x=>renderRow(x,lane,mode),lane==='active'?'个项目':'家','当前范围暂无匹配记录');
  root.innerHTML='<div class="bd-kpis">'+card('active','在谈新签','进行中 · 不含续约及增购')+
   card('recent','近 '+span+' 天沟通','有多日记录 '+m.multi+' 家')+
   card('review','多日未建商机','至少两个沟通日')+
   card('won','本年签约客户','已按企业去重')+'</div>'+
   (lane==='active'?comparison(m.active,mode):'')+
   '<div class="bd-lanes">'+Object.entries(lanes).map(([k,[name]])=>'<button aria-pressed="'+(lane===k)+'" data-sale="lane::'+k+'">'+name+' <b>'+m[k].length+'</b></button>').join('')+'</div>'+
   '<p class="bd-explain">'+lanes[lane][1]+'</p>'+list+
   '<details class="bd-more"><summary>查看今年的再次沟通情况</summary>'+cohortPanel(m.annual,today().slice(0,4)+'-01-01',today())+'</details>'
 };
 Object.assign(S.actions,{
  lane:(_,key)=>{S.filters.lane=key;S.offset=0;repaint()},
  scenario:(_,key)=>{S.filters.scenario=key;render()}
 });
 Object.assign(S,{knownResponse,soleProject,wonIn,quoteFields,readQuotes,bindQuotes,forecast,quoteLabel,waitField,initWait,cohortPanel,bdModel:model,cohort})
})(Sales);
