'use strict';
const standardLabels={...labels}, systemKeys='hr im ats pay oa other'.split(' ');
const kinds={text:'文本',number:'数字',date:'日期',select:'单选',multi:'多选'};
let schema={mode:'general',fields:[]}, schemaRev='', schemaReady=false;
const customKeys=()=>schema.fields.filter(f=>f.enabled).map(f=>'@'+f.key);
const fieldDef=k=>k.startsWith('@')?schema.fields.find(f=>f.key===k.slice(1)):null;
const allowed=k=>k.startsWith('@')?!!fieldDef(k)?.enabled:!!standardLabels[k]&&(schema.mode==='hr'||!systemKeys.includes(k));
const viewLabel=v=>v==='业务系统'&&schema.mode==='general'?'业务信息':v;
function registerKey(key){
 if(!key||labels['@'+key])return;
 schema.fields.push({key,label:key,type:'text',enabled:true,show:false,options:[]});
 labels['@'+key]=key
}
function installSchema(payload){
 schema=payload.schema;schemaRev=payload.rev;schemaReady=true;
 for(const k of Object.keys(labels))if(k.startsWith('@'))delete labels[k];
 for(const f of schema.fields)labels['@'+f.key]=f.label;
 for(const k of read('extra',[]))registerKey(k);
 for(const a of db.values())for(const k of Object.keys(a.custom||{}))registerKey(k);
 for(const c of Object.values(config)){
  for(const key of Object.keys(c.header||{}))if(!allowed(key))delete c.header[key];
  for(const key of Object.keys(c.filter||{}))if((key.startsWith('@')||systemKeys.includes(key))&&!allowed(key))delete c.filter[key];
  if(c.order&&!allowed(c.order))c.order=''
 }
}
async function loadSchema(){
 try{installSchema(await api('/api/fields'))}
 catch(e){schemaReady=false;toast('全局字段读取失败，已暂停字段设置。'+e.message)}
}
async function saveSchema(next){
 if(!schemaReady)throw Error('请重新读取全局字段');
 const saved=await api('/api/fields',{rev:schemaRev,schema:next});
 installSchema(saved);persist();render();if(!$('#prefs').hidden)settingsPage('fields')
}
const defaultCols=()=>uniq(['name',...(pnow()?['section','memo']:[]),...defaults[view].split(' ').slice(1)]);
function cfg(){
 const key=current+'-'+view;
 const c=config[key]??={cols:defaultCols(),filter:{},width:{},pin:1,order:'',reverse:false,contactsAdded:true};
 if(!c.salesAdded){

  if(view!=='业务系统'&&!c.cols.includes('coop'))c.cols.push('coop');
  c.salesAdded=true
 }
 c.header??={};c.off??=[];c.cols=c.cols.filter(k=>k!=='pending');delete c.filter.pending;delete c.header.pending;if(c.order==='pending')c.order='';
 if(!c.contactsAdded){
  c.cols=c.cols.filter(k=>!['contact','contactTel','contactEmail'].includes(k));
  c.cols.splice(1,0,'contact',...view==='业务系统'?[]:['contactTel','contactEmail']);c.contactsAdded=true
 }
 return c
}
function visibleCols(){
 const c=cfg(),cols=c.cols.filter(allowed);
 const extra=customKeys().filter(k=>(fieldDef(k).show||view==='业务系统')&&!c.off.includes(k)&&!cols.includes(k));
 cols.splice(Math.max(1,cols.indexOf('contact')+1,cols.indexOf('contactTel')+1,cols.indexOf('contactEmail')+1),0,...extra);
 return cols
}
function setCols(cols){
 const c=cfg();
 c.cols=uniq([...cols,...c.cols.filter(k=>!allowed(k))]);
 c.off=customKeys().filter(k=>!cols.includes(k));persist()
}
function needsInfo(a){
 if(schema.mode==='hr')return facts(a).need;
 return !a.industry||!a.city||!A(a.contacts).length||schema.fields.some(f=>f.enabled&&!a.custom?.[f.key])
}
const displayDefaults={scale:75,font:100,tone:'blue',spacing:'normal',side:'standard',size:50,allCards:true,panelCards:false};
const tones={blue:['晴空蓝','#3369d7'],jade:['松石绿','#087868'],iris:['鸢尾紫','#7553bc'],slate:['石墨灰','#465567'],clay:['陶土红','#b54b34']};
const sizes=[20,40,50,100];
let prefs={...displayDefaults,...read('display',{})};
function overviewOpen(){return current==='all'?prefs.allCards:prefs.panelCards}
function applyPrefs(){
 const root=document.documentElement;
 root.style.setProperty('--scale',prefs.scale/100);
 root.style.setProperty('--fontsize',prefs.font*0.16+'px');
 root.style.setProperty('--theme',tones[prefs.tone][1]);
 root.dataset.tone=prefs.tone;root.dataset.spacing=prefs.spacing;root.dataset.side=prefs.side;
 per=prefs.size;remember('display',prefs)
}
function pageSelect(){return '<select class="short" id="pageSize" aria-label="每页条数">'+sizes.map(n=>Opt(n,n+' 条 / 页',per===n)).join('')+'</select>'}
function changeSize(n){
 page=Math.floor(page*per/n);prefs.size=n;applyPrefs();repaint()
}
function hideSettings(refresh=true){
 if($('#prefs').hidden)return;
 $('#prefs').hidden=true;$('main').hidden=false;$('#preferences').classList.remove('active');if(refresh)render()
}
async function showSettings(tab='display'){
 closeHeader();$('main').hidden=true;$('#prefs').hidden=false;$('#preferences').classList.add('active');
 document.body.classList.remove('expand');settingsPage(tab);
 if(tab==='fields'){await loadSchema();if($('#fieldsEditor'))settingsPage(tab)}
}
function settingsPage(tab){
 const el=$('#prefs');
 el.innerHTML='<header><h1>设置</h1><button class="push" data-act="backSettings">← 返回'+E(titleNow())+'</button></header>'+
 '<div class="settingsBody"><nav class="switch"><button id="appearanceTab" class="'+(tab==='display'?'active':'')+'">显示与布局</button><button id="fieldsTab" class="'+(tab==='fields'?'active':'')+'">全局字段</button></nav><div id="settingsDetail"></div></div>';
 $('#appearanceTab').onclick=()=>settingsPage('display');$('#fieldsTab').onclick=()=>showSettings('fields');
 if(tab==='display')appearance();else fieldManager()
}
function appearance(){
 const wrap=$('#settingsDetail');
 function range(k,title,min,max){
  return '<label class="prefRow"><b>'+title+'</b><input type="range" min="'+min+'" max="'+max+'" step="5" data-pref="'+k+'" value="'+prefs[k]+'"><output>'+prefs[k]+'%</output></label>'
 }
 function pick(k,title,list){
  return '<label class="prefRow"><b>'+title+'</b><select data-pref="'+k+'">'+Object.entries(list).map(([v,t])=>Opt(v,t,v===String(prefs[k]))).join('')+'</select></label>'
 }
 wrap.innerHTML='<div class="settingIntro between"><div><h2>工作台外观</h2><small>调整后即时生效，自动保存在当前浏览器。</small></div><button id="resetLook" class="flat">恢复默认显示</button></div>'+
 '<div class="prefGrid"><div><h3>大小与间距</h3>'+range('scale','页面缩放',60,125)+range('font','字体大小',85,140)+
 pick('spacing','表格行距',{compact:'紧凑',normal:'标准',roomy:'宽松'})+pick('side','侧栏宽度',{slim:'窄',standard:'标准',wide:'宽'})+
 pick('size','每页条数',Object.fromEntries(sizes.map(n=>[n,n+' 条'])))+'</div><div><h3>主题配色</h3><div class="colors">'+Object.entries(tones).map(([k,[t,color]])=>'<button data-tonepick="'+k+'" aria-pressed="'+(prefs.tone===k)+'"><i style="background:'+color+'"></i>'+t+'</button>').join('')+'</div>'+
 '<label class="field">企业编号前缀<input id="numberPrefix" maxlength="12" placeholder="留空使用纯数字" value="'+E(read('numberPrefix',''))+'"></label><h3>显示统计概览</h3>'+[['allCards','全部抬头'],['panelCards','我的面板']].map(([k,t])=>'<label class="check prefToggle"><input type="checkbox" data-pref="'+k+'" '+(prefs[k]?'checked':'')+'>'+t+'</label>').join('')+
 '<div class="sample"><small>显示预览</small><div class="between"><strong>示例企业</strong><span class="pill">需求确认</span></div><div class="between">林女士　业务负责人<button class="primary" disabled>查看档案</button></div></div></div></div>';
 $('#numberPrefix').onchange=e=>{remember('numberPrefix',e.target.value.trim());for(const a of companies)dataIndex.delete(a)};
 wrap.oninput=e=>{
  const t=e.target,k=t.dataset.pref;if(!k)return;
  if(k==='size'){page=Math.floor(page*per/Number(t.value))}
  prefs[k]=t.type==='checkbox'?t.checked:typeof displayDefaults[k]==='number'?Number(t.value):t.value;
  if(t.type==='range')t.nextElementSibling.textContent=t.value+'%';
  applyPrefs()
 };
 $$('[data-tonepick]',wrap).forEach(b=>b.onclick=()=>{prefs.tone=b.dataset.tonepick;applyPrefs();appearance()});
 $('#resetLook').onclick=()=>{prefs={...displayDefaults};page=0;applyPrefs();appearance()}
}
function fieldManager(){
 const el=$('#settingsDetail'),general=schema.mode==='general';
 if(!schemaReady){el.innerHTML='<p class="note gap">无法读取全局字段，请检查服务和「03-管理 / 全局字段.md」。</p>';return}
 el.innerHTML='<div id="fieldsEditor"><div class="between settingIntro"><div><h2>企业字段</h2><small>同一笔记库的所有面板、企业档案和新增表单共用。停用字段会保留已有值。</small></div><button class="primary" id="newField">＋ 添加字段</button></div>'+
 '<div class="between businessMode"><div><strong>业务模板</strong><small>通用销售隐藏 IM、人事、招聘、薪酬、OA 和其他系统，保留企业与跟进信息。</small></div><div class="switch">'+
 ['hr','general'].map((k,i)=>'<button data-mode="'+k+'" class="'+((i===1)===general?'active':'')+'">'+(i?'通用销售':'人事系统')+'</button>').join('')+'</div></div>'+
 '<div class="between fieldActions"><h3>自定义字段 · '+schema.fields.filter(f=>f.enabled).length+' 个启用</h3><div class="line"><button id="downloadSchema" class="flat">导出模板</button><button id="readSchema" class="flat">导入模板</button><input hidden type="file" accept=".json" id="templateFile"></div></div>'+
 '<div class="definition fieldTitles"><span>字段名称</span><span>类型</span><span>默认列</span><span>状态</span><span>操作</span></div>'+
 (schema.fields.map((f,i)=>'<div class="definition"><div><strong>'+E(f.label)+'</strong><small>'+E(f.options.join(' · '))+'</small></div><span>'+kinds[f.type]+'</span><span>'+(f.show?'显示':'按需添加')+'</span><span class="pill '+(f.enabled?'green':'quiet')+'">'+(f.enabled?'启用中':'已停用')+'</span><div class="line"><button class="link" data-editfield="'+i+'">编辑</button><button class="flat" data-flip="'+i+'">'+(f.enabled?'停用':'启用')+'</button></div></div>').join('')||
 '<div class="empty"><h3>按销售业务添加字段</h3>例如采购预算、门店数量、意向产品或预计签约日。<br><button class="tint" id="firstField">添加第一个字段</button></div>')+
 '<small class="schemaTip">模板仅包含业务模式与字段定义。导入时保留现有字段和客户资料。业务系统或业务信息视图默认展示全部启用字段。</small></div>';
 $('#newField').onclick=()=>editDefinition();if($('#firstField'))$('#firstField').onclick=()=>editDefinition();
 $$('[data-mode]',el).forEach(b=>b.onclick=()=>{if(schema.mode!==b.dataset.mode)saveSchema({...schema,mode:b.dataset.mode}).catch(fail)});
 $$('[data-editfield]',el).forEach(b=>b.onclick=()=>editDefinition(+b.dataset.editfield));
 $$('[data-flip]',el).forEach(b=>b.onclick=()=>{const next=structuredClone(schema),f=next.fields[+b.dataset.flip];f.enabled=!f.enabled;saveSchema(next).catch(fail)});
 $('#downloadSchema').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(schema,null,2)],{type:'application/json'}));a.download='ClientBook 字段模板.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
 };
 $('#readSchema').onclick=()=>$('#templateFile').click();
 $('#templateFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;e.target.value='';
  if(file.size>2000000)throw Error('模板文件过大');
  const other=JSON.parse(await file.text()),next=structuredClone(schema);
  if(!['hr','general'].includes(other.mode)||!Array.isArray(other.fields))throw Error('请使用 ClientBook 导出的字段模板');
  next.mode=other.mode;
  for(const f of other.fields){
   if(next.fields.some(x=>x.key===f.key||norm(x.label)===norm(f.label)))continue;
   checkLabel(f.label);next.fields.push(f)
  }
  if(confirm('应用「'+(next.mode==='general'?'通用销售':'人事系统')+'」模板，并新增 '+(next.fields.length-schema.fields.length)+' 个字段？同名字段沿用当前设置。'))await saveSchema(next)
 }
}
function checkLabel(label,index=-1){
 if(!label||typeof label!=='string'||Object.values(standardLabels).some(v=>norm(v)===norm(label))||schema.fields.some((f,i)=>i!==index&&norm(f.label)===norm(label)))throw Error('请填写不重复的字段名称')
}
function editDefinition(index=-1,done){
 const original=schema.fields[index], f=original||{label:'',type:'text',show:true,enabled:true,options:[]};
 const el=modal(original?'编辑全局字段':'添加全局字段','<div class="grid two gap">'+field('label',f.label,'字段名称',null,'例如 采购预算（万元）')+
 '<label class="field">字段类型<select id="kind">'+Object.entries(kinds).map(([k,v])=>Opt(k,v,k===f.type)).join('')+'</select></label>'+
 '<label class="field full" id="optionLine">可选项 · 每行一个<textarea rows="5" id="fieldOptions">'+E(f.options.join('\n'))+'</textarea></label></div>'+
 checkbox('show','默认在企业列表显示',f.show)+'<p class="muted gap" style="margin-top:12px">'+(original?'改名后仍使用原笔记属性「自定_'+E(f.key)+'」，已有数据保留。':'保存后可在新增抬头、档案、筛选和批量编辑中使用。')+'</p>'+bottom('保存字段'),570);
 const type=$('#kind');
 type.onchange=()=>$('#optionLine').hidden=!['select','multi'].includes(type.value);type.onchange();
 $('[data-f="label"]',el).focus();
 bindSave(el,async()=>{
  const {label,show}=vals(el);checkLabel(label,index);
  const def={...f,label,key:f.key||label,show,type:type.value,options:split($('#fieldOptions').value)};
  if(['select','multi'].includes(def.type)&&!def.options.length)throw Error('请先填写可选项');
  if(!original&&schema.fields.some(x=>x.key===def.key))throw Error('该名称已用作历史属性，请换一个名称');
  if(original&&def.enabled){
   const bad=[...db.values()].filter(a=>!validValue(def,a.custom?.[def.key]));
   if(bad.length)throw Error('有 '+bad.length+' 份历史记录与新类型或选项不符，请先保留原选项或更新记录')
  }
  const next=structuredClone(schema);
  if(original)next.fields[index]=def;else next.fields.push(def);
  await saveSchema(next);close();if(done)done('@'+def.key);toast('已保存全局字段')
 })
}
function validValue(f,v){
 if(!v)return true;
 if(f.type==='number')return Number.isFinite(Number(v));
 if(f.type==='date'){const d=new Date(v);return !isNaN(d)&&d.toISOString().slice(0,10)===v}
 if(f.type==='select')return f.options.includes(v);
 return f.type!=='multi'||v.split('、').every(t=>f.options.includes(t))
}
function customChange(a,k,value){
 const c={...a.custom},f=fieldDef(k);
 if(value!==c[f.key]&&!validValue(f,value))throw Error('请检查「'+f.label+'」的格式或选项');
 if(value)c[f.key]=value;else delete c[f.key];return c
}
function customControl(k,value=''){
 const f=fieldDef(k),attr='data-custom="'+E(k)+'"';
 const selected=f.type==='multi'?value.split('、'):[value];
 if(['select','multi'].includes(f.type)){
  const opts=uniq([...f.options,...selected]);
  if(f.type==='multi')return '<div class="field">'+E(f.label)+'<div class="line multiField" '+attr+'>'+opts.map(o=>'<label class="check"><input type="checkbox" value="'+E(o)+'" '+(selected.includes(o)?'checked':'')+'>'+E(o)+'</label>').join('')+'</div></div>';
  return '<label class="field">'+E(f.label)+'<select '+attr+'>'+options(['',...opts],value)+'</select></label>'
 }
 const kind=validValue(f,value)?f.type:'text';
 return '<label class="field">'+E(f.label)+'<input '+attr+' type="'+kind+'" step="any" value="'+E(value)+'"></label>'
}
function customFields(a){return customKeys().map(k=>customControl(k,val(a,k))).join('')}
function readCustom(el,a){
 let custom={...a.custom};
 for(const t of $$('[data-custom]',el)){
  if(t.validity?.badInput)throw Error('请检查「'+labels[t.dataset.custom]+'」的格式');
  const value=t.matches('div')?$$('input:checked',t).map(o=>o.value).join('、'):t.value.trim();
  custom=customChange({custom},t.dataset.custom,value)
 }
 return custom
}
function singleCustom(a,k){
 const el=modal(a.name,customControl(k,val(a,k))+bottom(),510);
 bindSave(el,async()=>{const custom=readCustom(el,a);await save(a,{custom});close();toast('已保存到本地笔记')})
}
paths.gear='M12 2l2 2.5 3-.3 1 3 2.8 1.4-.9 3.4.9 3.4-2.8 1.4-1 3-3-.3L12 22l-2-2.5-3 .3-1-3-2.8-1.4.9-3.4-.9-3.4L6 7.2l1-3 3 .3z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0';
$('#preferences').innerHTML=icon('gear')+'设置';
applyPrefs()
