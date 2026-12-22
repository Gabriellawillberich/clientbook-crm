'use strict';
const field=(k,v='',label=labels[k]||k,opts=null,placeholder='')=>'<label class="field">'+E(label)+(opts?'<select data-f="'+E(k)+'">'+options(opts,v)+'</select>':'<input data-f="'+E(k)+'" value="'+E(str(v))+'" placeholder="'+E(placeholder)+'" '+(calendarKeys.includes(k)||k==='expiry'?'type="date"':'')+(choices[k]?' list="choice-'+k+'"':'')+'>'+(choices[k]?'<datalist id="choice-'+k+'">'+options(choices[k])+'</datalist>':''))+'</label>';
const fields=(keys,a)=>keys.map(k=>field(k,a[k])).join(''),vals=el=>Object.fromEntries($$('[data-f]',el).map(i=>[i.dataset.f,i.type==='checkbox'?i.checked:lists.includes(i.dataset.f)?split(i.value):i.value.trim()])),bottom=(name='保存',more='')=>'<div class="bottom">'+more+B('close','取消','flat')+'<button type="button" class="primary" id="ok">'+name+'</button></div>', bindSave=(el,fn)=>{$('#ok',el).onclick=async e=>{let btn=e.currentTarget;btn.disabled=true;try{await fn()}catch(err){fail(err)}finally{btn.disabled=false}}},checkbox=(key,label,yes)=>'<label class="check"><input type="checkbox" data-f="'+E(key)+'" '+(yes?'checked':'')+'>'+E(label)+'</label>';
const model={
 tasks:['跟进待办',{title:'待办事项',date:'预定日期',done:'已完成'}],
 logs:['跟进记录',{date:'跟进时间',text:'沟通记录'}],
 contacts:['联系人',{name:'姓名',title:'职务',phone:'电话',mobile:'手机',email:'邮箱',status:'联系状态',source:'来源',notes:'备注'}],
 systems:['业务系统明细',{type:'类型',vendor:'厂商',product:'产品',scope:'适用范围',status:'使用状态',date:'核实日期',expiry:'到期日期',notes:'备注'}],
 news:['业务动态',{date:'日期',type:'事件类型',title:'事件摘要',url:'原文链接',origin:'公开来源',published:'发布日期',verified:'已核实',read:'已读'}]
};
function record(k,r={}){
 return '<div class="record"><div class="grid">'+Object.entries(model[k][1]).map(([key,title])=>{
 if(['done','verified','read'].includes(key))return checkbox(key,title,r[key]);
 if(key==='text'||key==='notes')return '<label class="field full">'+title+'<textarea rows="2" data-f="'+key+'">'+E(r[key])+'</textarea></label>';
 return field(key,r[key],title,null,key==='date'?'YYYY-MM-DD':'').replace('<input ',(key==='date'&&k!=='logs'||key==='published'?'<input type="date" ':'<input ')).replace('data-f="status"','data-f="status" list="crmstatus"')
 }).join('')+'</div><div class="line"><button class="link drop push">移除此条</button></div></div>'
}
function setupRecords(el){
 el.addEventListener('click',e=>{
 let key=e.target.dataset.add;
 if(key){let r=key==='contacts'?{status:'待核实',source:'手动录入'}:key==='tasks'?{}:{date:today()};let list=$('[data-list="'+key+'"]',el);list.insertAdjacentHTML('afterbegin',record(key,r));$('input,textarea',list)?.focus();dirty=true}
 if(e.target.classList.contains('drop')){e.target.closest('.record').remove();dirty=true}
 })
}
function records(el,k){return $$('[data-list="'+k+'"] .record',el).map(vals).filter(r=>Object.entries(r).some(([key,v])=>!['done','date','status','source','verified','read'].includes(key)&&v))}
function listEditor(k,arr){return '<div class="between gap"><h3>'+model[k][0]+' · '+A(arr).length+'</h3><button class="tint" data-add="'+k+'">＋ 新增</button></div><div data-list="'+k+'">'+A(arr).map(r=>record(k,r)).join('')+'</div>'}
function openCard(id,start='资料'){
 const a=get(id);if(!a)return toast('请先选择一条记录');
 if(a.trash)return trashIt([a],false);
 if(!isCo(a))return intake(null,a);
 const keys=['name','legal','brand','aliases','website','industry','city','address','headcount','scope','asof','hq','factory','registered','stage','priority','state','resume','tags','sources','review','related'];
 const systems='im hr ats pay oa rival rivalStatus renew other'.split(' '),custom=Object.keys(labels).filter(k=>k.startsWith('@'));
 let url='obsidian://open?vault=ClientBook&file='+encodeURIComponent(a.path);
 let panes={
 '资料':'<div class="grid" id="basic">'+fields(keys,a)+custom.map(k=>field(k,val(a,k))).join('')+'</div><div class="muted gap">别名、标签、来源及关联 ID 可用顿号分隔。核对完毕后可清空待核事项。</div><label class="field">笔记<textarea rows="6" id="memoText">'+E(a.notes)+'</textarea></label>',
 '跟进':listEditor('tasks',a.tasks)+listEditor('logs',a.logs),
 '业务系统':'<div class="grid chunk" id="sys">'+fields(systems,a)+'</div>'+listEditor('systems',a.systems),
 '联系人':listEditor('contacts',a.contacts),
 '企业动态':listEditor('news',a.news),
 '关联与面板':'<h3 class="gap">所在面板</h3><div class="line chunk">'+membership(id).map(p=>'<span class="pill">'+E(p.name)+' · '+E(val(a,'section',p))+'</span>').join('')+'<button id="manageJoin" class="flat">调整归属</button></div><h3 class="gap">相关企业</h3><div class="block">'+companies.filter(b=>b.id!==a.id&&(a.related?.includes(b.id)||b.related?.includes(id)||a.brand&&b.brand===a.brand)).map(b=>'<button data-related="'+b.id+'">'+E(b.name)+' · '+b.id+'</button>').join('')+'<small>共享品牌或关联 ID 的企业会显示在这里。历史编号 '+E(str(a.oldIds)||'无')+'</small></div><button class="tint" id="lookup">查找相似企业并合并</button>'
 };
 let el=modal(a.name,'<div class="between"><div class="line"><strong>'+a.id+'</strong><span class="muted">'+E(str(a.sources))+'</span></div><a href="'+E(url)+'">用 Obsidian 打开 ↗</a></div><nav>'+Object.keys(panes).map(k=>'<button data-tab="'+k+'">'+k+(k==='联系人'?' '+A(a.contacts).length:'')+'</button>').join('')+'</nav>'+Object.entries(panes).map(([k,h])=>'<div class="tabPane" data-pane="'+k+'">'+h+'</div>').join('')+'<datalist id="crmstatus">'+options(['正常','已核实','待核实','已回复','停联','已离职','疑似退信','归属待核','退订'])+'</datalist>'+bottom('保存档案','<button id="delCard" class="danger">删除</button><span class="push"></span>'),900);
 function tab(k){$$('[data-pane]',el).forEach(x=>x.hidden=x.dataset.pane!==k);$$('[data-tab]',el).forEach(x=>x.className=x.dataset.tab===k?'active':'flat')}
 tab(start);setupRecords(el);
 function leave(){return !dirty||confirm('离开档案会放弃未保存的编辑，继续吗？')}
 el.onclick=e=>{if(e.target.dataset.tab)tab(e.target.dataset.tab);if(e.target.dataset.related&&leave())openCard(e.target.dataset.related)};
 $('#delCard').onclick=()=>{if(leave())trashIt([a],true)};$('#manageJoin').onclick=()=>{if(leave())join([a],true)};$('#lookup').onclick=()=>{if(leave())intake(null,a)};
 bindSave(el,async()=>{
 let raw={...vals($('#basic')),...vals($('#sys')),notes:$('#memoText').value,custom:{...a.custom}};
 for(let k of custom){if(raw[k])raw.custom[k.slice(1)]=raw[k];else delete raw.custom[k.slice(1)];delete raw[k]}
 for(let k of Object.keys(model)){
  let items=records(el,k);
  if(items.length!==$$('[data-list="'+k+'"] .record',el).length){throw Error('请补全或移除空白的'+model[k][0])}
  if(k==='tasks'&&items.some(i=>!i.title)||k==='news'&&items.some(i=>!i.title)||k==='logs'&&items.some(i=>!i.text||i.date&&!/^\d{4}-\d\d-\d\d(?:[ T]\d\d:\d\d(?::\d\d)?)?$/.test(i.date)))throw Error('请核对待办、动态标题、跟进时间和内容');
  raw[k]=items
 }
 if(/^## /m.test(raw.notes))throw Error('自由笔记内请使用三级标题 ###，二级标题用于区分档案栏目');
 let changes=Object.fromEntries(Object.entries(raw).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(a[k])));
 if(Object.keys(changes).length)await save(a,changes);close();toast('档案已保存')
 })
}
async function trashIt(items,trash){
 if(!items.length)return toast('请先选择记录');
 if(!trash&&items.some(a=>companies.some(b=>A(b.oldIds).includes(a.id))))return toast('此企业已合并，请通过撤销还原原始关系');
 let affected=items.reduce((s,a)=>s+A(a.contacts).length,0),tasks=items.reduce((s,a)=>s+A(a.tasks).filter(x=>!x.done).length,0);
 let el=modal(trash?'移入回收站':'恢复记录','<div class="block wrap">'+E(items.slice(0,6).map(a=>a.name).join('、'))+(items.length>6?' 等':'')+'</div><p>共 '+items.length+' 份档案，含 '+affected+' 条联系人和 '+tasks+' 条未完成待办。</p><p class="muted">企业与记录会一起'+(trash?'移入回收站，恢复后重新显示在面板里。':'恢复。')+'删除面板只移除面板本身。</p>'+bottom(trash?'移入回收站':'确认恢复'),535);
 bindSave(el,async()=>{await mass(items.map(a=>({id:a.id,rev:a.rev,trash})));sel.clear();close();await reload();toast(trash?'已移入回收站':'已恢复')})
}
function mergeDialog(a,b){
 let el=modal('选择保留的企业 ID','<p class="gap">另一份档案的联系人、跟进、待办和面板关系将一并转入。下一页可以核对字段差异。</p>'+[a,b].map(x=>'<button class="candidate" data-keep="'+x.id+'">'+E(x.name)+' · '+x.id+'</button>').join(''),550);
 el.onclick=e=>{let id=e.target.dataset.keep;if(id)intake(null,id===a.id?b:a,get(id))}
}
function filterHTML(rule){
 return '<div class="grid">'+fields(['industry','city','address','tags','sources','stage','priority','state','brand','im','hr','ats','rival','headcount','review'],rule)+field('email',rule.email,'联系人邮箱',['','有邮箱','无邮箱'])+field('eventType',rule.eventType,'业务动态',['','投融资','扩张投产','招聘变化','组织与经营','其他'])+'</div><p class="muted">多个条件同时满足。同一项内用 | 分隔备选值，输入“空白”可查缺失项。</p>'
}
function filterForm(){
 let c=cfg(),el=modal('筛选企业',filterHTML(c.filter)+bottom('应用筛选','<button id="emptyFilter">重置</button><button id="toBoard" class="tint">另存为面板</button><span class="push"></span>'));
 function data(){return Object.fromEntries($$('[data-f]',el).map(x=>[x.dataset.f,x.value.trim()]).filter(([k,v])=>v))}
 $('#emptyFilter').onclick=()=>{$$('[data-f]',el).forEach(x=>x.value='')};$('#toBoard').onclick=()=>panelForm(null,[],{rule:data(),mode:'混合'});
 bindSave(el,()=>{c.filter=data();persist();page=0;sel.clear();close();repaint()})
}
function columnForm(){
 let c=cfg(),cols=[...c.cols],el=modal('自定义列 · '+view,'<div class="line gap"><label>固定前 <select id="pin" class="short">'+options(['0','1','2','3'],String(c.pin))+'</select> 列</label><button id="restoreCols" class="flat">恢复默认</button><button id="addCustom" class="tint">＋ 新字段</button></div><div class="grid" id="colList"></div>'+bottom('保存视图'));
 function fill(){let all=uniq([...cols,...Object.keys(labels)]).filter(k=>pnow()||!['memo','section'].includes(k));$('#colList').innerHTML=all.map(k=>'<div class="line"><label class="check"><input type="checkbox" data-key="'+E(k)+'" '+(cols.includes(k)?'checked':'')+' '+(k==='name'?'disabled':'')+'>'+E(labels[k])+'</label>'+(cols.includes(k)&&k!=='name'?'<button class="link push" data-up="'+E(k)+'">↑</button>':'')+'</div>').join('')}
 fill();$('#colList').onchange=e=>{let k=e.target.dataset.key;cols=e.target.checked?uniq([...cols,k]):cols.filter(t=>t!==k);fill()};
 $('#colList').onclick=e=>{let k=e.target.dataset.up,i=cols.indexOf(k);if(i>1){[cols[i],cols[i-1]]=[cols[i-1],k];fill()}};
 $('#restoreCols').onclick=()=>{cols=defaults[view].split(' ');if(pnow())cols.splice(1,0,'section','memo');fill()};
 $('#addCustom').onclick=()=>{let k=prompt('新建文本字段名称')?.trim();if(!k)return;if(!/^[\w\u4e00-\u9fa5 -]{1,28}$/.test(k)||['__proto__','prototype','constructor'].includes(k)||Object.values(labels).includes(k))return toast('字段名已存在或含特殊符号');labels['@'+k]=k;cols.push('@'+k);remember('extra',uniq([...read('extra',[]),k]));fill()};
 bindSave(el,()=>{c.cols=cols;c.pin=Number($('#pin').value);persist();close();render()})
}
function manageBoards(){
 let el=modal('我的面板','<div class="line gap">'+B('createPanel','＋ 新建面板','primary')+'</div>'+boards.map(p=>'<div class="between record"><div><strong>'+E(p.name)+'</strong><small>'+E(p.mode)+' · '+panelIndex.get(p.id).size+' 家 '+(p.archived?' · 已归档':'')+'</small></div><div class="line"><button data-info="'+p.id+'">设置</button><button class="flat" data-copy="'+p.id+'">复制</button></div></div>').join(''),620);
 el.onclick=e=>{let d=e.target.dataset;if(d.info)panelForm(get(d.info));if(d.copy){let p=get(d.copy);panelForm(null,p.ids.map(get).filter(Boolean),{...p,name:p.name+' 副本'})}}
}
function panelForm(p,list=[],initial={}){
 let a=p||{sections:['待补资料','重点跟进','已沟通'],mode:'手选',...initial};
 let el=modal(p?'面板设置':'新建面板','<div class="grid chunk" id="panelBasic">'+field('name',a.name,'面板名称')+field('mode',a.mode,'面板类型',['手选','混合','规则'])+field('expiry',a.expiry,'到期提醒')+'<div class="full">'+field('sections',a.sections,'分区名称 · 用顿号分隔')+'</div>'+checkbox('pinned','置顶',a.pinned)+checkbox('archived','归档',a.archived)+'</div><div id="rules" class="block"><h3>自动纳入条件</h3>'+filterHTML(a.rule||{})+'</div><div class="muted">手选面板按名单管理，规则面板只按条件匹配。混合面板可手动增减匹配结果。'+(!p?'当前选中 '+list.length+' 家。':'')+'</div>'+bottom('保存面板',p?'<button id="delP" class="danger">删除面板</button><span class="push"></span>':''));
 let m=$('[data-f="mode"]',el);m.onchange=()=>$('#rules').hidden=m.value==='手选';m.onchange();
 if(p)$('#delP').onclick=()=>trashIt([p],true);
 bindSave(el,async()=>{
  let d=vals($('#panelBasic'));d.sections=split(d.sections);d.rule=Object.fromEntries($$('#rules [data-f]').map(i=>[i.dataset.f,i.value.trim()]).filter(([k,v])=>v));
  if(!d.name||!d.sections.length||d.mode!=='手选'&&!Object.keys(d.rule).length)return toast('请填写名称、分区和适用的规则');
  if(p){let remap={};for(let [id,s] of Object.entries(p.places))remap[id]=d.sections.includes(s)?s:d.sections[p.sections.indexOf(s)]||d.sections[0];d.places=remap}
  let result=p?await patch(p,d):(await api('/api/panel',{...d,ids:list.map(x=>x.id)})).records[0];close();await reload();go(d.archived?'all':result.id)
 })
}
function join(list,manage=false){
 if(!list.length)return toast('请先勾选企业');
 let el=modal('加入面板 · '+list.length+' 家','<div class="slist gap">'+boards.filter(p=>!p.archived&&p.mode!=='规则').map(p=>checkbox(p.id,p.name,manage&&panelIndex.get(p.id).has(list[0].id))).join('')+'</div>'+field('newPanel','','同时新建面板')+bottom('保存归属'),510);
 bindSave(el,async()=>{let raw=vals(el),items=[],ids=list.map(a=>a.id),set=new Set(ids);
 for(let p of boards){let on=raw[p.id];if(on===undefined||!manage&&!on)continue;
 if(manage&&on===panelIndex.get(p.id).has(ids[0]))continue;
 items.push({id:p.id,rev:p.rev,changes:{ids:on?uniq([...p.ids,...ids]):p.ids.filter(i=>!set.has(i)),exclude:on?p.exclude.filter(i=>!set.has(i)):uniq([...p.exclude,...ids])}})}
 if(items.length)await mass(items);if(raw.newPanel)await api('/api/panel',{name:raw.newPanel,ids});sel.clear();close();await reload();toast('面板归属已保存')})
}
async function removeMember(p,list){
 if(!list.length)return toast('请先勾选企业');
 if(p.mode==='规则')return toast('规则面板请在面板设置中修改筛选条件');
 if(!confirm('仅从「'+p.name+'」移出 '+list.length+' 家企业？其他面板和公司资料会保留。'))return;
 let ids=list.map(a=>a.id);await save(p,{ids:p.ids.filter(id=>!sel.has(id)),exclude:uniq([...p.exclude,...ids])});sel.clear()
}
function bulk(){
 let list=chosen();if(!list.length)return toast('请先勾选企业');
 let el=modal('批量修改 · '+list.length+' 家','<select id="bk" class="gap">'+['tags','priority','stage','state','industry','city','im','hr','rival'].map(k=>Opt(k,labels[k])).join('')+'</select>'+field('value','','填入内容')+'<p class="muted">标签会追加，其他字段将覆盖现值。</p>'+bottom('确认修改'),520);
 bindSave(el,async()=>{let k=$('#bk').value,v=vals(el).value;if(!v)return toast('请输入内容');await mass(list.map(a=>({id:a.id,rev:a.rev,changes:{[k]:k==='tags'?uniq([...A(a.tags),...split(v)]):v}})));close();await reload();toast('已更新 '+list.length+' 家企业')})
}

