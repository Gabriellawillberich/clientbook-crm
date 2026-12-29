// Run from the workspace root with Node and jsdom 26 available.
// The local Python bridge uses a disposable vault. No network or browser profile is needed.
const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const server=require('node:child_process').spawn('python3',['-B','crm/tests/meeting_fixture.py'],{stdio:['pipe','pipe','inherit']});
const callbacks=[];
require('readline').createInterface({input:server.stdout,crlfDelay:Infinity}).on('line',s=>callbacks.shift()(JSON.parse(s)));
const dom=new JSDOM(fs.readFileSync('crm/static/index.html','utf8').replaceAll(' defer src=',' defer data-path='),{runScripts:'dangerously',url:'http://127.0.0.1:17862/'});
const w=dom.window,d=w.document,$=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],click=s=>{assert.ok($(s),s);assert(!$(s).disabled,s);$(s).click()},run=s=>w.eval(s);
const ev=(e,name)=>e.dispatchEvent(new w.Event(name,{bubbles:true}));
const input=(s,v)=>{const b=$(s);assert(b,s);b.value=v;ev(b,'input');ev(b,'change')};
const delay=n=>new Promise(r=>setTimeout(r,n));
const wait=async fn=>{for(let i=0;i<500;i++){if(fn())return;await delay(10)}throw Error('timeout '+fn+' '+$('#toast').textContent+' '+$('#status').textContent)};
const go=k=>click('[data-act="go:'+k+'"]'),close=()=>click('#dismiss'),saved=async()=>{click('#ok');await wait(()=>$('#overlay').hidden)};
const changes=[],errors=[];
const serverCall=(path,body)=>new Promise(resolve=>{callbacks.push(resolve);server.stdin.write(JSON.stringify([path,body])+'\n')});
w.fetch=async(path,opts={})=>{const b=JSON.parse(opts.body||'null');const out=await serverCall(path,b);if(opts.body)changes.push({path,b});return {ok:!out.error,json:async()=>out}};
w.TextDecoder=TextDecoder;w.confirm=()=>true;w.HTMLElement.prototype.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
w.addEventListener('error',e=>{errors.push(e.error);console.log(e.error)});
for(let s of all('script[data-path]')){let t=d.createElement('script');t.textContent=fs.readFileSync('crm/static/'+s.dataset.path,'utf8');d.head.append(t)}
const key=(target,key,options={})=>target.dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key,...options}));
const suggestions=()=>all('#supplierMenu [role=option]:not(.supplier-add)').map(el=>el.textContent);
const type=(el,text)=>{el.value=text;ev(el,'input')};
function pick(text){
 const option=all('#supplierMenu [role=option]').find(el=>el.textContent===text);
 assert(option,text);assert.equal(option.dispatchEvent(new w.MouseEvent('mousedown',{bubbles:true,cancelable:true})),false);option.click()
}
(async()=>{
 await wait(()=>run('companies.length===2'));
 const id=run('companies.find(a=>a.name.startsWith("甲")).id'),other=run('companies.find(a=>!a.name.startsWith("甲")).id');
 const value=(k,account=id)=>run('get("'+account+'")["'+k+'"]')||'';
 const cell=(k,account=id)=>$('tr[data-id="'+account+'"] td[data-k="'+k+'"]');
 const start=(k,account=id)=>{
  const td=cell(k,account);assert(td,k);
  td.dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true}));
  const el=td.querySelector('input');
  assert.equal(el,d.activeElement);assert.equal(el.getAttribute('list'),null);
  assert.equal(el.getAttribute('aria-expanded'),'true');assert($('.supplier-add'));return el
 };
 const finish=async()=>{await wait(()=>!run('edit'));assert(!$('#supplierMenu'))};
 const form=s=>{const el=$(s);assert(el,s);el.focus();return el};
 run("schema.mode='hr'");
 go('all');click('[data-act="view:业务系统"]');
 let el=start('hr');assert(suggestions().includes('Workday'));assert($('#supplierMenu .supplier-values + .supplier-add'));pick('＋ 自定义添加');
 const vendor='青禾 & <HR> "云"';
 type(el,'  '+vendor+'  ');key(el,'Enter',{isComposing:true});
 assert.equal(changes.length,0);assert.equal(d.activeElement,el);
 key(el,'Enter');await finish();assert.equal(value('hr'),vendor);
 assert.equal((await serverCall('verify')).a.hr,vendor);
 assert.deepEqual(changes[0].b.items[0].changes,{hr:vendor});
 // Rebuild from the vault, independent of browser storage and current page.
 w.localStorage.clear();await run('ver=0;epoch="";reload()');
 el=start('hr',other);assert(suggestions().includes(vendor));assert(!$('#supplierMenu hr'));
 type(el,'青禾');assert.deepEqual(suggestions(),[vendor]);pick(vendor);await finish();assert.equal(value('hr',other),vendor);
 el=start('hr');assert.equal(suggestions().filter(x=>x===vendor).length,1);
 pick('＋ 自定义添加');el.blur();await finish();assert.equal(value('hr'),vendor);assert.equal(changes.length,2);
 console.log('PASS 双击、自定义入口、中文输入法、笔记回读、跨企业复用、去重、保留原值');
 el=start('im');assert(!suggestions().includes(vendor));assert(suggestions().includes('飞书'));
 type(el,'未确认');key(el,'Escape');await finish();assert.equal(value('im'),'');
 el=start('im');assert(!suggestions().includes('未确认'));type(el,'云信');click('.supplier-add');await finish();assert.equal(value('im'),'云信');
 el=start('ats');assert(!suggestions().includes('云信'));type(el,'青禾招聘');key(el,'Tab');
 await wait(()=>d.activeElement?.dataset.supplier==='pay');assert.equal(value('ats'),'青禾招聘');
 key(d.activeElement,'Escape');await finish();
 el=start('hr');type(el,'work');key(el,'ArrowDown');key(el,'Enter');await finish();assert.equal(value('hr'),'Workday');
 for(const k of ['oa','pay','other','rival']){
  el=start(k);type(el,'软件'+k);el.blur();await finish();assert.equal(value(k),'软件'+k)
 }
 el=start('pay');type(el,'');key(el,'Enter');await finish();assert.equal(value('pay'),'');
 await run('api("/api/undo",{}).then(()=>reload())');assert.equal(value('pay'),'软件pay');
 console.log('PASS 逐列隔离、键盘选取、回车、失焦、Tab、撤销与清空');
 const card=()=>{click('tr[data-id="'+id+'"] .account-link');click('[data-tab="业务系统"]')};
 card();el=form('#sys [data-f=hr]');assert(suggestions().includes(vendor));pick(vendor);assert.equal(el.value,vendor);
 assert(run('dirty'));assert.equal(value('hr'),'Workday');await saved();assert.equal(value('hr'),vendor);
 card();el=form('#sys [data-f=ats]');type(el,'草稿');key(el,'Escape');assert(!$('#overlay').hidden);assert(!$('#supplierMenu'));close();
 el=start('ats');assert(!suggestions().includes('草稿'));key(el,'Escape');await finish();
 card();el=form('#sys [data-f=hr]');key(el,'ArrowDown');key(el,'Tab');el.blur();
 assert(run('dirty'),'Tab should mark the form dirty');await saved();assert.equal(value('hr'),'自研');
 card();click('[data-add=systems]');el=form('[data-list=systems] [data-f=vendor]');type(el,'青禾软件');click('.supplier-add');await saved();
 card();el=form('[data-list=systems] [data-f=vendor]');assert(suggestions().includes('青禾软件'));el.blur();close();
 console.log('PASS 档案下拉选取、明细厂商、保存与取消草稿');
 click('[data-select="'+id+'"]');click('[data-select="'+other+'"]');click('[data-act=bulk]');
 input('#bk','ats');el=form('#bulkValue input');assert(suggestions().includes('青禾招聘'));
 type(el,'合聘');click('.supplier-add');await saved();await wait(()=>value('ats')==='合聘');assert.equal(value('ats',other),'合聘');
 click('#new');click('#manual');input('#rowForm [data-f=name]','星沐测试');
 el=form('#rowForm [data-f=stage]');pick('未联系');el.click();pick('已联系');
 el=form('#rowForm [data-f=ats]');pick('合聘');el=form('#rowForm [data-f=im]');type(el,'新通讯');key(el,'Enter');
 click('#ok');await wait(()=>run('companies.length===3'));assert.equal(run('companies.find(a=>a.name==="星沐测试").ats'),'合聘');
 assert.equal(run('companies.find(a=>a.name==="星沐测试").stage'),'已联系');
 close();el=start('im');assert(suggestions().includes('新通讯'));key(el,'Escape');await finish();
 click('[data-act=filter]');el=form('#content [data-f=im]');assert(!$('.supplier-add'));type(el,'新通讯|飞书');assert.equal(el.value,'新通讯|飞书');el.blur();close();
 console.log('PASS 批量编辑、新增企业、筛选条件不创建选项');

 click('[data-act="view:跟进视图"]');
 const editChoice=k=>{
  cell(k).dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true}));
  return cell(k).querySelector('input')
 };
 const fullList=(el,k)=>{
  assert.deepEqual(suggestions(),Array.from(run('choices.'+k)),k+' 已有值时仍可选择所有选项');
  assert(!el.hasAttribute('list'));assert(!$('.supplier-add'));
  if(suggestions().includes(el.value))assert.equal($('#supplierMenu [aria-selected=true]').textContent,el.value)
 };
 el=editChoice('stage');type(el,'已联系');key(el,'Enter');await finish();
 const before=changes.length;
 el=editChoice('stage');assert.equal(el.value,'已联系');fullList(el,'stage');
 pick('需求确认');await finish();assert.equal(changes.length,before+1);
 assert.deepEqual(changes.at(-1).b.items[0].changes,{stage:'需求确认'});
 assert.equal((await serverCall('verify')).a.stage,'需求确认');
 el=editChoice('stage');fullList(el,'stage');type(el,'商务');assert.deepEqual(suggestions(),['商务谈判']);
 el.click();fullList(el,'stage');assert.equal(el.value,'商务');
 key(el,'Escape');await finish();assert.equal(value('stage'),'需求确认');assert.equal(changes.length,before+1);
 el=editChoice('priority');pick('B');await finish();el=editChoice('priority');fullList(el,'priority');
 key(el,'ArrowDown');key(el,'Enter');await finish();assert.equal(value('priority'),'A');
 el=editChoice('state');type(el,'历史自定义状态');el.blur();await finish();
 el=editChoice('state');fullList(el,'state');el.blur();await finish();assert.equal(value('state'),'历史自定义状态');
 console.log('PASS 跟进阶段直接改选与重读、输入筛选后重开、Esc 取消、优先级键盘改选、保留历史自定义值');

 card();click('[data-tab="资料"]');el=form('#basic [data-f=stage]');pick('需求确认');assert(!run('dirty'));
 click('[data-tab="业务系统"]');el=form('#sys [data-f=rivalStatus]');pick('试用');el.click();fullList(el,'rivalStatus');pick('在用');
 click('[data-tab="资料"]');el=form('#basic [data-f=stage]');fullList(el,'stage');pick('已回复');
 el.click();fullList(el,'stage');pick('已约见');assert.equal(value('stage'),'需求确认');assert(run('dirty'));
 el=form('#basic [data-f=state]');fullList(el,'state');pick('跟进中');
 click('[data-tab="联系人"]');el=form('[data-list=contacts] [data-f=status]');pick('待核实');el.click();pick('已核实');
 await saved();
 const stored=(await serverCall('verify')).a;
 assert.equal(stored.rivalStatus,'在用');assert.equal(stored.stage,'已约见');assert.equal(stored.state,'跟进中');assert.equal(stored.contacts[0].status,'已核实');
 click('[data-select="'+id+'"]');click('[data-act=bulk]');input('#bk','stage');
 el=form('#bulkValue input');pick('未联系');el.click();fullList(el,'stage');pick('商务谈判');await saved();
 // Bulk edit closes its dialog before the refreshed records are available.
 await wait(()=>value('stage')==='商务谈判');
 assert.equal((await serverCall('verify')).a.stage,'商务谈判');
 click('[data-act=filter]');el=form('#content [data-f=stage]');type(el,'已联系|已回复');el.blur();
 el.focus();fullList(el,'stage');key(el,'Escape');assert.equal(el.value,'已联系|已回复');assert(!$('#overlay').hidden);close();
 console.log('PASS 企业档案同一输入框连续改选、联系人、竞品状态、批量改选、组合筛选');
 go('network');click('[data-sale="contactEdit:'+id+':0"]');
 el=form('#content [data-x=status]');assert.equal(el.value,'已核实');pick('已建联');el.click();pick('已回复');
 await saved();assert.equal((await serverCall('verify')).a.contacts[0].status,'已回复');
 go('meetings');input('#bar [data-x="has"]','已关联');
 click('[data-sale="meeting:'+id+':0"]');await wait(()=>$('#transcript')?.value);
 input('#transcript','陈经理：你好。\n刘经理：收到。');await wait(()=>$('[data-label="陈经理"]'));
 click('[data-new-person]');el=form('[data-person=name]');pick('陈经理');el.click();pick('刘经理');
 assert.equal(el.value,'刘经理');click('[data-discard-person]');
 input('[data-label="陈经理"]','team');el=form('[data-colleague]');assert.equal(el.value,'陈经理');
 pick('刘经理');assert.equal(el.value,'刘经理');close();
 assert.equal((await serverCall('verify')).a.contacts.length,1);
 assert.equal(errors.length,0);
 console.log('PASS 联系人中心改选状态、会议姓名候选隔离、取消后未新增联系人');
})().catch(e=>{console.error(e,$('#toast')?.textContent);process.exitCode=1}).finally(()=>{w.close();server.once("exit",()=>process.exit(process.exitCode||0));server.stdin.end()});
