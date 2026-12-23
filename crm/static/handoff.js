
'use strict';
((S)=>{
 const {input,grid,btn,form,info,line,getX,uid,download}=S;
 const contactName=p=>[p.name,p.title].filter(Boolean).join(' ')||p.mobile||p.email||'未署名';
 const contacts=a=>A(a.contacts).map(p=>({...p,pid:p.pid||uid('PER')}));
 const contactOpts=ps=>ps.map(p=>[p.pid,contactName(p)]);
 const meetingFields=`<div class="sale-choice"><input id="meetingFile" type="file" accept=".txt,text/plain"><select id="encoding"><option>UTF-8</option><option>GB18030</option></select><button id="identify" class="tint">识别对话人</button></div>
 <textarea id="transcript" class="wrap" style="width:100%" rows="6" placeholder="粘贴会议原文，或选择 TXT 文件"></textarea>
 <div id="speakers" class="grid"></div><div class="sale-choice"><button id="exportRaw">下载原文</button><button id="exportNamed" class="tint">导出署名逐字稿</button></div>`;
 function speech(line){
  const m=/^(\s*)([^：:\n]{1,48}?)(\s+\[?\d{1,3}:\d{2}:\d{2}\]?\s*(?:[：:]\s*)?|\s*[：:]\s*)(.*)$/.exec(line);
  if(!m||/^\d+$/.test(m[2])&&/^\d\d:/.test(m[4]))return null;
  return {label:m[2].trim(),quote:m[4],named:name=>m[1]+name+m[3]+m[4]}
 }
 function attach(el,ps,old={}){
  const box=$('#transcript',el),file=$('#meetingFile',el),dest=$('#speakers',el);
  let buf,loading=false,decodeFailed=false,prior=old.speakers||[],last;
  box.value=old.text||'';
  const values=()=>$$('select',dest).map(t=>({label:t.dataset.label,pid:t.value,name:t.value?t.selectedOptions[0].textContent:''}));
  function identify(){
   const selected=new Map([...prior,...values()].map(x=>[x.label,x]));
   const labels=new Set();
   for(const raw of box.value.split('\n')){let m=speech(raw);if(m)labels.add(m.label)}
   const options=[['','待核对'],['self','我方本人'],['team','我方同事'],...contactOpts(ps)];
   dest.innerHTML=[...labels].map(label=>{
    const x=selected.get(label),opts=options.slice();
    if(x?.pid&&!opts.some(([id])=>id===x.pid))opts.push([x.pid,x.name]);
    return '<label class="field">'+E(label)+'<select data-label="'+E(label)+'">'+opts.map(([k,v])=>Opt(k,v,x?.pid===k)).join('')+'</select></label>'
   }).join('');
   last=box.value
  }
  function speakers(){
   if(decodeFailed)throw Error('文件解码失败，请切换编码或重新粘贴');
   if(loading)throw Error('正在读取文件，请稍候');
   if(last!==box.value)identify();
   return values()
  }
  function decode(){
   if(!buf)return;
   try{box.value=new TextDecoder($('#encoding',el).value,{fatal:true}).decode(buf);decodeFailed=false;identify();dirty=true}
   catch{decodeFailed=true;toast('解码失败，请切换编码后重试')}
  }
  file.onchange=async()=>{
   if(!file.files[0])return;
   loading=true;
   try{buf=await file.files[0].arrayBuffer();decode()}catch(e){fail(e)}finally{loading=false}
  };
  $('#encoding',el).onchange=decode;
  $('#identify',el).onclick=identify;
  box.onchange=()=>{decodeFailed=false;identify()};
  if(old.text)identify();
  $('#exportRaw',el).onclick=()=>download('会议原文.txt',box.value,'text/plain;charset=utf-8');
  $('#exportNamed',el).onclick=()=>{
   const names=new Map(speakers().filter(x=>x.name).map(x=>[x.label,x.name]));
   const out=box.value.split('\n').map(l=>{const m=speech(l);return names.has(m?.label)?m.named(names.get(m.label)):l});
   download('署名逐字稿.txt',out.join('\n'),'text/plain;charset=utf-8')
  };
  return {speakers,text:()=>box.value}
 }
 async function persistLog(a,ch,r,ps,attachment,analysis=[],priorRev){
  let speakers=attachment?.speakers()||[],text=attachment?.text();
  if(speakers.some(s=>ps.some(p=>p.pid===s.pid))){
   const involved=ps.filter(p=>speakers.some(s=>s.pid===p.pid));
   r.people=uniq([...split(r.people||''),...involved.map(p=>p.pid)]).join('、');
   r.participants=uniq([...split(r.participants||''),...involved.map(contactName)]).join('、');
   ch.contacts=ps
  }
  if(text?.trim())await api('/api/meeting',{op:'link',account:a.id,rev:a.rev,activity:r.uid,changes:ch,text,speakers,analysis,priorRev});
  else await patch(a,ch);
  await reload()
 }
 Object.assign(S,{speech,attach,meetingFields,persistLog,contacts});
 S.actions.contactLog=(a,n)=>S.quickLog(a,-1,'',+n);
 S.quickLog=function(a,i=-1,project='',person=-1){
  i=Number(i);
  const r=A(a.logs)[i]||{},ps=contacts(a),tasks=A(a.tasks).map(t=>({...t})),chosen=split(r.people||'');
  const associated=tasks.map((t,n)=>({t,n})).filter(({t})=>!t.done||r.uid&&t.activity===r.uid);
  const taskRow=t=>'<div class="taskRow">'+grid(input('task','待办事项',t.title),input('deadline','截止日期',t.date,'date'),input('time','截止时间',t.time,'time'))+'<button class="link" type="button">移除</button></div>';
  const n=rows.findIndex(x=>x.id===a.id),nextAccount=n<0?null:rows.slice(n+1).find(x=>isCo(x)&&!x.trash);
  const el=form(a.name+' · '+(i<0?'记跟进':'编辑跟进'),
   grid(input('text','跟进记录',r.text,'area'),input('date','发生日期',r.date?.slice(0,10)||today(),'date'),input('channel','沟通方式',r.channel,['',...S.channels]))+S.projectChoice(a,r.project||project)+
   '<div class="sale-choice"><label class="check"><input type="checkbox" id="withTasks">添加待办</label>'+info('⌘ / Ctrl + Enter 保存')+'</div>'+
   '<div id="taskBox" hidden><div id="taskRows"></div><button id="moreTask" class="tint">＋ 再加一项</button></div>'+
   (associated.length?'<details '+(i>=0||current==='today'?'open':'')+'><summary>已有待办 · 勾选完成</summary>'+associated.map(({t,n})=>'<label class="check"><input type="checkbox" data-check="'+n+'" '+(t.done?'checked':'')+'>'+E([t.date,t.time,t.title].filter(Boolean).join(' '))+'</label>').join('')+'</details>':'')+
   '<details '+(person>=0||i>=0?'open':'')+'><summary>联系人、信息来源与本次进展</summary><div class="sale-choice">'+ps.map((p,n)=>'<label class="check"><input type="checkbox" data-part="'+n+'" '+(person===n||chosen.includes(p.pid)?'checked':'')+'>'+E(contactName(p))+'</label>').join('')+'</div>'+
   grid(input('occurred','发生时间',r.date?.slice(11)||'','time'),input('participants','其他参与人 / 职能',r.participants),input('sourcePerson','信息来自',r.sourcePerson,[['','未指定'],...contactOpts(ps)]),input('sourceLabel','来源补充',r.sourceLabel),input('kind','活动类型',r.kind||(i<0?'对客沟通':'待归类'),S.kinds),input('response','客户回应',r.response,S.answers))+
   '<div class="sale-choice">'+S.outcome.slice(1).map(x=>'<label class="check"><input type="checkbox" data-progress="'+x+'" '+(split(r.outcome||'').includes(x)?'checked':'')+'>'+x+'</label>').join('')+'</div></details>'+
   (r.meeting?btn('meeting:'+a.id+':'+i,'会议原文与决策链','tint'):'<details><summary>会议原文 · 上传 TXT 或粘贴</summary>'+meetingFields+'</details>')+
   '<details><summary>沟通复盘</summary>'+grid(input('category','会议类型',r.category,['','初访','需求调研','方案演示','技术评估','商务谈判','其他']),input('question','我的提问',r.question,'area'),input('reply','客户的原话 / 反馈',r.reply,'area'),input('strength','做得好的地方',r.strength,'area'),input('improve','遗漏与下次改进',r.improve,'area'))+'</details>'+
   '<details><summary>报告摘要与外部企业编号</summary>'+grid(input('external','外部企业编号',r.external),input('summary','对外摘要',r.summary,'area'))+'</details>',
   async(v,root)=>{
    if(!v.text||!S.dayValid(v.date))throw Error('请填写跟进记录并核对日期');
    if(v.occurred)v.date+=' '+v.occurred;delete v.occurred;
    const who=$$('[data-part]:checked',root).map(t=>ps[+t.dataset.part]);
    const source=ps.find(p=>p.pid===v.sourcePerson);
    for(const k of ['task','deadline','time'])delete v[k];
    const item={...r,...v,uid:r.uid||uid('ACT'),people:uniq([...chosen.filter(id=>!ps.some(p=>p.pid===id)),...who.map(p=>p.pid)]).join('、'),outcome:$$('[data-progress]:checked',root).map(t=>t.dataset.progress).join('、')};
    if(!item.participants||item.participants===ps.filter(p=>chosen.includes(p.pid)).map(contactName).join('、'))item.participants=who.map(contactName).join('、');
    const priorSource=ps.find(p=>p.pid===r.sourcePerson);
    if(priorSource&&item.sourceLabel===contactName(priorSource))item.sourceLabel='';
    if(source&&!item.sourceLabel)item.sourceLabel=contactName(source);
    if(attachment?.text().trim()&&!item.channel)item.channel='会议';
    const ch={logs:S.replace(a,'logs',i,item)};
    const linked=S.applyProject(root,a,item,ch);
    if(source||who.length)ch.contacts=ps;
    const updated=tasks.map(t=>({...t}));
    for(const t of $$('[data-check]',root))updated[+t.dataset.check].done=t.checked;
    if($('#withTasks',root).checked)for(const row of $$('.taskRow',root)){
     const {task,deadline,time}=S.data(row);
     if(!task||time&&!deadline)throw Error('请填写待办事项，指定时间时也请填写日期');
     updated.push({uid:uid('TSK'),title:task,date:deadline,time,activity:item.uid,project:item.project,done:false})
    }
    if(JSON.stringify(updated)!==JSON.stringify(tasks))ch.tasks=updated;
    const first=updated.find(t=>t.activity===item.uid&&!t.done);
    if(updated.some(t=>t.activity===item.uid)){item.next=first?.title||'';item.due=first?.date||''}
    const advance=goNext;goNext=false;
    await persistLog(a,ch,item,ps,attachment);close();toast('跟进已保存'+(linked?'，'+linked:''));
    if(advance&&get(nextAccount.id))S.quickLog(get(nextAccount.id))
   },'保存跟进',840);
  const attachment=r.meeting?null:attach(el,ps);
  if(r.sentBatch)getX(el,'external').disabled=true;
  const add=()=>{$('#taskRows',el).insertAdjacentHTML('beforeend',taskRow({}));const t=$$('.taskRow',el).at(-1);$('button',t).onclick=()=>{t.remove();if(!$('.taskRow',el))$('#withTasks',el).click()};$('input',t).focus()};
  $('#withTasks',el).onchange=e=>{$('#taskBox',el).hidden=!e.target.checked;if(e.target.checked&&!$('.taskRow',el))add()};
  $('#moreTask',el).onclick=add;
  const ok=$('#ok',el);let goNext=false;
  if(i<0&&nextAccount){
   ok.insertAdjacentHTML('beforebegin','<button class="tint" id="nextLog" title="'+E(nextAccount.name)+'">保存并记下一家</button>');
   $('#nextLog',el).onclick=()=>{if(!ok.disabled){goNext=true;ok.click();goNext=false}}
  }
  el.onkeydown=e=>{if(!e.isComposing&&(e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();ok.click()}};
  getX(el,'text').focus()
 };
})(Sales);


((S)=>{
 const {input,btn,form,info,line,download}=S;
 S.tasksFor=({a,r})=>r.uid?A(a.tasks).filter(t=>t.activity===r.uid):[];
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
 const conference=x=>!!x.r.meeting||x.r.channel==='会议';
 const order=(x,y)=>y.r.date.localeCompare(x.r.date)||y.i-x.i;
 const row=({a,r,i,d})=>line('<strong>'+E(a.name)+'</strong>'+info([r.date,d?.name,r.category,r.channel].filter(Boolean).join(' · ')),E(r.text)+info([r.participants,r.sourceLabel&&'来源 '+r.sourceLabel,r.outcome,S.taskText({a,r})].filter(Boolean).join(' · '))+
   [['提问',r.question],['反馈',r.reply],['优点',r.strength],['改进',r.improve]].map(([k,v])=>v?info(k+'　'+v):'').join(''),
   btn('log:'+a.id+':'+i,'编辑复盘','tint')+btn('meeting:'+a.id+':'+i,r.meeting?'查看原文':'附 TXT')+btn('timeline:'+a.id,'历史跟进')+(d?btn('compare:'+a.id+':'+a.deals.indexOf(d),'决策链'):''));
 S.views.meetings=(root,tools,f)=>{
  tools.innerHTML=input('has','原文',f.has,['全部','已关联','待补充'])+input('from','开始',f.from,'date')+input('to','结束',f.to,'date')+btn('reportNew','＋ 记跟进','primary');
  S.bindTools(tools);
  const entries=[];
  for(const a of companies)A(a.logs).forEach((r,i)=>{
   const d=A(a.deals).find(d=>d.uid===r.project);
   if(conference({r})&&S.match(a.name,r.text,r.participants,r.sourceLabel,d?.name)&&(!f.from||r.date>=f.from)&&(!f.to||r.date.slice(0,10)<=f.to)&&(!f.has||f.has==='全部'||!!r.meeting===(f.has==='已关联')))entries.push({a,r,i,d})
  });
  root.innerHTML=S.list(entries.sort(order),row,'场','记录沟通时选择「会议」或附上 TXT，即可在这里回看。')
 };
 const dateStr=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 function stats(xs){
  const map=new Map(),industries=new Map(),gaps=[],out=[];
  for(const {a,r} of xs.slice().sort(order).reverse()){
   const k=a.industry||'行业待补';
   if(!industries.has(k))industries.set(k,{n:0,all:new Set(),yes:new Set(),step:new Set()});
   const b=industries.get(k);b.n++;b.all.add(a.id);
   if(r.response==='有回应')b.yes.add(a.id);
   if(split(r.outcome||'').some(x=>!['无进展','暂缓'].includes(x)))b.step.add(a.id);
   const time=Date.parse(r.date.slice(0,10));
   if(map.has(a.id))gaps.push((time-map.get(a.id))/86400000);
   map.set(a.id,time)
  }
  for(const [k,b] of [...industries].sort((a,b)=>b[1].step.size-a[1].step.size||b[1].n-a[1].n)){
   out.push(`${k}　跟进 ${b.n} 次，覆盖 ${b.all.size} 家，有回应 ${b.yes.size} 家，有进展 ${b.step.size} 家${b.all.size<3?'（样本较少）':''}`)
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
  for(const a of companies)A(a.logs).forEach((r,i)=>{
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
  root.innerHTML='<h3>'+from+' 至 '+to+'　'+E(f.span)+'复盘</h3><p>上期 '+prior+' 至 '+last+'。仅统计已归类的对客沟通，同一次会议只计一次。'+(to>today()?'本期尚未结束。':'')+'</p>'+
   '<div class="sale-kpis">'+data.metrics.map(([k,v],i)=>'<div>'+k+'<strong>'+v+'</strong>'+info('上期 '+prev.metrics[i][1])+'</div>').join('')+'</div>'+
   '<h3>行业表现</h3>'+(data.out.map(t=>'<p>'+E(t)+'</p>').join('')||info('本期暂无已归类的对客沟通'))+
   points.map(([title,items])=>'<h3>'+title+'</h3>'+info(items.slice(0,4).join(' ／ ')||'可在每次跟进的「沟通复盘」里补充')).join('')+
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
  for(const a of companies)A(a.logs).forEach((r,i)=>{if(!r.kind||r.kind==='待归类')items.push({a,r,i})});
  items.sort((x,y)=>y.r.date.localeCompare(x.r.date));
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

