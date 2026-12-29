// Run from the workspace root with Node and jsdom 26 available.
// The local Python bridge uses a disposable vault. No network or browser profile is needed.
const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const server=require('node:child_process').spawn('python3',['-B','crm/tests/meeting_fixture.py'],{stdio:['pipe','pipe','inherit']});
const callbacks=[];
require('readline').createInterface({input:server.stdout,crlfDelay:Infinity}).on('line',s=>callbacks.shift()(JSON.parse(s)));
const dom=new JSDOM(fs.readFileSync('crm/static/index.html','utf8').replaceAll(' defer src=',' defer data-path='),{runScripts:'dangerously',url:'http://127.0.0.1:17862/'});
const w=dom.window,d=w.document,$=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],click=s=>{assert.ok($(s),s);assert.equal($(s).disabled,false,s);$(s).click()},run=s=>w.eval(s);
const ev=(e,name)=>e.dispatchEvent(new w.Event(name,{bubbles:true}));
const input=(s,v)=>{const b=$(s);assert(b,s);b.value=v;ev(b,'input');ev(b,'change')};
const field=k=>'#content [data-x="'+k+'"]';
const delay=n=>new Promise(r=>setTimeout(r,n));
const wait=async fn=>{for(let i=0;i<500;i++){if(fn())return;await delay(10)}throw Error('timeout '+fn+' '+$('#toast').textContent+' '+$('#status').textContent)};
const go=k=>click('[data-act="go:'+k+'"]'),close=()=>click('#dismiss'),saved=async()=>{click('#ok');await wait(()=>$('#overlay').hidden)};
const changes=[],errors=[],confirms=[];
const serverCall=(path,body)=>new Promise(resolve=>{callbacks.push(resolve);server.stdin.write(JSON.stringify([path,body])+'\n')});
w.fetch=async(path,opts={})=>{const b=JSON.parse(opts.body||'null');const out=await serverCall(path,b);if(opts.body)changes.push({path,b});return {ok:!out.error,json:async()=>out}};
w.TextDecoder=TextDecoder;w.confirm=m=>{confirms.push(m);return true};w.HTMLElement.prototype.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
w.addEventListener('error',e=>{errors.push(e.error);console.log(e.error)});
for(let s of all('script[data-path]')){let t=d.createElement('script');t.textContent=fs.readFileSync('crm/static/'+s.dataset.path,'utf8');d.head.append(t)}
(async()=>{
 await wait(()=>run('companies.length===2'));
 const id=run('companies.find(a=>a.name.startsWith("甲")).id');
 const day=n=>run('day('+n+')'),get=()=>run('get("'+id+'")');
 const update=async fields=>{w.patchData=fields;await run('save(get("'+id+'"),window.patchData)')};
 const row=i=>$('#stage [data-sale="person:'+id+':'+i+'"]')?.closest('.sale-line');
 const text=i=>row(i).children[1].textContent;
 const act=(i,k)=>{const b=row(i).querySelector('[data-sale^="'+k+':"]');assert(b,k);b.click()};
 const contact=(i,name,status='待核实')=>({name,status,pid:'PER-'+i,source:'手动录入'});
 const log=(uid,people,text,date=day(-2))=>({uid,people,text,date,kind:'对客沟通',channel:'微信'});
 await update({
  contacts:[contact(1,'张经理'),contact(2,'李总','已建联'),contact(3,'同名'),contact(4,'同名'),contact(5,'吴姐'),
   {...contact(6,'旧名单'),origin:'seed'}, {...contact(7,'黄经理'),source:'行业沙龙',notes:'喜欢邮件沟通'}],
  logs:[
   {...log('A','PER-1','最新一条 <微信>',day(-1)+' 14:30'),next:'已完成的安排',due:day(1)},
   log('B','PER-1','更早的沟通',day(-1)+' 09:00'),
   {...log('C','PER-2','咨询产品报价',day(0)),next:'邮件说明',due:day(4)},
   {...log('D','PER-1','导入历史',day(0)),origin:'seed'},
   {...log('E','PER-1','内部汇报',day(0)),kind:'内部工作'},
   {...log('F','PER-1','群发',day(0)),kind:'批量触达'},
   log('G','PER-1','未来的记录',day(5)),
   {...log('H','','仅姓名关联'),participants:'吴姐'},
   {...log('I','','同名无法判定',day(0)),participants:'同名'},
   {...log('J','','企业层面的消息',day(-1)),sourcePerson:'PER-7'}],
  tasks:[{activity:'A',title:'已完成的安排',done:true,date:day(-4)},
   {activity:'B',title:'演示排班',date:day(1),time:'11:00'},
   {activity:'B',title:'先确认名单',date:day(1),time:'10:00'},
   {activity:'I',title:'别人的任务',date:day(-1)},
   {title:'企业待办',date:day(-3)}],
  feedbacks:[{uid:'WAIT-1',activity:'A',label:'审批结果',state:'等待中',remind:day(2)}]
 });
 go('network');
 assert.equal(all('#stage .sale-line').length,6);
 assert(!$('#stage').textContent.includes('待核实'));
 assert.match(text(0),/最近沟通.*微信.*最新一条 <微信>.*下一步.*10:00.*先确认名单/);
 assert.doesNotMatch(text(0),/更早|导入历史|内部汇报|群发|未来|报价|已完成|别人的|企业待办|审批结果/);
 assert.match(text(1),/最近沟通.*咨询产品报价.*下一步.*邮件说明/);
 assert.match(text(2),/企业跟进.*企业层面的消息/);
 assert.doesNotMatch(text(2),/同名无法判定|最近沟通|别人的任务/);
 assert.match(text(4),/最近沟通.*仅姓名关联/);
 assert.match(text(6),/企业跟进.*来源.*行业沙龙.*喜欢邮件沟通/);
 act(2,'log');assert.equal($(field('text')).value,'企业层面的消息');assert.equal(all('#attendance :checked').length,0);close();
 act(0,'log');assert.equal($(field('text')).value,'最新一条 <微信>');close();
 console.log('PASS 同企业多人、历史姓名及同名、仅企业记录、内部与导入排除、按发生时间排序、点开对应沟通');
 for(const title of ['先确认名单','演示排班']){
  act(0,'taskEdit');assert.equal($(field('title')).value,title);
  input(field('status'),'已完成');await saved();
 }
 assert.match(text(0),/等反馈.*审批结果/);act(0,'waitItem');
 input(field('state'),'已完成');input(field('reply'),'已通过');await saved();
 assert.doesNotMatch(text(0),/下一步|等反馈|已完成的安排/);
 console.log('PASS 跨沟通选取最近待办、完成后显示下一个事项、反馈处理后不再显示');
 input('#bar [data-x=contactStatus]','待核实');assert.equal(all('#stage .sale-line').length,5);assert(!row(1));
 input('#bar [data-x=origin]','初始导入');assert.equal(all('#stage .sale-line').length,1);assert(row(5));
 click('[data-sale=resetView]');assert.equal(all('#stage .sale-line').length,6);
 const fields={referrer:'陈老师 | 校友会',focus:'成本 < 预算\n报表 & 分析',interests:'骑行 <b>周末</b>',notes:'仍要留着的备注'};
 act(0,'contactEdit');for(const [k,v] of Object.entries(fields))input(field(k),v);await saved();
 const stored=(await serverCall('verify')).a.contacts[0];
 for(const [k,v] of Object.entries(fields))assert.equal(stored[k],v);
 assert.match(text(0),/渠道.*校友会.*关注.*预算[\s\S]*个人.*骑行/);
 assert(!row(0).querySelector('.contact-facts b b'));assert(text(0).includes('<b>周末</b>'));
 act(0,'person');assert.match($('#content').textContent,/仍要留着的备注/);close();
 for(const keyword of ['骑行','陈老师','预算','微信>']){
  input('#query',keyword);await wait(()=>run('q')===keyword);assert(row(0));assert(!row(1))
 }
 click('[data-sale=resetView]');
 act(0,'contactLog');assert($('[data-part="0"]').checked);
 input(field('text'),'确定试用');click('#withTasks');input(field('task'),'交付试用账号');input(field('deadline'),day(3));await saved();
 assert.match(text(0),/确定试用.*下一步.*交付试用账号/);
 assert.equal(get().contacts[0].interests,fields.interests);
 console.log('PASS 状态与导入筛选、渠道和关注点编辑、特殊字符与多行 Markdown 重读、搜索、记跟进自动关联');
 act(0,'contactEdit');input(field('focus'),'');await saved();assert(!get().contacts[0].focus);
 click('#footer [data-act="undo"]');await wait(()=>get().contacts[0].focus===fields.focus);
 const contacts=get().contacts.map(({focus,referrer,interests,...old})=>old);
 await update({contacts});
 assert.equal(get().contacts[0].focus,fields.focus);
 assert.equal(errors.length,0);
 console.log('PASS 主动清空、撤销、旧版表单省略字段时保留已存资料');
})().catch(e=>{console.error(e,$('#toast')?.textContent);process.exitCode=1}).finally(()=>{w.close();server.once("exit",()=>process.exit(process.exitCode||0));server.stdin.end()});
