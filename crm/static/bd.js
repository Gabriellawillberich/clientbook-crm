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
 const forecast=(d,mode='short')=>{
  const list=terms(d);
  if(mode==='primary'&&list.length>1)return list.find(t=>t.primary)||{undecided:true};
  return list.at(mode==='long'?-1:0)||{amount:d.amount}
 };
 function quoteLabel(d){
  const cur=d.currency||'CNY',cost=v=>cur==='CNY'?wan(v):N(v)+' '+cur;
  return terms(d).map(t=>(t.primary?'主推 ':'')+t.years+' 年 '+cost(t.amount)+' · ARR '+(known(t.arr)?cost(t.arr):'未填')+(known(t.fee)?' · 一次性 '+cost(t.fee):'')).join('　/　')||
    (known(d.amount)?cost(d.amount):'金额待定')
 }
 function quoteRow(t={}){
  return '<div class="bd-term">'+[['years','年限'],['amount','合同总价（元）'],['arr','ARR（元）'],['fee','一次性费用（元）']].map(([k,label])=>
   '<label class="field">'+label+'<input type="number" min="'+(k==='years'?1:0)+'" step="'+(k==='years'?1:0.01)+'" data-term="'+k+'" value="'+E(t[k])+'"></label>').join('')+
   '<label class="check"><input type="checkbox" data-main '+(t.primary?'checked':'')+'>主推</label><button class="link" type="button" data-remove-term>移除</button></div>'
 }
 function quoteFields(d){
  return '<details class="bd-quotes" '+(terms(d).length?'open':'')+'><summary>报价方案 · 合同总价与 ARR</summary>'+
   info('未报价也可以关闭商机。报价按年限填写合同总价，ARR 和一次性费用选填。工作台优先采用报价，可切换短约和长约。')+
   '<div id="quoteRows">'+terms(d).map(quoteRow).join('')+'</div><button type="button" class="tint" id="addTerm">＋ 添加年限</button></details>'
 }
 function bindQuotes(el){
  el.addEventListener('change',e=>{if(e.target.matches('[data-main]:checked'))for(const t of $$('[data-main]',el))if(t!==e.target)t.checked=false});
  $('#addTerm',el).onclick=()=>{$('#quoteRows',el).insertAdjacentHTML('beforeend',quoteRow());dirty=true};
  el.addEventListener('click',e=>{if(e.target.hasAttribute('data-remove-term')){e.target.closest('.bd-term').remove();dirty=true}})
 }
 function readQuotes(el,original='',closing=false){
  // Keep saved rows until explicitly removed. A new term without prices isn't a quote on close.
  const rows=$$('.bd-term',el).filter(row=>$$('[data-term]',row).some(i=>{
   if(i.defaultValue!==''||i.validity.badInput)return true;
   return i.value!==''&&(!closing||i.dataset.term!=='years')
  }));
  const checked=$('[data-main]:checked',el);
  const restoreMain=checked&&!rows.some(row=>row.contains(checked));
  let changed=rows.length!==S.parse(original).length;
  const used=new Set(),out=[];
  for(const row of rows){
   const inputs=$$('[data-term]',row),[years,amount,arr,fee]=inputs.map(i=>i.value);
   const problem=inputs.find(i=>!i.validity.valid||
    i.dataset.term==='years'&&(!years||+years>99||used.has(+years))||
    i.dataset.term==='amount'&&!amount);
   if(problem){
    row.closest('details').open=true;problem.focus();
    if(closing)return null; // Offer to close with the original quotes, never a partial replacement.
    if(problem.dataset.term==='years')throw Error(used.has(+years)?'该报价年限已存在，请改用其他年限':'报价年限请填写 1 到 99 的整数');
    throw Error(!amount?'请填写合同总价，未报价可移除这一行':'报价金额须为非负数，最多两位小数')
   }
   const main=$('[data-main]',row),primary=restoreMain?main.defaultChecked:main.checked;
   changed||=primary!==main.defaultChecked||inputs.some(i=>i.value!==i.defaultValue);
   used.add(+years);out.push({years:+years,amount:+amount,arr:arr===''?'':+arr,...(fee!==''?{fee:+fee}:{}),...(primary?{primary:true}:{})})
  }
  if(!changed)return original;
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
  const extra=deals.filter(d=>!currency(d)),waiting=multi.filter(d=>forecast(d,'primary').undecided);
  const others=uniq(extra.map(d=>d.currency)).map(k=>{
   const all=extra.filter(d=>d.currency===k),xs=all.map(d=>forecast(d,mode).amount).filter(known);
   return E(k)+' '+(xs.length?N(total(xs)):'未选或未填')+'（'+xs.length+'/'+all.length+'）'
  });
  if(!deals.length)return '';
  return '<div class="bd-compare">'+(multi.length?scenario('primary','当前主推')+scenario('short','各取最短期')+scenario('long','各取最长期'):'')+
   '<div class="bd-option bd-total"><span>在谈合计 · 人民币</span><strong>'+sum(deals.filter(currency),mode,'amount')+'</strong><span>已知 ARR '+sum(deals.filter(currency),mode,'arr')+'</span></div></div>'+
   (others.length?'<p>其他币种　'+others.join('　')+'</p>':'')+
   (waiting.length&&mode==='primary'?'<details class="wb-history"><summary>'+waiting.length+' 个人民币项目待选主推 · 未计入合计</summary>'+waiting.map(d=>info(d.name+'　'+wan(Math.min(...terms(d).map(t=>+t.amount)))+' 至 '+wan(Math.max(...terms(d).map(t=>+t.amount))))).join('')+'</details>':'')+
   '<p class="bd-explain">'+E([rest.length?'另含 '+rest.length+' 项单一预估或报价，金额 '+sum(rest,mode,'amount'):'',extra.length?extra.length+' 项其他币种单列':'','同一商机只取一个方案，未填金额不按零元处理'].filter(Boolean).join('。'))+'。</p>'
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
   const x={a,logs,last,days,ds,suggest:{},segment:S.tier(a,logs),task:facts(a).tasks[0],active};
   if(wonIn(a,year))m.won.push(x);

   if(S.blocked(a))continue;
   for(const d of active){
    const relevant=logs.filter(r=>r.project===d.uid);
    const item=relevant;
    const task=facts(a).tasks.find(t=>t.project===d.uid);
    const pending=S.waits(a).filter(w=>w.project===d.uid&&!['已完成','已取消'].includes(w.state));
    m.active.push({...x,d,task,logs:item,ds:uniq(item.map(dayOf)),last:item.at(-1),suggest:{manual:true,label:pending.map(w=>w.label+(w.legacy!=null?' · 旧记录待核':'')).join('、'),note:pending.map(w=>[w.promised&&'约定 '+w.promised,w.remind&&'复查 '+w.remind].filter(Boolean).join(' · ')).filter(Boolean).join('，')||(pending.length?'待核对反馈日期':'')},unbound:logs.filter(r=>!r.project).length})
   }
   if(signed||['暂缓','已关闭','已签约'].includes(a.stage)&&!active.length)continue;
   if(channel)m.channel.push(x);
   if(days)m.recent.push(x);
   if(days>=2)m.multi++;
   const closing=A(a.deals).length&&!active.length&&A(a.deals).every(d=>endState.has(d.stage)||d.kind!=='新签');
   if(closing)continue;

   if(!active.length&&days>=2&&!x.segment.silent&&logs.some(r=>dayOf(r)>=start&&(r.response==='有回应'||S.progressed(r)||r.intent==='明确')))m.review.push(x);
   if(!active.length&&ds.length===1&&gap(now,ds[0])>=30)m.once.push(x)
  }
  const recent=(a,b)=>(b.last?.date||'').localeCompare(a.last?.date||'');
  for(const key of ['review','once','channel','recent','won'])m[key].sort(recent);
  m.active.sort((x,y)=>(x.task?.date||'9999').localeCompare(y.task?.date||'9999')||recent(x,y));
  m.plan=source===companies?S.libraryAgenda():S.schedule(source);m.wait=m.plan.feedback;m.due=m.plan.due;
  return m
 }
 const lanes={
  active:['在谈新签','只看进行中的新签商机。只展示直接关联的沟通与待办，按待办日期排序。'],
  due:['到期待办','只列未签企业已到期的个人待办，勾选前请核对实际完成情况。'],
  review:['多日未建商机','至少两个沟通日且有回应、明确意向或进展，尚无在谈新签商机。'],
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
    (taskText?btn('taskEdit:'+id+':'+a.tasks.indexOf(task),taskText,'link entry-task '+(task.date&&task.date<=today()?'bd-late':'')):'')+
    info([d?.risk,suggest.note||(!taskText?fallback:'')].filter(Boolean).join(' · ')));
  const detail=last?.meeting?btn('meeting'+aid+':'+lastIndex,'查看原文','link'):btn('timeline'+aid+(d?':'+d.uid:''),d?'商机跟进':'全部跟进','link');
  return '<article class="bd-row"><div>'+btn('profile'+aid,a.name,'link bd-name')+
   info([stage,ds.length+' 个沟通日',last&&dayOf(last)].filter(Boolean).join(' · '))+
   (quote?.years?'<b>'+E(quote.years+' 年 · '+((!d.currency||d.currency==='CNY')?wan(quote.amount):N(quote.amount)+' '+d.currency))+'</b>':'')+'</div>'+
   '<div>'+(d?S.projectButton(a,d):summary?'<strong>'+E(summary)+'</strong>':'')+'<div>'+(!d&&last?S.logLink(a,last,message):E(message))+'</div>'+(content?S.logLink(a,last,content.slice(0,82),'entry-task'):'')+(d&&x.unbound?info('另有 '+x.unbound+' 条未关联的企业沟通'):'')+(!d&&!isWon?info(x.segment.suggested):'')+'</div><div>'+action+'</div>'+
   '<div class="bd-actions">'+(isWon?btn('business'+aid,'签约详情','tint'):btn('log'+aid+(d?':-1:'+d.uid:''),'记跟进','tint'))+
   (d?btn('deal'+aid+':'+i,'编辑商机','link'):!isWon&&!x.active.length&&!x.segment.silent?btn('deal'+aid,'建商机','link'):'')+
   (isWon?btn('timeline'+aid,'全部跟进','link'):detail)+
   (!isWon&&last&&key==='wait'?btn('log'+aid+':'+lastIndex,'核对反馈','link'):'')+'</div></article>'
 }
 function home(root,tools,f){
  const span=Number(f.days)||30,mode=f.scenario||'primary';
  const m=model(!q?companies:companies.filter(a=>S.match(a.name,a.legal,a.brand,a.id,displayId(a.id),...A(a.aliases),...A(a.deals).map(d=>d.name),...A(a.tasks).map(t=>t.title),...A(a.feedbacks).map(w=>w.label))),span);
  $('#query').placeholder='筛选企业、商机或事项';
  tools.innerHTML=current==='today'?(f.lane==='feedback'?'':btn('todayTable','切换企业表格','flat'))+btn('newTask','安排待办','tint')+btn('reportNew','＋ 记跟进','primary'):input('days','近期沟通范围',String(span),[['30','近 30 天'],['60','近 60 天'],['90','近 90 天']])+
    '<div class="bd-note">'+today()+'　·　本年个人对客 '+m.logCount+' 条，覆盖 '+m.annual.length+' 家</div>'+
    btn('preferences','提醒偏好')+btn('newDeal','新建商机','tint')+btn('reportNew','＋ 记跟进','primary');
  S.bindTools(tools);
  S.board(root,tools,m,lanes,f,key=>{
   if(!Object.hasOwn(lanes,key))key='active';
   return (key==='active'?comparison(m.active,mode):'')+
    '<p class="bd-explain">'+lanes[key][1]+'</p>'+S.list(m[key],x=>renderRow(x,key,mode),key==='active'?'个项目':'家','当前范围暂无匹配记录')
  })
 }
 S.views.bd=home;S.views.today=home;
 S.actions.todayTable=()=>{
  const map={due:'due',today:'today',late:'late',upcoming:'soon',undated:'undated',tasks:'mine'};
  if(!S.filters.table)quick=map[S.filters.lane]||'due';
  else S.filters.lane=Object.keys(map).find(k=>map[k]===quick)||'due';
  S.filters.table=!S.filters.table;page=S.offset=0;sel.clear();repaint()
 };
 Object.assign(S.actions,{
  lane:(_,key)=>{if(key==='active'&&current==='today'){go('bd');reset()}S.filters.lane=key;S.offset=0;repaint()},
  scenario:(_,key)=>{S.filters.scenario=key;render()}
 });
 Object.assign(S,{knownResponse,soleProject,wonIn,quoteFields,readQuotes,bindQuotes,forecast,quoteLabel,cohortPanel,bdModel:model,cohort})
})(Sales);
