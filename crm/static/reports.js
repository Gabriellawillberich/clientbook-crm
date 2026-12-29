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
 // Only the saved summary or the follow-up field belongs in a report.
 // Meeting transcripts, review notes and the JSON handoff have separate paths.
 const noteText=r=>str(r.summary).trim()||str(r.text).trim();
 function entry({a,d,r}){
  const company=[a.name,d?.name].filter(Boolean).join(' · ');
  const when=[r.date,r.channel].filter(Boolean).join(' · ');
  return {company,when,text:noteText(r),hasSummary:!!str(r.summary).trim()}
 }
 function report(f){
  let raw=[],review=[],contracts=[],all=[],total=new Map(),signers=new Set();
  const inRange=d=>dayValid(d)&&d.slice(0,10)<=today()&&d.slice(0,10)>=f.from&&d.slice(0,10)<=f.to;
  const choose=(k,v)=>!f[k]||f[k]==='全部'||f[k]===v;
  for(let a of companies){
   if(f.panel&&!panelIndex.get(f.panel)?.has(a.id)||!choose('industry',a.industry))continue;
   const projects=A(a.deals);
   for(let [i,r] of A(a.logs).entries()){
    if(!personal(r))continue;
    const d=projects.find(d=>d.uid===r.project);
    if(!match(a.name,a.id,r.text,r.summary,d?.name,d?.product,r.participants)||!choose('channel',r.channel)||!choose('type',d?.kind)||!choose('project',d?.uid))continue;
    let x={a,r,i,d,key:a.id+':'+(r.uid||i)};
    if(!dayValid(r.date)){review.push(x);continue}
    if(r.kind==='对客沟通'&&r.date.slice(0,10)<=today()&&r.date.slice(0,10)<=f.to)all.push(x);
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
  let progress=0;
  const projects=[];
  for(let rows of groups.values()){
   const {d}=rows[0];
   if(d&&rows.some(x=>hasProgress(x.r)))progress++;
   projects.push({rows,text:rows.map(({r})=>[r.date,r.outcome,noteText(r)].filter(Boolean).join(' · ')).join('\n')})
  }
  const rate=known?Math.round(answered*1000/known)/10+'%':'待观察';
  const amount=[...total].map(([k,v])=>k+' '+(v/100).toLocaleString('zh-CN')).join('，');
  const bulk=used.filter(x=>x.r.kind==='批量触达');
  const headline=sales.length?'跟进 '+reach+' 家企业，沟通 '+sales.length+' 次。':'';
  const undated=companies.filter(a=>a.signedYear&&!A(a.agreements).some(c=>dayValid(c.signed))&&a.signedYear>=f.from.slice(0,4)&&a.signedYear<=f.to.slice(0,4)&&(!f.panel||panelIndex.get(f.panel)?.has(a.id))&&choose('industry',a.industry)&&match(a.name,a.id)&&(!f.project||f.project==='全部')&&(!f.type||f.type==='全部'||f.type==='新签'));
  undated.sort((x,y)=>y.signedYear.localeCompare(x.signedYear));
  const annual=f.from.endsWith('-01-01')&&f.from.slice(0,4)===f.to.slice(0,4)&&(f.to===today()||f.to.endsWith('-12-31'));
  const dated=contracts.length?'与 '+signers.size+' 家企业签订 '+contracts.length+' 份合同。'+amount:'';
  const yearly=annual&&undated.length&&(!f.channel||f.channel==='全部')?
   '本年签约 '+(signers.size+undated.length)+' 家，其中 '+undated.length+' 家仅确认签约年度。'+amount:'';
  const signed=yearly||[dated,undated.length?undated.length+' 家企业仅确认签约年度，未分摊到月度。':''].filter(Boolean).join(' ');
  // Keep every selected conversation, including repeated notes for the same deal.
  const notes=sales.map(entry).filter(x=>x.text);
  const body=[headline,...notes.map(x=>x.company+'｜'+x.when+'\n'+x.text),f.style==='年报'&&yearly?yearly:dated,
   bulk.length?'批量触达 '+bulk.length+' 次，覆盖 '+size(bulk)+' 家。':''].filter(Boolean);
  const reasons=by(sales.filter(x=>hasProgress(x.r)),x=>x.r.outcome);
  const cohort=by(all.filter(x=>!excluded.has(x.key)),x=>x.a.id);
  let samples=[],stalled=[];
  for(let xs of cohort.values()){
   xs.sort((x,y)=>x.r.date.localeCompare(y.r.date));
   const origin=S.initial(xs[0].a),first=origin.xs[0]?.r,start=Date.parse(origin.first);
   if(first&&xs.some(x=>x.r.date.startsWith(origin.first))&&inRange(first.date)&&Date.parse(f.to<today()?f.to:today())-start>=7*86400000){
    const marked=origin.xs.filter(x=>x.r.date.slice(0,10)<=f.to&&!excluded.has(xs[0].a.id+':'+(x.r.uid||x.i))&&S.knownResponse(x.r)&&Date.parse(x.r.date.slice(0,10))-start<=7*86400000);
    if(marked.length)samples.push({channel:origin.channel,ok:marked.some(x=>x.r.response==='有回应')})
   }
   for(let set of by(xs.filter(x=>Date.parse(f.to)-Date.parse(x.r.date.slice(0,10))<30*86400000),x=>x.r.project).values()){
    if(set.length>=3&&!set.some(x=>hasProgress(x.r)||x.r.outcome?.includes('暂缓'))&&set.some(x=>inRange(x.r.date)))stalled.push(set[0].a.name+' '+(set[0].d?.name||'')+' · '+set.length+' 次')
   }
  }
  const counts=[['对客沟通',sales.length,'对客'],['触达企业',reach,'企业'],['回应率 · 已标记 '+known+' 家',rate,'回应'],['有进展项目',progress||'未标记','进展'],['批量触达',bulk.length,'批量触达'],['关联待办',sales.reduce((n,x)=>n+S.tasksFor(x).length,0),'待办']];
  const insights=[...reasons].map(([k,xs])=>k+' '+xs.length+' 次').join('，')||'尚无已确认进展';
  const ratio=(source,key)=>[...by(source,key)].map(([k,xs])=>k+' '+(xs.some(x=>S.knownResponse(x.r))?size(xs.filter(x=>x.r.response==='有回应'))+'/'+size(xs.filter(x=>S.knownResponse(x.r))):'待确认')).join('，')||'暂无样本';
  const channels=[...by(samples,x=>x.channel)].map(([k,xs])=>k+' '+xs.filter(x=>x.ok).length+'/'+xs.length).join('，')||'暂无已标记且满 7 天的样本';
  return {counts,raw,review,projects,contracts,undated:f.channel&&f.channel!=='全部'?[]:undated,used,sales,notes,body,signed,insights,channels,stalled,industry:ratio(sales,x=>x.a.industry||'行业待补')}
 }
 function doc(f,r){return r.body.length?[f.style+'  /  '+f.from+' 至 '+f.to,...r.body].join('\n\n'):''}
 function sheets(text){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  ctx.font='16px "PingFang SC",sans-serif';
  let rows=[];
  for(let paragraph of text.split('\n')){
   let row='',w=0;
   for(let c of paragraph){const width=ctx.measureText(c).width;if(w+width>975){rows.push(row);row='';w=0}row+=c;w+=width}
   rows.push(row)
  }
  // Prefer a gap between entries so a company name doesn't end up on its own page.
  const pages=[],limit=22;
  for(let start=0;start<rows.length;){
   const left=rows.length-start,n=Math.ceil(left/limit);
   let end=start+Math.ceil(left/n);
   if(n>1){
    const min=start+Math.floor((end-start)*.7);
    for(let gap=0;gap<=limit;gap++){
     const split=[end+gap,end-gap].find(i=>i>=min&&i<=start+limit&&!rows[i]);
     if(split!==undefined){end=split;break}
    }
   }
   pages.push(rows.slice(start,end).join('\n'));
   start=end;while(start<rows.length&&!rows[start])start++
  }
  return pages.map((page,i)=>'<article class="sheet report-sheet"><div class="between"><h2>销售工作报告</h2>'+E(today())+'</div><div class="report-body">'+E(page)+'</div><div>'+(i+1)+' / '+pages.length+'</div></article>').join('')
 }
 async function copyField(field,button,label){
  const text=field.value;
  if(!text.trim()){field.focus();return toast('请先填写要复制的内容')}
  try{
   await navigator.clipboard.writeText(text);
   if(field.value===text&&button)button.textContent='已复制';
   toast('已复制'+label)
  }catch{
   field.focus();field.select();toast('已选中文字，请按 ⌘ C 或 Ctrl + C 复制')
  }
 }
 function copyList(box,notes){
  if(!notes.length){box.textContent='没有可复制的对客跟进，请检查日期、分类和勾选范围。';return}
  box.innerHTML=notes.map((x,i)=>'<div class="sale-line"><div><strong>'+E(x.company)+'</strong>'+info(x.when)+info(x.hasSummary?'对外摘要':'跟进正文')+'</div>'+
   '<textarea rows="2" aria-label="'+E(x.company+' '+x.when+' 跟进内容')+'">'+E(x.text)+'</textarea>'+
   '<button class="tint" data-copy-note="'+i+'">复制本条</button></div>').join('');
  box.onclick=e=>{
   const b=e.target.closest('[data-copy-note]');
   if(b)copyField($('textarea',b.parentElement),b,'本条跟进')
  };
  box.oninput=e=>{if(e.target.matches('textarea'))$('[data-copy-note]',e.target.parentElement).textContent='复制本条'}
 }
 function preview(f,r){
  const raw=r.notes.filter(x=>!x.hasSummary).length;
  const el=form('工作报告 · 预览与导出',
   '<div class="sale-choice"><div class="switch" role="group" aria-label="报告用途">'+
   '<button id="fullMode" aria-pressed="true" class="active">'+E(f.style)+'全文</button><button id="copyMode" aria-pressed="false">公司 CRM · 逐条复制</button></div>'+
   info('对客跟进 '+r.notes.length+' 条 · 优先使用对外摘要'+(raw?'，其中 '+raw+' 条使用跟进正文，请核对后分享。':''))+'</div>'+
   '<section id="fullReport"><label class="field"><textarea rows="15" id="reportText" aria-label="报告正文" placeholder="当前范围内没有可导出的内容，可调整日期或勾选记录。">'+E(doc(f,r))+'</textarea></label>'+
   '<div class="sale-choice"><button id="copyReport" class="primary">复制全文</button><button id="reportMD" class="tint">导出 Markdown</button><button id="asPDF" class="tint">A4 打印 / 保存 PDF</button>'+info('可直接修改全文，不会改动原记录。')+'</div><div id="miniPrint" hidden></div></section>'+
   '<section id="singleNotes" hidden><p>这里只列出已保存的跟进。可单独修改框内文字并复制到对应企业，不会改动报告全文和原记录。</p><div class="report-notes"></div></section>',null,'',1130);
  const field=$('#reportText',el),mini=$('#miniPrint',el);
  function mode(single){
   for(const [id,active] of [['fullMode',!single],['copyMode',single]]){
    const b=$('#'+id,el);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))
   }
   $('#fullReport',el).hidden=single;$('#singleNotes',el).hidden=!single;
   const box=$('.report-notes',el);
   if(single&&!box.hasChildNodes())copyList(box,r.notes)
  }
  $('#fullMode',el).onclick=()=>mode(false);$('#copyMode',el).onclick=()=>mode(true);
  const refresh=()=>{
   mini.hidden=true;mini.replaceChildren();
   const empty=!field.value.trim();
   for(const b of $$('#fullReport button',el))b.disabled=empty
  };
  field.oninput=refresh;refresh();
  $('#copyReport',el).onclick=()=>copyField(field,null,'报告全文');
  $('#reportMD',el).onclick=()=>download(f.style+'-'+f.from+'.md','# '+field.value,'text/markdown;charset=utf-8');
  $('#asPDF',el).onclick=()=>{
   const html=sheets(field.value);mini.innerHTML=html;mini.hidden=false;const target=$('#printview');target.innerHTML=html;target.hidden=false;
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
   f[k]=v;S.offset=0;if(k!=='style')excluded.clear();repaint()
  };
  if(!dayValid(f.from)||!dayValid(f.to)||f.from>f.to){root.textContent='请检查起止日期';return}
  const r=report(f);
  const shown=({对客:x=>x.r.kind==='对客沟通',回应:x=>x.r.kind==='对客沟通'&&S.knownResponse(x.r),进展:x=>x.d&&hasProgress(x.r)&&x.r.kind==='对客沟通',待办:x=>x.r.kind==='对客沟通'&&S.tasksFor(x).length,批量触达:x=>x.r.kind==='批量触达'})[f.metric];
  const subset=f.metric==='待核'?r.review:f.metric==='企业'?[...new Map([...r.sales].reverse().map(x=>[x.a.id,x])).values()].sort(S.newest):shown?r.used.filter(shown):r.raw;
  const metricName=({企业:'各企业最近一次对客沟通',对客:'对客沟通',回应:'已标记回应情况的沟通',进展:'有进展的项目沟通',批量触达:'批量触达',待办:'关联待办的沟通'})[f.metric];
  const project=f.project&&f.project!=='全部'&&companies.flatMap(a=>A(a.deals)).find(d=>d.uid===f.project);
  const filters=[f.industry,f.type,f.channel,project?.name].filter(v=>v&&v!=='全部');
  const check=f.metric==='待核',detail=check||metricName;
  root.innerHTML='<div class="sale-choice report-tools">'+btn('reportOut','预览与导出报告','primary')+btn('reportFiles','导出明细','tint')+
   btn('metric::待核',check?'查看全部明细':'日期或分类待核 '+r.review.length,check?'tint':'flat')+
   '<details><summary>筛选方案与归类</summary><div class="sale-choice">'+btn('savedReport','保存当前筛选')+btn('loadReport','载入筛选')+btn('historyReview','历史记录归类')+'</div></details>'+
   info((filters.length?filters.join(' · ')+'　':'')+'已选 '+r.used.length+' 条记录 · 对客跟进 '+r.notes.length+' 条'+(r.used.length<r.raw.length?' · 排除 '+(r.raw.length-r.used.length)+' 条':''))+'</div>'+
   '<div class="sale-kpis">'+r.counts.map(([k,v,m])=>'<button aria-pressed="'+(f.metric===m)+'" data-sale="metric::'+m+'">'+k+'<strong>'+E(v)+'</strong></button>').join('')+'</div>'+
   '<div class="block"><strong>个人业务进展</strong> · 已排除初始导入　'+E(r.insights)+
   (!r.signed||f.channel&&f.channel!=='全部'?'':'<p>'+E(r.signed)+'</p>')+
   '<p>行业回应企业 / 已标记企业　'+E(r.industry)+'</p><p>首次触达后 7 天内获回应 / 观察满 7 天且有标记　'+E(r.channels)+'</p>'+
   (r.stalled.length?'<p>近 30 天多次沟通，未确认进展　'+E(r.stalled.join('，'))+'</p>':'')+'</div>'+
   S.reportDetails(f,r.sales)+'<details><summary>项目变化与签约明细 · '+r.projects.length+' 组沟通</summary>'+r.projects.map(x=>{const {a,d}=x.rows[0];return line(S.accountLink(a)+(d?S.projectButton(a,d,'related-project'):''),E(x.text),btn('timeline:'+a.id+(d?':'+d.uid:''),d?'商机跟进':'全部跟进'))}).join('')+r.contracts.map(x=>line(S.accountLink(x.a),btn('contract:'+x.a.id+':'+x.a.agreements.indexOf(x.c),x.c.name+' · '+x.c.signed,'link entry-name'),btn('business:'+x.a.id,'商机与合同'))).join('')+r.undated.map(a=>line(S.accountLink(a),E(a.signedYear+' 年 · 日期待补'),btn('business:'+a.id,'签约详情'))).join('')+'</details>'+
   '<h3 id="reportRows" class="detail-list">'+(check?'日期或分类待核 · 未计入汇总':(metricName||'沟通明细')+' · 时间倒序')+(detail?'　'+btn('metric::全部','返回全部明细','link'):'')+'</h3>'+
   (detail?info('当前仅切换明细。汇总与导出仍按本页筛选和勾选范围计算。'):'')+
   list(subset,({a,r,i,key})=>line('<div class="line">'+(check?'':'<input type="checkbox" aria-label="纳入报告 · '+E(a.name)+'" data-include="'+E(key)+'" '+(excluded.has(key)?'':'checked')+'>')+S.accountLink(a)+'</div>'+info(r.date||'日期待补')+S.projectLink(a,r),S.logLink(a,r)+S.relatedTasks(a,r)+info([r.kind,r.channel,r.outcome,!S.tasksFor({a,r}).length&&S.taskText({a,r})].filter(Boolean).join(' · ')),S.isMeeting(r)?S.activityLinks(a,r,i):btn('review:'+a.id+':'+i,'沟通复盘','tint')+btn('log:'+a.id+':'+i,'编辑跟进')),'条','本期无匹配记录，可更换时间范围或核对未分类记录。');
  root.onchange=e=>{const key=e.target.dataset.include;if(key){e.target.checked?excluded.delete(key):excluded.add(key);const top=$('#stage').scrollTop;render();$('#stage').scrollTop=top}};
  S.actions.reportFiles=()=>form('导出明细',
   info(f.from+' 至 '+f.to+' · 按筛选与勾选范围导出')+
   '<h3>个人留存</h3><p>含沟通正文、参与人和关联待办，共 '+r.used.length+' 条。请留意其中的客户信息。</p>'+btn('reportCSV','下载个人明细 CSV','tint')+
   '<h3>对客沟通摘要</h3><p>从 '+r.sales.length+' 条对客沟通中，逐条选择摘要和待办。可先预览文件内容。</p>'+btn('jsonOut','预览与导出 JSON','tint'),null,'',580);
  S.actions.reportOut=()=>preview(f,r);S.actions.jsonOut=()=>S.jsonOut(f,r.sales);
  S.actions.reportCSV=()=>download('跟进明细-'+f.from+'.csv',csv([['跟进编号','企业编号','企业','日期','项目','参与人','分类','方式','沟通内容','客户回应','进展','关联待办与截止时间'],...r.used.map(({a,d,r})=>[r.uid,bareId(a.id),a.name,r.date,d?.name,r.participants,r.kind,r.channel,r.text,r.response,r.outcome,S.taskText({a,r})])]),'text/csv;charset=utf-8')
 };
 Object.assign(S.actions,{
  reportNew:()=>S.picker('记跟进',a=>S.log(a)),
  metric:(_,m)=>{S.filters.metric=S.filters.metric===m?'全部':m;S.offset=0;repaint();$('#reportRows')?.scrollIntoView({block:'start'})},
  savedReport:()=>{remember('reportFilter',{...S.filters,metric:'全部'});toast('已保存筛选')},
  loadReport:()=>{const r=read('reportFilter',null);if(!r)return toast('没有已保存的筛选');S.filters=r;excluded.clear();S.offset=0;repaint()},
  reportFilters:()=>{
   let f=S.filters;
   form('报告筛选',grid(input('industry','行业',f.industry,['全部',...uniq(companies.map(a=>a.industry)).sort()]),input('channel','沟通方式',f.channel,['全部',...S.channels]),input('type','商机类型',f.type,['全部',...S.dealKinds]),input('project','指定项目',f.project,['全部',...companies.flatMap(a=>A(a.deals).map(d=>[d.uid,a.name+' · '+d.name]))])),v=>{Object.assign(f,v);excluded.clear();S.offset=0;close();repaint()},'应用筛选')
  }
 });
 S.period=period;S.report=report
})(Sales);

