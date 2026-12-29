'use strict';
const Sales=(()=>{
 const S={actions:{},views:{},filters:{},offset:0}, uid=prefix=>prefix+'-'+crypto.randomUUID().replaceAll('-','').slice(0,16);
 const parse=(s,fallback=[])=>{try{const v=JSON.parse(s);return Array.isArray(v)?v:fallback}catch{return fallback}};
 const btn=(action,label,cls='flat',hint='')=>'<button type="button" class="'+cls+'" data-sale="'+E(action)+'"'+(hint?' title="'+E(hint)+'"':'')+'>'+E(label)+'</button>';
 const info=t=>'<small>'+E(t)+'</small>',tag=(v,bad=false)=>'<span class="'+(bad?'risk':'tagged')+'">'+E(v)+'</span>';
 const line=(head,body,actions='')=>'<div class="sale-line"><div>'+head+'</div><div>'+body+'</div><div class="sale-actions">'+actions+'</div></div>';
 const input=(k,title,v='',type='text')=>'<label class="field '+(type==='area'?'full':'')+'">'+E(title)+(
  Array.isArray(type)?'<select data-x="'+k+'">'+type.map(t=>Array.isArray(t)?Opt(t[0],t[1],t[0]===v):Opt(t,t,t===v)).join('')+'</select>':
  type==='area'?'<textarea data-x="'+k+'" rows="3">'+E(v)+'</textarea>':'<input data-x="'+k+'" type="'+type+'" value="'+E(v)+'">')+'</label>';
 const grid=(...items)=>'<div class="grid">'+items.join('')+'</div>', data=el=>readInputs($$('[data-x]',el));
 const readInputs=inputs=>Object.fromEntries(inputs.map(i=>[i.dataset.x,i.value.trim()]));
 const getX=(el,k)=>$('[data-x="'+k+'"]',el);
 function form(title,body,submit,caption='保存',width=900){
  let el=modal(title,'<div class="sales">'+body+'</div>'+(submit?bottom(caption):''),width);
  // Projects and meeting assessments are serialized separately from the activity.
  if(submit)bindSave(el,()=>submit(readInputs($$('[data-x]',el).filter(i=>!i.closest('.project-choice,.meeting-asset'))),el));return el
 }
 const money=r=>S.quoteLabel(r);
 const projectOpts=a=>[['','未指定项目'],...A(a.deals).map(x=>[x.uid,x.name])];
 const kinds=['对客沟通','批量触达','内部工作','资料维护','待归类'],channels=['电话','微信','邮件','拜访','会议','领英','转介绍','其他'];
 const answers=['未知','有回应','无回应'];
 const outcome=['','确认需求','关键人参与','约见','约定评估','报价','商务推进','明确决策条件','签约','暂缓','无进展'];
 const inline=r=>field('kind',r.kind||(r.text?'待归类':'对客沟通'),'活动类型',kinds)+field('channel',r.channel||'','沟通方式',['',...channels]);
 const entries=a=>A(a.agreements).length?a.agreements:a.stage==='已签约'?[{name:'签约资料待补',status:'已签约'}]:[];
 const contractState=r=>['解约','终止','到期'].includes(r.status)||r.expiry&&r.expiry<today()?'历史客户':r.start&&r.start>today()?'待生效':!r.signed||!parse(r.lines).length||!r.expiry?'已签约待补':'在约';
 const cooperation=a=>{
  const states=entries(a).map(contractState);
  return ['在约','待生效','已签约待补','历史客户'].find(s=>states.includes(s))||'未签约'
 };
 function value(a,k){
  if(k==='coop')return cooperation(a);
  return ''
 }
 function navItems(){
  let meetings=0,deal=0,people=0,signed=0;
  for(let a of companies){
   meetings+=A(a.logs).filter(r=>personal(r)&&(r.meeting||r.channel==='会议')).length;deal+=A(a.deals).length;
   people+=A(a.contacts).filter(personal).length;signed+=+!!entries(a).length
  }
  return [['reports',null,'table'],['meetings',meetings,'calendar'],['growth',null,'clock'],['deals',deal,'box'],['pool',signed,'calendar'],['network',people,'search']].map(([k,n,i])=>nav(k,titleMap[k],n,i)).join('')
 }
 function draw(){
  const fn=S.views[current];if(!fn||current==='today'&&S.filters.table)return false;
  rows=[];$('#fresh').hidden=true;$('.search').hidden=false;
  $('#query').placeholder=({network:'查姓名、企业、沟通、渠道或爱好',deals:'筛选企业、商机、产品或关键人',pool:'筛选客户、合同或产品',meetings:'筛选企业、会议或参与人',reports:'筛选企业、商机或跟进内容',growth:'筛选企业、商机或复盘内容'})[current]||'筛选本页';
  $('#heading span').textContent='';$('#bar').innerHTML='<div class="sale-tools"></div>';
  const scroll=$('#stage').scrollTop;
  $('#stage').innerHTML='<div class="sales" id="saleRoot"></div>';
  fn($('#saleRoot'),$('.sale-tools'),S.filters);
  const defaults=current==='reports'?{...S.period('本周'),period:'本周'}:current==='growth'?{anchor:today(),span:'月度',metric:'对客沟通'}:{};
  const active=q||Object.entries(S.filters).some(([k,v])=>v&&v!=='全部'&&v!==defaults[k]&&!['table','window','lane','scenario','group'].includes(k));
  if(active||current==='reports'&&S.excluded.size)$('.sale-tools').insertAdjacentHTML('beforeend',btn('resetView','重置本页','link','清除当前页面的查找、筛选和临时选择'));
  $('#stage').scrollTop=scroll;
  return true
 }
 function turnPage(direction){
  S.offset=Math.max(0,S.offset+direction);repaint();
  $('#saleRoot .detail-list')?.scrollIntoView({block:'start'})
 }
 function list(items,renderRow,unit='条',empty='暂无匹配记录'){
  const max=Math.max(1,Math.ceil(items.length/40));
  S.offset=Math.min(S.offset,max-1);
  $('#heading span').textContent=N(items.length)+' '+unit;
  $('#footer').innerHTML='<div class="line">'+B('undo','撤销','link',undo?'':'disabled')+'<span class="muted">共 '+N(items.length)+' '+unit+'</span></div><div class="line push">'+'<button type="button" class="flat" data-sale="prev" aria-label="上一页" '+(!S.offset?'disabled':'')+'>‹</button>'+(S.offset+1)+' / '+max+'<button type="button" class="flat" data-sale="next" aria-label="下一页" '+(S.offset+1>=max?'disabled':'')+'>›</button>'+'</div>';
  return items.length?items.slice(S.offset*40,S.offset*40+40).map(renderRow).join(''):'<div class="empty">'+E(empty)+'</div>'
 }
 function bindTools(el){
  el.onchange=e=>{let k=e.target.dataset.x;if(!k)return;S.filters[k]=e.target.value;S.offset=0;repaint()}
 }
 function match(...args){return !q||norm(args.join(' ')).includes(norm(q))}
 function picker(kind,callback){
  const el=form('选择企业 · '+kind,'<div class="grid two">'+input('search','企业名称、品牌或编号','','search')+'</div><div class="picklist"></div>');
  const search=getX(el,'search');
  function choose(a){
   if(!isLive(a?.id))return toast('原企业已变化，请重新选择');
   callback(a);
   const page=$('#content');
   if(page!==el&&!page.pageName&&!$('#overlay').hidden)desk.describe(page,kind,context(a),()=>choose(get(a.id)))
  }
  function show(){
   const query=norm(search.value);
   const hits=companies.filter(a=>!query||facts(a).hay.includes(query)).slice(0,40);
   $('.picklist',el).innerHTML=hits.map(a=>'<button class="navline" data-company="'+E(a.id)+'">'+E(a.name)+' · '+E(displayId(a.id))+'</button>').join('')||
    '<p>没有匹配的企业</p><button type="button" class="tint" data-create>新增抬头后继续'+E(kind)+'</button>'
  }
  el.pageName='选择企业';search.oninput=show;show();search.focus();
  el.onclick=e=>{
   if(e.target.dataset.company)choose(get(e.target.dataset.company));
   if(e.target.matches('[data-create]'))desk.visit(()=>intake(null,null,null,{name:search.value.trim(),choose}))
  }
 }
 function download(name,content,type='application/json'){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const csv=rows=>'\uFEFF'+rows.map(row=>row.map(v=>{let s=str(v);return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n');
 function replace(a,k,i,obj){const arr=A(a[k]).slice();if(i>=0)arr[i]=obj;else arr.push(obj);return arr}
 // Account and activity actions keep the same destinations throughout the workbench.
 const accountLink=a=>'<button type="button" class="link account-link" data-sale="profile:'+E(a.id)+'" title="打开企业档案">'+E(a.name)+'</button>';
 const projectButton=(a,d,cls='entity-name',caption=d?.name)=>{
  const i=A(a.deals).indexOf(d);
  return i<0?'':btn('overview:'+a.id+':'+i,caption||'未命名商机','link '+cls,'查看商机详情、跟进和待办')
 };
 const personButton=(a,i)=>btn('person:'+a.id+':'+i,a.contacts[i]?.name||a.contacts[i]?.title||'未署名','link entity-name','查看联系人与参与记录');
 const logLink=(a,r,caption=r.text,cls='entry-name')=>btn('log:'+a.id+':'+a.logs.indexOf(r),caption||'查看跟进','link '+cls,'打开本次沟通和待办');
 const itemAction=x=>x.w?'waitItem:'+x.a.id+':'+x.w.uid:'taskEdit:'+x.a.id+':'+x.n;
 const projectFor=(a,p)=>p&&A(a.deals).find(d=>d.uid===p);
 function context(a,p){
  const d=projectFor(a,p);
  return accountLink(a)+(d?'<span>›</span>'+projectButton(a,d,'context-project'):'')
 }
 function relatedTasks(a,r){
  return S.tasksFor({a,r}).map(t=>btn('taskEdit:'+a.id+':'+a.tasks.indexOf(t),
   [t.done?'已完成':'待办',t.date,t.title].filter(Boolean).join(' · '),'link entry-task','处理关联待办')).join('')
 }
 function startPage(a){
  const latest=A(a.logs).map((r,i)=>({r,i})).filter(x=>personal(x.r)).sort(S.newest);
  const actions=S.companyActions(a),open=A(a.deals).filter(d=>activeStages.includes(d.stage));
  const section=(title,link,body)=>'<section><div class="between"><h3>'+title+'</h3>'+link+'</div>'+body+'</section>';
  const row=(lead,sub='',aside='')=>'<div class="client-row"><div>'+lead+(sub?info(sub):'')+'</div>'+aside+'</div>';
  const all=(cmd,caption)=>btn(cmd+':'+a.id,caption,'link');
  const pending=actions.slice(0,4).map(x=>row(btn(itemAction(x),x.title,'link entry-name'),[x.w?'等客户反馈':'我的待办',projectFor(a,x.p)?.name].filter(Boolean).join(' · '),
   '<span class="wb-badge '+(x.rank===0?'over':x.rank===1?'now':'later')+'">'+E([x.date===today()?'今天':x.date||'未定日期',x.time].filter(Boolean).join(' '))+'</span>')).join('');
  const history=latest.slice(0,4).map(({r})=>row(logLink(a,r),[r.date,r.channel,r.participants].filter(Boolean).join(' · '),projectLink(a,r))).join('');
  const projects=open.slice(0,4).map(d=>row(projectButton(a,d),[d.stage,d.due&&'预计 '+d.due,money(d)].filter(Boolean).join(' · '),btn('log:'+a.id+':-1:'+d.uid,'记跟进','link'))).join('');
  const people=A(a.contacts).map((c,i)=>({c,i})).sort((x,y)=>+personal(y.c)- +personal(x.c)).slice(0,4).map(({c,i})=>row(personButton(a,i),[c.title,c.mobile||c.phone||c.email,c.status!=='待核实'&&c.status].filter(Boolean).join(' · '),btn('contactLog:'+a.id+':'+i,'记跟进','link'))).join('');
  return '<div class="sales client-home"><div class="client-strip"><div><strong>'+E([a.brand,a.industry,a.city].filter(Boolean).join(' · ')||a.legal||a.name)+'</strong>'+info([a.stage,a.state,cooperation(a),a.priority&&'优先级 '+a.priority].filter(Boolean).join('　'))+'</div>'+
   '<div class="sale-choice">'+btn('log:'+a.id,'＋ 记跟进','primary')+btn('taskNew:'+a.id,'安排待办','tint')+btn('deal:'+a.id,'新建商机','tint')+'</div></div>'+
   '<div class="client-grid">'+section('接下来要做 · '+actions.length,all('accountAgenda','全部事项'),pending||info('暂无待办或需复查的反馈'))+
   section('在谈商机 · '+open.length,all('business','全部商机与合同'),projects||info('暂无进行中的商机'))+
   section('最近沟通',all('timeline','全部跟进 · '+A(a.logs).length),history||info('尚未记录个人跟进'))+
   section('联系人 · '+A(a.contacts).length,btn('personNew:'+a.id,'新增联系人','link')+all('network','人脉关系'),people||info('可在记跟进时补充联系人'))+'</div></div>'
 }
 // Search the entire local library explicitly. The header query only filters
 // the current page. Meeting transcripts stay out of this index.
 function findAll(){
  const el=form('全局查找','<input type="search" data-find aria-label="查找客户、商机、联系人、沟通和待办" placeholder="输入企业名、编号、联系人、商机或沟通内容" autocomplete="off">'+
   '<div class="sale-choice" id="findKinds"></div><div id="findHits" aria-live="polite"></div>',null,'',780);
  const input=$('[data-find]',el),box=$('#findHits',el),bar=$('#findKinds',el);
  let kind='全部',timer,limit=25;
  const types=['企业','联系人','商机','合同','跟进','待办','反馈','动态'];
  function draw(){
   const needle=norm(input.value),matches=(...v)=>norm(v.join('|')).includes(needle);
   const sets=new Map(types.map(t=>[t,[]])),add=(type,key,name,sub)=>sets.get(type).push({type,key,name,sub});
   if(needle)for(const a of companies){
    const id=':'+a.id+':',base=a.name+' · '+displayId(a.id);
    if(matches(a.name,a.legal,a.brand,str(a.aliases),a.id,displayId(a.id),str(a.oldIds)))add('企业','profile:'+a.id,a.name,[displayId(a.id),a.city,a.industry].filter(Boolean).join(' · '));
    A(a.contacts).forEach((c,i)=>{if(matches(c.name,c.title,c.email,c.mobile,c.phone,c.source,c.referrer,c.focus,c.interests,c.notes,c.sourceRole,c.sourceTime))add('联系人','person'+id+i,c.name||c.title||'未署名',base+'　'+(c.title||''))});
    A(a.deals).forEach((d,i)=>{if(matches(d.name,d.product,d.owner,d.uid))add('商机','overview'+id+i,d.name,base+'　'+d.stage)});
    A(a.agreements).forEach((c,i)=>{if(matches(c.name,c.number,c.users))add('合同','contract'+id+i,c.name,base+'　'+(c.number||''))});
    A(a.logs).forEach((r,i)=>{if(matches(r.text,r.summary,r.participants,r.sourceLabel,r.question,r.reply))add('跟进','log'+id+i,r.text,base+'　'+[r.date,r.channel].filter(Boolean).join(' · '))});
    A(a.tasks).forEach((t,i)=>{if(matches(t.title))add('待办','taskEdit'+id+i,t.title,base+'　'+(t.done?'已完成':t.date||'日期待定'))});
    A(a.feedbacks).forEach(w=>{if(matches(w.label,w.reply))add('反馈','waitItem'+id+w.uid,w.label,base+'　'+w.state)});
    A(a.news).forEach((n,i)=>{if(matches(n.title))add('动态','newsItem'+id+i,n.title,base+'　'+(n.date||'日期待补'))})
   }
   const hits=kind==='全部'?[...sets.values()].flat():sets.get(kind);
   bar.innerHTML=needle?['全部',...types].map(k=>'<button type="button" data-kind="'+k+'" aria-pressed="'+(kind===k)+'" class="'+(kind===k?'tint':'flat')+'">'+k+(k==='全部'?'':' '+sets.get(k).length)+'</button>').join(''):'';
   box.innerHTML=!needle?info('搜索整个客户库，包含跟进和会议主题。按 Enter 打开第一条结果。'):hits.slice(0,limit).map(x=>
    '<button type="button" class="find-hit" data-sale="'+E(x.key)+'"><span class="pill">'+x.type+'</span><span>'+E(x.name)+info(x.sub)+'</span></button>').join('')+
    (hits.length>limit?'<button data-more type="button" class="link">显示更多 · 共 '+N(hits.length)+' 条</button>':'')||'<div class="empty">没有找到相符的'+(kind==='全部'?'记录':kind)+'，请检查关键词或切换范围。</div>';
  }
  function refresh(){clearTimeout(timer);if(el.isConnected){draw();desk.markLinks(box)}}
  input.oninput=()=>{clearTimeout(timer);limit=25;timer=setTimeout(refresh,135)};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();refresh();$('.find-hit',box)?.click()}};
  bar.onclick=e=>{if(e.target.dataset.kind){kind=e.target.dataset.kind;limit=25;refresh()}};
  box.onclick=e=>{if(e.target.hasAttribute('data-more')){limit+=25;refresh()}};
  desk.describe(el,'查找结果','',refresh);draw();input.focus()
 }
 const isMeeting=r=>!!r.meeting||r.channel==='会议';
 function activityLinks(a,r,i){
  const key=':'+a.id+':'+i;
  return btn('review'+key,'会议复盘','tint','对照原文，记录提问、客户反馈与改进')+
   btn('meeting'+key,r.meeting?'查看原文':'补充原文','flat','阅读或补充逐字稿，核对发言人')+
   btn('chain'+key,'决策链','flat','查看本场的关键人、立场和决策条件')
 }
 function projectLink(a,r){
  if(!r.project)return '';
  const i=A(a.deals).findIndex(d=>d.uid===r.project);
  return i<0?info('原商机待核对'):projectButton(a,a.deals[i],'related-project')
 }
 function timeline(a,project=''){
  const logs=A(a.logs).map((r,i)=>({r,i})).filter(x=>!project||x.r.project===project).sort(S.newest);
  form(a.name+' · '+(project?'商机跟进':'全部跟进')+' · '+logs.length+' 条',
   '<div class="sale-choice">'+btn('profile:'+a.id,'企业档案','link')+btn('log:'+a.id+(project?':-1:'+project:''),'＋ 记跟进','primary')+btn('business:'+a.id,'商机与合同','tint')+'</div>'+logs.map(({r,i})=>line(E(r.date||'日期待补')+info([personal(r)?'':'初始导入',r.channel,r.participants].filter(Boolean).join(' · ')),logLink(a,r)+relatedTasks(a,r)+info([r.outcome,r.sourceLabel].filter(Boolean).join(' · '))+projectLink(a,r),isMeeting(r)?activityLinks(a,r,i):btn('meeting:'+a.id+':'+i,'补充原文'))).join('')+(logs.length?'':'<p>先记录一次沟通，再添加会议转写。</p>'),null,'',1080)
 }
 function log(...args){return S.quickLog(...args)}
 const dealKinds=['新签','续约','扩容','交叉销售','集团扩展'],stages=['初步接触','阶段待核','需求确认','方案沟通','技术评估','商务谈判','已签约','暂缓','已关闭'];
 const activeStages=stages.filter(s=>!['已签约','已关闭','暂缓'].includes(s));
 function projectChoice(a,project=''){
  const key=uid('choice'),deals=A(a.deals).filter(d=>d.uid);
  const missing=project&&!deals.some(d=>d.uid===project);
  const radio=(mode,label,checked,disabled=false)=>'<label class="check"><input type="radio" name="'+key+'" value="'+mode+'" '+(checked?'checked ':'')+(disabled?'disabled':'')+'>'+label+'</label>';
  const opts=[['','请选择本企业的商机'],...deals.map(d=>[d.uid,[d.name,d.kind,d.stage,d.due].filter(Boolean).join(' · ')])];
  if(missing)opts.push([project,'原商机已找不到，请核对']);
  return '<div class="project-choice full" data-account="'+E(a.id)+'" role="group" aria-label="本次跟进的商机">'+
   '<div class="sale-choice">'+radio('none','不关联',!project)+radio('create','新建商机',false)+radio('link','关联已有商机',!!project,!deals.length&&!project)+
   (!deals.length&&!project?info('本企业暂无商机'):'')+'</div>'+
   '<div class="project-existing" '+(project?'':'hidden')+'>'+input('project','选择商机',project,opts)+'</div>'+
   '<div class="project-new" hidden></div></div>'
 }
 document.addEventListener('change',e=>{
  if(!e.target.matches('.project-choice input[type="radio"]'))return;
  const box=e.target.closest('.project-choice'),mode=e.target.value,create=$('.project-new',box);
  $('.project-existing',box).hidden=mode!=='link';
  create.hidden=mode!=='create';
  if(!create.hidden&&!create.childElementCount){
   create.innerHTML=grid(input('name','商机名称（必填）'),input('kind','业务类型','新签',dealKinds),input('stage','销售阶段',activeStages[0],activeStages),
    input('product','产品与范围'),input('unit','使用主体 / 部门'),input('base','原合同','',[['','不关联'],...A(get(box.dataset.account)?.agreements).map(c=>[c.uid,c.name])]),input('amount','预计金额（元）','','number'),input('due','预计签约日','','date'))+
    info('保存后自动加入商机管理，本条跟进将作为商机来源。');
   const amount=getX(create,'amount');amount.min='0';amount.step='0.01'
  }
 });
 function applyProject(root,a,item,ch){
  const box=$('.project-choice',root),mode=$('input:checked',box).value;
  if(mode==='none'){
   delete item.project;
   return ''
  }
  if(mode==='link'){
   const id=getX(box,'project').value,d=A(a.deals).find(d=>d.uid===id);
   if(!id||!d){
    if(id&&id===item.project)return '';
    throw Error('请选择本企业的商机')
   }
   item.project=id;
   return '已关联「'+d.name+'」'
  }
  const create=$('.project-new',box),v=data(create);
  if(!v.name)throw Error('请填写商机名称');
  if(!getX(create,'amount').validity.valid)throw Error('预计金额须为非负数，最多两位小数');
  if(!getX(create,'due').validity.valid||v.due&&!S.dayValid(v.due))throw Error('请核对预计签约日');
  const deals=ch.deals||A(a.deals);
  if(v.kind==='续约'&&v.base&&deals.some(x=>x.kind==='续约'&&x.base===v.base&&x.stage!=='已关闭'))throw Error('该合同已有续约项目，请选择关联');
  if(deals.some(d=>(d.name.trim()===v.name||v.unit&&v.product&&v.unit===d.unit&&d.product===v.product&&v.kind===d.kind)&&!['已签约','已关闭'].includes(d.stage)))throw Error('本企业已有同名商机，请选择关联或区分商机名称');
  item.uid=item.uid||uid('ACT');
  item.project=uid('OP');
  ch.deals=[...deals,{...v,uid:item.project,source:item.uid,currency:'CNY'}];
  return '已新建并关联「'+v.name+'」'
 }
 function deal(a,i=-1,signal=-1,base=''){
  i=+i;let d=A(a.deals)[i]||(base?{base,kind:'续约',name:(entries(a).find(c=>c.uid===base)?.name||'原合同')+'续约'}:{}),sig=A(a.signals)[signal];
  const formEl=form(a.name+' · 商机',grid(input('name','商机名称',d.name||sig?.name),input('kind','业务类型',d.kind||(sig?'扩容':'新签'),dealKinds),input('stage','销售阶段',d.stage,stages),
   input('product','产品与范围',d.product),input('amount',d.quotes?'旧预计金额（报价优先）':'预计金额（元）',d.amount,'number'),input('currency','币种',d.currency||'CNY'),input('due','预计签约日',d.due,'date'),input('owner','关键人',d.owner),
   input('base','原合同',d.base,[['','无'],...A(a.agreements).map(c=>[c.uid,c.name])]),input('source','来源跟进',d.source,[['','未指定'],...A(a.logs).filter(l=>personal(l)&&l.uid).map(l=>[l.uid,l.date+' '+l.text.slice(0,30)])]),
   input('next','下一次沟通',d.next),input('date','提醒日',d.date,'date'),input('risk','障碍与决策条件',d.risk||sig?.reason,'area'))+
   S.requirements(d)+S.quoteFields(d)+info(parse(d.events).map(e=>e.day+' '+e.stage).join(' → ')),async(v,root)=>{
    const closing=v.stage==='已关闭',quotes=S.readQuotes(root,d.quotes,closing);
    v.quotes=quotes??d.quotes??'';
    if(v.quotes!==d.quotes&&parse(v.quotes).some(t=>t.fee!=null&&t.arr!==''&&Math.round(t.amount*100)!==Math.round(t.arr*100)*t.years+Math.round(t.fee*100))&&!confirm('合同总价与 ARR × 年限 ＋ 一次性费用有差异。若存在折扣或分年计价，可保留已填总价。继续保存吗？'))return;
    v.currency=(v.currency||'CNY').toUpperCase();
    v.checklist=JSON.stringify(Array.from({length:6},(_,n)=>{const k='check'+n,mark=v[k];delete v[k];return mark}));
    if(v.kind==='续约'&&v.base&&A(a.deals).some((o,n)=>n!==i&&o.kind==='续约'&&o.base===v.base&&o.stage!=='已关闭'))throw Error('该合同已有续约商机，请直接查看原项目');
    if(i<0&&A(a.deals).some(o=>!['已签约','已关闭'].includes(o.stage)&&(o.name===v.name||v.product&&o.product===v.product&&o.kind===v.kind&&o.unit===v.unit)))throw Error('已有同名或同一主体与产品的商机，请核对后再建');
    if(v.due!==(d.due||'')&&d.due&&!v.delay&&!confirm('预计签约日发生变化，原因将标记为待补。继续保存？'))return;
    if(closing){
     const warnings=[];
     if(quotes===null)warnings.push('报价未填完整或有误。继续关闭将放弃本次所有报价修改，保留原报价。点“取消”可继续编辑。');
     if(!v.closedAs)warnings.push('未标注关闭分类，将不纳入输单率。');
     if(warnings.length&&!confirm(warnings.join('\n')+'\n继续关闭商机吗？'))return
    }
    if(!v.name||v.amount&&+v.amount<0)throw Error('请检查商机名称与金额');
    const item={...d,...v,uid:d.uid||uid('OP')},ch={deals:replace(a,'deals',i,item)};
    if(sig)ch.signals=replace(a,'signals',signal,{...sig,status:'已转商机'});
    if(v.next&&(v.next!==d.next||v.date!==d.date)){
     let n=A(a.tasks).findIndex(t=>t.project===item.uid&&!t.activity&&!t.done&&(t.planned||d.next&&t.title===d.next));
     ch.tasks=replace(a,'tasks',n,{...A(a.tasks)[n],planned:'1',project:item.uid,title:v.next,date:v.date,done:false})
    }
    if(v.stage==='已签约'&&!A(a.agreements).some(c=>c.deal===item.uid)){
     ch.agreements=[...A(a.agreements),{uid:uid('CT'),name:v.name,deal:item.uid,status:'已签约'}];ch.stage='已签约'
    }
    const n=await save(a,ch);
    if(ch.agreements)openDestination('contract',n,[n.agreements.length-1]);
    else if(desk.depth())close();
    else overview(n,n.deals.findIndex(x=>x.uid===item.uid));
    toast('商机已保存')
   });S.bindQuotes(formEl)
 }
 function contract(a,i=-1){
  i=+i;const r=entries(a)[i]||{},lines=parse(r.lines);
  const row=l=>'<div class="record">'+grid(input('product','已购产品 / 范围',l.product),input('kind','业务类型',l.kind,dealKinds),input('quantity','数量',l.quantity,'number'),input('amount','签约金额',l.amount,'number'),input('currency','币种',l.currency||'CNY'),'<button class="flat removeLine">移除此项</button>')+'</div>';
  const add=!A(a.agreements).length&&a.stage!=='已签约';
  const el=form(a.name+' · 签约资料',(add?info('保存合同后加入签约客户。签约日、金额和已购产品可稍后补充。'):'')+'<div id="agreement">'+grid(input('name','合同名称',r.name),input('number','合同编号',r.number),input('status','状态',r.status,['已签约','到期','解约','终止']),input('signed','实际签约日',r.signed,'date'),input('start','生效日',r.start,'date'),input('expiry','到期日',r.expiry,'date'),input('users','使用单位 / 企业编号',r.users),input('deal','本次成交商机',r.deal,projectOpts(a)),input('risk','续约风险',r.risk))+'</div><h3>已购明细 · 原范围续约与新增金额分行填写</h3><div id="products">'+lines.map(row).join('')+'</div><button class="tint" id="addProduct">＋ 产品明细</button>',async(_,root)=>{
   const v=data($('#agreement',root)),products=$$('#products .record',root).map(data);
   if(products.some(x=>!x.product||Number(x.amount)<0||Number(x.quantity)<0))throw Error('请检查产品名称、数量和金额');
   if(v.deal&&A(a.agreements).some((c,n)=>n!==i&&c.deal===v.deal))throw Error('该商机已关联合同，请编辑已有合同');
   const item={...r,...v,uid:r.uid||uid('CT'),name:v.name||'签约资料待补',lines:JSON.stringify(products)};
   const ch={agreements:replace(a,'agreements',i,item)};
   if(v.status==='已签约')ch.stage='已签约';
   if(v.deal)ch.deals=A(a.deals).map(d=>d.uid===v.deal?{...d,stage:'已签约'}:d);
   const fresh=await save(a,ch);if(desk.depth())close();else business(fresh);toast('合同已保存')
  },add?'保存并加入签约客户':'保存合同');
  $('#addProduct',el).onclick=()=>{$('#products',el).insertAdjacentHTML('beforeend',row({}));dirty=true};
  el.addEventListener('click',e=>{if(e.target.classList.contains('removeLine')){e.target.closest('.record').remove();dirty=true}})
 }
 function signal(a,i=-1,preset={}){
  i=+i;const r=A(a.signals)[i]||preset;
  form(a.name+' · 增购信号',grid(input('name','机会名称',r.name),input('date','发现日',r.date||today(),'date'),input('status','状态',r.status,['待验证','已确认','已转商机','忽略']),input('until','稍后提醒至',r.until,'date'),input('reason','客户原话或触发原因',r.reason,'area')),async v=>{
   if(!v.name||!v.reason)throw Error('请填写机会和触发原因');
   const fresh=await save(a,{signals:replace(a,'signals',i,{...r,...v})});if(desk.depth())close();else business(fresh)
  })
 }
 function business(a){
  const id=a.id;
  const page=form(a.name+' · 商机与合同','<div class="sale-choice">'+btn('log:'+id,'＋ 记跟进','primary')+btn('timeline:'+id,'全部跟进')+btn('network:'+id,'企业人脉')+'</div>'+S.waitHistory(a)+
   (A(a.signedRefs).length?'<p>签约归档　'+E(a.signedRefs.join(' / '))+'</p>':'')+
   '<div class="between"><h3>合作情况 · '+E(cooperation(a))+'</h3>'+btn('sign:'+id,entries(a).length?'＋ 新合同':'登记签约','primary')+'</div>'+
   entries(a).map((c,i)=>line(btn('contract:'+id+':'+i,c.name,'link entity-name','打开合同及已购明细')+info(contractState(c)),E(parse(c.lines).map(l=>l.product+' / '+l.kind+' '+money(l)).join('\n')||'已购范围待补')+info('到期 '+(c.expiry||'待补')+' · '+(c.risk||'暂无风险记录')),btn('contract:'+id+':'+i,'编辑合同')+(c.uid&&contractState(c)!=='历史客户'?btn('renewFrom:'+id+':'+i,'管理续约','link'):''))).join('')+
   '<div class="between"><h3>商机与项目</h3>'+btn('deal:'+id,'＋ 新商机','tint')+'</div>'+
   A(a.deals).map((d,i)=>line(projectButton(a,d)+info(d.kind+' · '+d.stage),E([d.owner,d.risk,d.next].filter(Boolean).join(' / '))+info(money(d)),btn('log:'+id+':-1:'+d.uid,'记跟进','tint')+btn('deal:'+id+':'+i,'编辑商机'))).join('')+
   '<details><summary>续约与增购线索</summary>'+A(a.news).filter(n=>n.verified&&n.date&&dateDiff(n.date)>=-90&&dateDiff(n.date)<=0&&/新建|扩建|扩产|增员|新开|扩张|投产/.test(n.title)&&!A(a.signals).some(x=>x.reason===n.title)&&facts(a).active).slice(0,2).map(n=>line('待验证 · 企业动态',E(n.title),btn('newsSignal:'+id+':'+a.news.indexOf(n),'核对信号'))).join('')+
   '<div class="between"><h3>增购信号</h3>'+btn('signal:'+id,'＋ 记录信号','tint')+'</div>'+
   A(a.signals).map((s,i)=>line(E(s.name)+info(s.status),E(s.reason),btn('signal:'+id+':'+i,'编辑')+(s.status==='已确认'?btn('convert:'+id+':'+i,'转为商机','tint'):''))).join('')+
   '</details>',null,'',1000);
  desk.describe(page,'商机与合同',context(a),()=>business(get(id)))
 }
 function overview(a,i){
  const d=a.deals[i],id=a.id,logs=A(a.logs).map((r,n)=>({r,n})).filter(x=>personal(x.r)&&x.r.project===d.uid).sort((x,y)=>y.r.date.localeCompare(x.r.date));
  const todo=A(a.tasks).filter(t=>personal(t)&&!t.done&&t.project===d.uid);
  const page=form(a.name+' · '+d.name,tag(d.stage)+' '+E(d.kind+' · '+money(d))+
   S.dealInfo(a,d)+line('已购范围',E(entries(a).flatMap(c=>parse(c.lines).map(l=>l.product)).join('、')||'待确认'),btn('business:'+id,'商机与合同'))+
   line('关键人与决策条件',E([d.owner,d.risk].filter(Boolean).join(' / ')||'待补'),btn('network:'+id,'引荐路径'))+
   line('待办 · '+todo.length,todo.map(t=>btn('taskEdit:'+id+':'+a.tasks.indexOf(t),[t.date,t.title].filter(Boolean).join('　'),'link entry-task')).join('')||'暂无',btn('taskNew:'+id+':'+d.uid,'安排待办'))+
   '<div class="sale-choice">'+btn('log:'+id+':-1:'+d.uid,'＋ 记跟进','primary')+btn('deal:'+id+':'+i,'编辑商机')+btn('compare:'+id+':'+i,'商机决策链 · 跨会议对比','tint')+'</div>'+
   logs.map(({r,n})=>line(E(r.date)+info(r.channel),logLink(a,r)+info(r.participants),isMeeting(r)?activityLinks(a,r,n):btn('meeting:'+id+':'+n,'补充原文'))).join(''),null,'',1000);
  desk.describe(page,'商机详情',context(a),()=>{
   const fresh=get(id),n=A(fresh?.deals).findIndex(t=>t.uid===d.uid);
   if(!isLive(id)||n<0)throw Error('原商机已变化，请重新选择');
   overview(fresh,n)
  })
 }
 function dealRow({a,d,i}){
  const logs=A(a.logs).filter(r=>personal(r)&&r.project===d.uid);
  const last=logs.reduce((prev,r)=>!prev||r.date>=prev.date?r:prev,null);
  const summary=last?logLink(a,last,'最近跟进 · '+last.date+'　'+last.text.replace(/\s+/g,' ').slice(0,72)+(last.text.length>72?'…':''),'entry-task'):info('还没有关联跟进');
  return line(projectButton(a,d)+'<small>'+accountLink(a)+'</small>',tag(d.stage)+' '+E(d.kind+' · '+money(d))+
   info([d.due,d.owner,d.risk].filter(Boolean).join(' / '))+summary,
   btn('log:'+a.id+':-1:'+d.uid,'＋ 记跟进','tint')+btn('taskNew:'+a.id+':'+d.uid,'安排待办')+btn('deal:'+a.id+':'+i,'编辑商机','link'))
 }
 function opportunityView(root,tools,f){
  const pool=current==='pool',range=Number(read('renewDays',90));
  tools.innerHTML=input('select','筛选',f.select,['全部',...(pool?['本年签约','已填签约日','在约','待生效','已签约待补','历史客户','即将到期','续约风险','增购机会','未约下次']:dealKinds)])+
   (pool?input('window','续约提醒 · 天',String(range),['30','60','90','120','180']):input('step','销售阶段',f.step,['全部',...stages]))+btn(pool?'newContract':'newDeal',pool?'＋ 签约客户':'＋ 新建商机','primary');
  bindTools(tools);if(pool)getX(tools,'window').onchange=e=>remember('renewDays',+e.target.value);
  const matched=companies.flatMap(a=>{
   if(!pool)return A(a.deals).map((d,i)=>({a,d,i})).filter(({d})=>match(a.name,...A(a.aliases),a.brand,displayId(a.id),d.name,d.product,d.owner,a.id)&&(!f.select||f.select==='全部'||d.kind===f.select)&&(!f.step||f.step==='全部'||d.stage===f.step));
   const cs=entries(a);if(!cs.length||!match(a.name,a.id,displayId(a.id),a.brand,...A(a.aliases),...A(a.signedRefs),...cs.flatMap(c=>[c.name,c.number,c.lines,c.users])))return [];
   const dates=cs.filter(c=>contractState(c)!=='历史客户'&&c.expiry).map(c=>c.expiry).sort();
   const risk=cs.filter(c=>contractState(c)!=='历史客户').map(c=>c.risk).filter(Boolean);
   const active=facts(a).active&&!/停联/.test(a.state||'');
   const opps=A(a.deals).filter(d=>!['已签约','已关闭','暂缓'].includes(d.stage)&&['扩容','交叉销售','集团扩展'].includes(d.kind));
   const signals=A(a.signals).filter(s=>['待验证','已确认'].includes(s.status)&&(!s.until||s.until<=today()));
   const signalsFromNews=A(a.news).filter(n=>n.verified&&n.date&&dateDiff(n.date)>=-90&&dateDiff(n.date)<=0&&/新建|扩建|扩产|增员|新开|扩张|投产/.test(n.title)).slice(0,2);
   for(const n of signalsFromNews)if(!A(a.signals).some(x=>x.reason===n.title))signals.push({reason:n.title,status:'待验证'});
   const tags=[cooperation(a),S.wonIn(a,today().slice(0,4))&&'本年签约',active&&dates.length&&dateDiff(dates[0])<=range&&'即将到期',risk.length&&'续约风险',active&&(opps.length||signals.length)&&'增购机会',active&&!facts(a).next&&'未约下次'].filter(Boolean);
   return [{a,cs,dates,tags,risk,opps,signals,active}]
  });
  const fits=(x,key)=>!key||key==='全部'||(key==='已填签约日'?x.cs.some(c=>S.dayValid(c.signed)):x.tags.includes(key));
  const all=pool?matched.filter(x=>fits(x,f.select)):matched;
  if(pool)all.sort((x,y)=>(x.dates[0]||'9999').localeCompare(y.dates[0]||'9999'));
  const metrics=pool?[['签约企业','全部'],['本年签约','本年签约'],['已填签约日','已填签约日'],['签约资料待补','已签约待补']]:[];
  const moneyTotals=new Map();
  for(const x of all){
   const values=pool?x.cs.flatMap(c=>parse(c.lines)):[{...x.d,amount:S.forecast(x.d,'primary').amount}];
   for(const l of values)if(l.amount!==''&&l.amount!=null&&Number.isFinite(+l.amount)&&!['已关闭','已签约','暂缓'].includes(l.stage)){
    const k=l.kind+' · '+(l.currency||'未指定币种');moneyTotals.set(k,(moneyTotals.get(k)||0)+Math.round(100*Number(l.amount)))
   }
  }
  root.innerHTML=(metrics.length?'<div class="sale-kpis">'+metrics.map(([k,key])=>'<button aria-pressed="'+((f.select||'全部')===key)+'" data-sale="poolFilter::'+key+'">'+k+'<strong>'+N(matched.filter(x=>fits(x,key)).length)+'</strong></button>').join('')+'</div>':'')+
   (!pool?info('待选主推 '+all.filter(({d})=>!['已关闭','暂缓','已签约'].includes(d.stage)&&S.forecast(d,'primary').undecided).length+' 个项目。'):'')+(moneyTotals.size?'<div class="block">'+(pool?'已签明细累计':'在谈预计金额（当前主推，待选和未填不计入）')+'　'+E([...moneyTotals].map(([k,v])=>k+' '+N(v/100)).join('　'))+'</div>':'')+list(all,({a,d,i,cs,dates,tags,risk,opps,signals,active})=>pool?
   line(accountLink(a)+info(A(a.signedRefs).join(' / ')||cs.map(c=>c.signed).filter(Boolean).join('、')||'签约日期待补'),tags.map(t=>tag(t,/风险|即将|待补/.test(t))).join(' ')+
    info('已购 · '+(cs.flatMap(c=>parse(c.lines).map(l=>[l.product,l.quantity].filter(v=>v!=null&&v!=='').join(' '))).join('、')||'待补'))+
    (f.select==='增购机会'?E([...opps.map(o=>o.name),...signals.map(s=>s.reason)].join(' / ')):cs.map((c,i)=>btn('contract:'+a.id+':'+i,[c.name,c.expiry&&'到期 '+c.expiry].filter(Boolean).join(' · '),'link entry-task')).join('')),btn('log:'+a.id,'＋ 记跟进','tint')+btn('business:'+a.id,'商机与合同')+btn('timeline:'+a.id,'全部跟进','link')):
   dealRow({a,d,i}),pool?'家':'项',pool?'选择「已签约」后企业会自动进入这里。':'在企业「记跟进」时选择「新建商机」，或点击上方「新建商机」。')
 }
 Object.assign(S,{openDestination,accountLink,context,projectButton,logLink,projectLink,personButton,itemAction,relatedTasks,startPage,isMeeting,activityLinks,uid,parse,btn,tag,info,input,getX,grid,data,form,line,match,picker,bindTools,list,download,csv,replace,projectOpts,projectChoice,applyProject,dealKinds,kinds,channels,answers,outcome,entries,value,cooperation,inline,nav:navItems,draw,log,business,timeline,
  dayValid:v=>/^\d{4}-\d\d-\d\d(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.test(v)&&Number.isFinite(Date.parse(v.slice(0,10)))&&new Date(v.slice(0,10)).toISOString().slice(0,10)===v.slice(0,10),
  enter(k){S.filters={};S.offset=0;$('#query').placeholder='查公司、品牌、联系人或 ID';S.selection?.clear();S.excluded?.clear()}
 });
 Object.assign(S.views,{deals:opportunityView,pool:opportunityView});
 Object.assign(S.actions,{findAll,newsItem:(a,i)=>Extras.editNews([a],{a,index:+i,entry:a.news[i]}),accountNews:a=>openCard(a.id,'企业动态'),
  poolFilter:(_,key)=>{S.filters.select=S.filters.select===key?'全部':key;S.offset=0;repaint()},
  resetView:()=>go(current),prev:()=>turnPage(-1),next:()=>turnPage(1),profile:a=>openCard(a.id),log,business,deal,contract,signal,overview,timeline,
  renewFrom:(a,i)=>{
   const c=entries(a)[i];if(!c?.uid)throw Error('请先补充合同');
   const n=A(a.deals).findIndex(o=>o.kind==='续约'&&o.base===c.uid&&o.stage!=='已关闭');
   return n>=0?overview(a,n):deal(a,-1,-1,c.uid)
  },
  newsSignal:(a,i)=>signal(a,-1,{name:'新增业务范围',reason:a.news[i].title,date:a.news[i].date}),convert:(a,i)=>deal(a,-1,+i),newDeal:()=>picker('新建商机',a=>deal(a)),newContract:()=>picker('签约客户',a=>S.actions.sign(a)),
  sign:a=>openDestination('contract',a,[A(a.agreements).length?-1:0])
 });
 // Use the originating account and stable record ID when returning after a
 // child write. Never re-open a different row just because its index matches.
 const destinations={
  profile:['企业档案'],timeline:['跟进记录'],business:['商机与合同'],overview:['商机详情','deals'],person:['联系人','contacts'],compare:['决策链','deals'],
  log:['跟进','logs'],meeting:['会议原文','logs'],review:['复盘','logs'],chain:['决策链','logs'],linkProject:['本次沟通','logs'],
  taskEdit:['待办','tasks'],waitItem:['客户反馈'],deal:['商机编辑','deals'],contract:['合同','agreements'],signal:['增购线索','signals'],
  accountAgenda:['全部事项'],companyTasks:['跟进事项'],accountNews:['企业动态'],editPerson:['联系人'],accountNetwork:['企业人脉'],
  newsLog:['记跟进','news'],newsItem:['企业动态','news'],newsTask:['安排待办','news'],contactEdit:['编辑联系人','contacts'],contactLog:['记跟进','contacts'],personNew:['新增联系人'],taskNew:['安排待办'],renewFrom:['续约','agreements'],job:['任职经历','contacts'],tie:['人脉关系','contacts'],movePerson:['变更任职','contacts'],convert:['转为商机'],newsSignal:['增购线索'],sign:['签约资料'],taskLog:['记跟进','tasks']
 };
 // Inside a draft, links may inspect saved records but cannot start a second edit.
 const inspectable=new Set(['profile','newsItem','accountNews','accountNetwork','person','business','overview','timeline','accountAgenda','companyTasks','network','review','meeting','chain','compare','taskEdit','waitItem','contract']);
 S.canInspect=key=>{
  const [action,id,i]=key.split(':');
  return action==='log'?i!==undefined&&Number(i)>=0:inspectable.has(action)
 };
 function openDestination(action,a,args){
  const [name,field]=destinations[action],index=Number(args[0]),obj=field&&A(a[field])[index];
  const identity=field==='contacts'?'pid':'uid',uuid=obj?.[identity];
  if(!isLive(a.id)||field&&index>=0&&!obj&&!(field==='agreements'&&(entries(a)[index]||!index&&!A(a.agreements).length)))throw Error('记录已更新，请重新选择');
  const origin=$('#content'),result=S.actions[action](a,...args),el=$('#content');
  if(el!==origin&&!el.pageName&&!$('#overlay').hidden){
   const p=field==='deals'&&action==='overview'?'':obj?.project||obj?.deal||(action==='waitItem'&&S.waits(a).find(w=>w.uid===args[0])?.project)||(action==='timeline'?args[0]:action==='log'?args[1]:action==='taskNew'?args[0]:'');
   desk.describe(el,name,context(a,p),()=>{
    const fresh=get(a.id),params=args.slice();
    if(!isLive(a.id))throw Error('该客户已移出当前客户库');
    if(obj){
     const n=A(fresh[field]).findIndex(x=>uuid?x[identity]===uuid:JSON.stringify(x)===JSON.stringify(obj));
     if(n<0)throw Error('原记录已变化，请重新选择');
     params[0]=n
    }
    openDestination(action,fresh,params)
   })
  }
  return result
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-sale]');if(!b||b.disabled)return;
  let [action,id,...rest]=b.dataset.sale.split(':'),a=get(id);
  const inside=$('#overlay').contains(b);
  if(action==='network'&&inside&&a)action='accountNetwork';
  if(inside&&$('#content [data-saving]'))return;
  if(inside&&b.recordRev!==undefined&&b.recordRev!==a?.rev)return toast('该档案已更新，请返回后重新打开');
  if(destinations[action]&&id&&!isLive(id))return toast('该企业已不在当前客户库中');
  if(inside&&(desk.frozen()||dirty&&destinations[action])&&!S.canInspect(b.dataset.sale))return toast('请先返回保存草稿');
  b.disabled=true;
  try{
   if(destinations[action]&&a){
    const open=()=>openDestination(action,a,rest);
    await (inside?desk.visit(open):open())
   }else{
    if(inside&&dirty&&!confirm('离开将放弃尚未保存的输入，继续吗？'))return;
    await S.actions[action](a,...rest)
   }
  }catch(err){fail(err)}finally{b.disabled=false}
 });
 return S
})();
