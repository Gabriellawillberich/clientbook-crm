'use strict';
// Opening an editable field shows the whole list. Only typing filters it.
const valuePicker=(()=>{
 const keys=new Set([...systemKeys,'rival','vendor']);
 const localOptions=new WeakMap();
 function attach(input,values){
  if(!values.length)return;
  input.dataset.choices='';input.autocomplete='off';localOptions.set(input,values)
 }
 const identity=s=>s.trim().normalize('NFKC').toLowerCase();
 // Rebuild supplier names after imports, corrections and undo.
 function names(k){
  const found=new Map();
  function add(value){
   const name=str(value).trim(),id=identity(name);
   if(id&&!found.has(id))found.set(id,name)
  }
  for(const v of choices[k]||[])add(v);
  for(const a of companies){
   if(k==='vendor'){for(const row of A(a.systems))add(row.vendor)}
   else add(a[k])
  }
  return [...found.values()]
 }
 let active=null;
 function close(){
  if(!active)return;
  const {input,menu,events}=active;
  events.abort();menu.remove();active=null;
  input.setAttribute('aria-expanded','false');
  input.removeAttribute('aria-controls');input.removeAttribute('aria-activedescendant')
 }
 function open(input,typing=false){
  if(input.readOnly||input.disabled||active?.input===input||document.activeElement!==input)return;
  close();
  const {supplier,choices:key}=input.dataset,grid=!!input.closest('td.editing');
  const values=supplier?names(supplier):localOptions.get(input)||choices[key];
  const canAdd=!!supplier&&(grid||!!input.closest('#sys,#rowForm,#bulkValue,[data-list="systems"]'));
  const menu=document.createElement('div'),events=new AbortController(),{signal}=events;
  menu.id='supplierMenu';menu.setAttribute('role','listbox');
  menu.setAttribute('aria-label',(labels[supplier||key]||input.getAttribute('aria-label')||input.labels?.[0]?.firstChild?.textContent||'')+'候选项');
  input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
  input.setAttribute('aria-controls',menu.id);input.setAttribute('aria-expanded','true');
  document.body.append(menu);active={input,menu,events};
  let items=[],cursor=-1,filtered=false;
  function position(){
   if(!input.isConnected)return close();
   const r=input.getBoundingClientRect(),z=prefs.scale/100;
   const frame=input.closest('#stage,#content')?.getBoundingClientRect();
   if(frame&&(r.bottom<frame.top||r.top>frame.bottom||r.right<frame.left||r.left>frame.right))return close();
   const below=innerHeight-r.bottom-12,above=r.top-12;
   menu.style.width=Math.min(Math.max(232,r.width/z),(innerWidth-16)/z)+'px';
   menu.style.maxHeight=Math.max(48,Math.min(420,Math.max(above,below)/z))+'px';
   const b=menu.getBoundingClientRect(),up=b.height>below&&above>below;
   menu.style.left=Math.max(8,Math.min(r.left,innerWidth-b.width-8))/z+'px';
   menu.style.top=Math.max(6,up?r.top-b.height-4:r.bottom+4)/z+'px'
  }
  function paint(typing=false){
   filtered=typing;
   const text=typing?input.value.trim():'',q=norm(text);
   const matches=values.filter(v=>norm(v).includes(q));
   const fresh=canAdd&&text&&!matches.some(v=>identity(v)===identity(text));
   cursor=-1;input.removeAttribute('aria-activedescendant');
   items=matches.map(value=>({value,label:value}));
   if(canAdd&&(!text||fresh))items.push({add:true,value:text,label:text?'＋ 添加「'+text+'」':'＋ 自定义添加'});
   const rows=items.map(({value,label,add},n)=>
    '<div role="option" id="supplier-'+n+'" data-index="'+n+'" class="'+(add?'supplier-add':'')+'" aria-selected="'+(!add&&value===input.value)+'" title="'+E(label)+'">'+E(label)+'</div>'
   );
   const action=items.at(-1)?.add?rows.pop():'';
   menu.innerHTML=(rows.length?'<div class="supplier-values" role="presentation">'+rows.join('')+'</div>':'')+action||
    '<small>没有匹配项，可直接输入关键词</small>';
   position()
  }
  function choose(item,tab=false){
   if(item.add&&!item.value){
    // Keep the original selected until the first keystroke. Clicking away
    // without typing must never erase the previous supplier.
    input.select();cursor=-1;items=[];input.removeAttribute('aria-activedescendant');
    menu.innerHTML='<small>输入新名称，按回车确认</small>';position();return
   }
   const changed=input.value!==item.value;
   input.value=item.value;
   if(!grid&&changed){
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}))
   }
   close();
   if(grid&&!tab)input.blur()
  }
  menu.onmousedown=e=>e.preventDefault();
  menu.onclick=e=>{
   const option=e.target.closest('[data-index]');
   if(option)choose(items[option.dataset.index])
  };
  input.addEventListener('input',()=>paint(true),{signal});
  input.addEventListener('click',()=>{if(filtered)paint()},{signal});
  input.addEventListener('blur',close,{signal});
  input.addEventListener('keydown',e=>{
   if(e.isComposing||e.keyCode===229)return;
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    if(!items.length)paint();
    if(!items.length)return;
    menu.querySelector('.highlight')?.classList.remove('highlight');
    cursor=e.key==='ArrowDown'?(cursor+1)%items.length:cursor<=0?items.length-1:cursor-1;
    const row=menu.querySelector('#supplier-'+cursor);row.classList.add('highlight');
    input.setAttribute('aria-activedescendant',row.id);
    row.scrollIntoView({block:'nearest'});return
   }
   if(e.key==='Escape'){
    close();
    if(!grid){e.preventDefault();e.stopPropagation()}
   }else if(e.key==='Enter'&&!e.shiftKey){
    if(cursor>=0){
     e.preventDefault();e.stopImmediatePropagation();choose(items[cursor])
    }else close()
   }else if(e.key==='Tab'){
    if(items[cursor]?.value)choose(items[cursor],true);
    else close()
   }
  },{capture:true,signal});
  window.addEventListener('resize',position,{signal});
  document.addEventListener('scroll',e=>{if(!menu.contains(e.target))position()},{capture:true,signal});
  paint(typing)
 }
 for(const type of ['focusin','click','input','keydown'])document.addEventListener(type,e=>{
  if(type==='keydown'&&(e.isComposing||!['ArrowDown','ArrowUp'].includes(e.key)))return;
  if(e.target.matches('input[data-supplier],input[data-choices]'))open(e.target,type==='input')
 },true);
 return {isSupplier:k=>keys.has(k),attach}
})();
const contactParts={contact:'name',contactTitle:'title',contactTel:'tel',contactMobile:'mobile',contactPhone:'phone',contactEmail:'email',contactStatus:'status',contactSource:'source',contactNotes:'notes'};
const contactKeys=new Set([...Object.keys(contactParts),'count']);
function contactValues(a,k){
 return A(a.contacts).map(c=>k==='contactTel'?[c.mobile,c.phone].filter(Boolean).join(' / '):c[contactParts[k]]||'').filter(Boolean)
}
function contactCell(a,k){
 const arr=A(a.contacts),first=arr[0];
 const title=arr.map(c=>[c.name,c.title,c.mobile,c.phone,c.email,c.status].filter(Boolean).join(' · ')).join('\n');
 let value=E(val(a,k));
 if(arr.length>1&&k!=='contact'&&k!=='count'){
  value=E(contactValues({contacts:[first]},k)[0]||'—')+'<span class="extraPeople">+'+(arr.length-1)+'</span>'
 }
 if(k==='contact'&&first){
  return '<div class="people-cell">'+Sales.personButton(a,0)+(arr.length>1?B('contacts:'+a.id,'+'+(arr.length-1),'link','title="全部联系人"'):'')+'</div>'
 }
 if(k==='contact')value='＋ 联系人';
 return B('contacts:'+a.id,value||'—','person '+(k==='contact'?'personName':'')+(!arr.length?' missing':''),'title="'+E(title||'添加联系人')+'"')
}
function openContacts(a){
 if(!a||a.trash||!isCo(a))return;
 openCard(a.id,'联系人');if(!A(a.contacts).length){$('[data-add="contacts"]').click();dirty=false}
}
function valuesFor(a,k){
 if(k==='count')return [String(val(a,k))];
 let vals;
 if(contactKeys.has(k))vals=contactValues(a,k);
 else if(lists.includes(k))vals=A(a[k]);
 else if(k==='panels')vals=membership(a.id).map(p=>p.name);
 else if(fieldDef(k)?.type==='multi')vals=val(a,k).split('、').filter(Boolean);
 else vals=[str(val(a,k))];
 const distinct=uniq(vals);return distinct.length?distinct:['']
}
function passesHeader(a,c,except){
 for(const k in c.header){
  if(k===except)continue;
  const rule=c.header[k],xs=valuesFor(a,k);
  if(rule.items.length?!xs.some(x=>rule.items.includes(x)):!xs.some(x=>norm(x).includes(norm(rule.query))))return false
 }
 return true
}
function clearHeader(k){delete cfg().header[k];persist();page=0;sel.clear();repaint()}
function headerChips(){
 return Object.entries(cfg().header).map(([k,r])=>{
  const value=r.items.length?r.items.map(v=>v||'空白').join('、'):r.query;
  return '<button class="tint filterChip" data-unfilter="'+E(k)+'" title="'+E(value)+'">'+E(labels[k])+' · '+E(value.slice(0,22))+(value.length>22?'…':'')+' ×</button>'
 }).join('')
}
paths.funnel='M3 5h18l-7 8v6l-4 2v-8z';
function headCell(k,cls,left){
 const c=cfg(),on=!!c.header[k],arrow=c.order===k?(c.reverse?' ↓':' ↑'):'';
 return '<th class="'+cls+'" style="left:'+left+'" data-order="'+E(k)+'"><div class="headTools">'+
 '<button class="sortLabel" draggable="'+(k!=='name')+'" title="'+E(labels[k])+' · 单击排序'+(k==='name'?'':'，拖动换序')+'">'+E(labels[k])+arrow+'</button>'+
 '<button class="funnel '+(on?'chosen':'')+'" aria-label="筛选'+E(labels[k])+'" title="筛选'+E(labels[k])+'">'+icon('funnel')+'</button></div><i class="grip" title="拖动调整列宽"></i></th>'
}
function closeHeader(){$('#headerMenu')?.remove()}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#headerMenu,.funnel'))closeHeader()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing)closeHeader()});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-unfilter]');if(b)clearHeader(b.dataset.unfilter)
});
window.addEventListener('resize',closeHeader);
$('#stage').addEventListener('scroll',closeHeader);
function openHeader(k,anchor){
 const old=$('#headerMenu')?.dataset.key;closeHeader();if(old===k)return;
 const c=cfg(),rule=c.header[k],picked=new Set(rule?.items),counts=new Map();
 for(const a of filtered(scope(),k))for(const x of valuesFor(a,k))counts.set(x,(counts.get(x)||0)+1);
 for(const x of picked)if(!counts.has(x))counts.set(x,0);
 const all=[...counts.keys()].sort((a,b)=>Number(picked.has(b))-Number(picked.has(a))||Number(!!a)-Number(!!b)||counts.get(b)-counts.get(a)||a.localeCompare(b,'zh-CN'));
 const box=document.createElement('section');box.id='headerMenu';box.dataset.key=k;
 box.innerHTML='<div class="between"><strong>'+E(labels[k])+'</strong><button class="link" id="clearColumn">清除本列</button></div>'+
 '<input id="findValue" type="search" placeholder="输入关键词，或勾选多个值" value="'+E(rule?.query||'')+'">'+
 '<div class="choicesList"></div><div class="between"><small id="selectedCount"></small><div class="line"><button class="flat" id="cancelPick">取消</button><button class="primary" id="applyPick">应用</button></div></div>';
 document.body.append(box);
 const search=$('#findValue'),list=$('.choicesList',box);
 let subset=[],limit=100;
 function counter(){$('#selectedCount').textContent=picked.size?'已选 '+picked.size+' 项':'共 '+subset.length+' 项'}
 function paint(){
  list.innerHTML=subset.slice(0,limit).map((x,i)=>'<label class="check"><input type="checkbox" data-idx="'+i+'" '+(picked.has(x)?'checked':'')+'><span title="'+E(x)+'">'+E(x||'（空白）')+'</span><small class="push">'+N(counts.get(x))+'</small></label>').join('')+(subset.length>limit?'<button class="link" id="moreValues">显示更多</button>':!subset.length?'<small>无匹配值</small>':'');
  counter()
 }
 search.oninput=()=>{limit=100;subset=all.filter(x=>norm(x||'空白').includes(norm(search.value)));list.scrollTop=0;paint()};search.oninput();
 list.onchange=e=>{const x=subset[e.target.dataset.idx];e.target.checked?picked.add(x):picked.delete(x);counter()};
 list.onclick=e=>{if(e.target.id==='moreValues'){limit+=100;paint()}};
 $('#clearColumn').onclick=()=>clearHeader(k);$('#cancelPick').onclick=closeHeader;
 $('#applyPick').onclick=()=>{
  const query=picked.size?'':search.value.trim();
  if(!query&&!picked.size)return clearHeader(k);
  c.header[k]={items:[...picked],query};page=0;sel.clear();persist();repaint()
 };
 search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('#applyPick').click()};
 const r=anchor.getBoundingClientRect(),b=box.getBoundingClientRect(),z=prefs.scale/100;
 const x=Math.min(r.right-b.width+18,innerWidth-b.width-10),y=r.bottom+6+b.height<innerHeight?r.bottom+6:Math.min(innerHeight-b.height-8,r.top-b.height-6);
 box.style.left=Math.max(6,x)/z+'px';box.style.top=Math.max(6,y)/z+'px';search.focus()
}
function moveColumn(cols,source,target,after){
 if(!cols.includes(source)||!cols.includes(target)||source==='name'||source===target)return;
 cols.splice(cols.indexOf(source),1);
 cols.splice(Math.max(1,cols.indexOf(target)+Number(after)),0,source)
}
function draggableOrder(nodes,sourceOf,drop){
 let source='';
 function clean(){for(const t of nodes)t.classList.remove('dropAfter','dropBefore')}
 for(const el of nodes){
  el.ondragstart=e=>{
   source=sourceOf(el);if(source==='name'){e.preventDefault();return}
   e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',source)
  };
  el.ondragover=e=>{
   if(!source)return;e.preventDefault();clean();const r=el.getBoundingClientRect();
   el.classList.add(sourceOf(el)==='name'||e.clientX>r.left+r.width/2?'dropAfter':'dropBefore')
  };
  el.ondragend=()=>{clean();source=''};
  el.ondrop=e=>{
   if(!source)return;e.preventDefault();const after=el.classList.contains('dropAfter');clean();
   drop(source,sourceOf(el),after);source=''
  }
 }
}
function bindHeaders(cols,screenCols=cols,pinned=cfg().pin){
 const heads=$$('th[data-order]'),c=cfg(),stage=$('#stage');
 draggableOrder(heads,el=>el.dataset.order,(from,to,after)=>{moveColumn(cols,from,to,after);setCols(cols);render()});
 for(const th of heads){
  const k=th.dataset.order;
  $('.sortLabel',th).onclick=()=>{c.reverse=c.order===k&&!c.reverse;c.order=k;persist();page=0;repaint()};
  $('.funnel',th).onclick=e=>openHeader(k,e.currentTarget);
  $('.grip',th).onpointerdown=e=>{
   e.preventDefault();closeHeader();const table=th.closest('table'),col=$$('col',table)[th.cellIndex],origin=e.clientX;
   const width=parseFloat(col.style.width),total=parseFloat(table.style.width);
   function move(ev){
    const w=Math.round(Math.max(82,Math.min(650,width+(ev.clientX-origin)*100/prefs.scale)));
    c.width[k]=w;col.style.width=w+'px';table.style.width=total+w-width+'px';
    for(let i=th.cellIndex;i<pinned&&i<screenCols.length;i++){
     const left=42+screenCols.slice(0,i).reduce((n,key)=>n+(c.width[key]||baseWidth[key]||144),0);
     for(const tr of table.rows)tr.cells[i+1].style.left=left+'px'
    }
   }
   function end(){
    document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',end);
    const x=stage.scrollLeft,y=stage.scrollTop;persist();drawTable();stage.scrollLeft=x;stage.scrollTop=y
   }
   document.addEventListener('pointermove',move);document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end)
  }
 }
 $('#pageCheck').indeterminate=chunk().some(a=>sel.has(a.id))&&!$('#pageCheck').checked
}