// Compare like-for-like cohorts. Keep account, activity and project denominators separate.
((S)=>{
 const {info,btn,line}=S;
 const ratio=(n,d)=>d?N(Math.round(n*1000/d)/10)+'%（'+n+' / '+d+'）':'待观察';
 const span=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
 function contacts(a){
  return A(a.logs).map((r,i)=>({r,i})).filter(({r})=>personal(r)&&r.kind==='对客沟通'&&S.dayValid(r.date)&&r.date.slice(0,10)<=today()).sort((x,y)=>x.r.date.localeCompare(y.r.date))
 }
 function initial(a){
  const xs=contacts(a),first=xs[0]?.r.date.slice(0,10);
  const channels=uniq(xs.filter(x=>x.r.date.startsWith(first)).map(x=>x.r.channel||'未标记'));
  return {xs,first,channel:channels.length>1?'混合':channels[0]||'未标记'}
 }
 function stages(f,source){
  const range=f.to<today()?f.to:today(),steps=['初步接触','需求确认','方案沟通','技术评估','商务谈判','已签约'];
  const transitions=steps.slice(0,-1).map((label,j)=>({label,target:steps[j+1],rows:[],eligible:0,pass:0,early:0,skipped:0}));
  const decisions=[],unknown=[];
  const choose=(k,v)=>!f[k]||f[k]==='全部'||f[k]===v;
  const inside=t=>t>=f.from&&t<=range;
  for(const a of source){
   if(f.panel&&!panelIndex.get(f.panel)?.has(a.id)||!choose('industry',a.industry))continue;
   for(const [i,d] of A(a.deals).entries()){
    if(!choose('project',d.uid)||!choose('type',d.kind)||!S.match(a.name,a.id,d.name,d.product))continue;
    const base={a,d,i},all=S.parse(d.events),events=all.filter(e=>S.dayValid(e.day)&&e.day<=range).sort((x,y)=>x.day.localeCompare(y.day));
    if(!all.length||all.length!==all.filter(e=>S.dayValid(e.day)).length)unknown.push({...base,why:'缺少完整阶段日期'});
    const last=events.at(-1);
    if(last&&inside(last.day)&&['已签约','已关闭'].includes(last.stage)){
     const result=last.stage==='已签约'?'赢单':last.closedAs||d.closedAs||'分类待核';
     decisions.push({...base,result,why:last.day+' · '+result})
    }
    for(const [j,t] of transitions.entries()){
     const n=events.findIndex(e=>e.stage===t.label);
     if(n<0||!inside(events[n].day))continue;
     const start=events[n].day,follow=events.slice(n+1).filter(e=>span(start,e.day)<=30);
     const pass=follow.find(e=>e.stage===t.target);
     const skip=follow.some(e=>steps.indexOf(e.stage)>j+1);
     let result='';
     if(span(start,range)<30){result='未满 30 天';t.early++}
     else if(skip&&!pass){result='跳级，单列';t.skipped++}
     else{
      t.eligible++;
      if(pass){result=pass.day+' 进入'+t.target;t.pass++}
      else result=follow.some(e=>e.stage==='暂缓')?'暂缓':follow.some(e=>steps.indexOf(e.stage)>=0&&steps.indexOf(e.stage)<j)?'退回':'窗口内未进入'
     }
     t.rows.push({...base,why:start+' · '+result})
    }
   }
  }
  return {transitions,decisions,unknown,wins:decisions.filter(x=>x.result==='赢单').length,lost:decisions.filter(x=>x.result==='输单').length}
 }
 function detail(f,sales){
  const rows=new Map();
  for(const x of sales){if(!rows.has(x.a))rows.set(x.a,[]);rows.get(x.a).push(x)}
  let marked=0,yes=0,eligible=0,met=0,young=0;
  const proofs=[],cohort=[];
  const end=f.to<today()?f.to:today();
  for(const [a,xs] of rows){
   const has=xs.some(x=>S.knownResponse(x.r)),ok=xs.some(x=>x.r.response==='有回应');
   if(has)marked++;if(ok)yes++;
   proofs.push(line(S.accountLink(a),E((ok?'有回应':has?'无回应':'未标记')+' · '+xs.length+' 次'),btn('timeline:'+a.id,'查记录','link')));
   const {xs:all,first,channel}=initial(a);
   if(!first||first<f.from||first>end||!xs.some(x=>x.r.date.startsWith(first)))continue;
   const again=all.find(x=>x.r.date.slice(0,10)>first&&x.r.date.slice(0,10)<=end&&!S.excluded.has(a.id+':'+(x.r.uid||x.i)))?.r.date.slice(0,10);
   const mature=span(first,end)>=30,hit=again&&span(first,again)<=30;
   if(mature){eligible++;if(hit)met++}else young++;
   cohort.push(line(S.accountLink(a),E(channel+' · 首次 '+first+' · '+(!mature?'观察未满':hit?'再次 '+again:'30 天内未再沟通')),btn('timeline:'+a.id,'查记录','link')))
  }
  const section=(title,html)=>'<details class="wb-history"><summary>'+E(title)+'</summary>'+html+'</details>';
  let view=section('回应标记覆盖率 '+ratio(marked,rows.size)+'　未标记 '+(rows.size-marked)+' 家　回应率 '+ratio(yes,marked),proofs.join('')||info('本期暂无对客记录'))+
   section('首次沟通后 30 天内再次沟通 '+ratio(met,eligible)+'　观察未满 '+young+' 家',info('首次记录按全库个人对客日期确定。首日符合筛选的企业按自然日计，后续沟通可跨渠道。')+cohort.join(''));
  if(f.channel&&f.channel!=='全部')return view+info('按渠道查看沟通时，项目阶段和赢单率不按渠道分摊。');
  const x=stages(f,companies);
  const links=items=>items.map(({a,d,i,why})=>line(S.accountLink(a),S.projectButton(a,d)+' '+info(why),btn('timeline:'+a.id+':'+d.uid,'商机跟进','link'))).join('');
  view+=section('赢单率 '+ratio(x.wins,x.wins+x.lost)+'　赢单 '+x.wins+' 个　输单 '+x.lost+' 个　其他关闭 '+(x.decisions.length-x.wins-x.lost)+' 个',info('按期末前最后一次阶段变动判断。采购取消、重复及其他关闭单列。')+links(x.decisions));
  view+=section('阶段推进 · 首次进入后 30 天　记录不完整 '+x.unknown.length+' 个',info('按实际进入时间统计。未满观察期、跳级单列，暂缓和退回保留在已观察样本中。')+
   x.transitions.map(t=>section(t.label+' → '+t.target+'　'+ratio(t.pass,t.eligible)+'　未满期 '+t.early+' · 跳级 '+t.skipped,links(t.rows)||info('暂无符合条件的阶段记录'))).join('')+links(x.unknown));
  return view
 }
 function groups(xs){
  const by=new Map();
  for(const x of xs){
   const {a,d,r}=x,key=[a.industry||'行业待补',A(a.sources)[0]||'来源待补',a.headcount||'人数待补'].join(' · ');
   if(!by.has(key))by.set(key,{list:new Set(),known:new Set(),yes:new Set(),projects:new Map(),n:0});
   const v=by.get(key);v.list.add(a);v.n++;
   if(S.knownResponse(r))v.known.add(a);
   if(r.response==='有回应')v.yes.add(a);
   if(d?.uid){const k=a.id+'|'+d.uid;v.projects.set(k,{a,d,pass:S.reviewProgress(r).length>0||v.projects.get(k)?.pass})}
  }
  return '<details class="wb-history"><summary>按行业、来源与人数核对 · '+by.size+' 组</summary>'+info('项目按本期有个人沟通的商机去重。项目进展取明确标记，样本少时只看个案。')+
   [...by].sort((a,b)=>b[1].n-a[1].n).map(([key,b])=>{
    const ps=[...b.projects.values()];
    return '<details><summary>'+E(key)+'　'+b.n+' 次 · 回应 '+ratio(b.yes.size,b.known.size)+' · 项目进展 '+ratio(ps.filter(x=>x.pass).length,ps.length)+(b.list.size<3?' · 样本较少':'')+'</summary>'+
    [...b.list].map(a=>line(S.accountLink(a),E(ps.filter(x=>x.a===a).map(x=>x.d.name+(x.pass?' · 有进展':' · 待核')).join('，')||'企业级记录'),btn('timeline:'+a.id,'查记录','link'))).join('')+'</details>'
   }).join('')+'</details>'
 }
 Object.assign(S,{initial,stageStats:stages,reportDetails:detail,growthGroups:groups})
})(Sales);


