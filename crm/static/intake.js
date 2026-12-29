'use strict';
function intake(panel=null,source=null,keep=null,resume=null){
 const merging=source&&isCo(source);
 let el=modal(merging?'合并企业 · '+source.name:source?'核对待关联记录':panel?'更新名单 · '+panel.name:'新增抬头',
 (source?'':'<div class="block blue"><div class="between gap"><strong>粘贴公司信息或 Excel 表格</strong><label class="check">导入文件 <input type="file" style="max-width:235px" id="file" accept=".xlsx,.csv,.tsv,.txt,.md"></label></div><textarea id="raw" rows="4" placeholder="粘贴聊天、公司介绍，或每行一个公司名。也可以只填公司名称。"></textarea><div class="between"><small>本机识别 · 支持 XLSX、CSV 和文本</small><div class="line"><button class="link" id="manual">手动填写</button><button id="recognize" class="primary">重新识别</button></div></div></div>')+
 '<p class="gap muted" id="reading"></p><div id="verify" hidden><div id="steps" class="between gap"></div><div id="preview"></div><div id="dest" class="block">'+
 '<div class="between gap"><strong>同时加入面板</strong><select id="mode" class="short"><option value="append">追加成员</option><option value="fields">只更新档案</option><option value="replace">替换手选面板成员</option></select></div><div class="line gap">'+boards.filter(p=>!p.archived&&p.mode!=='规则').map(p=>'<label class="check"><input type="checkbox" data-join="'+p.id+'" '+(panel===p?'checked':'')+'>'+E(p.name)+'</label>').join('')+'</div><input id="newGroups" placeholder="新面板名称，可用顿号分隔"></div></div><div class="bottom"><span class="muted" id="summary"></span><span class="push"></span>'+B('close','取消','flat')+'<button class="primary" id="ok" disabled>确认保存</button></div>',985);
 el.pageName=merging?'合并核对':'名单核对';
 let all=[],ix=0,serial=0,timer,original=new Map(boards.map(p=>[p.id,p.rev]));
 const id=s=>$('#'+s,el),keys='name legal aliases brand industry city address headcount scope im hr ats rival rivalStatus website stage priority tags'.split(' '),acts={new:'另建抬头',update:'补充已有',link:'另建并关联',hold:'暂存待核',skip:'跳过此条'};
 function summary(){
  let counts={};for(let item of all)counts[item.action]=(counts[item.action]||0)+1;
  id('summary').textContent=Object.entries(counts).map(([a,n])=>acts[a]+' '+n).join('　');
  id('ok').disabled=!all.length||all.every(x=>x.action==='skip')
 }
 function collect(){
  let x=all[ix],form=id('rowForm');if(!form||!x)return;
  let data=vals(form);data.custom=readCustom(form,x.row);Object.assign(x.row,data);
  x.row.contacts=records(el,'contacts');
  x.overwrite=$$('[data-take]:checked',el).map(e=>e.dataset.take)
 }
 function compare(){
  let x=all[ix],a=get(x.target),box=id('compare');if(!a||x.action!=='update'){box.innerHTML='';return}
  let conflict=Object.entries(x.row).filter(([k,v])=>k!=='name'&&k!=='notes'&&k!=='id'&&labels[k]&&typeof v==='string'&&v&&a[k]&&v!==a[k]);
  for(const [name,value] of Object.entries(x.row.custom||{}))if(value&&a.custom?.[name]&&value!==a.custom[name])conflict.push(['@'+name,value]);
  box.innerHTML='<div class="block"><p class="gap">写入 '+E(a.name)+' · '+E(displayId(a.id))+'，联系人和跟进记录一并保留。'+(conflict.length?'勾选采用新值，其余保留原值。':'仅补空和追加信息。')+'</p>'+conflict.map(([k,v])=>'<label class="check"><input type="checkbox" data-take="'+E(k)+'" '+(x.overwrite.includes(k)?'checked':'')+'><strong>'+E(labels[k])+'</strong> '+E(val(a,k))+' → '+E(v)+'</label>').join('')+'</div>'
 }
 function candidates(){
  let x=all[ix],hits=x.matches;
  id('hits').innerHTML=(hits.length?'':'<p class="muted">没有找到相近企业，可修改关键词后重查。</p>')+hits.map(m=>{
   let a=get(m.id);if(!a)return '';
   return '<button class="candidate '+(x.target===a.id?'active':'')+'" data-match="'+a.id+'"><strong>'+E(a.name)+'</strong><small>'+E(displayId(a.id))+' · '+E(a.city||a.address||'地点待补')+' · '+E(str(m.reasons))+'</small><small>'+E(val(a,'panels'))+'</small></button>'
  }).join('');
  id('target').innerHTML=isLive(x.target)?'目标档案　'+Sales.accountLink(get(x.target))+' · '+E(displayId(x.target)):'选择要补充或关联的档案';
  id('decision').value=x.action;compare();summary()
 }
 function previewSummary(){
  const changed=x=>x.action==='update'&&x.target&&keys.some(k=>!lists.includes(k)&&x.row[k]&&get(x.target)?.[k]&&str(x.row[k])!==str(get(x.target)[k]));
  const conflict=all.filter(changed).length;
  return '共 '+all.length+' 条　新增 '+all.filter(x=>['new','link'].includes(x.action)).length+'　补充 '+all.filter(x=>x.action==='update').length+'（含字段差异 '+conflict+'）　待核 '+all.filter(x=>x.action==='hold').length+'　有匹配候选 '+all.filter(x=>x.matches.length).length+' 条'
 }
 function draw(){
  let x=all[ix],r=x.row;
  id('reading').textContent=previewSummary();
  id('verify').hidden=false;id('steps').innerHTML=all.length>1?'<div class="line"><button id="backRec">‹</button><select class="short" style="max-width:300px" id="jump">'+all.map((t,i)=>Opt(i,(i+1)+' · '+(t.row.name||'未识别')+' · '+acts[t.action],ix===i)).join('')+'</select><button id="fwdRec">›</button></div><button class="tint" id="strong">批量采用唯一 ID / 全称匹配</button>':'<strong>核对识别结果</strong>';
  function jump(i){collect();ix=Math.max(0,Math.min(all.length-1,i));draw()}
  if(all.length>1){
   id('backRec').onclick=()=>jump(ix-1);id('fwdRec').onclick=()=>jump(ix+1);id('jump').onchange=e=>jump(+e.target.value);
   id('strong').onclick=()=>{collect();for(let x of all){let m=x.matches.find(m=>m.exact);if(m){x.action='update';x.target=m.id;x.rev=get(m.id).rev}}draw()}
  }
  let visible=uniq([...keys.filter(allowed),...Object.keys(r).filter(k=>labels[k]&&!['notes','id','created'].includes(k))]);
  id('preview').innerHTML=(x.duplicate?'<p class="note gap">本批存在同名记录，已暂存候选，请核对重复行。</p>':'')+
  (r.id?'<div class="muted gap">输入编号 '+E(displayId(r.id))+'</div>':'')+
  '<div class="intakeGrid"><div><div id="rowForm" class="grid two">'+fields(visible,r)+customFields(r)+'<label class="field full">笔记与原文<textarea rows="3" data-f="notes">'+E(r.notes)+'</textarea></label></div><div style="margin-top:14px">'+listEditor('contacts',r.contacts)+'</div></div><div><div class="block blue"><h3>库内相似企业</h3><div class="line"><input class="short" style="flex:1" id="searchName" value="'+E(r.name)+'" placeholder="公司、品牌或 ID"><button class="tint" id="lookupName">查找</button></div><div id="hits"></div></div><div class="block"><strong>处理方式</strong><select id="decision" class="gap">'+Object.entries(acts).filter(([k])=>merging?k==='update':!source||!['skip','hold'].includes(k)).map(([k,t])=>Opt(k,t,k===x.action)).join('')+'</select><small id="target"></small></div><div id="compare"></div></div></div>';
  window.SmartFill?.lists(id('preview'));
  candidates();
  id('decision').onchange=e=>{collect();x.action=e.target.value;candidates();id('reading').textContent=previewSummary()};
  id('hits').onclick=e=>{let t=e.target.closest('[data-match]');if(!t)return;collect();x.target=t.dataset.match;x.rev=get(x.target).rev;x.overwrite=[];if(x.action!=='link')x.action='update';candidates()};
  let token=0;
  async function find(text,useFields=false){
   let v=++token;collect();
   let res=await api('/api/preview',{row:useFields?{...x.row,id:''}:{name:text}});if(x!==all[ix]||v!==token)return;
   x.matches=res.items[0].matches.filter(a=>a.id!==source?.id);
   if(!x.matches.some(m=>m.id===x.target)){x.target='';x.rev='';x.overwrite=[]}
   candidates()
  }
  id('lookupName').onclick=()=>find(id('searchName').value);
  id('searchName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();id('lookupName').click()}};
  id('rowForm').onchange=e=>{collect();if(['name','brand','aliases','legal'].includes(e.target.dataset.f)){id('searchName').value=x.row.name;find(x.row.name,true)}else compare()};
 }
 setupRecords(el);
 async function load(payload,manual=false){
  let tick=++serial;id('reading').textContent='正在识别字段并查询本地档案…';id('ok').disabled=true;
  try{
   let items=manual?[{row:{},matches:[]}]: (await api('/api/preview',payload)).items;
   if(!el.isConnected||tick!==serial)return;
   if(!items.length){id('verify').hidden=true;id('reading').textContent='未识别到抬头，可手动填写';return}
   let seen=new Set();
   all=items.map(item=>{
    let {row,matches}=item;
    if(source)matches=matches.filter(x=>x.id!==source.id);
    if(keep)matches=[{id:keep.id,reasons:['选择保留的档案']},...matches.filter(m=>m.id!==keep.id)];
    let m=matches[0],duplicate=seen.has(norm(row.name)),target=keep?.id||(m?.exact?m.id:'');seen.add(norm(row.name));
    return {row,matches,duplicate,target,rev:get(target)?.rev,action:merging||m?.exact?'update':source?m?'update':'new':duplicate||matches.length||!row.name&&!manual?'hold':'new',overwrite:[]}
   });ix=0;
   id('reading').textContent='共 '+all.length+' 条 · '+all.filter(x=>x.matches.length).length+' 条有匹配候选。可逐条修改，确认保存后写入。';
   if(all.length===1&&all[0].row.panel_hint){
    let hint=all[0].row.panel_hint,p=boards.find(p=>p.name===hint),box=p&&$('[data-join="'+p.id+'"]',el);if(box)box.checked=true;else if(!p)id('newGroups').value=hint;
   }draw()
  }catch(e){if(tick===serial){id('reading').textContent=e.message;id('verify').hidden=true}}
 }
 if(source)load({row:JSON.parse(JSON.stringify(source))});
 else{
  id('raw').oninput=()=>{clearTimeout(timer);serial++;id('ok').disabled=true;timer=setTimeout(()=>{if(el.isConnected)load({text:id('raw').value})},500)};
  id('recognize').onclick=()=>{clearTimeout(timer);load({text:id('raw').value})};
  id('manual').onclick=()=>{clearTimeout(timer);load({},true)};
  id('file').onchange=async e=>{clearTimeout(timer);let file=e.target.files[0];if(!file)return;if(file.size>20*1024*1024)return toast('请将文件拆分到 20 MB 以内');let reader=new FileReader();reader.onload=()=>load({filename:file.name,data:reader.result.split(',')[1]});reader.readAsDataURL(file)};
  if(resume?.name){id('raw').value=resume.name;load({text:resume.name})}
  id('raw').focus()
 }
 bindSave(el,async()=>{
  collect();let panels=$$('[data-join]:checked',el).map(x=>x.dataset.join),mode=id('mode').value;
  let items=all.map(({row,action,target,rev,overwrite})=>({row,action,target,rev,overwrite}));
  for(let [i,x] of items.entries()){
   const invalid=schema.fields.find(f=>f.enabled&&x.action!=='skip'&&!validValue(f,x.row.custom?.[f.key]));
   if(invalid){ix=i;draw();return toast('请检查第 '+(i+1)+' 条的「'+invalid.label+'」')}
   if(['link','update'].includes(x.action)&&!x.target||['link','new'].includes(x.action)&&!x.row.name){ix=i;draw();return toast('请补充企业名或选择目标档案')}
  }
  if(mode==='replace'){
   if(panels.length!==1||get(panels[0]).mode!=='手选')return toast('替换时请只选择一个手选面板');
   let retain=new Set(items.filter(x=>x.action==='update').map(x=>x.target)),removed=get(panels[0]).ids.filter(i=>!retain.has(i));
   if(!confirm('将从「'+get(panels[0]).name+'」移出 '+removed.length+' 家企业。企业档案保留。\n'+removed.slice(0,15).map(i=>get(i)?.name).join('、')+(removed.length>15?' 等':'')+'\n确认替换？'))return
  }
  let unresolved=items.filter(x=>x.action==='update'&&!x.target);
  if(unresolved.length)return toast('请先选择候选主体');
  if(all.length>1&&!confirm(previewSummary()+'　跳过 '+items.filter(x=>x.action==='skip').length+'\n确认写入这些记录？'))return;
  if(merging&&!confirm('将 '+displayId(source.id)+' 的记录合入 '+displayId(items[0].target)+' 并转移原面板关系，继续吗？'))return;
  let r=await api('/api/intake',{items,panels,mode,newPanels:split(id('newGroups').value),panelRevs:Object.fromEntries(original),originId:source?.id,originRev:source?.rev});
  sel.clear();await reload();close();toast('已保存 '+r.count+' 家企业'+(r.held?'，暂存 '+r.held+' 条':''));
  if(r.count===1&&!panel&&!source&&r.ids[0])resume?resume.choose(get(r.ids[0])):openCard(r.ids[0])
 })
}

