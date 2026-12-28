'use strict';
const $=(s,o=document)=>o.querySelector(s), $$=(s,o=document)=>Array.from(o.querySelectorAll(s)),E=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])), N=v=>Number(v).toLocaleString('zh-CN'),A=v=>Array.isArray(v)?v:[],uniq=v=>[...new Set(v.filter(Boolean))], split=v=>uniq(String(v).split(/[,，、;\n；]/).map(s=>s.trim())),str=v=>Array.isArray(v)?v.join('、'):String(v??''),norm=v=>str(v).normalize('NFKC').toLowerCase().replace(/\s/g,'');
const paths={table:'M3 4h18v16H3z M3 10h18M10 10v10',calendar:'M3 5h18v16H3z M3 10h18M8 3v4m8-4v4M8 15l3 2 5-5',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l4 2',box:'M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5',trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7',search:'M16 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15 15l6 6',sync:'M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5M4 16a8 8 0 0 0 14 2l3-3m0 5v-5h-5',filter:'M3 6h3m4 0h11M3 12h10m4 0h4M3 18h5m4 0h9M6 4h4v4H6zM13 10h4v4h-4zM8 16h4v4H8z',edit:'M14 5l5 5M4 20l5-1L21 7l-4-4L5 15z'};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const B=(id,title,cls='',attrs='')=>'<button type="button" data-act="'+E(id)+'" class="'+cls+'" '+attrs+'>'+title+'</button>',Opt=(value,label,selected)=>'<option value="'+E(value)+'" '+(selected?'selected':'')+'>'+E(label)+'</option>',options=(list,sel)=>list.map(x=>Opt(x,x,x===sel)).join('');
const labels={coop:'合作情况',name:'公司抬头',legal:'工商全称',aliases:'别名 / 曾用名',brand:'品牌',website:'官网',city:'城市',industry:'行业',address:'办公地址',hq:'总部地址',factory:'工厂地址',registered:'注册地址',headcount:'企业人数',scope:'人数口径',asof:'人数日期',im:'IM',hr:'人事系统',ats:'招聘系统',pay:'薪酬系统',oa:'OA',other:'其他系统',rival:'竞品公司',rivalStatus:'竞品状态',renew:'合同到期',stage:'跟进阶段',priority:'优先级',state:'客户状态',resume:'恢复日期',tags:'共性标签',sources:'来源',review:'待核事项',related:'关联 ID',created:'建档日期',notes:'笔记',next:'下次跟进',task:'待办内容',last:'最近跟进',event:'最新业务动态',section:'分区',memo:'面板备注',contact:'联系人',contactTitle:'联系人职务',contactTel:'联系电话',contactMobile:'联系人手机',contactPhone:'联系人座机',contactEmail:'联系人邮箱',contactStatus:'联系状态',contactSource:'联系人来源',contactNotes:'联系人备注',count:'个人联系人数量',panels:'所属面板',id:'企业 ID'};
const lists=['tags','sources','aliases','review','related'],calendarKeys=['asof','renew','resume','next'], choices={stage:['未联系','已联系','已回复','已约见','需求确认','方案沟通','商务谈判','已签约','暂缓','已关闭'],priority:['A','B','C'],state:['跟进中','暂停','停联','已归档'],im:['飞书','钉钉','企业微信','微信','自研'],hr:['自研','北森','SAP','Workday','用友','金蝶','Moka'],rivalStatus:['待核','接洽中','试用','在用','已替换']};
const defaults={综合视图:'name contact contactTel contactEmail industry city stage coop tags sources next address headcount im hr rival event',跟进视图:'name contact contactTel contactEmail next task last coop stage priority count state resume tags',业务系统:'name contact im hr ats pay oa rival rivalStatus renew other headcount address'};
const baseWidth={logAction:110,name:238,contact:138,contactTel:153,contactTitle:138,contactEmail:210,contactMobile:155,contactPhone:150,industry:146,city:112,address:188,headcount:108,im:99,hr:130,rival:128,stage:122,tags:162,sources:148,next:115,task:210,last:260,event:200,notes:280,count:100,section:125,memo:165,priority:100};
const day=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')},today=()=>day(),dateDiff=d=>Math.round((Date.parse(d.slice(0,10))-Date.parse(today()))/86400000);
const bareId=id=>String(id).replace(/^GA-(?=\d+$)/,''), displayId=id=>/^(?:GA-|[0-9]{6,12}$)/.test(id)?read('numberPrefix','')+bareId(id):id;
function resolveAccount(id){
 const pre=read('numberPrefix',''),v=pre&&id.startsWith(pre)?id.slice(pre.length):id;
 return isCo(get(id))?id:isCo(get(v))?v:isCo(get('GA-'+v))?'GA-'+v:id
}
const db=new Map(),sel=new Set(),dataIndex=new WeakMap(),panelIndex=new Map(),isCo=a=>a&&/^(?:GA-|[0-9]{6,12}$)/.test(a.id),get=id=>db.get(id),read=(k,v)=>{try{return JSON.parse(localStorage.getItem('ga.'+k))??v}catch{return v}},remember=(k,v)=>{try{localStorage.setItem('ga.'+k,JSON.stringify(v))}catch{}};
let companies=[],boards=[],inbox=[],trash=[],rows=[],page=0,current='bd',view='综合视图',per=50,quick='',q='',epoch='',ver=0,undo=false,errors={},missing=[],config=read('views',{}),expandedBoard=false,chg=0,edit=null,refreshing=false,toastTime,dirty=false,focusDate=today();
const titleMap={bd:'BD 工作台',reports:'工作报告',meetings:'会议记录',growth:'个人复盘',deals:'商机管理',pool:'签约客户',network:'联系人中心',all:'全部抬头',today:'今日跟进',news:'企业动态',review:'待整理',trash:'回收站'},pnow=()=>current.startsWith('PN-')?get(current):null,titleNow=()=>pnow()?.name||titleMap[current]||'全部抬头';
function persist(){remember('views',config)}
function toast(msg){let t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTime);toastTime=setTimeout(()=>t.hidden=true,4200)}
function modal(title,html,w=800){$('#dialog').style.maxWidth=Number(w)+'px';$('#dialog h2').textContent=title;let el=document.createElement('div');el.id='content';el.innerHTML=html;$('#content').replaceWith(el);$('#overlay').hidden=false;dirty=false;el.addEventListener('input',()=>dirty=true);return el}
function close(){ $('#overlay').hidden=true;$('#content').replaceChildren();dirty=false }
function dismiss(){if(!dirty||confirm('放弃尚未保存的输入？'))close()}
async function api(path,body){let r=await fetch(path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json','X-GA':'1'},body:JSON.stringify(body)});let v=await r.json();if(!r.ok)throw Error(v.error||'暂时无法连接本机服务');
 if(current==='all'&&body&&(path==='/api/intake'||path==='/api/meeting'&&body.op==='link'||path==='/api/mass'&&v.records?.some(isCo)))recentFirst();
 return v}
function fail(e){toast(e.message||'操作未完成')}
window.addEventListener('unhandledrejection',e=>{fail(e.reason);e.preventDefault()});
function reindex(){
 companies=[];boards=[];trash=[];inbox=[];panelIndex.clear();
 for(let a of db.values()){
  if(a.trash)trash.push(a);else if(isCo(a))companies.push(a);else if(a.id.startsWith('PN-'))boards.push(a);else inbox.push(a);
  for(let k of Object.keys(a.custom||{}))registerKey(k)
 }
 for(let k of read('extra',[]))registerKey(k);
 const order=new Map(read('boardOrder',[]).map((id,i)=>[id,i]));
 companies.sort((a,b)=>bareId(a.id).localeCompare(bareId(b.id)));boards.sort((a,b)=>+!!b.pinned- +!!a.pinned||(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity)||a.id.localeCompare(b.id));
 for(let p of boards){
  let skip=new Set(p.exclude),ids=new Set(p.mode==='规则'?[]:p.ids);
  if(p.mode!=='手选'&&Object.values(p.rule||{}).some(Boolean))for(let a of companies)if(matches(a,p.rule))ids.add(a.id);
  for(let id of ids)if(skip.has(id)||!isCo(get(id))||get(id).trash)ids.delete(id);
  panelIndex.set(p.id,ids)
 }
 if(current.startsWith('PN-')&&(!pnow()||pnow().trash))current='all';
 for(let id of sel)if(!get(id))sel.delete(id);
}
const resolved=()=>boards.map(p=>({...p,ids:[...panelIndex.get(p.id)]})),membership=id=>boards.filter(p=>panelIndex.get(p.id)?.has(id));
// Personal statistics are scoped by row. Old accounts can have new activities.
const personal=r=>r?.origin!=='seed';
function facts(a){
 let z=dataIndex.get(a);if(z?.day===focusDate)return z;
 const tasks=A(a.tasks).filter(t=>personal(t)&&!t.done).sort((a,b)=>((a.date||'9999')+(a.time||'24:00')).localeCompare((b.date||'9999')+(b.time||'24:00'))),next=tasks[0]?.date||'',last=A(a.logs).filter(r=>personal(r)&&!['资料维护','内部工作'].includes(r.kind)).sort((a,b)=>b.date.localeCompare(a.date))[0],news=A(a.news).filter(n=>n.verified).sort((a,b)=>b.date.localeCompare(a.date)),active= !/停联|归档|暂停/.test(a.state||'')||!!(a.resume&&a.resume<=focusDate);
 z={day:focusDate,active,next,tasks,last,news,due:!!(active&&next&&next<=focusDate),late:!!(active&&next&&next<focusDate),soon:!!(active&&next&&next>focusDate&&next<=day(7)),recent:A(a.news).some(n=>!n.read||n.date>=day(-6)),need:!a.im||!a.hr||!a.rival,
 hay:norm([a.name,a.id,displayId(a.id),a.legal,a.brand,a.aliases,a.oldIds,a.website,a.address,a.industry,a.tags,a.city,a.sources,a.related,...Object.values(a.custom||{}),...A(a.contacts).flatMap(c=>[c.name,c.phone,c.mobile,c.email,c.title,c.status])].join('|'))};
 dataIndex.set(a,z);return z
}
function val(a,k,p=pnow()){
 if(contactKeys.has(k))return contactValues(a,k).join('、');
 if(k.startsWith('@'))return a.custom?.[k.slice(1)]||'';
 if(k==='id')return displayId(a.id);
 if(k==='coop')return Sales.value(a,k);
 switch(k){case'next':return facts(a).next;case'logAction':return '';case'task':return facts(a).tasks[0]?[facts(a).tasks[0].time,facts(a).tasks[0].title].filter(Boolean).join(' '):'';case'last':return [facts(a).last?.date,facts(a).last?.text].filter(Boolean).join(' ');case'event':return facts(a).news[0]?.title||'';case'count':return A(a.contacts).filter(personal).length;case'panels':return membership(a.id).map(p=>p.name).join('、');case'section':return p?.places?.[a.id]||p?.sections?.[0]||'';case'memo':return p?.memos?.[a.id]||'';default:return str(a[k])}
}
function matches(a,f){
 return Object.entries(f||{}).every(([k,v])=>{if(!v)return true;
 if(k==='email')return v==='有邮箱'?A(a.contacts).some(c=>c.email):!A(a.contacts).some(c=>c.email);
 if(k==='period')return filt(a,v);
 if(k==='eventType')return A(a.news).some(n=>n.type===v);
 let raw=norm(val(a,k,null));return v==='空白'?!raw:v.split('|').some(x=>raw.includes(norm(x)))})
}
function filt(a,k){
 let z=facts(a);switch(k){
 case 'pending':return !isCo(a);case 'check':return isCo(a)&&!!a.review?.length;case 'late':return z.late;case 'today':return z.due&&!z.late;case 'due':return z.due;case 'soon':return z.soon;case 'undated':return z.active&&z.tasks.some(t=>!t.date);case 'unset':return z.active&&!!a.logs?.length&&!z.tasks.length;case 'alltask':return !!z.tasks.length;case 'need':return needsInfo(a);case 'recent':return z.recent;default:return true}
}
function scope(){
 if(pnow())return [...panelIndex.get(current)].map(get);
 if(current==='trash')return trash;
 if(current==='review')return [...inbox,...companies.filter(a=>a.review?.length)];
 if(current==='today')return companies.filter(a=>facts(a).tasks.length||A(a.logs).some(personal));
 return companies
}
function recentFirst(){
 const c=cfg();c.order='';c.reverse=false;
 page=0;$('#stage').scrollTop=0
}
function filtered(base,except=''){
 let c=cfg(),qs=norm(q),filter=Object.values(c.filter).some(Boolean),out=base.filter(a=>(!qs||facts(a).hay.includes(qs))&&(!filter||matches(a,c.filter))&&filt(a,quick)&&passesHeader(a,c,except));
 if(c.order&&!except){let numeric=fieldDef(c.order)?.type==='number',cmp=new Intl.Collator('zh-CN',{numeric:true});out.sort((a,b)=>{let x=str(val(a,c.order)),y=str(val(b,c.order));return (!x||!y)?+!!y- +!!x:(numeric?Number(x)-Number(y):cmp.compare(x,y))*(c.reverse?-1:1)})}
 else if(current==='all'&&!except)out.sort((a,b)=>(b.modifiedUs||0)-(a.modifiedUs||0)||Number(bareId(b.id))-Number(bareId(a.id)));
 else if(current==='today')out.sort((a,b)=>(facts(a).next||'9999').localeCompare(facts(b).next||'9999'));
 return out
}
let queue=Promise.resolve();
function reload(force=true){const sync=async()=>{
 const r=await api('/api/state?v='+ver+'&epoch='+epoch),changed=r.full||ver!==r.version||focusDate!==today()||undo!==r.canUndo;
 const fieldUpdate=r.schemaRev!==undefined&&r.schemaRev!==schemaRev&&!edit&&$('#overlay').hidden;
 if(fieldUpdate){await loadSchema();if($('#fieldsEditor'))settingsPage('fields')}
 if(r.full)db.clear();for(let id of r.removed)db.delete(id);for(let a of r.records)db.set(a.id,a);
 epoch=r.epoch;ver=r.version;errors=r.errors;missing=r.missing;undo=r.canUndo;
 $('#status').textContent=r.schemaError?'请检查全局字段文件':'本地笔记已同步';
 if(changed||force||fieldUpdate){focusDate=today();reindex();if(!edit)render();else chg++}
 };queue=queue.catch(()=>{}).then(sync);return queue}
async function mass(items){let r=await api('/api/mass',{items});return r.records}
async function patch(a,changes){let [n]=await mass([{id:a.id,rev:a.rev,changes}]);return n}
async function save(a,changes){let n=await patch(a,changes);await reload();return n}
function nav(id,title,n,k,i){
 let mark=k?icon(k):'<i class="dot" style="background:'+['#91bdfa','#8fcfc3','#adb5df','#b1cbdc','#c4b4ed','#94b9f2','#f5c959'][i%7]+'"></i>';
 return B('go:'+id,mark+'<span>'+E(title)+'</span><b>'+(n==null?'':N(n))+'</b>','navline '+(current===id?'active':''),'title="'+E(title)+'"')
}
function render(){
 closeHeader();
 let p=pnow(),base=scope(),n=companies.filter(a=>facts(a).due).length,news=companies.filter(a=>facts(a).recent).length;
 let bar=$('#bar'),stage=$('#stage'),foot=$('#footer'),cards=$('#cards');
 $('#navigation').innerHTML=nav('bd','BD 工作台',null,'box')+nav('all','全部抬头',companies.length,'table')+nav('today','今日跟进',n,'calendar')+Sales.nav()+nav('news','企业动态',news,'clock')+nav('review','待整理',inbox.length+companies.filter(a=>a.review?.length).length,'box')+
 '<div class="groupTitle between"><button data-act="boards" class="link">我的面板 · 排序</button>'+B('createPanel','＋','link','aria-label="新建面板"')+'</div>'+boards.filter(p=>!p.archived||p.id===current).map((p,i)=>nav(p.id,(p.pinned?'★ ':'')+p.name,panelIndex.get(p.id).size,null,i)).join('')+'<div class="navbottom"></div>'+nav('trash','回收站',trash.length,'trash');
 $('#warnings').innerHTML=(Object.keys(errors).length+missing.length?B('errors','有 '+(Object.keys(errors).length+missing.length)+' 份笔记需检查 · 查看详情','note'):'');
 $('#heading').innerHTML='<h1 title="'+E(titleNow())+'">'+E(titleNow())+'</h1><span>'+N(base.length)+(current==='review'||current==='trash'?' 条':' 家企业')+'</span>';
 cards.innerHTML='';bar.innerHTML='';foot.innerHTML='';$('.search').hidden=current==='news';$('#fresh').hidden=['news','review','trash'].includes(current);
 const stats=current==='all'||!!p,showCards=overviewOpen();
 $('#overview').hidden=!stats;$('#overview').textContent=showCards?'收起概览 ⌃':'展开概览 ⌄';$('#overview').setAttribute('aria-expanded',showCards);
 if(Sales.draw())return;
 if(current==='news'){rows=[];stage.innerHTML='<div id="newsRoot"></div>';Extras.news($('#newsRoot'),companies);return}

 function stat(k,label,num,small,ico){return B('stat:'+k,'<div class="between">'+label+'<em>'+icon(ico)+'</em></div><div class="line"><strong>'+N(num)+'</strong> 家<small>'+small+'</small></div>','stat '+(quick===k?'on':''))}
 const count=k=>base.filter(a=>filt(a,k)).length;
 if(stats&&showCards)cards.innerHTML=stat('due','今日待跟进',count('due'),'含逾期 '+count('late')+' 家','calendar')+stat('recent','有新动态',count('recent'),'近 7 天 / 未读','clock')+stat('check','信息待核',count('check'),'核对归属','box')+stat('need',schema.mode==='hr'?'系统信息待补':'客户信息待补',count('need'),'查看缺失项','table');
 let pane=current==='today'?{due:'截至今天',late:'已逾期',today:'今天',soon:'未来 7 天',undated:'待定日期',unset:'未安排',alltask:'全部待办'}:current==='review'?{pending:'待关联',check:'企业待核'}:{};
 if(Object.keys(pane).length)bar.innerHTML='<div class="strip">'+Object.entries(pane).map(([k,v])=>B('stat:'+k,v+' '+N(count(k)),quick===k?'active':'flat')).join('')+'</div>';
 if(current==='today')$('.strip',bar).insertAdjacentHTML('beforeend',Sales.btn('reportNew','＋ 记跟进','primary'));
 if(p)bar.innerHTML+='<div class="strip"><span class="pill">'+E(p.mode)+'面板</span>'+(p.expiry?'<small>到期 '+E(p.expiry)+'</small>':'')+B('board',expandedBoard?'切换表格':'分区看板','tint')+B('update','更新名单','flat')+B('panel','面板设置','flat')+B('remove','移出面板','flat')+'</div>';
 rows=filtered(base);
 if(sel.size){let visible=new Set(rows.map(a=>a.id));for(let id of sel)if(!visible.has(id))sel.delete(id)}
 const active=Object.entries(cfg().filter).filter(([k,v])=>v),chips=headerChips(),hasFilters=active.length||chips||q||stats&&quick;
 bar.innerHTML+='<div class="switch">'+Object.keys(defaults).map(v=>B('view:'+v,viewLabel(v),view===v&&!expandedBoard?'active':'')).join('')+'</div>'+(current==='all'?B('recentFirst','最近更新 ↓',cfg().order?'flat':'active','title="新增、编辑和记跟进后自动置顶"'):'')+B('filter',icon('filter')+'筛选'+(active.length?' · '+active.length:''),'push '+(active.length?'active':'link'))+B('columns','自定义列','flat')+
 (current==='trash'?B('restore','恢复所选','tint'):current==='review'&&quick==='pending'?B('openFirst','核对所选','tint'):B('join','加入面板','tint'))+B('more','更多操作','flat');
 if(hasFilters||sel.size)bar.innerHTML+='<div class="strip">'+(sel.size?'<span class="pill">已选 '+N(sel.size)+'</span>'+(current!=='trash'&&chosen().length===sel.size?B('bulk','批量编辑','primary'):'')+B('allsel','选中全部 '+N(rows.length)+' 家','link')+B('clearSel','取消选择','flat'):'')+chips+(quick&&stats?'<span class="pill">'+({due:'今日待跟进',recent:'有新动态',check:'信息待核',need:'信息待补'})[quick]+'</span>':'')+active.map(([k,v])=>'<span class="pill">'+E(labels[k]||'条件')+' · '+E(v)+'</span>').join('')+(hasFilters?B('clear','清除筛选 ×','link'):'')+'</div>';
 let scroll=stage.scrollTop,left=stage.scrollLeft;
 if(!rows.length){stage.innerHTML='<div class="empty"><h3>'+(p&&!base.length?'面板里还没有企业':'当前范围暂无记录')+'</h3>'+(p&&!base.length?'可从总表加入企业，或导入名单。规则面板会自动匹配符合条件的档案。<br>'+B('update','更新名单','primary')+B('panel','编辑规则','flat'):current==='today'?'此处按每家企业最早的未完成待办统计。':current==='trash'?'删除的企业和面板会暂存在这里。':B('clear','清除筛选','tint'))+'</div>';return}
 page=Math.min(page,Math.max(0,Math.ceil(rows.length/per)-1));
 if(expandedBoard&&p){drawBoard(p);return}
 drawTable();stage.scrollTop=scroll;stage.scrollLeft=left;
}

const selection=()=>[...sel].map(get).filter(Boolean),chosen=()=>selection().filter(a=>isCo(a)&&!a.trash),chunk=()=>rows.slice(page*per,(page+1)*per);
function cell(a,k){
 let v=val(a,k);
 if(contactKeys.has(k)&&isCo(a)&&!a.trash)return contactCell(a,k);
 if(isCo(a)&&!a.trash){
  if(k==='logAction')return Sales.btn('log:'+a.id,'＋ 记跟进','tint');
  if(k==='coop')return Sales.btn('business:'+a.id,v,'link');
 }
 if(k==='name')return '<strong>'+E(a.name)+'</strong><small class="idOpen" data-act="open:'+a.id+'">'+E(displayId(a.id))+' ↗</small>';
 if(!v&&v!==0)return '<span class="dim">'+(k==='next'&&facts(a).tasks.length?'待定':'—')+'</span>';
 if(k==='next'){let d=dateDiff(v);return '<span class="pill '+(d<0?'amber':d>0?'quiet':'')+'">'+(d<0?'逾期 '+-d+' 天':d===0?'今天':d===1?'明天':E(v))+'</span>'}
 if(['sources','stage','section','event','tags','priority'].includes(k))return '<span class="pill '+(k==='event'||v==='A'?'amber':k==='sources'?'quiet':v==='已回复'?'green':'')+'">'+E(v)+'</span>';
 return E(v)
}
function drawTable(){
 let c={...cfg()},cols=visibleCols();
 if(current!=='trash'&&!(current==='review'&&quick==='pending')){cols.splice(1,0,'logAction');c.pin=c.pin?c.pin+1:0}
 let w=cols.map(k=>c.width[k]||baseWidth[k]||144),width=104+w.reduce((s,n)=>s+n,0),pin=i=>i<c.pin?'sticky '+(i===c.pin-1?'last':''):'',left=i=>42+w.slice(0,i).reduce((s,n)=>s+n,0),list=chunk(),max=Math.ceil(rows.length/per);
 $('#stage').innerHTML='<table class="accounts" style="width:'+width+'px"><colgroup><col style="width:42px">'+w.map(x=>'<col style="width:'+x+'px">').join('')+'<col style="width:62px"></colgroup><thead><tr><th class="sticky" style="left:0"><input type="checkbox" id="pageCheck" title="选择本页" '+(list.every(a=>sel.has(a.id))?'checked':'')+'></th>'+cols.map((k,i)=>k==='logAction'?'<th class="'+pin(i)+'" style="left:'+(i<c.pin?left(i)+'px':'auto')+'">跟进</th>':headCell(k,pin(i),i<c.pin?left(i)+'px':'auto')).join('')+'<th>档案</th></tr></thead><tbody>'+list.map(a=>'<tr data-id="'+a.id+'" class="'+(sel.has(a.id)?'selected':'')+'"><td class="sticky" style="left:0"><input aria-label="选择 '+E(a.name)+'" type="checkbox" data-select="'+a.id+'" '+(sel.has(a.id)?'checked':'')+'></td>'+cols.map((k,i)=>'<td tabindex="0" class="'+pin(i)+'" data-k="'+E(k)+'" style="left:'+(i<c.pin?left(i)+'px':'auto')+'" title="'+E(val(a,k))+'">'+cell(a,k)+'</td>').join('')+'<td>'+B('open:'+a.id,a.trash?'恢复':!isCo(a)?'关联':'查看','link')+'</td></tr>').join('')+'</tbody></table>';
 $('#footer').innerHTML='<div class="line tips">'+icon('edit')+' 双击编辑　回车保存　Tab 下一格　Esc 取消</div><div class="line push">'+B('undo','撤销','link',undo?'':'disabled')+pageSelect()+B('prev','‹','flat',page?'':'disabled')+'<input id="pageN" aria-label="页码" value="'+(page+1)+'"> / '+N(max)+B('next','›','flat',page+1<max?'':'disabled')+'　'+N(page*per+1)+' – '+N(page*per+list.length)+' / '+N(rows.length)+'</div>';
 $('#pageSize').onchange=e=>changeSize(+e.target.value);
 $('#pageN').onchange=e=>{page=Math.max(0,Math.min(max-1,Math.trunc(Number(e.target.value)||1)-1));repaint()};
 $('#pageN').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
 $('#pageCheck').onchange=e=>{for(let a of list)e.target.checked?sel.add(a.id):sel.delete(a.id);render()};
 $$('[data-select]').forEach(t=>t.onchange=()=>{if(t.checked)sel.add(t.dataset.select);else sel.delete(t.dataset.select);render()});
 bindHeaders(cols.filter(k=>k!=='logAction'),cols,c.pin);
}
function drawBoard(p){
 let stage=$('#stage'),sections=uniq([...p.sections,...rows.map(a=>val(a,'section'))]);
 stage.innerHTML='<div class="board">'+sections.map(s=>{let group=rows.filter(a=>val(a,'section')===s);return '<div class="lane" data-sec="'+E(s)+'"><div class="between"><strong>'+E(s)+'</strong><span class="pill">'+group.length+'</span></div>'+group.slice(0,80).map(a=>'<div class="card" draggable="true" data-card="'+a.id+'"><strong>'+E(a.name)+'</strong><small>'+E([a.city,a.industry].filter(Boolean).join(' · '))+'</small><p>'+E(val(a,'memo'))+'</p><div class="between">'+cell(a,'next')+cell(a,'logAction')+B('open:'+a.id,'查看','link')+'</div></div>').join('')+(group.length>80?'<small>仅显示前 80 家，切换至表格查看全部</small>':'')+'</div>'}).join('')+'</div>';
 $$('[data-card]').forEach(el=>el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.card));
 $$('.lane').forEach(el=>{el.ondragover=e=>{e.preventDefault();el.classList.add('over')};el.ondragleave=()=>el.classList.remove('over');el.ondrop=async e=>{e.preventDefault();el.classList.remove('over');let id=e.dataTransfer.getData('text/plain');if(panelIndex.get(p.id).has(id))await setLocal(p,id,'section',el.dataset.sec)}});
 $('#footer').innerHTML='拖动企业卡片调整本面板分区。企业的跟进阶段保持原值。'
}
async function setLocal(p,id,k,v){let key=k==='memo'?'memos':'places';return save(p,{ids:uniq([...p.ids,id]),[key]:{...p[key],[id]:v}})}
const notEditable=['coop','logAction','id','count','created'];
function editCell(td){
 if(edit||!td)return;
 let a=get(td.parentElement.dataset.id),k=td.dataset.k,p=pnow(),v=val(a,k);
 if(a.trash||notEditable.includes(k))return toast('此列由系统维护');
 if(contactKeys.has(k))return openContacts(a);
 if(k==='panels')return join([a],true);
 let task=facts(a).tasks[0],log=facts(a).last,news=facts(a).news[0];
 if(k==='last')v=log?.text||'';
 let def=fieldDef(k);
 if(def?.type==='multi')return singleCustom(a,k);
 let i=document.createElement(k==='section'||def?.type==='select'?'select':k==='notes'?'textarea':'input');
 if(def?.type==='select')i.innerHTML=options(['',...uniq([...def.options,v])],v);
 if(['date','number'].includes(def?.type)){i.type=def.type;i.step=def.type==='number'?'any':'1';if(v){i.value=v;if(i.value!==v)i.type='text'}}
 if(k==='section')i.innerHTML=options(p.sections,v);if(calendarKeys.includes(k))i.type='date';
 if(choices[k]){let dl=document.createElement('datalist');dl.id='cellOpts';dl.innerHTML=options(choices[k]);td.append(dl);i.setAttribute('list',dl.id)}
 i.value=v;i.setAttribute('aria-label',labels[k]);edit=i;td.classList.add('editing');Array.from(td.childNodes).filter(n=>n.nodeName!=='DATALIST').forEach(n=>n.remove());td.prepend(i);i.focus();if(i.type!=='date'&&i.select)i.select();
 let busy=false;
 async function finish(cancel=false,tab=0){
  if(busy)return;busy=true;
  let value=i.value.trim(),dest=tab&&td.parentElement.cells[td.cellIndex+tab]?.dataset.k;
  try{
   if(!cancel&&i.validity.badInput)throw Error('请检查输入格式');
   if(!cancel&&value!==v){
    let changes={};
    if(k==='memo'||k==='section'){await setLocal(p,a.id,k,value)}
    else{
     if(k==='task'||k==='next'){
      let items=[...A(a.tasks)],entry={...(task||{date:'',title:'跟进 '+a.name,done:false}),[k==='task'?'title':'date']:value};
      if(!entry.title)throw Error('请保留待办内容，完成或删除可在档案中操作');
      if(task)items[items.indexOf(task)]=entry;else items.push(entry);changes.tasks=items
     }else if(k==='last'||k==='event'){
      const col=k==='last'?'logs':'news',entry=k==='last'?log:news,arr=[...A(a[col])];
      if(!value)throw Error('请在档案中删除记录');
      const obj={...(entry||{date:today(),type:'其他',verified:true,read:true,origin:'手动录入'}),[k==='last'?'text':'title']:value};if(entry)arr[arr.indexOf(entry)]=obj;else arr.unshift(k==='last'?{...obj,kind:'对客沟通'}:obj);changes[col]=arr
     }
     else if(k.startsWith('@'))changes.custom=customChange(a,k,value);
     else changes[k]=lists.includes(k)?split(value):value;
     await save(a,changes)
    }toast('已保存到本地笔记')
   }
   edit=null;chg=0;render();if(dest){let tr=$('tr[data-id="'+a.id+'"]');if(tr)editCell($$('[data-k]',tr).find(x=>x.dataset.k===dest))}
  }catch(e){busy=false;fail(e);i.focus()}
 }
 i.onblur=()=>finish();i.onkeydown=e=>{if(e.isComposing)return;if(['Enter','Escape','Tab'].includes(e.key)&&!(e.key==='Enter'&&e.shiftKey)){e.preventDefault();e.stopPropagation();finish(e.key==='Escape',e.key==='Tab'?e.shiftKey?-1:1:0)}}
}
$('#stage').ondblclick=e=>!e.target.closest('button')&&editCell(e.target.closest('td[data-k]'));
$('#stage').onkeydown=e=>{if(!edit&&['Enter','F2'].includes(e.key)&&e.target.matches('td[data-k]')){e.preventDefault();editCell(e.target)}};
function repaint(){$('#stage').scrollTo(0,0);render()}
function reset(){page=0;sel.clear();$('#query').value=q='';quick=current==='today'?'due':current==='review'?'pending':''}
function go(k){Sales.enter(k);hideSettings(false);current=k;view=current==='today'?'跟进视图':read('active.'+k,'综合视图');expandedBoard=false;reset();if(current==='all')recentFirst();document.body.classList.remove('expand');repaint()}
function more(){
 let html=B('export','导出企业 CSV','flat')+B('print','A4 打印预览','flat')+B('undo','撤销上次操作','flat',undo?'':'disabled');
 if(!['trash','review'].includes(current)||quick==='check')html+=B('mail','批量邮件','tint')+B('bulk','批量修改字段','flat')+B('merge','合并两份档案','flat')+B('fresh','查询所选动态','flat');
 if(current!=='trash')html+=B('delete','移入回收站','danger');
 modal('更多操作 · 已选 '+sel.size+' 条','<div class="menu">'+html+'</div><p class="muted" style="margin-top:15px">导出与打印优先使用选中行，未选时使用当前筛选结果。</p>',490)
}
async function act(code){
 let [op,k]=code.split(':'),p=pnow();
 if(['mail','export','delete','merge','bulk','fresh','print','undo'].includes(op))close();
 switch(op){
 case 'settings':return showSettings();
 case 'backSettings':return hideSettings();
 case 'overview':prefs[current==='all'?'allCards':'panelCards']=!overviewOpen();applyPrefs();return render();
 case 'contacts':return openContacts(get(k));
 case 'go':return go(k);
 case 'recentFirst':recentFirst();persist();return repaint();
 case 'view':view=k;if(current==='all')recentFirst();expandedBoard=false;remember('active.'+current,k);page=0;return repaint();
 case 'stat':quick=quick===k&&current!=='review'&&current!=='today'?'':k;page=0;sel.clear();return repaint();
 case 'clear':cfg().header={};cfg().filter={};persist();reset();return repaint();
 case 'clearSel':sel.clear();return render();
 case 'allsel':for(let a of rows)sel.add(a.id);return render();
 case 'prev':page--;return repaint();case 'next':page++;return repaint();
 case 'open':return get(k).trash?trashIt([get(k)],false):openCard(k,current==='today'?'跟进':'资料');
 case 'openFirst':return openCard(selection()[0]?.id||rows[0]?.id);
 case 'board':expandedBoard=!expandedBoard;return repaint();
 case 'boards':return manageBoards();case 'createPanel':return panelForm(null,chosen());
 case 'panel':return panelForm(p);
 case 'join':return join(chosen());case 'remove':return removeMember(p,chosen());
 case 'filter':return filterForm();case 'columns':return columnForm();case 'more':return more();
 case 'mail':if(!chosen().length)return toast('请先勾选企业');return Extras.mail(chosen());
 case 'bulk':return bulk();
 case 'merge':if(chosen().length!==2)return toast('请勾选两家需要合并的企业');return mergeDialog(...chosen());
 case 'delete':return trashIt(selection(),true);case 'restore':return trashIt(selection(),false);
 case 'undo':if(undo&&confirm('撤销最近一次网页写入？若文件已被再次修改，系统将停止撤销。')){await api('/api/undo',{});await reload();toast('已撤销')}return;
 case 'export':return downloadCSV(sel.size?selection():rows);case 'print':return printRows(sel.size?selection():rows);
 case 'errors':return modal('笔记同步检查',Object.entries(errors).map(([k,v])=>'<p class="note">'+E(k)+' · '+E(v)+'</p>').join('')+missing.map(t=>'<p>文件已移出或删除 · '+E(t)+'</p>').join(''));
 case 'update':case 'intake':return intake(p);
 case 'fresh':return Extras.refresh(sel.size?chosen():rows.filter(isCo),sel.size?'所选企业':titleNow()+' · 当前范围');
 case 'close':return dismiss();
 }
}
document.addEventListener('click',e=>{let el=e.target.closest('[data-act]');if(el&&!el.disabled)act(el.dataset.act).catch(fail);if(!e.target.closest('aside,#expand'))document.body.classList.remove('expand')});
$('#dismiss').onclick=dismiss;$('#overlay').onclick=e=>{if(e.target.id==='overlay')dismiss()};
document.onkeydown=e=>{if(e.key==='Escape'&&!$('#overlay').hidden&&!e.isComposing)dismiss()};
$('#lens').innerHTML=icon('search');$('#fresh').innerHTML=icon('sync')+'刷新动态';$('#fresh').onclick=()=>act('fresh');$('#new').onclick=()=>intake(pnow());$('#expand').onclick=()=>document.body.classList.toggle('expand');
let debounce;$('#query').oninput=e=>{clearTimeout(debounce);debounce=setTimeout(()=>{q=e.target.value;page=0;sel.clear();repaint()},140)};
$('#sync').onclick=async()=>{const h=await api('/api/health');if(h.release!=='3.2.0'&&!dirty&&!edit){location.reload();return}await api('/api/scan',{});await loadSchema();await reload();toast('已检查 Obsidian 文件变动')};
window.CRM={all:()=>companies,panels:resolved,modal,close,toast,api,patch,reload,open:id=>openCard(id),today,esc:E};
document.addEventListener('DOMContentLoaded',async()=>{
 try{
  await loadSchema();await reload();
  const target=location.hash.slice(1);
  const meeting=/^meeting\/((?:GA-)?[a-zA-Z0-9]+)\/(ACT-[a-zA-Z0-9_-]+)$/.exec(target);
  if(target==='meetings')go('meetings');
  else if(meeting){
   const a=get(resolveAccount(meeting[1])),i=A(a?.logs).findIndex(r=>r.uid===meeting[2]);
   if(!isCo(a)||a.trash||i<0||!a.logs[i].meeting)toast('未找到关联会议，请在会议记录中查找');
   else await Sales.actions.meeting(a,i).catch(fail)
  }else{
   const id=resolveAccount(target);if(get(id))openCard(id)
  }
 }catch(e){fail(e);$('#status').textContent='连接中断'}
 setInterval(async()=>{if(document.hidden||refreshing)return;refreshing=true;try{await reload(false)}catch{$('#status').textContent='连接中断 · 请重启'}finally{refreshing=false}},6000)
});

