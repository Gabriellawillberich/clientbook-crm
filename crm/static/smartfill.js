'use strict';
window.SmartFill=(()=>{
 const config={
  contacts:['联系人','粘贴多位联系人的姓名、电话、职务和角色，或直接粘贴名单截图。'],
  news:['企业动态','粘贴事件标题、日期、来源及链接，或粘贴新闻截图。'],
  logs:['跟进与待办','今天 10:30 微信沟通了预算\n待办：明天下午 3 点发送报价'],
  tasks:['待办','明天 14:30 和客户核对需求']
 };
 const labels={name:'姓名',mobile:'手机',phone:'电话',email:'邮箱',title:'标题',sourceRole:'原始角色',
  sourceTime:'原始时间',notes:'备注',source:'来源',referrer:'介绍人',date:'日期',time:'时间',type:'类型',
  url:'链接',origin:'来源',published:'发布日期',text:'跟进',channel:'方式',occurred:'发生时间',participants:'参与人'};
 const signal=el=>el.dispatchEvent(new Event('input',{bubbles:true}));
 const digits=v=>String(v||'').replace(/\D/g,'').replace(/^(?:00)?86(?=1\d{10}$)/,'');
 function conflict(p,previous){
  if(p.mobile&&previous.some(q=>[q.mobile,q.phone].some(n=>digits(n)===digits(p.mobile))))return '手机号重复';
  if(p.email&&previous.some(q=>norm(p.email)===norm(q.email)))return '邮箱相同';
  if(p.name&&previous.some(q=>norm(p.name)===norm(q.name)))return '姓名相同';
  if(p.mobile&&!/^1[3-9]\d{9}$/.test(p.mobile))return '请核对手机';
  return ''
 }
 function describe(kind,row){
  const entries=kind==='contacts'?['name','mobile','phone','email','title','sourceRole','sourceTime','referrer','source','notes']:Object.keys(row);
  const fields=entries.filter(k=>k!=='tasks'&&row[k]).map(k=>{
   const label=k==='title'?({contacts:'职务',news:'摘要',tasks:'待办'})[kind]:labels[k];
   return '<span><small>'+label+'</small>'+E(row[k])+'</span>'
  });
  for(const t of row.tasks||[])fields.push('<span><small>待办</small>'+E([t.date,t.time,t.title].filter(Boolean).join(' '))+'</span>');
  return fields.join('')
 }
 function clipboardImage(data){
  const image=Array.from(data?.files||[]).find(f=>f.type.startsWith('image/'));
  if(image)return image;
  for(const item of Array.from(data?.items||[])){
   if(item.kind!=='file'||!item.type.startsWith('image/'))continue;
   const file=item.getAsFile();
   if(file)return file
  }
 }
 function readImage(file){
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>8*1024*1024)throw Error('请选择 8 MB 内的 PNG 或 JPEG 截图');
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result.split(',')[1]);
   reader.onerror=()=>reject(Error('截图读取失败，请重新选择'));
   reader.readAsDataURL(file)
  })
 }
 function mount(host,kind,{list,single=false,existing=()=>[],apply}){
  if(desk.frozen())return;
  const [name,hint]=config[kind],box=document.createElement('details');
  box.className='smart-fill';box.dataset.fill=kind;
  const shortcut=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ V':'Ctrl + V';
  box.innerHTML='<summary>粘贴识别'+name+'<small>按 '+shortcut+' 粘贴文字或截图</small></summary>'+
   '<textarea class="fill-text" rows="3" autocomplete="off" spellcheck="false" aria-label="粘贴识别'+name+'" placeholder="'+E(hint)+'"></textarea>'+
   '<div class="fill-bar"><button type="button" class="tint fill-file">从文件选择截图</button><input type="file" hidden accept="image/png,image/jpeg">'+
   '<button type="button" class="link fill-clear">清空</button><small aria-live="polite">本机识别，保存前可修改</small></div>'+
   '<div class="fill-preview"></div><button type="button" class="primary fill-apply" hidden>填入表单</button>';
  if(list)list.before(box);else host.prepend(box);
  box.open=kind==='logs'||kind==='tasks'||!!(list&&kind==='contacts'&&!list.children.length&&list.closest('.profile-page'));
  const raw=$('textarea',box),preview=$('.fill-preview',box),status=$('.fill-bar small',box),ok=$('.fill-apply',box),file=$('[type=file]',box);
  let serial=0,rows=[],fromImage=false;
  const checked=()=>$$('input:checked',preview).map(el=>rows[+el.value]);
  function count(){
   const n=checked().length;
   ok.disabled=!n;ok.textContent=single||kind==='logs'||kind==='news'?'填入表单':'填入 '+n+' 条'+name
  }
  function reset(msg='本机识别，保存前可修改'){
   ++serial;box.removeAttribute('aria-busy');rows=[];preview.replaceChildren();ok.hidden=true;status.textContent=msg
  }
  function render(){
   reset();
   if(!raw.value.trim()){fromImage=false;return}
   try{
    rows=Recognize.parse(kind,raw.value);
    if(!rows.length)throw Error(kind==='contacts'?'未识别到联系人，请保留姓名和联系方式，或使用带表头的名单':'请补充待办内容');
    if(rows.length>100||rows[0].tasks?.length>100)throw Error('请每次识别 100 条以内');
    if(kind==='news'&&!rows[0].title)throw Error('请补充事件摘要');
    if(kind==='tasks'&&rows.some(r=>!r.title)||rows[0].tasks?.some(t=>!t.title))throw Error('请补充待办内容');
    const prior=existing().slice();
    let warnings=0;
    preview.innerHTML=rows.map((r,i)=>{
     const warning=kind==='contacts'?conflict(r,prior):'';
     if(warning)warnings++;
     prior.push(r);
     const selector=single&&rows.length>1?'type="radio" name="fill-'+kind+'"':'type="checkbox"';
     return '<label class="fill-choice"><input '+selector+' value="'+i+'" '+(!warning&&(!single||rows.length===1)?'checked':'')+'><span>'+describe(kind,r)+
      (warning?'<b>'+warning+'，请核对</b>':'')+'</span></label>'
    }).join('');
    status.textContent=(single&&rows.length>1?'请选择一条填入':kind==='logs'?'跟进与待办 · '+rows[0].tasks.length+' 项待办':'已识别 '+rows.length+' 条')+
     (warnings?'，'+warnings+' 条待核对，未自动勾选':'')+(kind==='news'?'，请核实事件及日期':'');
    ok.hidden=false;count()
   }catch(err){reset(err.message)}
  }
  async function scan(image){
   box.open=true;reset('正在本机识别截图…');
   const n=serial;box.setAttribute('aria-busy','true');
   try{
    const data=await readImage(image);
    if(n!==serial)return;
    if(!box.isConnected)return reset('已停止识别，请重新粘贴');
    const result=await api('/api/ocr',{image:data});
    if(n!==serial)return;
    if(!box.isConnected||desk.frozen())return reset('已停止识别，请重新粘贴');
    raw.value=result.text;fromImage=true;signal(raw);
   }catch(err){if(n===serial)reset(err.message)}
  }
  raw.oninput=render;
  preview.onchange=count;
  $('.fill-clear',box).onclick=()=>{raw.value='';fromImage=false;reset();raw.focus()};
  $('.fill-file',box).onclick=()=>file.click();
  file.onchange=()=>{const image=file.files[0];file.value='';if(image)scan(image)};
  box.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()};
  box.ondrop=e=>{if(e.dataTransfer.files.length){e.preventDefault();scan(e.dataTransfer.files[0])}};
  box.pasteImage=scan;
  box.pasteText=text=>{box.open=true;fromImage=false;raw.value=text;signal(raw);raw.focus()};
  box.onkeydown=e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();e.stopPropagation();if(!ok.hidden&&!ok.disabled)ok.click()}};
  ok.onclick=()=>{
   if(desk.frozen()||!box.isConnected||!checked().length)return;
   try{
    const values=checked().map(row=>kind==='contacts'?{status:'待核实',source:fromImage?'截图识别':'粘贴识别',...row}:row);
    const note=apply(values);
    raw.value='';fromImage=false;reset();box.open=false;
    toast(note||'已填入草稿，核对后保存')
   }catch(err){status.textContent=err.message}
  }
 }

 // Reuse only a pristine row created with ＋新增. Never recycle an existing record.
 function lists(root){
  for(const list of $$('[data-list]',root)){
   const kind=list.dataset.list,heading=$('h3',list.previousElementSibling);
   if(!['contacts','news','tasks'].includes(kind)||list.previousElementSibling?.matches('.smart-fill'))continue;
   mount(root,kind,{list,existing:()=>records(root,kind),apply:rows=>{
    const defaults=kind==='contacts'?{status:'待核实',source:'手动录入'}:kind==='news'?{date:today()}:{};
    const empty=$$('.record[data-blank]',list).filter(row=>Object.entries(vals(row)).every(([k,v])=>v===(defaults[k]||'')||v===false));
    const html=rows.map(r=>record(kind,{...defaults,...r})).join('');
    empty.slice(0,rows.length).forEach(r=>r.remove());
    list.insertAdjacentHTML('afterbegin',html);signal(list);
    const count=list.children.length;
    if(heading)heading.textContent=model[kind][0]+' · '+count;
    if(kind==='contacts'){
     const tab=$('[data-tab="联系人"]',root);
     if(tab)tab.textContent='联系人 '+count
    }
   }})
  }
 }
 function form(host,kind,{attr='data-x',defaults={},existing,after}={}){
  const field=k=>$('['+attr+'="'+k+'"]',host);
  const changed=new Set();
  host.addEventListener('input',e=>{if(e.target.hasAttribute(attr))changed.add(e.target.getAttribute(attr))});
  mount(host,kind,{single:true,existing,apply:([row])=>{
   const writes=[],skipped=[];
   for(const [key,value] of Object.entries(row)){
    if(!value||key==='tasks')continue;
    const el=field(key);
    if(!el||el.disabled||el.readOnly||el.value===value)continue;
    if(el.value&&(changed.has(key)||el.value!==defaults[key])){
     if(kind==='contacts'&&['name','mobile'].includes(key))throw Error('姓名或手机号与当前内容不同，请核对后清空冲突字段，或另建联系人');
     skipped.push(key);continue
    }
    writes.push([el,value])
   }
   if(!writes.length&&!row.tasks?.length)throw Error('没有可补充的空字段，已保留原内容');
   for(const [el,v] of writes){
    el.value=v;signal(el);
    const details=el.closest('details');if(details)details.open=true
   }
   after?.(row);
   if(skipped.length)return '已补充空字段，保留原有的'+skipped.map(k=>labels[k]||k).join('、')
  }})
 }
 // Also accept a screenshot over the active form and a whole roster pasted into 姓名.
 document.addEventListener('paste',e=>{
  if(e.defaultPrevented||desk.frozen()||$('#overlay').hidden)return;
  const inside=e.target.closest?.('.smart-fill');
  const list=e.target.closest?.('[data-list]'),pane=$('#content [data-pane]:not([hidden]),#content [data-log-pane]:not([hidden])');
  const root=e.target.closest?.('.inline-contact')||pane||$('#content');
  const box=inside||(list?list.previousElementSibling:$('.smart-fill',root));
  if(!box?.matches('.smart-fill'))return;
  const image=clipboardImage(e.clipboardData);
  if(image){e.preventDefault();box.pasteImage(image);return}
  if(inside)return; // Let the browser insert text at the cursor.
  const text=e.clipboardData?.getData?.('text/plain')||'',kind=box.dataset.fill;
  const input=e.target.matches?.('input,textarea');
  const name=e.target.matches?.('[data-f=name],[data-x=name],[data-person=name]');
  const structuredLog=kind==='logs'&&e.target.matches?.('[data-x=text]')&&/(?:待办|下一步|下次跟进|跟进时间|跟进记录|发生日期|沟通方式)[：:]/.test(text);
  if(text&&(!input||structuredLog||kind==='contacts'&&name&&/[\n\t]|1[3-9]\d{9}/.test(text))){
   e.preventDefault();box.pasteText(text)
  }
 });
 function pending(root){
  const box=$$('.smart-fill',root).find(el=>el.hasAttribute('aria-busy')||$('textarea',el).value.trim());
  if(!box)return false;
  const pane=box.closest('[data-pane]'),log=box.closest('[data-log-pane]');
  if(pane?.hidden)$('[data-tab="'+pane.dataset.pane+'"]',root)?.click();
  if(log?.hidden)$('[data-log-tab="'+log.dataset.logPane+'"]',root)?.click();
  for(let el=box;el&&el!==root;el=el.parentElement)if(el.matches('details'))el.open=true;
  $('textarea',box).focus();
  toast(box.hasAttribute('aria-busy')?'截图正在识别，请稍候':'识别内容尚未填入，请先填入表单或清空识别框');
  return true
 }
 return {lists,form,pending}
})();
