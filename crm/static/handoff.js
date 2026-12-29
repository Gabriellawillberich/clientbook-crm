
'use strict';
((S)=>{
 const {input,grid,btn,form,info,line,getX,uid}=S;
 const {contactName,contactOpts,contacts}=S;
 async function persistLog(a,ch,r,ps,book,attachment,analysis=[],priorRev){
  if(!book.ready())throw Error('请先确认或取消正在编辑的联系人');
  if(book.changed())ch.contacts=ps;
  const speakers=attachment?.speakers()||[],text=attachment?.text();
  if(r.ownVerified==='已核对本人原话'&&!A(a.logs).some(l=>l.uid===r.uid&&l.ownVerified===r.ownVerified)&&
   (!text?.trim()||!speakers.some(x=>x.role==='self')))throw Error('请先在会议原文中确认本人的发言人身份，或将复盘保留为待核对');
  if(text?.trim()){
   if(r.ownVerified==='已核对本人原话'&&!speakers.some(x=>x.role==='self'))r.ownVerified='待核对';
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
   try{await api('/api/meeting',{op:'link',account:a.id,rev:a.rev,activity:r.uid,changes:ch,text,speakers,speakerLinks,analysis,priorRev})}
   catch(e){await compareEdit(a,ch,e);throw e}
  }else await patch(a,ch);
  await reload()
 }
 S.persistLog=persistLog;
 S.actions.contactLog=(a,n)=>S.quickLog(a,-1,'',+n);
 S.actions.newsLog=(a,n)=>S.quickLog(a,-1,'',-1,'log',-1,a.news[n]);
 S.quickLog=function(a,i=-1,project='',person=-1,start='log',fromTask=-1,news=null){
  i=Number(i);
  const r=A(a.logs)[i]||{},ps=contacts(a),tasks=A(a.tasks).map(t=>({...t})),chosen=split(r.people||'');
  const associated=tasks.map((t,n)=>({t,n})).filter(({t})=>personal(t)&&(!t.done||r.uid&&t.activity===r.uid)).sort((x,y)=>Number(y.n===fromTask)-Number(x.n===fromTask));
  const taskRow=t=>'<div class="taskRow">'+grid(input('task','待办事项',t.title),input('deadline','截止日期',t.date,'date'),input('time','截止时间',t.time,'time'))+'<button class="link" type="button">移除</button></div>';
  const n=rows.findIndex(x=>x.id===a.id),nextAccount=n<0?null:rows.slice(n+1).find(x=>isCo(x)&&!x.trash);
  if(i>=0&&!A(a.logs)[i])throw Error('跟进已变化，请重新打开');
  const meeting=S.isMeeting(r)||start==='newMeeting';
  const tabs=[['log','跟进与待办'],['review',meeting?'会议复盘':'沟通复盘'],['raw','会议原文'],['chain','决策链']];
  const el=form(a.name+' · '+(meeting?(i<0?'记会议':'会议详情'):(i<0?'记跟进':'跟进详情')),
   '<div class="activity-tabs" role="group" aria-label="本次沟通">'+tabs.map(([k,label])=>'<button type="button" data-log-tab="'+k+'">'+label+'</button>').join('')+'</div>'+
   '<div id="activityContext" hidden></div><section data-log-pane="log">'+
   (news?info('来自企业动态 · '+(news.verified?'已核实':'待核实')+' · '+news.title+'。可在来源补充中修改或清除。'):'')+
   grid(input('text',meeting?'会议主题与跟进记录':'跟进记录',r.text,'area'),input('date','发生日期',r.date?.slice(0,10)||today(),'date'),input('channel','沟通方式',start==='newMeeting'?'会议':r.channel,['',...S.channels]))+S.projectChoice(a,r.project||project||'')+
   (personal(r)?S.waitField(a,r)+S.classify(r):info('初始导入 · 不计入个人统计'))+
   '<div class="sale-choice"><label class="check"><input type="checkbox" id="withTasks">添加待办</label></div>'+
   '<div id="taskBox" hidden><div id="taskRows"></div><button id="moreTask" class="tint">＋ 再加一项</button></div>'+
   (associated.length?'<details '+(i>=0||current==='today'||fromTask>=0?'open':'')+'><summary>已有待办 · 勾选完成</summary>'+associated.map(({t,n})=>'<label class="check '+(n===fromTask?'task-origin':'')+'"><input type="checkbox" data-check="'+n+'" '+(t.done?'checked':'')+'>'+(n===fromTask?'本次待办 · ':'')+E([t.date,t.time,A(a.deals).find(d=>d.uid===t.project)?.name,t.title].filter(Boolean).join(' '))+'</label>').join('')+'</details>':'')+
   '<details '+(person>=0||i>=0||news?'open':'')+'><summary>客户联系人、信息来源与本次进展</summary>'+S.directory+'<div class="sale-choice" id="attendance"></div>'+
   grid(input('occurred','发生时间',r.date?.slice(11)||'','time'),input('participants','其他参与人 / 职能',r.participants),input('sourcePerson','信息来自',r.sourcePerson,[['','未指定'],...contactOpts(ps)]),input('sourceLabel','来源补充',news?['企业动态',news.verified?'':'待核实',news.date,news.title].filter(Boolean).join(' · '):r.sourceLabel),input('kind','活动类型',r.kind||(i<0?'对客沟通':'待归类'),S.kinds),input('response','客户回应',r.response,S.answers))+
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
    S.readWait(root,a,r,item,ch);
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
    if(n>=0&&!rows.some(x=>x.id===a.id))toast('已保存 · 当前企业已不符合筛选条件，可撤销');
    if(advance&&get(nextAccount.id)){
     const ix=rows.findIndex(x=>x.id===nextAccount.id);
     if(ix>=0){page=Math.floor(ix/per);lastRow=nextAccount.id;render();$('tr[data-id="'+lastRow+'"]')?.scrollIntoView({block:'nearest'});S.openDestination('log',get(nextAccount.id),[])}
     else toast('已保存，下一家已移出当前筛选范围')
    }
   },'保存跟进',980);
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
  S.bindWait(el,a,r);
  if(r.sentBatch)getX(el,'external').disabled=true;
  const add=()=>{$('#taskRows',el).insertAdjacentHTML('beforeend',taskRow({}));const t=$$('.taskRow',el).at(-1);$('button',t).onclick=()=>{t.remove();if(!$('.taskRow',el))$('#withTasks',el).click()};$('input',t).focus()};
  $('#withTasks',el).onchange=e=>{$('#taskBox',el).hidden=!e.target.checked;if(e.target.checked&&!$('.taskRow',el))add()};
  $('#moreTask',el).onclick=add;
  $('#withTasks',el).closest('.sale-choice').insertAdjacentHTML('beforeend',[3,7,14].map(n=>'<button type="button" class="link" data-after="'+n+'">'+n+' 天后提醒</button>').join(''));
  for(const b of $$('[data-after]',el))b.onclick=()=>{
   if(!$('#withTasks',el).checked)$('#withTasks',el).click();
   let row=$('[data-bd-reminder]',el);
   if(!row){
    if($$('.taskRow',el).every(x=>getX(x,'task').value||getX(x,'deadline').value))add();
    row=$$('.taskRow',el).find(x=>!getX(x,'task').value&&!getX(x,'deadline').value);
    row.dataset.bdReminder='1';getX(row,'task').value='跟进客户反馈'
   }
   getX(row,'deadline').value=day(+b.dataset.after);dirty=true
  };
  window.SmartFill?.form($('[data-log-pane="log"]',el),'logs',{defaults:i<0?{date:today()}:{},after:row=>{
   for(const t of row.tasks){
    if(!$('#withTasks',el).checked)$('#withTasks',el).click();
    const boxes=$$('.taskRow',el);
    if(boxes.some(b=>getX(b,'task').value===t.title&&getX(b,'deadline').value===t.date&&getX(b,'time').value===t.time))continue;
    let box=boxes.find(b=>!Object.values(S.data(b)).some(Boolean));
    if(!box){add();box=$$('.taskRow',el).at(-1)}
    getX(box,'task').value=t.title;getX(box,'deadline').value=t.date;getX(box,'time').value=t.time;
    dirty=true
   }
  }});
  const reviewPane=$('[data-log-pane="review"]',el),initialReview=S.data(reviewPane);
  const logState=()=>JSON.stringify($$('[data-log-pane="log"] :is(input,textarea,select)',el)
   .filter(t=>!t.closest('.smart-fill')).map(t=>t.type==='checkbox'||t.type==='radio'?t.checked:t.value));
  const initialLog=i>=0?logState():null;
  const ok=$('#ok',el);let goNext=false;
  if(i<0&&nextAccount&&!desk.depth()){
   ok.insertAdjacentHTML('beforebegin','<button class="tint" id="nextLog" title="'+E(nextAccount.name)+'">保存并记下一家</button>');
   $('#nextLog',el).onclick=()=>{if(!ok.disabled){goNext=true;ok.click();goNext=false}}
  }
  el.onkeydown=e=>{if(!e.isComposing&&(e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();ok.click()}};
  if(!desk.frozen()&&(start==='log'||start==='newMeeting'))getX(el,'text').focus({preventScroll:true});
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
    S.tasksFor({a,r}).map((t,j)=>'<label class="check"><input type="checkbox" data-task="'+j+'">'+E([t.date,t.time,A(a.deals).find(d=>d.uid===t.project)?.name,t.title].filter(Boolean).join(' '))+'</label>').join('')+'</div>').join('')+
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
 const verified=S.reviewVerified;
 const order=S.newest;
 const reviewRow=({a,r,i},live)=>line(S.accountLink(a)+info([r.date||'日期待补',r.category,r.channel].filter(Boolean).join(' · '))+S.projectLink(a,r),S.logLink(a,r)+(live?S.relatedTasks(a,r):'')+info([r.participants,r.sourceLabel&&'来源 '+r.sourceLabel,S.knownResponse(r)&&r.response,r.outcome].filter(Boolean).join(' · '))+
   ((r.question||r.reply||r.strength||r.improve)?info(verified(r)?'本人发言已核对':'复盘草稿 · 待核对本人原话与原文'):'')+[['提问',r.question],['反馈',r.reply],['优点',r.strength],['改进',r.improve]].map(([k,v])=>v?info(k+'　'+v):'').join(''),
   (S.isMeeting(r)?S.activityLinks(a,r,i):btn('review:'+a.id+':'+i,'沟通复盘','tint')+btn('meeting:'+a.id+':'+i,'补充原文'))+btn('timeline:'+a.id,'全部跟进','link'));
 function meetingRow({a,r,i,d}){
  const key=a.id+':'+i;
  const context=[r.date,r.category,r.channel!=='会议'&&r.channel].filter(Boolean);
  const source=r.sourceLabel?.endsWith(' '+r.date)?r.sourceLabel.slice(0,-r.date.length-1):r.sourceLabel;
  if(source)context.push(source);
  const project=d?btn('overview:'+a.id+':'+a.deals.indexOf(d),d.name,'link meeting-project')+info(d.stage):
   info(r.project?'原商机待核对':'未关联')+btn('linkProject:'+key,r.project?'重新关联':'关联商机','link');
  const progress=[r.participants,r.outcome,!S.tasksFor({a,r}).length&&S.taskText({a,r})].filter(Boolean);
  return '<article class="meeting-row">'+
   '<div>'+S.accountLink(a)+btn('timeline:'+a.id,'全部跟进 · '+A(a.logs).length,'link meeting-history')+'</div>'+
   '<div>'+btn('log:'+key,r.text,'link meeting-title','编辑本次跟进、待办和关联商机')+info(context.join(' · '))+(progress.length?info(progress.join(' · ')):'')+S.relatedTasks(a,r)+'</div>'+
   '<div class="meeting-deal">'+project+'</div>'+
   '<div class="meeting-actions">'+S.activityLinks(a,r,i)+'</div></article>'
 }
 S.reviewRow=reviewRow;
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
})(Sales);


