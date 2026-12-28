
'use strict';
((S)=>{
 const {input,grid,btn,form,info,line,getX,uid}=S;
 const {contactName,contactOpts,contacts}=S;
 async function persistLog(a,ch,r,ps,book,attachment,analysis=[],priorRev){
  if(!book.ready())throw Error('请先确认或取消正在编辑的联系人');
  if(book.changed())ch.contacts=ps;
  const speakers=attachment?.speakers()||[],text=attachment?.text();
  if(text?.trim()){
   // Only replace links added by this meeting. Preserve independently entered participants.
   const previous=attachment.previousLinks, speakerLinks={};
   const involved=ps.filter(p=>speakers.some(s=>s.role==='customer'&&s.pid===p.pid));
   if(involved.length)ch.contacts=ps;
   const sync=(key,values)=>{
    if(!values.length&&!A(previous[key]).length)return;
    const keep=split(r[key]||'').filter(v=>!A(previous[key]).includes(v));
    speakerLinks[key]=uniq(values.filter(v=>!keep.includes(v)));
    r[key]=keep.concat(speakerLinks[key]).join('、')
   };
   sync('people',involved.map(p=>p.pid));
   const manual=split(r.participants||'').filter(n=>!A(previous.participants).includes(n));
   sync('participants',involved.filter(p=>!manual.some(n=>norm(n)===norm(p.name))).map(contactName));
   await api('/api/meeting',{op:'link',account:a.id,rev:a.rev,activity:r.uid,changes:ch,text,speakers,speakerLinks,analysis,priorRev})
  }else await patch(a,ch);
  await reload()
 }
 S.persistLog=persistLog;
 S.actions.contactLog=(a,n)=>S.quickLog(a,-1,'',+n);
 S.quickLog=function(a,i=-1,project='',person=-1,start='log'){
  i=Number(i);
  const r=A(a.logs)[i]||{},ps=contacts(a),tasks=A(a.tasks).map(t=>({...t})),chosen=split(r.people||'');
  const associated=tasks.map((t,n)=>({t,n})).filter(({t})=>personal(t)&&(!t.done||r.uid&&t.activity===r.uid));
  const taskRow=t=>'<div class="taskRow">'+grid(input('task','待办事项',t.title),input('deadline','截止日期',t.date,'date'),input('time','截止时间',t.time,'time'))+'<button class="link" type="button">移除</button></div>';
  const n=rows.findIndex(x=>x.id===a.id),nextAccount=n<0?null:rows.slice(n+1).find(x=>isCo(x)&&!x.trash);
  if(i>=0&&!A(a.logs)[i])throw Error('跟进已变化，请重新打开');
  const meeting=S.isMeeting(r)||start==='newMeeting';
  const tabs=[['log','跟进与待办'],['review',meeting?'会议复盘':'沟通复盘'],['raw','会议原文'],['chain','决策链']];
  const el=form(a.name+' · '+(meeting?(i<0?'记会议':'会议详情'):(i<0?'记跟进':'跟进详情')),
   '<div class="activity-tabs" role="group" aria-label="本次沟通">'+tabs.map(([k,label])=>'<button type="button" data-log-tab="'+k+'">'+label+'</button>').join('')+'</div>'+
   '<div id="activityContext" hidden></div><section data-log-pane="log">'+
   grid(input('text',meeting?'会议主题与跟进记录':'跟进记录',r.text,'area'),input('date','发生日期',r.date?.slice(0,10)||today(),'date'),input('channel','沟通方式',start==='newMeeting'?'会议':r.channel,['',...S.channels]))+S.projectChoice(a,r.project||project||(i<0?S.soleProject(a):''))+
   (personal(r)?S.waitField(r):info('初始导入 · 不计入个人统计'))+
   '<div class="sale-choice"><label class="check"><input type="checkbox" id="withTasks">添加待办</label></div>'+
   '<div id="taskBox" hidden><div id="taskRows"></div><button id="moreTask" class="tint">＋ 再加一项</button></div>'+
   (associated.length?'<details '+(i>=0||current==='today'?'open':'')+'><summary>已有待办 · 勾选完成</summary>'+associated.map(({t,n})=>'<label class="check"><input type="checkbox" data-check="'+n+'" '+(t.done?'checked':'')+'>'+E([t.date,t.time,t.title].filter(Boolean).join(' '))+'</label>').join('')+'</details>':'')+
   '<details '+(person>=0||i>=0?'open':'')+'><summary>客户联系人、信息来源与本次进展</summary>'+S.directory+'<div class="sale-choice" id="attendance"></div>'+
   grid(input('occurred','发生时间',r.date?.slice(11)||'','time'),input('participants','其他参与人 / 职能',r.participants),input('sourcePerson','信息来自',r.sourcePerson,[['','未指定'],...contactOpts(ps)]),input('sourceLabel','来源补充',r.sourceLabel),input('kind','活动类型',r.kind||(i<0?'对客沟通':'待归类'),S.kinds),input('response','客户回应',r.response,S.answers))+
   '<div class="sale-choice">'+S.outcome.slice(1).map(x=>'<label class="check"><input type="checkbox" data-progress="'+x+'" '+(split(r.outcome||'').includes(x)?'checked':'')+'>'+x+'</label>').join('')+'</div></details>'+
   '<details><summary>报告摘要与外部企业编号</summary>'+grid(input('external','外部企业编号',r.external),input('summary','对外摘要',r.summary,'area'))+'</details></section>'+S.meetingPanes(r),
   async(v,root)=>{
    const {attachment,analysis,priorRev}=editor.prepare();
    // Keep historical values (including custom channels and empty dates) intact
    // when only editing the review, transcript or assessments.
    if(i>=0&&logState()===initialLog){
     const updates=Object.fromEntries(Object.entries(S.data(reviewPane)).filter(([k,value])=>value!==initialReview[k]));
     if(!attachment&&!book.changed()&&!Object.keys(updates).length){close();return}
     const item={...r,...updates,uid:r.uid||uid('ACT')};
     if(attachment&&!item.channel)item.channel='会议';
     await persistLog(a,{logs:S.replace(a,'logs',i,item)},item,ps,book,attachment,analysis,priorRev);
     close();toast(meeting||attachment?'会议已保存':'跟进已保存');return
    }
    if(!v.text||!S.dayValid(v.date)){editor.show('log');getX(root,!v.text?'text':'date').focus();throw Error('请填写跟进记录并核对日期')}
    if(v.occurred)v.date+=' '+v.occurred;delete v.occurred;
    const who=$$('[data-part]:checked',root).map(t=>ps[+t.dataset.part]);
    const source=ps.find(p=>p.pid===v.sourcePerson);
    for(const k of ['task','deadline','time'])delete v[k];
    const item={...r,...v,uid:r.uid||uid('ACT'),people:uniq([...chosen.filter(id=>!ps.some(p=>p.pid===id)),...who.map(p=>p.pid)]).join('、'),outcome:$$('[data-progress]:checked',root).map(t=>t.dataset.progress).join('、')};
    // Speaker-managed participants are added back by persistLog using their
    // current names. Treating them as manual contacts leaves stale roles behind.
    if(!item.participants||item.participants===A(a.contacts).filter(p=>chosen.includes(p.pid)).map(contactName).join('、')){
     item.participants=who.filter(p=>!A(attachment?.previousLinks.people).includes(p.pid)).map(contactName).join('、')
    }
    const priorSource=A(a.contacts).find(p=>p.pid===r.sourcePerson);
    if(priorSource&&item.sourceLabel===contactName(priorSource))item.sourceLabel='';
    if(source&&!item.sourceLabel)item.sourceLabel=contactName(source);
    if(attachment?.text().trim()&&!item.channel)item.channel='会议';
    const ch={logs:S.replace(a,'logs',i,item)};
    let linked;try{linked=S.applyProject(root,a,item,ch)}catch(e){editor.show('project');throw e}
    if(source||who.length)ch.contacts=ps;
    const updated=tasks.map(t=>({...t}));
    for(const t of $$('[data-check]',root))updated[+t.dataset.check].done=t.checked;
    if($('#withTasks',root).checked)for(const row of $$('.taskRow',root)){
     const {task,deadline,time}=S.data(row);
     if(!task||time&&!deadline){editor.show('log');getX(row,!task?'task':'deadline').focus();throw Error('请填写待办事项，指定时间时也请填写日期')}
     updated.push({uid:uid('TSK'),title:task,date:deadline,time,activity:item.uid,project:item.project,done:false})
    }
    if(JSON.stringify(updated)!==JSON.stringify(tasks))ch.tasks=updated;
    const first=updated.find(t=>t.activity===item.uid&&!t.done);
    if(updated.some(t=>t.activity===item.uid)){item.next=first?.title||'';item.due=first?.date||''}
    const advance=goNext;goNext=false;
    await persistLog(a,ch,item,ps,book,attachment,analysis,priorRev);close();toast((meeting||attachment?'会议已保存':'跟进已保存')+(linked?'，'+linked:''));
    if(advance&&get(nextAccount.id))S.quickLog(get(nextAccount.id))
   },'保存本次修改',980);
  const book=S.contactDirectory(el,a,ps);
  el.classList.add('activity-editor');
  if(meeting||start==='raw'||start==='chain')el.classList.add('meeting-editor');
  $('.bottom',el).insertAdjacentHTML('afterbegin','<small class="save-hint">切换页签保留输入，保存时一起更新　⌘ / Ctrl + Enter</small>');
  const editor=S.bindMeeting(el,a,r,i,ps,book,start==='newMeeting'?'log':start);
  const drawAttendance=ids=>{
   $('#attendance',el).innerHTML=ps.map((p,n)=>'<label class="check"><input type="checkbox" data-part="'+n+'" '+(ids.includes(p.pid)?'checked':'')+'>'+E(contactName(p))+'</label>').join('');
   const source=getX(el,'sourcePerson'),value=source.value;
   source.innerHTML=[['','未指定'],...contactOpts(ps)].map(([k,v])=>Opt(k,v,k===value)).join('')
  };
  drawAttendance([...chosen,ps[person]?.pid]);
  book.onChange((p,added)=>{
   const ids=$$('[data-part]:checked',el).map(t=>ps[+t.dataset.part].pid);
   if(added)ids.push(p.pid);
   drawAttendance(ids);editor.refresh(p)
  });
  S.initWait(el);
  if(r.sentBatch)getX(el,'external').disabled=true;
  const add=()=>{$('#taskRows',el).insertAdjacentHTML('beforeend',taskRow({}));const t=$$('.taskRow',el).at(-1);$('button',t).onclick=()=>{t.remove();if(!$('.taskRow',el))$('#withTasks',el).click()};$('input',t).focus()};
  $('#withTasks',el).onchange=e=>{$('#taskBox',el).hidden=!e.target.checked;if(e.target.checked&&!$('.taskRow',el))add()};
  $('#moreTask',el).onclick=add;
  const reviewPane=$('[data-log-pane="review"]',el),initialReview=S.data(reviewPane);
  const logState=()=>JSON.stringify($$('[data-log-pane="log"] :is(input,textarea,select)',el)
   .map(t=>t.type==='checkbox'||t.type==='radio'?t.checked:t.value));
  const initialLog=i>=0?logState():null;
  const ok=$('#ok',el);let goNext=false;
  if(i<0&&nextAccount){
   ok.insertAdjacentHTML('beforebegin','<button class="tint" id="nextLog" title="'+E(nextAccount.name)+'">保存并记下一家</button>');
   $('#nextLog',el).onclick=()=>{if(!ok.disabled){goNext=true;ok.click();goNext=false}}
  }
  el.onkeydown=e=>{if(!e.isComposing&&(e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();ok.click()}};
  if(start==='log'||start==='newMeeting')getX(el,'text').focus({preventScroll:true});
  return editor.ready
 };
})(Sales);


((S)=>{
 const {input,btn,form,info,line,download}=S;
 S.tasksFor=({a,r})=>r.uid?A(a.tasks).filter(t=>personal(t)&&t.activity===r.uid):[];
 S.taskText=x=>{
  const tasks=S.tasksFor(x);
  return tasks.length?tasks.map(t=>[t.done?'已完成':'待办',t.date||'时间待定',t.time,t.title].filter(Boolean).join(' ')).join('；'):[x.r.due,x.r.next].filter(Boolean).join(' ')
 };
 S.jsonOut=(f,sales)=>{
  const items=sales.filter(x=>x.r.uid);
  if(!items.length)return toast('本期没有可导出的对客沟通，请核对日期和分类并保存跟进');
  const el=form('对客沟通 · JSON 导出',
   '<p>仅导出勾选的摘要和待办。请核对摘要中的个人信息，会议原文和复盘字段不会自动加入。</p>'+
   (items.length<sales.length?info('另有 '+(sales.length-items.length)+' 条历史记录没有跟进编号，编辑保存后可导出。'):'')+
   '<div class="sale-choice"><button id="includeText" class="tint">用跟进正文补齐空摘要</button><button id="includeTasks">勾选全部待办</button></div>'+
   items.map(({a,r,d},i)=>'<div class="record" data-out="'+i+'"><label class="check"><input type="checkbox" class="include" '+(r.summary?'checked':'')+'>'+E([r.date,a.name,d?.name].filter(Boolean).join(' · '))+'</label><textarea rows="2" placeholder="填写允许导出的摘要">'+E(r.summary)+'</textarea>'+
    S.tasksFor({a,r}).map((t,j)=>'<label class="check"><input type="checkbox" data-task="'+j+'">'+E([t.date,t.time,t.title].filter(Boolean).join(' '))+'</label>').join('')+'</div>').join('')+
   '<h3>文件预览</h3><pre class="proof" id="jsonPreview"></pre>',
   ()=>{const records=refresh();if(!records.length)throw Error('请勾选记录并填写对外摘要');download('跟进-'+f.from+'-'+f.to+'.json',$('#jsonPreview',el).textContent);dirty=false},'下载 JSON');
  function refresh(){
   const entries=[];
   for(const row of $$('[data-out]',el)){
    let {a,r,d}=items[+row.dataset.out],summary=$('textarea',row).value.trim();
    if(!$('.include',row).checked||!summary)continue;
    const tasks=$$('[data-task]:checked',row).map(t=>S.tasksFor({a,r})[+t.dataset.task]).map(t=>({id:t.uid,title:t.title,date:t.date||null,time:t.time||null,done:t.done}));
    entries.push({activityId:r.uid,version:Number(r.version||1),accountId:bareId(a.id),accountName:a.name,externalAccountId:r.external||undefined,project:d?.name,date:r.date,channel:r.channel,summary,outcome:r.outcome,tasks})
   }
   $('#jsonPreview',el).textContent=JSON.stringify({schemaVersion:1,from:f.from,to:f.to,items:entries},null,2);
   return entries
  }
  el.oninput=e=>{if(e.target.matches('textarea'))$('.include',e.target.closest('[data-out]')).checked=true;refresh()};
  $('#includeText',el).onclick=()=>{for(const row of $$('[data-out]',el)){let t=$('textarea',row);if(!t.value.trim())t.value=items[+row.dataset.out].r.text;$('.include',row).checked=true}refresh()};
  $('#includeTasks',el).onclick=()=>{$$('[data-task]',el).forEach(t=>t.checked=true);refresh()};
  refresh()
 };
 const conference=x=>S.isMeeting(x.r);
 const order=S.newest;
 const row=({a,r,i,d})=>line(S.accountLink(a)+info([r.date,d?.name,r.category,r.channel].filter(Boolean).join(' · ')),E(r.text)+info([r.participants,r.sourceLabel&&'来源 '+r.sourceLabel,r.outcome,S.taskText({a,r})].filter(Boolean).join(' · '))+
   [['提问',r.question],['反馈',r.reply],['优点',r.strength],['改进',r.improve]].map(([k,v])=>v?info(k+'　'+v):'').join(''),
   (S.isMeeting(r)?S.activityLinks(a,r,i):btn('review:'+a.id+':'+i,'沟通复盘','tint')+btn('meeting:'+a.id+':'+i,'补充原文'))+btn('timeline:'+a.id,'全部跟进','link'));
 function meetingRow({a,r,i,d}){
  const key=a.id+':'+i;
  const context=[r.date,r.category,r.channel!=='会议'&&r.channel].filter(Boolean);
  const source=r.sourceLabel?.endsWith(' '+r.date)?r.sourceLabel.slice(0,-r.date.length-1):r.sourceLabel;
  if(source)context.push(source);
  const project=d?btn('overview:'+a.id+':'+a.deals.indexOf(d),d.name,'link meeting-project')+info(d.stage):
   info(r.project?'原商机待核对':'未关联')+btn('linkProject:'+key,r.project?'重新关联':'关联商机','link');
  const progress=[r.participants,r.outcome,S.taskText({a,r})].filter(Boolean);
  return '<article class="meeting-row">'+
   '<div>'+S.accountLink(a)+btn('timeline:'+a.id,'全部跟进 · '+A(a.logs).length,'link meeting-history')+'</div>'+
   '<div>'+btn('log:'+key,r.text,'link meeting-title','编辑本次跟进、待办和关联商机')+info(context.join(' · '))+(progress.length?info(progress.join(' · ')):'')+'</div>'+
   '<div class="meeting-deal">'+project+'</div>'+
   '<div class="meeting-actions">'+S.activityLinks(a,r,i)+'</div></article>'
 }
 S.views.meetings=(root,tools,f)=>{
  tools.innerHTML=input('has','会议原文',f.has,['全部','已关联','待补充'])+input('deal','关联商机',f.deal,['全部','已关联','未关联'])+
   input('from','开始日期',f.from,'date')+input('to','结束日期',f.to,'date')+btn('newMeeting','＋ 记会议','primary');
  S.bindTools(tools);
  const entries=[];
  for(const a of companies)A(a.logs).forEach((r,i)=>{
   if(!personal(r)||!S.isMeeting(r))return;
   const d=r.project&&A(a.deals).find(d=>d.uid===r.project);
   if(f.deal&&f.deal!=='全部'&&!!d!==(f.deal==='已关联'))return;
   if(f.has&&f.has!=='全部'&&!!r.meeting!==(f.has==='已关联'))return;
   if(f.from&&(r.date||'')<f.from||f.to&&(r.date||'').slice(0,10)>f.to)return;
   if(S.match(a.name,a.id,...A(a.aliases),r.text,r.participants,r.sourceLabel,d?.name,r.question,r.reply,r.strength,r.improve))entries.push({a,r,i,d})
  });
  root.classList.add('meeting-list');
  root.innerHTML=(entries.length?'<div class="meeting-row meeting-head"><span>客户企业</span><span>会议主题与时间</span><span>关联商机</span><span>本场会议</span></div>':'')+
   S.list(entries.sort(order),meetingRow,'场','暂无符合条件的会议。可调整筛选，或点击「记会议」添加记录。')
 };
 const dateStr=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 function stats(xs){
  const map=new Map(),industries=new Map(),gaps=[],out=[];
  for(const {a,r} of xs.slice().sort(order).reverse()){
   const k=a.industry||'行业待补';
   if(!industries.has(k))industries.set(k,{n:0,all:new Set(),yes:new Set(),known:new Set(),step:new Set()});
   const b=industries.get(k);b.n++;b.all.add(a.id);
   if(S.knownResponse(r))b.known.add(a.id);
   if(r.response==='有回应')b.yes.add(a.id);
   if(split(r.outcome||'').some(x=>!['无进展','暂缓'].includes(x)))b.step.add(a.id);
   const time=Date.parse(r.date.slice(0,10));
   if(map.has(a.id))gaps.push((time-map.get(a.id))/86400000);
   map.set(a.id,time)
  }
  for(const [k,b] of [...industries].sort((a,b)=>b[1].step.size-a[1].step.size||b[1].n-a[1].n)){
   out.push(`${k}　跟进 ${b.n} 次，覆盖 ${b.all.size} 家，${b.known.size?'已确认回应 '+b.yes.size+' / '+b.known.size+' 家':'回应待确认'}，${b.step.size?'有进展 '+b.step.size+' 家':'暂无已标记进展'}${b.all.size<3?'（样本较少）':''}`)
  }
  const meetings=xs.filter(conference),pairs=meetings.filter(({r})=>r.question&&r.reply);
  return {out,metrics:[['跟进企业',map.size],['对客沟通',xs.length],['户均跟进',map.size?(xs.length/map.size).toFixed(1)+' 次':'—'],['同一企业平均间隔',gaps.length?(gaps.reduce((a,b)=>a+b,0)/gaps.length).toFixed(1)+' 天':'—'],['会议',meetings.length],['已记提问和反馈',pairs.length]]}
 }
 S.views.growth=(root,tools,f)=>{
  f.span??='月度';f.anchor??=today();
  tools.innerHTML=input('span','复盘周期',f.span,['月度','季度','年度'])+input('anchor','所在日期',f.anchor,'date')+input('category','沟通类型',f.category,['全部','全部会议','初访','需求调研','方案演示','技术评估','商务谈判','其他'])+btn('reviewMD','导出复盘 Markdown','primary');
  S.bindTools(tools);
  if(!S.dayValid(f.anchor)){root.textContent='请选择日期';return}
  const anchor=new Date(f.anchor+'T12:00:00'),m=({月度:1,季度:3,年度:12})[f.span];
  const start=Math.floor(anchor.getMonth()/m)*m,y=anchor.getFullYear(),date=(n,d=1)=>dateStr(new Date(y,start+n,d));
  const from=date(0),to=date(m,0),prior=date(-m),last=date(0,0),now=[],before=[],unclassified=[];
  for(const a of companies)A(a.logs).forEach((r,i)=>{if(!personal(r))return;
   const d=A(a.deals).find(d=>d.uid===r.project),x={a,r,i,d},day=r.date.slice(0,10);
   if(!S.match(a.name,a.industry,r.text,r.participants,d?.name,r.question,r.reply)||!S.dayValid(r.date)||day<prior||day>to)return;
   if(f.category&&f.category!=='全部'&&!(f.category==='全部会议'?conference(x):r.category===f.category))return;
   if(r.kind==='对客沟通')(day>=from?now:before).push(x);
   else if(day>=from&&(!r.kind||r.kind==='待归类'))unclassified.push(x)
  });
  now.sort(order);before.sort(order);
  const data=stats(now),prev=stats(before);
  const notes=xs=>xs.filter(({r})=>r.strength||r.improve||r.reply||r.question);
  const describe=({a,r})=>[r.date,a.name,r.category,r.summary||r.text,r.outcome,r.question&&'提问　'+r.question,r.reply&&'反馈　'+r.reply,r.strength&&'优点　'+r.strength,r.improve&&'改进　'+r.improve].filter(Boolean).join(' · ');
  const points=[['做得好的地方','strength'],['遗漏与改进','improve']].map(([title,k])=>[title,now.filter(x=>x.r[k]).map(x=>x.r.date+'　'+x.a.name+'　'+x.r[k])]);
  root.innerHTML='<h3>'+from+' 至 '+to+'　'+E(f.span)+'复盘</h3><p>上期 '+prior+' 至 '+last+'。只统计个人对客沟通，排除初始导入。'+(to>today()?'本期尚未结束。':'')+'</p>'+
   '<div class="sale-kpis">'+data.metrics.map(([k,v],i)=>'<div>'+k+'<strong>'+v+'</strong>'+info('上期 '+prev.metrics[i][1])+'</div>').join('')+'</div>'+
   S.cohortPanel(now.map(x=>x.a),from,to)+'<h3>行业表现</h3>'+(data.out.map(t=>'<p>'+E(t)+'</p>').join('')||info('本期暂无已归类的对客沟通'))+
   points.map(([title,items])=>'<h3>'+title+'</h3>'+info(items.slice(0,4).join(' ／ ')||'可在跟进或会议的复盘页补充')).join('')+
   '<h3>提问与客户反馈</h3>'+['本期','上期'].map((k,i)=>'<p>'+k+'　'+E(notes(i?before:now).filter(x=>x.r.question&&x.r.reply).slice(0,2).map(describe).join(' ／ ')||'暂无可对比的问答')+'</p>').join('')+
   '<h3>沟通明细　'+btn('changeList',f.review?'返回对客沟通':'待归类 '+unclassified.length,'tint')+'</h3>'+S.list(f.review?unclassified.sort(order):now,row);
  S.actions.changeList=()=>{f.review=!f.review;S.offset=0;repaint()};
  S.actions.reviewMD=()=>{
   const report=['# '+f.span+'复盘　'+from+' 至 '+to,[f.category,q].filter(Boolean).join(' · '),'## 沟通频次与覆盖',...data.metrics.map(([k,v],i)=>k+'　'+v+'　上期 '+prev.metrics[i][1]),'## 行业表现',...data.out,...points.flatMap(([title,items])=>['## '+title,...items]),'## 本期沟通案例',...now.map(describe),'## 上期复盘摘录',...notes(before).map(describe)].join('\n\n');
   const el=form('个人复盘 · 导出前核对',input('reviewText','复盘正文',report,'area'),v=>{download('个人复盘-'+from+'.md',v.reviewText,'text/markdown;charset=utf-8');dirty=false},'下载 Markdown');
   S.getX(el,'reviewText').rows=18
  }
 };
})(Sales);


((S)=>{
 S.actions.historyReview=()=>{
  const items=[];
  for(const a of companies)A(a.logs).forEach((r,i)=>{if(!personal(r))return;if(!r.kind||r.kind==='待归类')items.push({a,r,i})});
  items.sort(S.newest);
  if(!items.length)return toast('历史记录均已归类');
  const el=S.form('历史记录归类 · 全部日期',
   '<p>仅修改勾选记录的活动类型。缺少日期的记录可在「日期或分类待核」中补充。</p>'+
   S.grid(S.input('query','搜索企业或内容'),S.input('classify','归为','',['',...S.kinds.filter(k=>k!=='待归类')]))+
   '<div class="between"><label class="check"><input type="checkbox" id="scopeCheck">选择当前搜索结果</label><strong id="classCount"></strong></div>'+
   '<div style="max-height:48vh;overflow:auto">'+items.map(({a,r},i)=>'<label class="check record"><input type="checkbox" data-classify="'+i+'"><span>'+E([r.date||'日期待补',a.name,r.text].join('　'))+'</span></label>').join('')+'</div>',
   async v=>{
    const picked=$$('[data-classify]:checked',el);
    if(!picked.length||!v.classify)throw Error('请勾选要归类的记录并选择活动类型');
    if(!confirm('将选中的 '+picked.length+' 条历史记录归为「'+v.classify+'」？'))return;
    const changes=new Map();
    for(const t of picked){
     const {a,i,r}=items[+t.dataset.classify];
     if(!changes.has(a.id))changes.set(a.id,{id:a.id,rev:a.rev,changes:{logs:a.logs.slice()}});
     changes.get(a.id).changes.logs[i]={...r,kind:v.classify}
    }
    await mass([...changes.values()]);await reload();close();toast('已归类 '+picked.length+' 条')
   },'确认归类');
  const nodes=$$('[data-classify]',el),all=$('#scopeCheck',el);
  const count=()=>{
   const visible=nodes.filter(t=>!t.parentNode.hidden);
   const picked=visible.filter(t=>t.checked).length;
   all.checked=!!picked&&picked===visible.length;all.indeterminate=!!picked&&!all.checked;
   $('#classCount',el).textContent='已选 '+picked+' / '+visible.length
  };
  S.getX(el,'query').oninput=e=>{
   nodes.forEach(t=>{t.parentNode.hidden=!norm(t.parentNode.textContent).includes(norm(e.target.value));if(t.parentNode.hidden)t.checked=false});count()
  };
  all.onchange=()=>nodes.forEach(t=>t.checked=!t.parentNode.hidden&&all.checked);
  el.onchange=count;count()
 }
})(Sales);

