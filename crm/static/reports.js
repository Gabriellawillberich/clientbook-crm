'use strict';
((S)=>{
 const {btn,tag,info,input,grid,form,line,list,download,csv,parse,dayValid,match}=S;
 const excluded=S.excluded=new Set();
 function period(p){
  const d=new Date(),w=(d.getDay()+6)%7;
  if(p==='本季度'||p==='今年')return {from:day(1-d.getDate()-Math.round((new Date(d.getFullYear(),d.getMonth(),1)-new Date(d.getFullYear(),p==='今年'?0:3*Math.floor(d.getMonth()/3),1))/86400000)),to:today(),style:p==='今年'?'年报':'季报'};
  let [from,to]=({'今天':[0,0],'昨天':[-1,-1],'本周':[-w,0],'上周':[-w-7,-w-1],'本月':[1-d.getDate(),0],'上月':[1-d.getDate()-new Date(d.getFullYear(),d.getMonth(),0).getDate(),-d.getDate()]})[p]||[-w,0];
  return {from:day(from),to:day(to),style:p.endsWith('天')?'日报':p.endsWith('月')?'月报':'周报'}
 }
 const hasProgress=r=>split(r.outcome||'').some(x=>!['暂缓','无进展'].includes(x));
 const by=(items,fn)=>{let m=new Map();for(let x of items){let k=fn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m};
 // Report chronology uses the recorded event, never the date of the last edit.
 function eventKey(r){
  if(!dayValid(r.date))return '';
  const date=r.date.slice(0,10),added=r.createdAt||'';
  const time=r.date.slice(11)||(added.startsWith(date)?added.slice(11,19):'');
  return date+' '+time
 }
 const newest=(x,y)=>eventKey(y.r).localeCompare(eventKey(x.r))||
  (y.r.createdAt||'').localeCompare(x.r.createdAt||'')||y.i-x.i;
 S.newest=newest;
 function report(f){
  let raw=[],review=[],contracts=[],all=[],total=new Map(),signers=new Set();
  const inRange=d=>dayValid(d)&&d.slice(0,10)>=f.from&&d.slice(0,10)<=f.to;
  const choose=(k,v)=>!f[k]||f[k]==='全部'||f[k]===v;
  for(let a of companies){
   if(f.panel&&!panelIndex.get(f.panel)?.has(a.id)||!choose('industry',a.industry))continue;
   const projects=A(a.deals);
   for(let [i,r] of A(a.logs).entries()){
    if(!personal(r))continue;
    const d=projects.find(d=>d.uid===r.project);
    if(!match(a.name,a.id,r.text,d?.name,d?.product,r.participants)||!choose('channel',r.channel)||!choose('type',d?.kind)||!choose('project',d?.uid))continue;
    let x={a,r,i,d,key:a.id+':'+(r.uid||i)};
    if(!dayValid(r.date)){review.push(x);continue}
    if(r.kind==='对客沟通'&&r.date.slice(0,10)<=f.to)all.push(x);
    if(!inRange(r.date))continue;
    if(!r.kind||r.kind==='待归类'){review.push(x);continue}
    raw.push(x)
   }
   if(f.channel&&f.channel!=='全部')continue;
   for(let c of A(a.agreements)){
    if(!inRange(c.signed)||!choose('project',c.deal)||!match(a.name,a.id,c.name,c.lines,projects.find(d=>d.uid===c.deal)?.name))continue;
    let lines=parse(c.lines).filter(l=>choose('type',l.kind));
    if(f.type&&f.type!=='全部'&&!lines.length)continue;
    contracts.push({a,c});signers.add(a.id);
    for(let l of lines)if(l.amount!==''&&l.amount!=null&&Number.isFinite(+l.amount)){
     let k=l.kind+' / '+(l.currency||'未指定币种');total.set(k,(total.get(k)||0)+Math.round(Number(l.amount)*100))
    }
   }
  }
  raw.sort(newest);
  review.sort(newest);
  contracts.sort((x,y)=>y.c.signed.localeCompare(x.c.signed));
  let used=raw.filter(x=>!excluded.has(x.key)),sales=used.filter(x=>x.r.kind==='对客沟通');
  const size=arr=>new Set(arr.map(x=>x.a.id)).size;
  const reach=size(sales),known=size(sales.filter(x=>S.knownResponse(x.r))),answered=size(sales.filter(x=>x.r.response==='有回应'));
  const groups=by(sales,x=>x.a.id+'|'+(x.d?.uid||''));
  let progress=0,net=0;
  const projects=[];
  for(let rows of groups.values()){
   let {a,d}=rows[0];
   const positive=rows.some(x=>hasProgress(x.r));
   const paused=rows.find(x=>x.r.outcome&&x.r.outcome!=='无进展')?.r.outcome.includes('暂缓');
   if(d&&positive){progress++;if(!paused)net++}
   const prior=all.filter(x=>x.a===a&&x.d===d&&x.r.date.slice(0,10)<f.from&&x.r.outcome).sort(newest)[0]?.r;
   const results=uniq(rows.flatMap(x=>split(x.r.outcome||'')));
   const summary=uniq(rows.map(x=>x.r.summary||x.r.text)).join('。');
   projects.push({rows,name:a.name+(d?' · '+d.name:''),text:[prior?'上期最近记录为'+prior.outcome:'首次记录或前期信息不足',summary,
    results.length?'本期变化为'+results.join('、'):'暂无明确推进结果',paused?'项目暂缓':rows.map(S.taskText).filter(Boolean).join('；')||'后续安排待确认'].join('。')})
  }
  const rate=known?Math.round(answered*1000/known)/10+'%':reach?'待确认':'暂无样本';
  const amount=[...total].map(([k,v])=>k+' '+(v/100).toLocaleString('zh-CN')).join('，');
  const bulk=used.filter(x=>x.r.kind==='批量触达');
  const headline='个人对客沟通 '+sales.length+' 次，涉及 '+reach+' 家企业。'+(known?'回应率 '+rate+'（'+answered+' / '+known+' 家已标记企业）。':'暂无明确回应样本。')+(progress?progress+' 个项目取得进展，其中 '+net+' 个在期末仍有推进。':'暂无已标记的项目进展。');
  const undated=companies.filter(a=>a.signedYear&&!A(a.agreements).some(c=>dayValid(c.signed))&&a.signedYear>=f.from.slice(0,4)&&a.signedYear<=f.to.slice(0,4)&&(!f.panel||panelIndex.get(f.panel)?.has(a.id))&&choose('industry',a.industry)&&match(a.name,a.id)&&(!f.project||f.project==='全部')&&(!f.type||f.type==='全部'||f.type==='新签'));
  undated.sort((x,y)=>y.signedYear.localeCompare(x.signedYear));
  const annual=f.from.endsWith('-01-01')&&f.from.slice(0,4)===f.to.slice(0,4)&&(f.to===today()||f.to.endsWith('-12-31'));
  const signed=annual&&undated.length?
   '本年签约 '+(signers.size+undated.length)+' 家，其中 '+undated.length+' 家仅确认年度，具体日期及金额待补。'+amount:
   (contracts.length?'按实际签约日统计 '+signers.size+' 家，'+contracts.length+' 份合同。'+amount:'本期暂无已填签约日的合同。')+
   (undated.length?' 另有 '+undated.length+' 家已确认年度签约，未分摊到月度。':'');
  const body=[headline,...(f.channel&&f.channel!=='全部'?[]:[signed]),...(bulk.length?['批量触达 '+bulk.length+' 次，覆盖 '+size(bulk)+' 家。']:[])];
  if(f.style==='日报')body.push(...sales.map(({a,d,r})=>[r.date,a.name,d?.name,r.channel,r.summary||r.text,r.outcome,S.taskText({a,r})].filter(Boolean).join(' · ')));
  else body.push(...projects.map(x=>x.name+'｜'+x.text));
  const reasons=by(sales.filter(x=>hasProgress(x.r)),x=>x.r.outcome);
  const cohort=by(all.filter(x=>!excluded.has(x.key)),x=>x.a.id);
  let samples=[],stalled=[];
  for(let xs of cohort.values()){
   xs.sort((x,y)=>x.r.date.localeCompare(y.r.date));
   const first=xs[0].r,start=Date.parse(first.date.slice(0,10));
   if(inRange(first.date)&&Date.parse(f.to<today()?f.to:today())-start>=7*86400000){
    const c=uniq(xs.filter(x=>x.r.date.slice(0,10)===first.date.slice(0,10)).map(x=>x.r.channel));
    const marked=xs.filter(x=>S.knownResponse(x.r)&&Date.parse(x.r.date.slice(0,10))-start<=7*86400000);
    if(marked.length)samples.push({channel:c.length>1?'混合':first.channel||'未标记',ok:marked.some(x=>x.r.response==='有回应')})
   }
   for(let set of by(xs.filter(x=>Date.parse(f.to)-Date.parse(x.r.date.slice(0,10))<30*86400000),x=>x.r.project).values()){
    if(set.length>=3&&!set.some(x=>hasProgress(x.r)||x.r.outcome?.includes('暂缓'))&&set.some(x=>inRange(x.r.date)))stalled.push(set[0].a.name+' '+(set[0].d?.name||'')+' · '+set.length+' 次')
   }
  }
  const counts=[['对客沟通',sales.length,'对客'],['触达企业',reach,'对客'],['回应率 · 已标记 '+known+' 家',rate,'回应'],['有进展项目',progress||'未标记','进展'],['批量触达',bulk.length,'批量触达'],['关联待办',sales.reduce((n,x)=>n+S.tasksFor(x).length,0),'待办']];
  const insights=[...reasons].map(([k,xs])=>k+' '+xs.length+' 次').join('，')||'尚无已确认进展';
  const ratio=(source,key)=>[...by(source,key)].map(([k,xs])=>k+' '+(xs.some(x=>S.knownResponse(x.r))?size(xs.filter(x=>x.r.response==='有回应'))+'/'+size(xs.filter(x=>S.knownResponse(x.r))):'待确认')).join('，')||'暂无样本';
  const channels=[...by(samples,x=>x.channel)].map(([k,xs])=>k+' '+xs.filter(x=>x.ok).length+'/'+xs.length).join('，')||'暂无已标记且满 7 天的样本';
  return {counts,raw,review,projects,contracts,undated:f.channel&&f.channel!=='全部'?[]:undated,used,sales,body,signed,insights,channels,stalled,industry:ratio(sales,x=>x.a.industry||'行业待补')}
 }
 function doc(f,r){return [f.style+'  /  '+f.from+' 至 '+f.to,...r.body].join('\n\n')}
 function sheets(text){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  ctx.font='16px "PingFang SC",sans-serif';
  let rows=[];
  for(let paragraph of text.split('\n')){
   let row='',w=0;
   for(let c of paragraph){const width=ctx.measureText(c).width;if(w+width>975){rows.push(row);row='';w=0}row+=c;w+=width}
   rows.push(row)
  }
  let count=Math.ceil(rows.length/22),n=Math.ceil(rows.length/count);
  return Array.from({length:count},(_,i)=>'<article class="sheet report-sheet"><div class="between"><h2>销售工作报告</h2>'+E(today())+'</div><div class="report-body">'+E(rows.slice(i*n,(i+1)*n).join('\n'))+'</div><div>'+(i+1)+' / '+count+'</div></article>').join('')
 }
 function preview(f,r){
  const el=form('汇报版 · 导出前核对','<p>可编辑汇报正文。未单列外送摘要时会使用沟通正文，请核对敏感信息。</p><label class="field"><textarea rows="15" id="reportText">'+E(doc(f,r))+'</textarea></label><div class="sale-choice"><button id="copyReport">复制</button><button id="reportMD" class="tint">导出 Markdown</button><button id="asPDF" class="primary">A4 打印 / 保存 PDF</button></div><div id="miniPrint"></div>',null,'',1130);
  const text=()=>$('#reportText').value;
  $('#copyReport').onclick=async()=>{await navigator.clipboard.writeText(text());toast('已复制报告')};
  $('#reportMD').onclick=()=>download(f.style+'-'+f.from+'.md','# '+text(),'text/markdown;charset=utf-8');
  $('#asPDF').onclick=()=>{
   const html=sheets(text());$('#miniPrint').innerHTML=html;const target=$('#printview');target.innerHTML=html;target.hidden=false;
   try{window.print()}finally{target.hidden=true;target.replaceChildren()}
  }
 }
 S.views.reports=(root,tools,f)=>{
  if(f.from===undefined)Object.assign(f,{period:'本周',...period('本周')});
  tools.innerHTML=input('period','日期范围',f.period,['今天','昨天','本周','上周','本月','上月','本季度','今年','自选'])+input('from','开始',f.from,'date')+input('to','结束',f.to,'date')+input('style','报告版式',f.style,['日报','周报','月报','季报','年报','区间总结'])+input('panel','面板',f.panel,[['','全部面板'],...boards.map(b=>[b.id,b.name])])+btn('reportFilters','更多筛选','tint')+btn('reportNew','＋ 记跟进','primary');
  tools.onchange=e=>{
   const k=e.target.dataset.x,v=e.target.value;
   if(k==='period'&&v!=='自选')Object.assign(f,period(v));
   if(['from','to'].includes(k))f.period='自选';
   f[k]=v;S.offset=0;excluded.clear();repaint()
  };
  if(!dayValid(f.from)||!dayValid(f.to)||f.from>f.to){root.textContent='请检查起止日期';return}
  const r=report(f);
  const shown=({对客:x=>x.r.kind==='对客沟通',回应:x=>x.r.kind==='对客沟通'&&S.knownResponse(x.r),进展:x=>x.d&&hasProgress(x.r)&&x.r.kind==='对客沟通',待办:x=>x.r.kind==='对客沟通'&&S.tasksFor(x).length,批量触达:x=>x.r.kind==='批量触达'})[f.metric];
  const subset=f.metric==='待核'?r.review:shown?r.raw.filter(shown):r.raw;
  root.innerHTML='<div class="sale-choice">'+btn('reportOut','预览 / 导出报告','primary')+btn('jsonOut','预览 / 导出 JSON','tint')+btn('reportCSV','个人明细 CSV','tint')+btn('savedReport','保存当前筛选')+btn('loadReport','载入筛选')+btn('metric::全部','全部记录')+btn('metric::待核','日期或分类待核 '+r.review.length,'tint')+btn('historyReview','历史记录归类')+info([f.industry,f.type,f.channel,f.project,f.metric].filter(v=>v&&v!=='全部').join(' · '))+'</div>'+
   '<div class="sale-kpis">'+r.counts.map(([k,v,m])=>'<button data-sale="metric::'+m+'">'+k+'<strong>'+E(v)+'</strong></button>').join('')+'</div>'+
   '<div class="block"><strong>个人业务进展</strong> · 已排除初始导入　'+E(r.insights)+
   (f.channel&&f.channel!=='全部'?'':'<p>'+E(r.signed)+'</p>')+
   '<p>行业回应企业 / 已标记企业　'+E(r.industry)+'</p><p>首次触达后 7 天内获回应 / 观察满 7 天且有标记　'+E(r.channels)+'</p>'+
   (r.stalled.length?'<p>近 30 天多次沟通，未确认进展　'+E(r.stalled.join('，'))+'</p>':'')+'</div>'+
   '<details><summary>项目变化与签约明细 · '+r.projects.length+' 组沟通</summary>'+r.projects.map(x=>line(E(x.name),E(x.text),btn('timeline:'+x.rows[0].a.id,'查记录'))).join('')+r.contracts.map(x=>line(S.accountLink(x.a),E(x.c.name+' · '+x.c.signed),btn('business:'+x.a.id,'查合同'))).join('')+r.undated.map(a=>line(S.accountLink(a),E(a.signedYear+' 年 · 日期待补'),btn('business:'+a.id,'签约详情'))).join('')+'</details>'+
   '<h3>'+(f.metric==='待核'?'日期异常或活动类型待核 · 未计入汇总':'明细 · 时间倒序 · 可逐条排除')+'</h3>'+
   list(subset,({a,r,i,key})=>line('<div class="line"><input type="checkbox" aria-label="纳入报告 · '+E(a.name)+'" data-include="'+E(key)+'" '+(excluded.has(key)?'':'checked')+'>'+S.accountLink(a)+'</div>'+info(r.date||'日期待补'),E(r.text)+info([r.kind,r.channel,r.outcome,S.taskText({a,r})].filter(Boolean).join(' · ')),btn('log:'+a.id+':'+i,'核对跟进')+(S.isMeeting(r)?S.activityLinks(a,r,i):btn('meeting:'+a.id+':'+i,'补充原文'))),'条','本期无匹配记录，可更换时间范围或核对未分类记录。');
  root.onchange=e=>{const key=e.target.dataset.include;if(key){e.target.checked?excluded.delete(key):excluded.add(key);render()}};
  S.actions.reportOut=()=>preview(f,r);S.actions.jsonOut=()=>S.jsonOut(f,r.sales);
  S.actions.reportCSV=()=>download('跟进明细-'+f.from+'.csv',csv([['跟进编号','企业编号','企业','日期','项目','参与人','分类','方式','沟通内容','客户回应','进展','关联待办与截止时间'],...r.used.map(({a,d,r})=>[r.uid,bareId(a.id),a.name,r.date,d?.name,r.participants,r.kind,r.channel,r.text,r.response,r.outcome,S.taskText({a,r})])]),'text/csv;charset=utf-8')
 };
 Object.assign(S.actions,{
  reportNew:()=>S.picker('记跟进',a=>S.log(a)),
  metric:(_,m)=>{S.filters.metric=m;S.offset=0;repaint()},
  savedReport:()=>{remember('reportFilter',S.filters);toast('已保存筛选')},
  loadReport:()=>{const r=read('reportFilter',null);if(!r)return toast('没有已保存的筛选');S.filters=r;S.offset=0;repaint()},
  reportFilters:()=>{
   let f=S.filters;
   form('报告筛选',grid(input('industry','行业',f.industry,['全部',...uniq(companies.map(a=>a.industry)).sort()]),input('channel','沟通方式',f.channel,['全部',...S.channels]),input('type','商机类型',f.type,['全部',...S.dealKinds]),input('project','指定项目',f.project,['全部',...companies.flatMap(a=>A(a.deals).map(d=>[d.uid,a.name+' · '+d.name]))])),v=>{Object.assign(f,v);S.offset=0;close();repaint()},'应用筛选')
  }
 });
 S.period=period;S.report=report
})(Sales);