((S)=>{
 S.actions.historyReview=()=>{
  const items=[];
  for(const a of companies)A(a.logs).forEach((r,i)=>{if(!personal(r))return;if(!r.kind||r.kind==='待归类')items.push({a,r,i})});
  S.classifyHistory(items.sort(S.newest))
 };
 S.classifyHistory=(items,period='')=>{
  if(!items.length)return toast('历史记录均已归类');
  const el=S.form(period?'确认活动类型 · '+period:'历史记录归类 · 全部日期',
   '<p>直接与客户通话、发消息、开会选「对客沟通」，群发选「批量触达」，准备材料选「内部工作」，更新档案选「资料维护」。只有对客沟通计入个人复盘。</p>'+
   S.info((period?'仅列出本期筛选结果。':'缺少日期时请在工作报告补充。')+'只修改勾选记录的活动类型。')+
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

// Personal review. All examples and the editable export come from the same dated selection.
((S)=>{
 const {btn,info,form,input,reviewProgress:steps}=S;
 const spans={周度:'本周',月度:'本月',季度:'本季度',年度:'今年'};
 const main=['跟进企业','首次沟通','对客沟通','会议','标记进展'];
 const units={'跟进企业':'家','首次沟通':'家','对客沟通':'次','会议':'场','标记进展':'家','多日跟进':'家','已核对问答':'场','已核对复盘':'场','首周未再沟通':'家','未关联商机':'次'};
 const captions={'跟进企业':'每家企业最近一次沟通','首次沟通':'首次个人对客记录','标记进展':'每家企业最近一次明确进展','多日跟进':'跨日沟通的企业 · 每家最近一次','有回应':'每家企业最近一次明确回应','同一企业平均间隔':'跨日沟通 · 按企业分组','户均跟进':'按企业沟通次数排序','首周未再沟通':'首次沟通后 7 天内未见再次记录'};
 const drill=(k,label,cls='link')=>btn('growthMetric::'+k,label,cls);
 const section=(title,html)=>'<details class="gr-section"><summary>'+E(title)+'</summary>'+html+'</details>';
 const brief=t=>{
  const text=str(t).trim().replace(/\s+/g,' ');
  return text.length>96?text.slice(0,95)+'…':text
 };
 const who=x=>[x.a.name,x.d?.name].filter(Boolean).join(' · ');
 const words=x=>[x.r.question&&'我问　'+x.r.question,x.r.reply&&'客户反馈　'+x.r.reply,x.r.strength&&'做得好　'+x.r.strength,x.r.improve&&'下次改进　'+x.r.improve].filter(Boolean).join('　');
 const note=x=>[x.r.date,who(x),x.r.category,words(x)].filter(Boolean).join('　');
 const stageLine=b=>'新建 '+b.created+' 个，在谈阶段前进 '+b.advanced+' 个，进入已签约 '+b.won+' 个，输单 '+b.lost+' 个，其他关闭 '+b.other+' 个';
 const stageRule='按阶段变更日统计，新建可与后续变化重叠。比较期初和期末的在谈阶段，已签约和关闭单列。阶段变化不代表合同在当期签署。';
 const contractRule='按合同实际签约日统计，按商机类型筛选合同，再按产品明细的业务类型和币种分别汇总。未填签约日、预计金额和报价不计入。';
 const signedLine=s=>[s.reach+' 家企业签了 '+s.rows.length+' 份合同',...s.amounts,s.missing&&s.missing+' 项金额缺失或无效'].filter(Boolean).join('，');
 const scopeRule='只算个人对客沟通，按发生日统计。首次沟通查全部个人对客历史，同一天多次联系只算一个沟通日。';
 const ratio=b=>b.known?b.yes+' / '+b.known:'—';
 const noteKeys=[['keep','这次做对了什么，哪次沟通能说明？'],['change','哪件事值得换个做法？'],['tryNext','下期想试什么，怎么看有没有用？']];
 // Journal entries are opt-in and period-wide. No transcript or CRM content is copied into storage.
 const journalKey=(span,from)=>'growth.v1.'+span+'.'+from;
 const journalLines=v=>noteKeys.filter(([k])=>v[k]).map(([k])=>[({keep:'继续做',change:'换个做法',tryNext:'下期尝试'})[k],v[k]]);
 function writeJournal(key,period,entry,previous){
  const initial=JSON.stringify(entry);
  form(period.span+'复盘 · '+period.from+' 至 '+period.to,
   info('按整个周期保存，仅保存在这个浏览器的当前站点。清除站点数据会丢失，长期保留可导出 Markdown。')+
   (previous.tryNext?'<p>上期想试的做法　'+E(previous.tryNext)+'</p>':'')+
   noteKeys.map(([k,title])=>input(k,title,entry[k],'area')).join(''),v=>{
    if(JSON.stringify(read(key,{}))!==initial)throw Error('其他窗口已修改这期心得，请先复制当前内容，重新打开后核对');
    if(!journalLines(v).length&&journalLines(entry).length&&!confirm('清空本期已保存的复盘心得？'))return;
    remember(key,v);
    if(JSON.stringify(read(key,{}))!==JSON.stringify(v))throw Error('未能保存，请保留当前内容并检查浏览器存储空间');
    close();repaint();toast('已在本浏览器保存本期心得')
   },'保存到本浏览器',660)
 }
 function findings(m,type){
  const {data:b,prev,period:p,open}=m,weekly=p.span==='周度',long=['季度','年度'].includes(p.span);
  const parts=[];
  if(!b.touches){
   parts.push('这一期没有符合筛选的个人对客记录。'+(prev.touches?'上期同一筛选下有 '+prev.touches+' 次沟通。':''));
   if(m.untyped.length)parts.push('有 '+m.untyped.length+' 条跟进未选活动类型，可先核对其中的对客沟通。')
  }else{
   const follow=b.reach-b.initial.length;
   const change=prev.reach?b.reach===prev.reach?'，与上期持平':'，比上期'+(b.reach>prev.reach?'多 ':'少 ')+Math.abs(b.reach-prev.reach)+' 家':'，上期无可比记录';
   parts.push('联系了 '+b.reach+' 家企业'+change+'。其中 '+b.initial.length+' 家是首次沟通，'+follow+' 家已有更早的沟通记录。');
   if(prev.touches&&b.initial.length!==prev.initial.length){
    const delta=b.initial.length-prev.initial.length;
    parts.push('首次沟通比上期'+(delta>0?'多 ':'少 ')+Math.abs(delta)+' 家。')
   }
   const top=b.accounts.reduce((a,x)=>a.length>=x.length?a:x);
   if(top.length>=3&&b.reach>1&&top.length*2>=b.touches)parts.push('在 '+b.touches+' 次沟通中，有 '+top.length+' 次集中在'+top[0].a.name+'。');
   const frequency=b.again.length+' 家在不同日期有过沟通';
   const response=b.known?'已填写回应的 '+b.known+' 家中，'+b.yes+' 家有回应。':'';
   const labels=new Map();
   for(const {a,r} of b.progressRows)for(const label of steps(r)){
    if(!labels.has(label))labels.set(label,new Set());
    labels.get(label).add(a.id)
   }
   const outcomes=[...labels].sort((a,b)=>b[1].size-a[1].size).slice(0,3).map(([label,ids])=>label+' '+ids.size+' 家').join('、');
   const stops=b.metrics['暂缓或无进展'][0];
   parts.push(frequency+'。'+response+(b.moved?b.moved+' 家记录了进展，包括'+outcomes+'。':
    stops?stops+' 家标记过暂缓或无进展。':b.known?'进展尚未标记。':'回应和进展都未标记，可从下方沟通记录回看。'));
   if(!weekly&&b.initial.length){
    parts.push(b.mature.length?'首次沟通满 7 天的 '+b.mature.length+' 家中，'+b.back.length+' 家在随后 7 天内再次沟通。'+(b.initial.length>b.mature.length?'另外 '+(b.initial.length-b.mature.length)+' 家还没满 7 天。':''):'首次沟通都还没满 7 天，暂不判断后续跟进。')
   }
  }
  if(long&&b.changes.length){
   const selected=type&&type!=='全部'?type:'新签';
   const totals=selected==='新签'?b.bd:b.results;
   const older=selected==='新签'?prev.bd:prev.results;
   if(b.changes.some(x=>x.d.kind===selected))parts.unshift(selected+'商机中，'+stageLine(totals)+'。'+
    (prev.changes.some(x=>x.d.kind===selected)?'上期新建 '+older.created+' 个，进入已签约 '+older.won+' 个。':''))
  }
  if(long&&b.signed.rows.length)parts.unshift('按实际签约日，'+signedLine(b.signed)+'。');
  if(!b.moved&&b.met.length)parts.push('有 '+b.met.length+' 个商机开过会，其中 '+b.continued.length+' 个在会后另一天还有沟通记录。');
  if(weekly&&open.length)parts.unshift('这周的沟通还有 '+open.filter(x=>!x.w).length+' 项待办、'+open.filter(x=>x.w).length+' 项客户反馈未处理。');
  return parts
 }
 // Keep outcomes on the same account and opportunity. A later pause is visible even
 // if the project also reached a milestone earlier in the period.
 function cases(b){
  const rows=new Map();
  for(const x of b.xs){
   const key=JSON.stringify([x.a.id,x.r.project||'']);
   if(!rows.has(key))rows.set(key,[]);
   rows.get(key).push(x)
  }
  const out=[];
  for(const xs of rows.values()){
   const last=xs[0],marked=xs.find(x=>steps(x.r).length||split(x.r.outcome||'').some(t=>['暂缓','无进展'].includes(t)));
   const dates=uniq(xs.map(x=>x.r.date.slice(0,10))),first=xs.at(-1);
   const silent=dates.length>1&&xs.every(x=>x.r.response==='无回应');
   const stop=marked&&split(marked.r.outcome).some(t=>['暂缓','无进展'].includes(t));
   const flag=stop?'回看阻碍':marked?'有进展':silent?'多日无回应':dates.length>1?'多日跟进':S.isMeeting(last.r)?'会议':'沟通';
   const x=marked||last;
   const detail=[x.r.date.slice(0,10),marked?.r.outcome||(!silent&&S.knownResponse(x.r)&&x.r.response),brief(x.r.summary||x.r.text)].filter(Boolean).join(' · ');
   out.push({flag,x,first,last,detail,days:dates.length,n:xs.length,rank:stop?0:marked?1:silent?2:dates.length>1?3:S.isMeeting(last.r)?4:5})
  }
  // Show distinct kinds of evidence first, even when there are many similar cases.
  const seen=new Set(),first=[],more=[];
  for(const x of out.sort((a,b)=>a.rank-b.rank||b.days-a.days||S.newest(a.last,b.last))){
   (seen.has(x.flag)?more:first).push(x);seen.add(x.flag)
  }
  return first.concat(more)
 }
 function caseView(items){
  if(!items.length)return '';
  const show=({x,flag,detail,first,last,days,n})=>'<div class="gr-item"><div>'+S.context(x.a,x.r.project)+info([flag,days+' 天',n+' 次'].join(' · '))+'</div><div>'+
   S.logLink(x.a,x.r,detail)+(days>1&&first!==x?S.logLink(first.a,first.r,'期内首次　'+brief(first.r.summary||first.r.text),'entry-task'):'')+
   (last!==x?S.logLink(last.a,last.r,'最近一次　'+brief(last.r.summary||last.r.text),'entry-task'):'')+'</div></div>';
  return '<h3>哪些沟通值得回看</h3>'+items.slice(0,3).map(show).join('')+
   (items.length>3?section('再看 '+(items.length-3)+' 组沟通',items.slice(3).map(show).join('')):'')
 }
 function gapView(xs){
  if(!xs.length)return '';
  const show=x=>'<div class="gr-item"><div>'+S.context(x.a,x.d.uid)+info(x.r.date+' · '+x.r.outcome)+'</div><div class="between">'+
   S.logLink(x.a,x.r,brief(x.r.summary||x.r.text))+btn('taskNew:'+x.a.id+':'+x.d.uid,'安排待办','tint')+'</div></div>';
  return section('有进展的 '+xs.length+' 个在谈商机还没安排待办或反馈',info('核对这些商机是否需要约定下一次沟通。复查日尚未过去或有未完成事项的项目不列入。')+xs.map(show).join(''))
 }
 function openView(open){
  if(!open.length)return '';
  const show=x=>'<div class="gr-item"><div>'+S.context(x.a,x.p)+info([x.w?'等客户反馈':'我的待办',x.w?.state].filter(Boolean).join(' · '))+'</div><div>'+
   btn(S.itemAction(x),[x.date||'未约日期',x.time,x.title].filter(Boolean).join('　'),'link entry-name')+'</div></div>';
  return '<h3>本期沟通留下的事项 · 目前还有 '+open.length+' 项</h3>'+open.slice(0,3).map(show).join('')+
   (open.length>3?section('其余 '+(open.length-3)+' 项',open.slice(3).map(show).join('')):'')
 }
 function contractView(b,prev){
  const s=b.signed,old=prev.signed;
  if(!s.rows.length&&!old.rows.length)return '';
  return section('实际签约　'+signedLine(s),info('上期　'+signedLine(old))+info(contractRule)+
   s.rows.map(({a,c,d,i,lines})=>'<div class="gr-item"><div>'+S.context(a,d?.uid)+info(c.signed)+'</div><div>'+
    btn('contract:'+a.id+':'+i,c.name||'查看合同','link entry-name')+
    info(lines.map(l=>[l.product,l.kind||'业务未分',str(l.amount).trim()?l.amount+' '+(l.currency||'币种未填'):'金额未填'].filter(Boolean).join(' · ')).join(' / '))+'</div></div>').join(''))
 }
 function projectView(b,prev,type){
  if(!b.changes.length&&!prev.changes.length)return '';
  const group=type&&type!=='全部'&&type!=='未关联'?type:'新签';
  const results=group==='新签'?b.bd:b.results,earlier=group==='新签'?prev.bd:prev.results;
  const show=x=>'<div class="gr-item"><div>'+S.context(x.a,x.d.uid)+info([x.d.kind,x.day].filter(Boolean).join(' · '))+'</div><div>'+E(x.path)+'</div></div>';
  const others=b.changes.filter(x=>x.d.kind!==group);
  return section(group+'商机　'+stageLine(results),info('上期　'+stageLine(earlier))+info(stageRule)+
   b.changes.filter(x=>x.d.kind===group).map(show).join('')+
   (others.length?section('续约、增购等其他商机 · '+others.length+' 个',others.map(show).join('')):''))
 }
 function learnView(m){
  const {data:b,paired}=m;
  if(!b.meetings)return '';
  const quote=x=>'<div class="gr-item"><div>'+S.context(x.a,x.r.project)+info(x.r.date)+'</div><div>'+
   S.logLink(x.a,x.r,words(x))+'</div></div>';
  const examples=paired.length?section('同一商机对照上期 · '+paired.length+' 组',paired.map(([x,y])=>quote(y)+quote(x)).join('')):'';
  return section('会议复盘　'+b.meetings+' 场会议，'+b.notes.length+' 场有已核对的心得或问答',
   info('仅采用已关联原文并核对本人发言的复盘。未核对的内容保留在沟通明细中。')+
   drill('已核对问答','已核对问答 '+b.pairs.length+' 场')+drill('会议','查看全部会议')+(b.met.length?drill('会后继续沟通','会后另一天有沟通 '+b.metrics['会后继续沟通'][0]+' 个商机'):'')+examples+
   b.notes.slice(0,3).map(quote).join('')+(b.notes.length>3?drill('已核对复盘','查看全部已核对复盘'):''))
 }
 const comparison=(b,prev,k)=>{
  const n=b.metrics[k][0],last=prev.metrics[k][0];
  if(!prev.touches)return '上期无记录';
  const delta=n-last;
  return '上期 '+last+'　'+(delta===0?'持平':delta>0?'+'+delta:'−'+Math.abs(delta))
 };
 function summaryTable(title,values,code,details){
  const max=Math.max(1,...values.map(v=>v.touches));
  const rows=values.map(v=>{
   const k=code+'-'+encodeURIComponent(v.name);
   details.set(k,{label:title+' · '+v.name,rows:v.rows});
   return '<tr><td>'+(v.touches?drill(k,v.name):E(v.name))+(v.reach&&v.reach<3&&code!=='time'?info('样本较少'):'')+
    '</td><td><span class="gr-mark" style="--share:'+Math.round(100*v.touches/max)+'%">'+v.touches+'</span></td><td>'+v.reach+'</td><td>'+v.meetings+'</td><td>'+ratio(v)+'</td><td>'+v.moved+'</td></tr>'
  });
  return '<div class="gr-table"><table><caption>'+title+'</caption><thead><tr><th>分组</th><th>沟通次数</th><th>企业数</th><th>会议数</th><th>有回应 / 已标记</th><th>进展企业数</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'
 }
 function patternView(m,details){
  const {data:b,prev}=m;
  if(!b.touches)return '';
  const extra=['多日跟进','户均跟进','同一企业平均间隔','有回应','未关联商机'];
  const compare=extra.map(k=>drill(k,k+' '+b.metrics[k][0]+(units[k]||'')+' · 上期 '+(prev.touches?prev.metrics[k][0]:'—'),'flat')).join('');
  const headline=m.industries.find(v=>v.name!=='行业未填');
  return section('跟进节奏、行业和沟通方式'+(headline?'　'+headline.name+'沟通 '+headline.touches+' 次，覆盖 '+headline.reach+' 家':''),
   '<div class="sale-choice">'+compare+(b.month.length?drill('30 天内再次沟通','30 天内再次沟通 '+b.metrics['30 天内再次沟通'][0]+' 家','flat'):'')+'</div>'+info('间隔按同一家企业相邻沟通日计算。各组内企业去重，同一家可以出现在多组。仅按已填写回应的企业比较。再次沟通只看观察期已满的企业。')+
   summaryTable('沟通节奏',m.rhythm,'time',details)+summaryTable('行业',m.industries,'industry',details)+summaryTable('沟通方式',m.channels,'channel',details)+S.growthGroups(b.xs))
 }
 function exportText(m,insights,items,entry,filters){
  const {data:b,prev,period:p,open}=m;
  const lines=['# '+p.span+'复盘　'+p.from+' 至 '+p.to,'对比 '+p.prior+' 至 '+p.last,filters,scopeRule,...insights];
  if(journalLines(entry).length)lines.push('## 我的心得',...journalLines(entry).map(([k,v])=>k+'　'+v));
  if(b.touches||prev.touches)lines.push('## 沟通与进展',...Object.keys(b.metrics).map(k=>k+'　'+b.metrics[k][0]+'　上期 '+(prev.touches?prev.metrics[k][0]:'无记录')));
  if(b.signed.rows.length||prev.signed.rows.length)lines.push('## 实际签约',contractRule,signedLine(b.signed),'上期　'+signedLine(prev.signed),
   ...b.signed.rows.map(x=>[x.c.signed,who(x),x.c.name].filter(Boolean).join('　')));
  if(b.changes.length||prev.changes.length){
   lines.push('## 商机变化',stageRule,'全部商机　'+stageLine(b.results),'其中新签　'+stageLine(b.bd),'上期新签　'+stageLine(prev.bd),
    ...b.changes.map(x=>[x.day,who(x),x.d.kind,x.path].join('　')))
  }
  if(open.length)lines.push('## 本期沟通关联的未完成事项 · 截至 '+p.to,...open.map(x=>[x.a.name,x.w?'客户反馈':'待办',x.date||'未定日期',x.title].join('　')));
  if(m.unplanned.length)lines.push('## 有进展但未安排待办或反馈的商机',...m.unplanned.map(x=>who(x)+'　'+x.r.date+'　'+x.r.outcome));
  if(items.length)lines.push('## 值得回看的沟通',...items.map(t=>[who(t.x),t.flag,t.detail].join('　')));
  for(const [title,rows] of [['沟通节奏',m.rhythm],['行业',m.industries],['沟通方式',m.channels]])if(b.touches)lines.push('## '+title,
   ...rows.map(v=>v.name+'　沟通 '+v.touches+' 次，覆盖 '+v.reach+' 家，会议 '+v.meetings+' 场，有回应 / 已标记 '+ratio(v)+'，标记进展 '+v.moved+' 家'));
  if(b.notes.length)lines.push('## 已核对的会议复盘',...b.notes.map(note));
  if(m.paired.length)lines.push('## 同一商机的上期复盘',...[...new Set(m.paired.map(pair=>pair[1]))].map(note));
  return lines.filter(Boolean).join('\n\n')
 }
 function render(root,tools,f){
  f.span??='月度';f.anchor??=today();
  const p=S.reviewPeriod(f.span,f.anchor);
  const switchPeriod=(span,anchor)=>{
   Object.assign(f,{span,anchor,metric:'对客沟通'});S.offset=0;repaint()
  };
  S.actions.growthSpan=(_,span)=>switchPeriod(span,today());
  S.actions.growthMove=(_,anchor)=>switchPeriod(f.span,anchor);
  tools.innerHTML='<div class="switch" role="group" aria-label="复盘周期">'+Object.entries(spans).map(([k,v])=>
   btn('growthSpan::'+k,v,f.span===k&&p?.live?'active':'')).join('')+'</div>'+
   input('anchor','所在日期',f.anchor,'date')+input('category','会议筛选',f.category,['全部','全部会议','初访','需求调研','方案演示','技术评估','商务谈判','其他'])+
   input('type','商机类型',f.type,['全部',...S.dealKinds,'未关联'])+
   (p&&p.from<=p.to?btn('reviewMD','导出复盘','primary','预览并编辑 Markdown'):'');
  for(const button of $$('.switch button',tools))button.setAttribute('aria-pressed',button.classList.contains('active'));
  tools.onchange=e=>{
   const k=e.target.dataset.x;
   if(k){f[k]=e.target.value;switchPeriod(f.span,f.anchor)}
  };
  if(!p||p.from>p.to){root.innerHTML='<div class="empty">'+(!p?'请选择有效日期':'该复盘周期尚未开始')+'</div>';return}
  const {span,from,to,prior,last}=p,range=from+' 至 '+to;
  const m=S.reviewData(companies,p,f),{data:b,prev,untyped,undated}=m;
  const filters=[f.category,f.type].filter(t=>t&&t!=='全部').concat(q?['关键词「'+q+'」']:[]).join(' · ');
  const key=journalKey(span,from),entry=filters?{}:read(key,{}),previous=filters?{}:read(journalKey(span,prior),{});
  const insights=findings(m,f.type),items=cases(b);
  const details=new Map(Object.entries(b.metrics).map(([k,[v,rows]])=>[k,{label:captions[k]||k,rows}]));
  details.set('待归类',{label:'未选活动类型 · 未计入统计',rows:untyped});
  details.set('日期待补',{label:'日期缺失或无效 · 不限周期，未计入统计',rows:undated});
  const patterns=patternView(m,details);
  if(!details.has(f.metric)||f.metric==='待归类'&&!untyped.length||f.metric==='日期待补'&&!undated.length)f.metric='对客沟通';
  const active=f.metric,subset=details.get(active);
  const metrics=main.map(k=>'<button type="button" data-sale="growthMetric::'+k+'" aria-pressed="'+(active===k)+'">'+k+
   '<strong>'+b.metrics[k][0]+' <span>'+units[k]+'</span></strong>'+info(comparison(b,prev,k))+'</button>').join('');
  const compare='上期 '+prior+' 至 '+last+(to<p.end?' · 本期截至今天，上期最多取相同天数':' · 两个完整周期');
  const title='<div class="between gr-heading"><div><h3>'+span+'复盘　'+range+'</h3>'+info(compare)+'</div><div class="line">'+
   btn('growthMove::'+prior,'‹ 上一期')+(!p.live?btn('growthMove::'+p.next,'下一期 ›'):'')+(!filters?btn('growthJournal',journalLines(entry).length?'修改心得':'写下心得','tint'):'')+'</div></div>';
  const review='<div class="gr-overview">'+(filters?info('当前筛选　'+filters+' · 后续沟通也按此范围统计'+(f.category&&f.category!=='全部'?'，不按会议分摊合同':'')):'')+
   (previous.tryNext?'<p>上期想试的做法　'+E(previous.tryNext)+'</p>':'')+
   '<p>'+E(insights[0])+'</p>'+(insights.length>1?'<p>'+E(insights.slice(1).join(''))+'</p>':'')+
   (b.metrics['暂缓或无进展'][0]?drill('暂缓或无进展','回看标过暂缓或无进展的 '+b.metrics['暂缓或无进展'][0]+' 家'):'')+
   (b.missing.length&&span!=='周度'?drill('首周未再沟通','查看首周未再沟通的 '+b.missing.length+' 家'):'')+
   (journalLines(entry).length?section('我的心得',journalLines(entry).map(([k,v])=>'<p><b>'+k+'</b>　'+E(v)+'</p>').join('')):'')+'</div>';
  const unclassified=untyped.length?'<div class="gr-check"><span>'+untyped.length+' 条跟进未选活动类型（待归类），暂未计入。</span>'+
   drill('待归类','查看记录')+btn('growthClassify','确认活动类型','tint')+'</div>':'';
  const excluded=Object.entries(m.other).map(([k,n])=>k+' '+n+' 条').join('，');
  const rules=section('查看统计范围'+(excluded?' · 本期另有'+excluded:''),info(scopeRule)+
   info('进展只看确认需求、约见、报价等明确标记。同一家有多次进展只计一家。未填回应、未填进展都保留为未知。')+
   info('待归类指没有确认是对客沟通、内部工作、批量触达还是资料维护。未归类记录可在本页手动确认。')+
   (undated.length?drill('日期待补','另有 '+undated.length+' 条日期待核对 · 不限周期'):''));
  const projects=contractView(b,prev)+projectView(b,prev,f.type),learn=learnView(m),work=gapView(m.unplanned)+openView(m.open),examples=caseView(items);
  const focus=span==='周度'?work+examples+projects+patterns:span==='月度'?examples+patterns+projects+work:projects+patterns+examples+work;
  const fallback=filters?'请调整上方筛选，或重置本页。':'可以查看上一期，或记下新的对客沟通。';
  const body=title+review+(b.touches||prev.touches?'<div class="sale-kpis gr-metrics">'+metrics+'</div>':'')+
   (!b.touches?unclassified+'<div class="line">'+info(fallback)+(filters?'':btn('reportNew','＋ 记跟进','tint'))+'</div>':'')+
   focus+learn+(b.touches?unclassified:'')+rules;
  const nav='<div class="between detail-list" id="growthRows"><h3>'+E(subset.label)+'</h3><div class="line">'+
   (active==='待归类'&&untyped.length?btn('growthClassify','确认活动类型','tint'):'')+
   (active!=='对客沟通'?drill('对客沟通','返回对客沟通'):'')+btn('growthTop','回到概览 ↑','link')+'</div></div>';
  root.classList.add('growth-view');
  root.innerHTML=body+nav+S.list(subset.rows,x=>S.reviewRow(x,p.live),'条','当前范围没有相符记录');
  $('#heading span').textContent=b.touches+' 次对客沟通';
  S.actions.growthTop=()=>$('#stage').scrollTo(0,0);
  S.actions.growthMetric=(_,k)=>{
   const opened=openSections(root);
   f.metric=k;S.offset=0;repaint();restoreSections($('#saleRoot'),opened);
   $('#growthRows')?.scrollIntoView({block:'start'})
  };
  S.actions.growthClassify=()=>S.classifyHistory(untyped,range);
  S.actions.growthJournal=()=>writeJournal(key,p,entry,previous);
  S.actions.reviewMD=()=>{
   const report=exportText(m,insights,items,entry,filters);
   const el=form('个人复盘 · 导出前核对',info('包含本期筛选范围内的复盘，不限当前明细页。仅修改导出文本，关闭后不保留。')+
    input('reviewText','复盘正文',report,'area'),v=>{S.download('个人复盘-'+span+'-'+from+'.md',v.reviewText,'text/markdown;charset=utf-8');dirty=false},'下载 Markdown');
   S.getX(el,'reviewText').rows=18
  }
 }
 S.views.growth=render
})(Sales);