// Period reviews use calendar days, independent of the report's temporary checkboxes.
((S)=>{
 const {dayValid,knownResponse,newest,isMeeting}=S;
 const stamp=d=>d.toISOString().slice(0,10);
 const add=(date,n)=>stamp(new Date(Date.parse(date)+n*86400000));
 const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
 const dateOf=r=>r.date.slice(0,10);
 function reviewPeriod(span,anchor,now=today()){
  if(!dayValid(anchor)||anchor.length!==10||anchor<'0101-01-01'||anchor>'9998-12-31')return null;
  const d=new Date(anchor),m=({月度:1,季度:3,年度:12})[span];
  const start=n=>m?stamp(new Date(Date.UTC(d.getUTCFullYear(),(Math.floor(d.getUTCMonth()/m)+n)*m,1))):
   add(anchor,7*n-(d.getUTCDay()+6)%7);
  const from=start(0),next=start(1),prior=start(-1),end=add(next,-1),to=end<now?end:now;
  const last=to<end&&days(from,to)<days(prior,from)?add(prior,days(from,to)):add(from,-1);
  return {span,from,to,prior,last,end,next,live:from<=now&&end>=now}
 }
 function group(rows,key){
  const sets=new Map();
  for(const x of rows){
   const k=key(x);
   if(!sets.has(k))sets.set(k,[]);
   sets.get(k).push(x)
  }
  return sets
 }
 const account=x=>x.a.id;
 const byProject=x=>JSON.stringify([x.a.id,x.r.project||'']);
 const unique=xs=>[...group(xs,account).values()].map(set=>set[0]);
 const progress=r=>split(r.outcome||'').filter(v=>S.outcome.includes(v)&&!['无进展','暂缓'].includes(v));
 const verified=r=>r.ownVerified==='已核对本人原话'&&!!r.meeting;
 const hasNotes=r=>[r.strength,r.improve,r.question,r.reply].some(t=>str(t).trim());
 function counts(xs){
  return {touches:xs.length,reach:new Set(xs.map(account)).size,meetings:xs.filter(x=>isMeeting(x.r)).length,
   known:unique(xs.filter(x=>knownResponse(x.r))).length,yes:unique(xs.filter(x=>x.r.response==='有回应')).length,
   moved:unique(xs.filter(x=>progress(x.r).length)).length}
 }
 function breakdown(xs,key){
  return [...group(xs,key)].map(([name,rows])=>({name,rows,...counts(rows)})).sort((a,b)=>b.touches-a.touches||b.reach-a.reach)
 }
 // Count a stage change only from dated deal history. Never substitute the current stage
 // for a past one, or infer a win from an activity checkbox or a proposed closing date.
 function movement(a,d,from,to){
  const dateOfEvent=e=>e.day.slice(0,10);
  const history=S.parse(d.events).filter(e=>e&&dayValid(e.day)&&dateOfEvent(e)<=to).sort((l,r)=>l.day.localeCompare(r.day));
  const events=history.filter(e=>dateOfEvent(e)>=from);
  if(!events.length)return;
  const first=events[0],last=events.at(-1),start=first.was||history[history.indexOf(first)-1]?.stage;
  const stages=['初步接触','需求确认','方案沟通','技术评估','商务谈判'];
  const created=!start&&first.was==='';
  const won=last.stage==='已签约',closed=last.stage==='已关闭',lost=closed&&last.closedAs==='输单';
  const base=start||first.stage;
  const advanced=!!(start||created)&&stages.includes(base)&&stages.indexOf(last.stage)>stages.indexOf(base);
  const path=[start|| (created?'新建':'期初未知'),...events.map(e=>e.stage||'阶段待核')].join(' → ');
  return {a,d,created,advanced,won,closed,lost,day:dateOfEvent(last),path:path+(closed?'（'+(last.closedAs||'未注明原因')+'）':'')}
 }
 // A contract can contain both renewal and new business. Group actual
 // line amounts by kind and currency and keep missing amounts separate.
 function signed(rows){
  const totals=new Map();
  let missing=0;
  for(const {lines} of rows)for(const l of lines){
   const k=(l.kind||'业务未分')+' / '+(str(l.currency).trim().toUpperCase()||'币种未填');
   const amount=str(l.amount).trim();
   if(!/^\d{1,13}(?:\.\d{1,2})?$/.test(amount)){missing++;continue}
   totals.set(k,(totals.get(k)||0)+Math.round(Number(amount)*100))
  }
  return {rows:rows.sort((a,b)=>b.c.signed.localeCompare(a.c.signed)),reach:new Set(rows.map(account)).size,
   amounts:[...totals].map(([k,n])=>k+' '+N(n/100)),missing}
 }
 function summarize(xs,from,to,firsts,changes){
  xs.sort(newest);
  const accounts=[...group(xs,account).values()],initial=[],repeat=[],again=[],gaps=[];
  const mature=[],back=[],missing=[],month=[],withinMonth=[];
  for(const rows of accounts){
   const first=firsts.get(rows[0].a.id),dates=uniq(rows.map(x=>dateOf(x.r))).reverse();
   if(first===dates[0]){
    initial.push(rows.at(-1));
    if(days(first,to)>=7){
     mature.push(rows[0]);
     const second=dates.find(date=>date>first);
     if(days(first,to)>=30){
      month.push(rows[0]);
      if(second&&days(first,second)<=30)withinMonth.push(rows[0])
     }
     if(second&&days(first,second)<=7)back.push(rows[0]);
     else missing.push(rows[0])
    }
   }
   if(dates.length>1){
    repeat.push(...rows);
    again.push(rows[0]);
    for(let i=1;i<dates.length;i++)gaps.push(days(dates[i-1],dates[i]))
   }
  }
  const meetings=xs.filter(x=>isMeeting(x.r)),notes=meetings.filter(x=>verified(x.r)&&hasNotes(x.r));
  const pairs=notes.filter(x=>str(x.r.question).trim()&&str(x.r.reply).trim());
  const stopped=unique(xs.filter(x=>split(x.r.outcome||'').some(t=>['暂缓','无进展'].includes(t))));
  const progressRows=xs.filter(x=>progress(x.r).length),answered=xs.filter(x=>x.r.response==='有回应');
  const deals=xs.filter(x=>x.d),projects=group(deals,byProject);
  const met=[],continued=[];
  for(const rows of projects.values()){
   const meeting=rows.findLast(x=>isMeeting(x.r));
   if(!meeting)continue;
   met.push(meeting);
   if(dateOf(rows[0].r)>dateOf(meeting.r))continued.push(rows[0])
  }
  const gap=gaps.length?(gaps.reduce((s,n)=>s+n,0)/gaps.length).toFixed(1)+' 天':'—';
  const sorted=changes.sort((x,y)=>y.day.localeCompare(x.day)),bd=sorted.filter(x=>x.d.kind==='新签');
  const decisions=rows=>({created:rows.filter(x=>x.created).length,advanced:rows.filter(x=>x.advanced).length,
   won:rows.filter(x=>x.won).length,lost:rows.filter(x=>x.lost).length,other:rows.filter(x=>x.closed&&!x.lost).length});
  const totals=counts(xs);
  const metrics={
   '跟进企业':[totals.reach,accounts.map(xs=>xs[0])],'首次沟通':[initial.length,initial],
   '对客沟通':[xs.length,xs],'会议':[meetings.length,meetings],'标记进展':[totals.moved,unique(progressRows)],
   '暂缓或无进展':[stopped.length,stopped],
   '有回应':[totals.known?totals.yes+' / '+totals.known:'—',unique(answered)],
   '会后继续沟通':[met.length?continued.length+' / '+met.length:'—',continued],
   '多日跟进':[again.length,again],'户均跟进':[accounts.length?(xs.length/accounts.length).toFixed(1)+' 次':'—',accounts.slice().sort((a,b)=>b.length-a.length).flat()],
   '同一企业平均间隔':[gap,repeat],'已核对问答':[pairs.length,pairs],'已核对复盘':[notes.length,notes],
   '首周未再沟通':[missing.length,missing],'30 天内再次沟通':[month.length?withinMonth.length+' / '+month.length:'—',withinMonth],'未关联商机':[xs.length-deals.length,xs.filter(x=>!x.d)]
  };
  return {xs,from,to,metrics,initial,accounts,again,met,continued,mature,back,missing,month,projects,notes,pairs,progressRows,
   ...totals,changes:sorted,bd:decisions(bd),results:decisions(sorted)}
 }
 function reviewData(source,period,f={}){
  const {from,to,prior,last,span}=period,now=[],before=[],untyped=[],undated=[],other={},firsts=new Map();
  const contracts=[],earlier=[];
  const changes=[],previous=[],filtered=f.category&&f.category!=='全部';
  const type=d=>!f.type||f.type==='全部'||(f.type==='未关联'?!d:d?.kind===f.type);
  for(const a of source){
   if(!A(a.logs).length&&!A(a.deals).length&&!A(a.agreements).length)continue;
   const projects=new Map(A(a.deals).filter(d=>d.uid).map(d=>[d.uid,d]));
   const matched=new Set(),pastMatched=new Set();
   const company=[a.name,a.id,a.brand,...A(a.aliases),a.industry];
   for(const [i,r] of A(a.logs).entries()){
    if(!personal(r))continue;
    const valid=dayValid(r.date),date=valid?dateOf(r):'';
    if(valid&&date>to)continue;
    if(valid&&r.kind==='对客沟通'&&(!firsts.has(a.id)||firsts.get(a.id)>date))firsts.set(a.id,date);
    if(valid&&(date<prior||date>last&&date<from))continue;
    const d=projects.get(r.project);
    if(!type(d)||filtered&&(!isMeeting(r)||f.category!=='全部会议'&&r.category!==f.category))continue;
    if(!S.match(...company,d?.name,d?.product,r.text,r.summary,r.participants,r.channel,r.outcome,r.question,r.reply,r.strength,r.improve))continue;
    const x={a,r,i,d};
    if(!valid){undated.push(x);continue}
    if(r.kind==='对客沟通'){
     (date>=from?now:before).push(x);
     if(d)(date>=from?matched:pastMatched).add(d)
    }else if(date>=from){
     if(!r.kind||r.kind==='待归类')untyped.push(x);
     else if(S.kinds.includes(r.kind))other[r.kind]=(other[r.kind]||0)+1
    }
   }
   // A meeting filter cannot identify how much of a contract came from that meeting.
   if(!filtered)for(const [i,c] of A(a.agreements).entries()){
    if(!personal(c)||!dayValid(c.signed))continue;
    const day=c.signed.slice(0,10),d=projects.get(c.deal);
    if(day>to||day<prior||day>last&&day<from||d&&!personal(d)||!type(d))continue;
    if(!S.match(...company,d?.name,d?.product,c.name))continue;
    const lines=S.parse(c.lines).filter(l=>l&&typeof l==='object');
    (day>=from?contracts:earlier).push({a,c,i,d,lines:lines.length?lines:[{}]})
   }
   for(const d of projects.values()){
    if(!personal(d)||!type(d)||!d.events)continue;
    const match=!filtered&&S.match(...company,d.name,d.product);
    for(const [start,end,links,dest] of [[from,to,matched,changes],[prior,last,pastMatched,previous]]){
     if(!match&&!links.has(d))continue;
     const change=movement(a,d,start,end);
     if(change)dest.push(change)
    }
   }
  }
  const data=summarize(now,from,to,firsts,changes),prev=summarize(before,prior,last,firsts,previous);
  data.signed=signed(contracts);prev.signed=signed(earlier);
  const industries=breakdown(now,x=>x.a.industry||'行业未填'),channels=breakdown(now,x=>x.r.channel||'方式未填');
  const rhythm=[];
  for(let start=from;start<=to;){
   const date=new Date(start),end=span==='周度'?start:span==='月度'?add(start,(7-date.getUTCDay())%7):
    stamp(new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+(span==='年度'?3:1),0)));
   const stop=end<to?end:to;
   const rows=now.filter(x=>dateOf(x.r)>=start&&dateOf(x.r)<=stop);
   const name=span==='周度'?'周'+'日一二三四五六'[date.getUTCDay()]+' '+start.slice(5):
    span==='月度'?start.slice(5)+' 至 '+stop.slice(5):span==='年度'?'第 '+(date.getUTCMonth()/3+1)+' 季度':(date.getUTCMonth()+1)+' 月';
   rhythm.push({name,rows,...counts(rows)});
   start=add(stop,1)
  }
  // All feedback and tasks here are live, tied to exact source activities, never backdated.
  const open=[];
  if(period.live)for(const rows of data.accounts){
   const a=rows[0].a,ids=new Set(rows.map(x=>x.r.uid).filter(Boolean));
   for(const [n,t] of A(a.tasks).entries())if(personal(t)&&!t.done&&ids.has(t.activity))
    open.push({a,n,t,title:t.title,date:t.date,time:t.time,p:t.project});
   for(const w of A(a.feedbacks))if(personal(w)&&ids.has(w.activity)&&!['已完成','已取消'].includes(w.state))
    open.push({a,w,title:w.label,date:w.remind||w.promised,p:w.project})
  }
  open.sort((x,y)=>((x.date||'9999')+(x.time||'24:00')).localeCompare((y.date||'9999')+(y.time||'24:00')));
  // Only suggest reviewing a next step on an active project. Check all of its
  // commitments, including ones created separately from the matched activity.
  const unplanned=[];
  if(period.live)for(const rows of data.projects.values()){
   const {a,d}=rows[0];
   if(!personal(d)||S.blocked(a)||!['初步接触','需求确认','方案沟通','技术评估','商务谈判'].includes(d.stage))continue;
   const latest=rows.find(x=>split(x.r.outcome||'').some(t=>S.outcome.includes(t)));
   if(!latest||!progress(latest.r).length||split(latest.r.outcome).some(t=>['暂缓','无进展'].includes(t)))continue;
   if(d.reviewAt>=to||d.next&&d.date>=to||A(a.tasks).some(t=>personal(t)&&!t.done&&t.project===d.uid))continue;
   if(S.waits(a).some(w=>w.project===d.uid&&!['已完成','已取消'].includes(w.state)))continue;
   unplanned.push(latest)
  }
  const priorNotes=group(prev.notes.filter(x=>x.d),byProject);
  const paired=data.notes.filter(x=>x.d&&priorNotes.has(byProject(x))).map(x=>[x,priorNotes.get(byProject(x))[0]]);
  return {period,data,prev,open,unplanned,paired,industries,channels,rhythm,untyped:untyped.sort(newest),undated,other}
 }
 Object.assign(S,{reviewPeriod,reviewData,reviewVerified:verified,reviewProgress:progress})
})(Sales);
