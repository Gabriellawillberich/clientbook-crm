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
  let meetings=0,deal=0,people=0,signed=0,log=0;
  for(let a of companies){
   meetings+=A(a.logs).filter(r=>personal(r)&&(r.meeting||r.channel==='会议')).length;log+=A(a.logs).filter(personal).length;deal+=A(a.deals).length;
   people+=A(a.contacts).filter(personal).length;signed+=+!!entries(a).length
  }
  return [['reports',log,'table'],['meetings',meetings,'calendar'],['growth',null,'clock'],['deals',deal,'box'],['pool',signed,'calendar'],['network',people,'search']].map(([k,n,i])=>nav(k,titleMap[k],n,i)).join('')
 }
 function draw(){
  const fn=S.views[current];if(!fn)return false;
  rows=[];$('#fresh').hidden=true;$('.search').hidden=false;
  $('#query').placeholder=current==='network'?'查姓名、任职企业、职务':'查企业、项目或内容';
  $('#heading span').textContent='';$('#bar').innerHTML='<div class="sale-tools"></div>';
  const scroll=$('#stage').scrollTop;
  $('#stage').innerHTML='<div class="sales" id="saleRoot"></div>';
  fn($('#saleRoot'),$('.sale-tools'),S.filters);
  if(current==='meetings')$('#stage').scrollTop=scroll;
  return true
 }
 function list(items,renderRow,unit='条',empty='暂无匹配记录'){
  const max=Math.max(1,Math.ceil(items.length/40));
  S.offset=Math.min(S.offset,max-1);
  $('#heading span').textContent=N(items.length)+' '+unit;
  $('#footer').innerHTML='<div class="line">'+B('undo','撤销','link',undo?'':'disabled')+'<span class="muted">共 '+N(items.length)+' '+unit+'</span></div><div class="line push">'+btn('prev','‹')+(S.offset+1)+' / '+max+btn('next','›')+'</div>';
  return items.length?items.slice(S.offset*40,S.offset*40+40).map(renderRow).join(''):'<div class="empty">'+E(empty)+'</div>'
 }
 function bindTools(el){
  el.onchange=e=>{let k=e.target.dataset.x;if(!k)return;S.filters[k]=e.target.value;S.offset=0;repaint()}
 }
 function match(...args){return !q||norm(args.join(' ')).includes(norm(q))}
 function picker(kind,callback){
  const el=form('选择企业 · '+kind,'<div class="grid two">'+input('search','企业名称、品牌或编号')+'</div><div class="picklist"></div>');
  const show=()=>{$('.picklist',el).innerHTML=companies.filter(a=>facts(a).hay.includes(norm(data(el).search))).slice(0,40).map(a=>'<button class="navline" data-company="'+a.id+'">'+E(a.name)+' · '+E(displayId(a.id))+'</button>').join('')||'没有匹配的企业'};
  getX(el,'search').oninput=show;show();getX(el,'search').focus();
  el.onclick=e=>{if(e.target.dataset.company)callback(get(e.target.dataset.company))}
 }
 function download(name,content,type='application/json'){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const csv=rows=>'\uFEFF'+rows.map(row=>row.map(v=>{let s=str(v);return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n');
 function replace(a,k,i,obj){const arr=A(a[k]).slice();if(i>=0)arr[i]=obj;else arr.push(obj);return arr}
 // Account and activity actions keep the same destinations throughout the workbench.
 const accountLink=a=>'<button type="button" class="link account-link" data-sale="profile:'+E(a.id)+'" title="打开企业档案">'+E(a.name)+'</button>';
 const isMeeting=r=>!!r.meeting||r.channel==='会议';
 function activityLinks(a,r,i){
  const key=':'+a.id+':'+i;
  return btn('review'+key,'会议复盘','tint','对照原文，记录提问、客户反馈与改进')+
   btn('meeting'+key,r.meeting?'查看原文':'补充原文','flat','阅读或补充逐字稿，核对发言人')+
   btn('chain'+key,'决策链','flat','查看本场的关键人、立场和决策条件')
 }
 const quick=a=>'<div class="sale-choice">'+btn('log:'+a.id,'＋ 记跟进','primary')+btn('deal:'+a.id,'＋ 新建商机','tint')+btn('business:'+a.id,'项目与合同','tint')+btn('timeline:'+a.id,'全部跟进','tint')+btn('editPerson:'+a.id,'客户联系人 · '+A(a.contacts).length,'tint')+'</div>';
 const card=a=>'<div class="sales">'+quick(a)+line(tag(cooperation(a)),E(A(a.deals).map(d=>d.name+' · '+d.stage).join(' / ')||'暂无商机'),btn('network:'+a.id,'人脉关系','link'))+'</div>';
 function projectLink(a,r){
  if(!r.project)return '';
  const i=A(a.deals).findIndex(d=>d.uid===r.project);
  return i<0?info('原商机待核对'):btn('overview:'+a.id+':'+i,a.deals[i].name+' ↗','link')
 }
 function timeline(a,project=''){
  const logs=A(a.logs).map((r,i)=>({r,i})).filter(x=>!project||x.r.project===project).sort(S.newest);
  form(a.name+' · '+(project?'商机跟进':'全部跟进')+' · '+logs.length+' 条',
   '<div class="sale-choice">'+btn('profile:'+a.id,'企业档案','link')+btn('log:'+a.id,'＋ 记跟进','primary')+btn('business:'+a.id,'项目与合同','tint')+'</div>'+logs.map(({r,i})=>line(E(r.date||'日期待补')+info([personal(r)?'':'初始导入',r.channel,r.participants].filter(Boolean).join(' · ')),E(r.text)+info([r.outcome,r.sourceLabel].filter(Boolean).join(' · '))+projectLink(a,r),btn('log:'+a.id+':'+i,'编辑跟进')+(isMeeting(r)?activityLinks(a,r,i):btn('meeting:'+a.id+':'+i,'补充原文')))).join('')+(logs.length?'':'<p>先记录一次沟通，再添加会议转写。</p>'),null,'',1080)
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
  return '<div class="project-choice full" role="group" aria-label="本次跟进的商机">'+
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
    input('product','产品与范围'),input('amount','预计金额（元）','','number'),input('due','预计签约日','','date'))+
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
  if(deals.some(d=>d.name.trim()===v.name&&!['已签约','已关闭'].includes(d.stage)))throw Error('本企业已有同名商机，请选择关联或区分商机名称');
  item.uid=item.uid||uid('ACT');
  item.project=uid('OP');
  ch.deals=[...deals,{...v,uid:item.project,source:item.uid,currency:'CNY'}];
  return '已新建并关联「'+v.name+'」'
 }
 function deal(a,i=-1,signal=-1){
  i=+i;let d=A(a.deals)[i]||{},sig=A(a.signals)[signal];
  const formEl=form(a.name+' · 商机',grid(input('name','商机名称',d.name||sig?.name),input('kind','业务类型',d.kind||(sig?'扩容':'新签'),dealKinds),input('stage','销售阶段',d.stage,stages),
   input('product','产品与范围',d.product),input('amount',d.quotes?'旧预计金额（报价优先）':'预计金额（元）',d.amount,'number'),input('currency','币种',d.currency||'CNY'),input('due','预计签约日',d.due,'date'),input('owner','关键人',d.owner),
   input('base','原合同',d.base,[['','无'],...A(a.agreements).map(c=>[c.uid,c.name])]),input('source','来源跟进',d.source,[['','未指定'],...A(a.logs).filter(l=>personal(l)&&l.uid).map(l=>[l.uid,l.date+' '+l.text.slice(0,30)])]),
   input('next','下一次沟通',d.next),input('date','提醒日',d.date,'date'),input('risk','障碍与决策条件',d.risk||sig?.reason,'area'))+
   S.quoteFields(d)+info(parse(d.events).map(e=>e.day+' '+e.stage).join(' → ')),async(v,root)=>{
    v.quotes=S.readQuotes(root);
    if(!v.name||v.amount&&+v.amount<0)throw Error('请检查商机名称与金额');
    const item={...d,...v,uid:d.uid||uid('OP')},ch={deals:replace(a,'deals',i,item)};
    if(sig)ch.signals=replace(a,'signals',signal,{...sig,status:'已转商机'});
    if(v.next&&(v.next!==d.next||v.date!==d.date)){
     let n=A(a.tasks).findIndex(t=>t.project===item.uid&&!t.activity&&!t.done);
     ch.tasks=replace(a,'tasks',n,{...A(a.tasks)[n],project:item.uid,title:v.next,date:v.date,done:false})
    }
    if(v.stage==='已签约'&&!A(a.agreements).some(c=>c.deal===item.uid)){
     ch.agreements=[...A(a.agreements),{uid:uid('CT'),name:v.name,deal:item.uid,status:'已签约'}];ch.stage='已签约'
    }
    const n=await save(a,ch);if(ch.agreements)contract(n,n.agreements.length-1);else business(n)
   });S.bindQuotes(formEl)
 }
 function contract(a,i=-1){
  i=+i;const r=entries(a)[i]||{},lines=parse(r.lines);
  const row=l=>'<div class="record">'+grid(input('product','已购产品 / 范围',l.product),input('kind','业务类型',l.kind,dealKinds),input('quantity','数量',l.quantity,'number'),input('amount','签约金额',l.amount,'number'),input('currency','币种',l.currency||'CNY'),'<button class="flat removeLine">移除此项</button>')+'</div>';
  const el=form(a.name+' · 签约资料','<div id="agreement">'+grid(input('name','合同名称',r.name),input('number','合同编号',r.number),input('status','状态',r.status,['已签约','到期','解约','终止']),input('signed','实际签约日',r.signed,'date'),input('start','生效日',r.start,'date'),input('expiry','到期日',r.expiry,'date'),input('users','使用单位 / 企业编号',r.users),input('deal','本次成交商机',r.deal,projectOpts(a)),input('risk','续约风险',r.risk))+'</div><h3>已购明细 · 原范围续约与新增金额分行填写</h3><div id="products">'+lines.map(row).join('')+'</div><button class="tint" id="addProduct">＋ 产品明细</button>',async(_,root)=>{
   const v=data($('#agreement',root)),products=$$('#products .record',root).map(data);
   if(products.some(x=>!x.product||Number(x.amount)<0||Number(x.quantity)<0))throw Error('请检查产品名称、数量和金额');
   if(v.deal&&A(a.agreements).some((c,n)=>n!==i&&c.deal===v.deal))throw Error('该商机已关联合同，请编辑已有合同');
   const item={...r,...v,uid:r.uid||uid('CT'),name:v.name||'签约资料待补',lines:JSON.stringify(products)};
   const ch={agreements:replace(a,'agreements',i,item)};
   if(v.status==='已签约')ch.stage='已签约';
   if(v.deal)ch.deals=A(a.deals).map(d=>d.uid===v.deal?{...d,stage:'已签约'}:d);
   business(await save(a,ch))
  },'保存合同');
  $('#addProduct',el).onclick=()=>{$('#products',el).insertAdjacentHTML('beforeend',row({}));dirty=true};
  el.addEventListener('click',e=>{if(e.target.classList.contains('removeLine')){e.target.closest('.record').remove();dirty=true}})
 }
 function signal(a,i=-1,preset={}){
  i=+i;const r=A(a.signals)[i]||preset;
  form(a.name+' · 增购信号',grid(input('name','机会名称',r.name),input('date','发现日',r.date||today(),'date'),input('status','状态',r.status,['待验证','已确认','已转商机','忽略']),input('until','稍后提醒至',r.until,'date'),input('reason','客户原话或触发原因',r.reason,'area')),async v=>{
   if(!v.name||!v.reason)throw Error('请填写机会和触发原因');
   business(await save(a,{signals:replace(a,'signals',i,{...r,...v})}))
  })
 }
 function business(a){
  const id=a.id;
  form(a.name+' · '+cooperation(a),quick(a)+
   (A(a.signedRefs).length?'<p>签约归档　'+E(a.signedRefs.join(' / '))+'</p>':'')+
   '<div class="between"><h3>合作情况 · '+E(cooperation(a))+'</h3>'+btn('sign:'+id,entries(a).length?'＋ 新合同':'选择已签约并入池','primary')+'</div>'+
   entries(a).map((c,i)=>line(E(c.name)+info(contractState(c)),E(parse(c.lines).map(l=>l.product+' / '+l.kind+' '+money(l)).join('\n')||'已购范围待补')+info('到期 '+(c.expiry||'待补')+' · '+(c.risk||'暂无风险记录')),btn('contract:'+id+':'+i,'合同详情'))).join('')+
   '<div class="between"><h3>商机与项目</h3>'+btn('deal:'+id,'＋ 新商机','tint')+'</div>'+
   A(a.deals).map((d,i)=>line(E(d.name)+info(d.kind+' · '+d.stage),E([d.owner,d.risk,d.next].filter(Boolean).join(' / '))+info(money(d)+' · '+d.uid),btn('overview:'+id+':'+i,'项目全貌','tint')+btn('deal:'+id+':'+i,'编辑'))).join('')+
   '<details><summary>续约与增购线索</summary>'+A(a.news).filter(n=>n.verified&&n.date&&dateDiff(n.date)>=-90&&dateDiff(n.date)<=0&&/新建|扩建|扩产|增员|新开|扩张|投产/.test(n.title)&&!A(a.signals).some(x=>x.reason===n.title)&&facts(a).active).slice(0,2).map(n=>line('待验证 · 企业动态',E(n.title),btn('newsSignal:'+id+':'+a.news.indexOf(n),'核对信号'))).join('')+
   '<div class="between"><h3>增购信号</h3>'+btn('signal:'+id,'＋ 记录信号','tint')+'</div>'+
   A(a.signals).map((s,i)=>line(E(s.name)+info(s.status),E(s.reason),btn('signal:'+id+':'+i,'编辑')+(s.status==='已确认'?btn('convert:'+id+':'+i,'转为商机','tint'):''))).join('')+
   '</details><div class="sale-choice">'+btn('network:'+id,'企业人脉')+btn('profile:'+id,'完整档案')+btn('log:'+id,'＋ 记录沟通','primary')+'</div>',null,'',1000)
 }
 function overview(a,i){
  const d=a.deals[i],id=a.id,logs=A(a.logs).map((r,n)=>({r,n})).filter(x=>personal(x.r)&&x.r.project===d.uid).sort((x,y)=>y.r.date.localeCompare(x.r.date));
  form(a.name+' · '+d.name,tag(d.stage)+' '+E(d.kind+' · '+money(d))+
   line('已购范围',E(entries(a).flatMap(c=>parse(c.lines).map(l=>l.product)).join('、')||'待确认'),btn('business:'+id,'合同'))+
   line('关键人与决策条件',E([d.owner,d.risk].filter(Boolean).join(' / ')||'待补'),btn('network:'+id,'引荐路径'))+
   line('待办',E(A(a.tasks).filter(t=>personal(t)&&!t.done&&t.project===d.uid).map(t=>t.date+' '+t.title).join('\n')||'暂无'),btn('deal:'+id+':'+i,'编辑项目'))+
   '<div class="sale-choice">'+btn('log:'+id+':-1:'+d.uid,'＋ 项目跟进','primary')+btn('compare:'+id+':'+i,'商机决策链 · 跨会议对比','tint')+'</div>'+
   logs.map(({r,n})=>line(E(r.date)+info(r.channel),E(r.text)+info(r.participants),btn('log:'+id+':'+n,'编辑跟进')+(isMeeting(r)?activityLinks(a,r,n):btn('meeting:'+id+':'+n,'补充原文')))).join(''),null,'',1000)
 }
 function dealRow({a,d,i}){
  const logs=A(a.logs).filter(r=>personal(r)&&r.project===d.uid);
  const last=logs.reduce((prev,r)=>!prev||r.date>=prev.date?r:prev,null);
  const summary=last?info('最近跟进 · '+last.date+'　'+last.text.replace(/\s+/g,' ').slice(0,72)+(last.text.length>72?'…':'')):'';
  return line('<strong>'+E(d.name)+'</strong><small>'+accountLink(a)+'</small>',tag(d.stage)+' '+E(d.kind+' · '+money(d))+
   info([d.due,d.owner,d.risk].filter(Boolean).join(' / '))+summary,
   btn('log:'+a.id+':-1:'+d.uid,'＋ 记跟进','tint')+btn('overview:'+a.id+':'+i,'项目全貌'+(logs.length?' · '+logs.length+' 条':''))+btn('deal:'+a.id+':'+i,'编辑'))
 }
 function opportunityView(root,tools,f){
  const pool=current==='pool',range=Number(read('renewDays',90));
  tools.innerHTML=input('select','筛选',f.select,['全部',...(pool?['本年签约','在约','待生效','已签约待补','历史客户','即将到期','续约风险','增购机会','未约下次']:dealKinds)])+
   (pool?input('window','续约提醒 · 天',String(range),['30','60','90','120','180']):input('step','销售阶段',f.step,['全部',...stages]))+btn(pool?'newContract':'newDeal',pool?'＋ 签约客户':'＋ 新建商机','primary');
  bindTools(tools);if(pool)getX(tools,'window').onchange=e=>remember('renewDays',+e.target.value);
  const all=companies.flatMap(a=>{
   if(!pool)return A(a.deals).map((d,i)=>({a,d,i})).filter(({d})=>match(a.name,...A(a.aliases),d.name,d.product,d.owner,a.id)&&(!f.select||f.select==='全部'||d.kind===f.select)&&(!f.step||f.step==='全部'||d.stage===f.step));
   const cs=entries(a);if(!cs.length||!match(a.name,a.id,...A(a.aliases),...A(a.signedRefs),...cs.flatMap(c=>[c.name,c.lines,c.users])))return [];
   const dates=cs.filter(c=>contractState(c)!=='历史客户'&&c.expiry).map(c=>c.expiry).sort();
   const risk=cs.filter(c=>contractState(c)!=='历史客户').map(c=>c.risk).filter(Boolean);
   const active=facts(a).active&&!/停联/.test(a.state||'');
   const opps=A(a.deals).filter(d=>!['已签约','已关闭','暂缓'].includes(d.stage)&&['扩容','交叉销售','集团扩展'].includes(d.kind));
   const signals=A(a.signals).filter(s=>['待验证','已确认'].includes(s.status)&&(!s.until||s.until<=today()));
   const signalsFromNews=A(a.news).filter(n=>n.verified&&n.date&&dateDiff(n.date)>=-90&&dateDiff(n.date)<=0&&/新建|扩建|扩产|增员|新开|扩张|投产/.test(n.title)).slice(0,2);
   for(const n of signalsFromNews)if(!A(a.signals).some(x=>x.reason===n.title))signals.push({reason:n.title,status:'待验证'});
   const tags=[cooperation(a),S.wonIn(a,today().slice(0,4))&&'本年签约',active&&dates.length&&dateDiff(dates[0])<=range&&'即将到期',risk.length&&'续约风险',active&&(opps.length||signals.length)&&'增购机会',active&&!facts(a).next&&'未约下次'].filter(Boolean);
   if(f.select&&f.select!=='全部'&&!tags.includes(f.select))return [];
   return [{a,cs,dates,tags,risk,opps,signals,active}]
  });
  if(pool)all.sort((x,y)=>(x.dates[0]||'9999').localeCompare(y.dates[0]||'9999'));
  const metrics=pool?[['签约企业',all.length],['本年签约',all.filter(x=>x.tags.includes('本年签约')).length],['已填签约日',all.filter(x=>x.cs.some(c=>S.dayValid(c.signed))).length],['签约资料待补',all.filter(x=>x.tags.includes('已签约待补')).length]]:[];
  const moneyTotals=new Map();
  for(const x of all){
   const values=pool?x.cs.flatMap(c=>parse(c.lines)):[{...x.d,amount:S.forecast(x.d).amount}];
   for(const l of values)if(l.amount&&Number.isFinite(+l.amount)&&!['已关闭','已签约','暂缓'].includes(l.stage)){
    const k=l.kind+' · '+(l.currency||'未指定币种');moneyTotals.set(k,(moneyTotals.get(k)||0)+Math.round(100*Number(l.amount)))
   }
  }
  root.innerHTML=(metrics.length?'<div class="sale-kpis">'+metrics.map(([k,n])=>'<div>'+k+'<strong>'+N(n)+'</strong></div>').join('')+'</div>':'')+
   (moneyTotals.size?'<div class="block">'+(pool?'已签明细累计':'在谈预计金额（有多档报价时取最短年限）')+'　'+E([...moneyTotals].map(([k,v])=>k+' '+N(v/100)).join('　'))+'</div>':'')+list(all,({a,d,i,cs,dates,tags,risk,opps,signals,active})=>pool?
   line(accountLink(a)+info(A(a.signedRefs).join(' / ')||cs.map(c=>c.signed).filter(Boolean).join('、')||'签约日期待补'),tags.filter(t=>f.select===t||!['增购机会','未约下次','即将到期','续约风险'].includes(t)).map(t=>tag(t,/风险|即将|待补/.test(t))).join(' ')+
    info('已购 · '+(cs.flatMap(c=>parse(c.lines).map(l=>l.product+' '+l.quantity)).join('、')||'待补'))+
    (f.select==='增购机会'?E([...opps.map(o=>o.name),...signals.map(s=>s.reason)].join(' / ')):info(dates.length?'到期 '+dates[0]:'')),btn('business:'+a.id,'签约详情','tint')+btn('timeline:'+a.id,'沟通记录')):
   dealRow({a,d,i}),pool?'家':'项',pool?'选择「已签约」后企业会自动进入这里。':'在企业「记跟进」时选择「新建商机」，或点击上方「新建商机」。')
 }
 Object.assign(S,{accountLink,isMeeting,activityLinks,uid,parse,btn,tag,info,input,getX,grid,data,form,line,match,picker,bindTools,list,download,csv,replace,projectOpts,projectChoice,applyProject,dealKinds,kinds,channels,answers,outcome,entries,value,cooperation,inline,quick,card,nav:navItems,draw,log,business,timeline,
  dayValid:v=>/^\d{4}-\d\d-\d\d(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.test(v)&&Number.isFinite(Date.parse(v.slice(0,10)))&&new Date(v.slice(0,10)).toISOString().slice(0,10)===v.slice(0,10),
  enter(k){S.filters={};S.offset=0;$('#query').placeholder='查公司、品牌、联系人或 ID';S.selection?.clear();S.excluded?.clear()}
 });
 Object.assign(S.views,{deals:opportunityView,pool:opportunityView});
 Object.assign(S.actions,{prev:()=>{S.offset=Math.max(0,S.offset-1);repaint()},next:()=>{S.offset++;repaint()},profile:a=>openCard(a.id),log,business,deal,contract,signal,overview,timeline,
  newsSignal:(a,i)=>signal(a,-1,{name:'新增业务范围',reason:a.news[i].title,date:a.news[i].date}),convert:(a,i)=>deal(a,-1,+i),newDeal:()=>picker('新建商机',a=>deal(a)),newContract:()=>picker('签约客户',a=>S.actions.sign(a)),
  sign:async a=>{if(entries(a).length)return contract(a);if(!confirm('确认 '+a.name+' 已签约？保存后立即入池，合同资料可以稍后补。'))return;contract(await save(a,{stage:'已签约'}),0)}
 });
 document.addEventListener('click',async e=>{
  let b=e.target.closest('[data-sale]');if(!b||b.disabled)return;
  let [action,id,...rest]=b.dataset.sale.split(':');
  if($('#overlay').contains(b)&&dirty&&!confirm('离开将放弃尚未保存的输入，继续吗？'))return;
  b.disabled=true;
  try{await S.actions[action](get(id),...rest)}catch(err){fail(err)}finally{b.disabled=false}
 });
 return S
})();
