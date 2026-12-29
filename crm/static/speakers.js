'use strict';
((S)=>{
 const {uid,info}=S;
 const contactName=p=>[p.name,p.title].filter(Boolean).join(' ')||p.mobile||p.phone||p.email||'未署名';
 const contactOpts=ps=>ps.map(p=>[p.pid,contactName(p)]);
 // Older contacts receive an ID on first save. Reuse the same provisional
 // ID while navigating between a contact and its activity editor.
 const provisional=new WeakMap();
 function contactId(p){
  if(p.pid)return p.pid;
  if(!provisional.has(p))provisional.set(p,uid('PER'));
  return provisional.get(p)
 }
 const contacts=a=>A(a.contacts).map(p=>({...p,pid:contactId(p)}));
 const button=(attr,title,cls='link')=>'<button type="button" class="'+cls+'" '+attr+'>'+E(title)+'</button>';
 const personalName=(label='')=>/^(?:(?:发言人|说话人|讲话人|参会者|用户|嘉宾|未知|未标注|未知发言人|speaker|spk)[\s_#-]*[\d一二三四五六七八九十]*|\d+|待核对|客户方|我方同事|我方本人)$/i.test(label.trim())?'':label.trim();
 const same=(a,b)=>!!a&&!!b&&norm(a)===norm(b);
 const participantNames=a=>uniq(A(a.logs).flatMap(r=>split(r.participants||''))).filter(v=>v.length<=42&&personalName(v));
 const directory='<div class="contact-directory"></div>';
 // Edit a private copy. The parent form writes it with the activity in one revision.
 function contactDirectory(el,a,ps){
  const root=$('.contact-directory',el);
  let pending,edited=false,refresh=()=>{},suggest=()=>participantNames(a);
  function draw(){
   const expanded=$('details',root)?.open;
   root.innerHTML='<div class="between"><details '+(expanded?'open':'')+'><summary>本抬头客户联系人 · '+ps.length+'</summary>'+
    (ps.map((p,i)=>'<div class="between"><span>'+E(contactName(p))+info([p.mobile||p.phone,p.email,p.status].filter(Boolean).join(' · '))+'</span>'+button('data-edit-person="'+i+'"','编辑')+'</div>').join('')||info('暂无联系人，可先标记客户方，姓名稍后补充。'))+
    '</details>'+button('data-new-person','＋ 新建客户联系人','tint')+'</div><div class="directory-editor"></div>'+
    (edited?info('联系人变更将随本次保存写入「'+a.name+'」。'):'');
   $('[data-new-person]',root).onclick=()=>edit($('.directory-editor',root));
   for(const b of $$('[data-edit-person]',root))b.onclick=()=>edit($('.directory-editor',root),ps[+b.dataset.editPerson])
  }
  function ready(){
   if(!pending)return true;
   for(let parent=pending.parentElement;parent&&parent!==el;parent=parent.parentElement){
    if(parent.matches('details'))parent.open=true
   }
   $('input',pending)?.focus();toast('请先确认或取消正在编辑的联系人');return false
  }
  function edit(host,person,initial='',bind){
   if(!ready())return false;
   const editing=!!person, p=person||{name:initial,status:'待核实',source:bind?'会议逐字稿':'手动录入'};
   const fields=Object.entries(model.contacts[1]);
   const control=([k,label])=>'<label class="field">'+label+(k==='name'?' *':'')+
    (['notes','focus','interests'].includes(k)?'<textarea rows="2" data-person="'+k+'">'+E(p[k])+'</textarea>':
     '<input data-person="'+k+'" value="'+E(p[k])+'" '+(k==='name'?'autocomplete="off" placeholder="输入姓名或选用候选姓名"':'')+'>')+'</label>';
   host.innerHTML='<section class="inline-contact"><strong>'+E((editing?'编辑':'新建')+'客户联系人 · '+a.name)+'</strong>'+
    '<div class="grid">'+[fields[0],fields[1],fields[3]].map(control).join('')+'</div>'+
    '<details><summary>电话、邮箱、来源、关注点与个人信息</summary><div class="grid">'+fields.filter(([k])=>!['name','title','mobile'].includes(k)).map(control).join('')+'</div></details>'+
    '<div class="between"><small>只需姓名，随本次'+(bind?'会议':'跟进')+'保存。</small><div class="line">'+button('data-discard-person','取消')+
    button('data-apply-person',editing?'确认修改':bind?'添加并关联':'添加联系人','tint')+'</div></div></section>';
   window.SmartFill?.form($('.inline-contact',host),'contacts',{attr:'data-person',defaults:editing||bind?{}:{source:p.source},existing:()=>ps.filter(x=>x!==p)});
   pending=host;
   const name=$('[data-person="name"]',host);
   valuePicker.attach(name,suggest());
   const clear=()=>{pending=null;host.replaceChildren()};
   $('[data-discard-person]',host).onclick=clear;
   $('[data-apply-person]',host).onclick=()=>{
    if(window.SmartFill?.pending(host))return;
    const data=Object.fromEntries($$('[data-person]',host).map(t=>[t.dataset.person,t.value.trim()]));
    if(!data.name){toast('请填写客户姓名');name.focus();return}
    const matches=ps.filter(x=>p!==x&&same(data.name,x.name));
    if(matches.length&&(!editing||!same(p.name,data.name))){
     const detail=matches.map(x=>[contactName(x),x.mobile||x.phone||x.email].filter(Boolean).join(' · ')).join('、');
     if(!editing&&bind&&matches.length===1&&confirm('本抬头已有 '+detail+'。直接关联这位联系人？已填写的资料不会覆盖原档案。')){
      clear();bind(matches[0]);dirty=true;return
     }
     if(!confirm('本抬头已有同名联系人「'+detail+'」。确认是不同的人并保留两条记录？'))return
    }
    Object.assign(p,data);
    if(!editing){p.pid=uid('PER');ps.push(p)}
    clear();edited=dirty=true;draw();if(bind)bind(p);refresh(p,!editing&&!bind)
   };
   name.focus();name.select();return true
  }
  draw();
  return {edit,ready,changed:()=>edited,onChange:fn=>{refresh=fn},suggestions:fn=>{suggest=fn}}
 }

 const meetingFields=`<div class="sale-choice"><input id="meetingFile" type="file" accept=".txt,text/plain"><select id="encoding" aria-label="文件编码"><option>UTF-8</option><option>GB18030</option></select><button id="identify" class="tint">识别对话人</button></div>
 <textarea id="transcript" class="wrap" style="width:100%" rows="6" placeholder="粘贴会议原文，或选择 TXT 文件"></textarea>
 <div id="speakerSummary"></div><div id="speakers"></div><div class="sale-choice"><button id="exportRaw">下载原文</button><button id="exportNamed" class="tint">导出署名逐字稿</button></div>`;
 function speech(line){
  // Keep exact punctuation, spacing and timestamps for the signed copy.
  const m=/^(\s*(?:\[\d{1,3}:\d{2}(?::\d{2})?\]\s*)?)([^：:\n]{1,64}?)(\s*(?:\[\d{1,3}:\d{2}(?::\d{2})?\]|[（(]\d{1,3}:\d{2}:\d{2}[）)])\s*(?:[：:]\s*)?|\s+\d{1,3}:\d{2}:\d{2}\s*(?:[：:]\s*)?|\s*[：:]\s*)(.*)$/.exec(line);
  if(!m)return null;
  const label=m[2].trim();
  if(!label||/^(?:会议主题|会议名称|会议时间|会议日期|主持人|会议地点|地点|参会人员|参会人|参与人|时间|日期|时长|转写时间|录音时长|会议纪要|标题|https?|\[?\d+)$/i.test(label))return null;
  return {label,quote:m[4],named:name=>m[1]+name+m[3]+m[4]}
 }
 const identityKey=v=>norm(v).replace(/[()·_-]/g,'');
 const isOwner=(name,owner)=>name&&[owner.name,...A(owner.aliases)].some(v=>v&&identityKey(v)===identityKey(name));
 function initialSpeaker(label,prior,ps,roster){
  const {owner,team}=roster;
  const raw=personalName(label),pid=prior?.pid||'';
  const role=prior?.role||(pid==='self'||pid==='team'?pid:pid?'customer':'');
  if(role){
   const name=prior.name||raw;
   return {label,role,pid,name:role==='self'&&(!name||name==='我方本人')?owner.name||'我方本人':name}
  }
  const name=prior?.name||raw;
  const clients=ps.filter(p=>same(p.name,name)),colleagues=team.filter(t=>same(t,name));
  const self=isOwner(name,owner);
  if(self&&!clients.length&&!colleagues.length)return {label,role:'self',pid:'self',name:owner.name||name};
  if(!self&&clients.length===1&&!colleagues.length&&!/离职|停联|退订|归属待核/.test(clients[0].status||'')){
   const p=clients[0];return {label,role:'customer',pid:p.pid,name:p.name}
  }
  if(!self&&colleagues.length===1&&!clients.length)return {label,role:'team',pid:'team',name:colleagues[0]};
  return {label,role:'unknown',pid:'',name}
 }
 function companyCandidates(el,a){
  const host=$('.company-candidates',el);
  if(!host||host.dataset.loaded)return;
  host.dataset.loaded='true';
  rosterFor(a).then(roster=>{
   if(!el.isConnected)return;
   const candidates=uniq([...participantNames(a),...roster.names.map(personalName)]).filter(n=>
    n&&!isOwner(n,roster.owner)&&!roster.team.some(t=>same(t,n))&&
    !A(a.contacts).some(p=>same(p.name,n)||same(contactName(p),n)));
   if(!candidates.length)return;
   host.innerHTML=info('本抬头的跟进与逐字稿中有以下姓名。确认是客户后，点击姓名补充到联系人。')+
    '<div class="line">'+candidates.map((n,i)=>button('data-candidate="'+i+'"','＋ '+n)).join('')+'</div>';
   host.onclick=e=>{
    const b=e.target.closest('[data-candidate]');if(!b)return;
    const name=candidates[+b.dataset.candidate],list=$('[data-list="contacts"]',el);
    const fields=$$('[data-f="name"]',list);
    let input=fields.find(t=>same(t.value,name));
    if(input){input.focus();toast('列表中已有同名联系人，请先核对');return}
    input=fields.find(t=>!t.value.trim()&&$$('[data-f]',t.closest('.record')).every(c=>['source','status'].includes(c.dataset.f)||!c.value.trim()));
    if(!input){$('[data-add="contacts"]',el).click();input=$('[data-f="name"]',list)}
    input.value=name;$('[data-f="source"]',input.closest('.record')).value='跟进与会议记录';
    input.dispatchEvent(new Event('input',{bubbles:true}));input.focus()
   }
  })
 }
 const speakerName=x=>x.name||(x.role==='customer'?'客户方 · ':x.role==='team'?'我方同事 · ':'')+x.label;
 const rosterFor=async a=>{
  try{return await api('/api/meeting',{op:'roster',account:a.id})}
  catch{toast('未能加载历史姓名，仍可手动选择角色与本抬头联系人');return {owner:{},team:[],names:[]}}
 };
 function attach(el,a,ps,book,old={},roster){
  const box=$('#transcript',el),file=$('#meetingFile',el),dest=$('#speakers',el);
  let buf,loading=false,decodeFailed=false,last,request=0,rows=[],hints=new Map();
  let previous=new Map(A(old.speakers).map(x=>[x.label,x]));
  box.value=old.text||'';
  const history=participantNames(a);
  const rawNames=()=>uniq(rows.map(x=>personalName(x.label)));
  const available=()=>uniq([...rawNames(),...history,...A(roster?.names).map(personalName)])
   .filter(n=>n&&!isOwner(n,roster?.owner||{})&&!A(roster?.team).some(t=>same(n,t))&&
    !ps.some(p=>same(p.name,n)||same(contactName(p),n))&&!rows.some(x=>['team','self'].includes(x.role)&&same(x.name,n)));
  book.suggestions(available);
  function summary(){
   const pending=rows.filter(x=>x.role==='unknown').length;
   $('#speakerSummary',el).innerHTML=!rows.length?info(box.value.trim()?'没有识别到发言人，请检查每段开头的「姓名：」或「发言人 1 [00:00:01]：」。':''):
    '<div class="between"><strong>发言人 · '+rows.length+' 人</strong>'+info(pending?'待核对 '+pending+' 人':'已分配角色')+'</div>'+
    (rawNames().length?info('原文署名　'+rawNames().join('、')):info('原文只标了编号。可先选客户方，姓名稍后补。'))+
    (available().length?info('可选姓名（本次原文及本抬头历史）　'+available().join('、')):'')
  }
  function renderRow(node,x){
   const {owner}=roster,role=x.role,raw=personalName(x.label);
   const linked=role==='customer'&&ps.find(p=>p.pid===x.pid);
   const missing=role==='customer'&&x.pid&&!linked;
   const own=owner.name?'我方本人 · '+owner.name:'我方本人';
   const roles=[['unknown','待核对'],['customer','客户方'],['self',role==='self'?'我方本人':own],['team','我方同事']];
   const counts=new Map();
   for(const p of ps)counts.set(norm(p.name),(counts.get(norm(p.name))||0)+1);
   const opts=ps.map(p=>{
    const duplicate=counts.get(norm(p.name))>1;
    const suffix=duplicate?(p.mobile||p.phone||p.email||p.pid.slice(-5)):'';
    return Opt(p.pid,[contactName(p),suffix,/离职|停联|退订/.test(p.status)?p.status:''].filter(Boolean).join(' · '),p.pid===x.pid)
   }).join('');
   const extras=available();
   const options=Opt('',role==='customer'?(x.name&&!x.pid?x.name+' · 未建档':'仅标客户方，暂不关联'):x.name||'选择本抬头联系人',!x.pid)+
    (missing?Opt(x.pid,(x.name||'原联系人')+' · 已不在本抬头',true):'')+
    (opts?'<optgroup label="本抬头客户联系人">'+opts+'</optgroup>':'')+
    (extras.length?'<optgroup label="候选姓名 · 确认后新建">'+extras.map((v,i)=>Opt('new:'+i,v,false)).join('')+'</optgroup>':'');
   const nameField=role==='self'?'<span class="speaker-self">'+E(x.name||own)+'</span>':
    role==='team'?'<input data-colleague autocomplete="off" aria-label="我方同事姓名" placeholder="同事姓名（可稍后填）" value="'+E(x.name)+'">':
    '<select data-customer aria-label="关联客户联系人">'+options+'</select>';
   const hint=role==='unknown'&&hints.get(x.label);
   node.innerHTML='<div class="speaker-line"><strong>'+E(x.label)+'</strong>'+
    '<select data-label="'+E(x.label)+'" aria-label="'+E(x.label)+'的角色">'+roles.map(([k,v])=>Opt(k,v,k===role)).join('')+'</select>'+
    nameField+(['unknown','customer'].includes(role)?button('data-bind-person',linked?'编辑联系人':'＋ 新建联系人','link'):'')+'</div>'+
    (missing?info('原联系人已变更，请选择当前联系人或仅标客户方。'):'')+
    (hint?'<div class="speaker-hint">'+button('data-hint-line','L'+(hint.at+1)+'　「'+hint.phrase+'」')+button('data-take-self','确认为'+own)+'</div>':'')+
    '<div class="speaker-editor"></div>';
   const roleField=$('[data-label]',node);
   function setRole(value){
    if(!book.ready()){roleField.value=x.role;return}
    const internal=value==='self'||value==='team';
    Object.assign(x,{role:value,pid:internal?value:'',name:value==='self'?owner.name||raw||'我方本人':raw});
    dirty=true;draw()
   }
   roleField.onchange=()=>setRole(roleField.value);
   if(hint){
    $('[data-take-self]',node).onclick=()=>setRole('self');
    $('[data-hint-line]',node).onclick=()=>{
     const parts=box.value.split('\n'),offset=parts.slice(0,hint.at).join('\n').length+(hint.at?1:0);
     box.focus();box.setSelectionRange(offset,offset+(parts[hint.at]?.length||0))
    }
   }
   const colleague=$('[data-colleague]',node);
   if(colleague)colleague.oninput=()=>{x.name=colleague.value.trim();dirty=true;summary()};
   const select=$('[data-customer]',node);
   if(!select)return;
   const bind=p=>{
    Object.assign(x,{role:'customer',pid:p.pid,name:p.name||contactName(p)});
    dirty=true;draw()
   };
   const edit=initial=>book.edit($('.speaker-editor',node),linked||null,initial,bind);
   $('[data-bind-person]',node).onclick=()=>edit(x.name||raw);
   select.onchange=()=>{
    const id=select.value;select.value=x.pid;
    if(!book.ready())return;
    if(id.startsWith('new:'))return editCandidate(extras[+id.slice(4)]);
    if(!id)return setRole(role);
    const p=ps.find(t=>t.pid===id);if(p)bind(p)
   };
   function editCandidate(name){book.edit($('.speaker-editor',node),null,name,bind)}
  }
  function draw(){
   dest.replaceChildren();
   for(const x of rows){
    const node=document.createElement('div');node.className='speaker-row';dest.append(node);
    renderRow(node,x)
   }
   const team=uniq([...roster.team,...rawNames().filter(t=>!isOwner(t,roster.owner))]);
   for(const input of $$('[data-colleague]',dest))valuePicker.attach(input,team);
   summary()
  }
  function refresh(person){
   for(const x of rows)if(x.role==='customer'&&x.pid===person.pid)x.name=person.name||contactName(person);
   if(roster&&rows.length)draw()
  }
  function identify(reset=false){
   if(!book.ready()||!roster)return;
   if(reset)previous.clear();
   const selected=reset?new Map():new Map([...previous,...rows.map(x=>[x.label,x])]);
   const labels=new Set();hints=new Map();
   const aliases=[roster.owner.name,...A(roster.owner.aliases)].filter(Boolean);
   for(const [i,line] of box.value.split('\n').entries()){
    const m=speech(line);if(!m)continue;
    labels.add(m.label);
    // A self-introduction can prompt a review. A mention never assigns a number.
    if(!personalName(m.label)&&!hints.has(m.label)&&/我(?:从小)?(?:就)?[叫是]/.test(m.quote)){
     const phrase=m.quote.match(/我(?:从小)?(?:就)?[叫是][^，。,、？?！!\s]{1,20}/)?.[0];
     if(phrase&&aliases.some(n=>norm(phrase).endsWith(norm(n))))hints.set(m.label,{at:i,phrase})
    }
   }
   rows=[...labels].map(label=>initialSpeaker(label,selected.get(label),ps,roster));
   last=box.value;draw()
  }
  let fetching;
  function ensure(){
   if(roster)return Promise.resolve();
   return fetching ||=rosterFor(a).then(r=>{roster=r;if(box.value.trim())identify()})
  }
  function speakers(){
   if(decodeFailed)throw Error('文件解码失败，请切换编码或重新粘贴');
   if(loading||(!roster&&box.value.trim()))throw Error('正在读取文件和姓名，请稍候');
   if(!book.ready())throw Error('请先确认或取消正在编辑的联系人');
   if(!roster)return [];
   if(last!==box.value)identify();
   return rows.map(x=>({...x}))
  }
  function decode(){
   if(!buf||!book.ready())return;
   try{box.value=new TextDecoder($('#encoding',el).value,{fatal:true}).decode(buf)}
   catch{decodeFailed=true;toast('解码失败，请切换编码后重试');return}
   decodeFailed=false;identify(true);dirty=true
  }
  file.onchange=async()=>{
   const f=file.files[0];if(!f||!book.ready())return;
   const serial=++request;loading=true;
   try{
    const [bytes]=await Promise.all([f.arrayBuffer(),ensure()]);
    if(serial===request){buf=bytes;decode()}
   }catch(e){if(serial===request){decodeFailed=true;fail(e)}}finally{if(serial===request)loading=false}
  };
  $('#encoding',el).onchange=decode;
  $('#identify',el).onclick=async()=>{await ensure();identify()};
  box.oninput=e=>{
   request++;loading=false;decodeFailed=false;buf=null;
   if(!box.value.trim()||e.inputType==='insertFromPaste'&&box.value.trim()===e.data?.trim()){
    previous.clear();rows=[];if(roster&&book.ready())draw()
   }
   ensure()
  };
  box.onchange=async()=>{await ensure();if(last!==box.value)identify()};
  if(old.text)identify();
  const disclosure=box.closest('details');
  if(disclosure)disclosure.addEventListener('toggle',()=>{if(disclosure.open)ensure()});
  $('#exportRaw',el).onclick=()=>S.download('会议原文.txt',box.value,'text/plain;charset=utf-8');
  $('#exportNamed',el).onclick=()=>{
   try{
    const names=new Map(speakers().map(x=>[x.label,speakerName(x)]));
    const out=box.value.split('\n').map(l=>{const m=speech(l);return names.has(m?.label)?m.named(names.get(m.label)):l});
    S.download('署名逐字稿.txt',out.join('\n'),'text/plain;charset=utf-8')
   }catch(e){fail(e)}
  };
  return {speakers,refresh,text:()=>box.value,previousLinks:old.speakerLinks||{}}
 }
 Object.assign(S,{companyCandidates,contactId,contactName,contactOpts,contacts,directory,contactDirectory,meetingFields,speech,initialSpeaker,speakerName,rosterFor,attach});
})(Sales);
