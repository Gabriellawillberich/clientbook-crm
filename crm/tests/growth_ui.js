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
 const S=run('Sales'),period=S.reviewPeriod,dt=run('today()'),week=period('周度',dt),month=period('月度',dt);
 const id=run('companies.find(a=>a.name.startsWith("甲")).id'),get=()=>run('get("'+id+'")');
 const set=async changes=>{w.patchData=changes;await run('save(get("'+id+'"),window.patchData)')};
 const action=k=>click('[data-sale="'+k+'"]'),bar=k=>'#bar [data-x="'+k+'"]';
 const cycle=(span,date,now,expected)=>{
  const p=period(span,date,now);
  assert.deepEqual([p.from,p.to,p.prior,p.last],expected)
 };
 cycle('周度','2025-01-01','2025-01-01',['2024-12-30','2025-01-01','2024-12-23','2024-12-25']);
 cycle('周度','2025-01-05','2025-01-13',['2024-12-30','2025-01-05','2024-12-23','2024-12-29']);
 cycle('月度','2024-03-30','2024-03-30',['2024-03-01','2024-03-30','2024-02-01','2024-02-29']);
 cycle('季度','2024-02-25','2024-06-30',['2024-01-01','2024-03-31','2023-10-01','2023-12-31']);
 cycle('年度','2024-12-31','2025-12-31',['2024-01-01','2024-12-31','2023-01-01','2023-12-31']);
 assert(!period('月度','2024-02-30'));
 console.log('PASS 周一至周日、跨年、完整自然季度、闰月和上期截断');
 const old=period('月度','2024-03-10','2024-05-12');
 const log=(date,extra={})=>({date,text:'对客测试',kind:'对客沟通',...extra});
 const abc=(id,logs,extra={})=>({id,name:'测试'+id,logs,...extra});
 const sample=[abc('a',[log('2024-02-20',{origin:'seed'}),log('2024-03-01 11:30',{outcome:'约见、确认需求',response:'有回应'}),
  log('2024-03-01 15:20',{response:'无回应',outcome:'确认需求'}),log('2024-03-08',{outcome:'无进展'}),
  log('2024-03-31',{kind:'待归类'}),log('2024-03-06',{kind:'批量触达'}),log('2024-03-07',{kind:'内部工作'}),
  log('2024-03-05',{kind:'资料维护'}),log('2024-02-30'),log('2024-04-01',{response:'有回应'})],{industry:'制造'}),
  abc('b',[log('2023-01-01'),log('2024-02-01'),log('2024-03-29',{outcome:'暂缓'})]),
  abc('c',[log('2024-03-04'),log('2024-03-12',{response:'无回应'})]),abc('d',[log('2024-03-30')])];
 const m=S.reviewData(sample,old),b=m.data;
 assert.deepEqual([b.reach,b.touches,b.moved,b.known,b.yes,b.initial.length,b.again.length],[4,7,1,2,1,3,2]);
 assert.equal(b.metrics['同一企业平均间隔'][0],'7.5 天');
 assert.equal(b.metrics['标记进展'][1][0].r.date,'2024-03-01 15:20');
 assert.deepEqual([b.mature.length,b.back.length,b.missing.length,b.metrics['30 天内再次沟通'][0]],[2,1,1,'1 / 1']);
 assert.equal(b.missing[0].a.id,'c');
 assert.deepEqual([m.prev.touches,m.untyped.length,m.undated.length,m.other['批量触达'],m.other['内部工作'],m.other['资料维护']],[1,1,1,1,1,1]);
 assert.equal(m.rhythm.reduce((n,x)=>n+x.touches,0),7);
 assert.equal(S.reviewData(sample,period('周度','2024-03-10','2024-03-10')).rhythm.length,7);
 console.log('PASS 老企业本人新沟通、同日去重、回应与未知、首访 7 天和 30 天观察、归类和日期缺失隔离');
 const event=(day,was,stage,closedAs)=>({day,was,stage,closedAs});
 const deal=(uid,events,kind='新签')=>({uid,kind,name:'商机'+uid,stage:'已签约',events:JSON.stringify(events)});
 const deals=[deal('one',[event('2024-03-01','','初步接触'),event('2024-03-09','初步接触','需求确认'),event('2024-04-01','需求确认','已签约')]),
  deal('two',[event('2024-03-18','商务谈判','已关闭','采购取消')]),deal('three',[event('2024-03-15','商务谈判','已关闭','输单')]),
  deal('four',[event('2024-03-11','需求确认','已签约')],'续约'),deal('five',[event('2024-03-03','商务谈判','已签约'),event('2024-03-04','已签约','商务谈判')]),
  {...deal('six',[event('2024-03-10','商务谈判','已签约')]),origin:'seed'},deal('seven',[])];
 const meet=(date,project,props={})=>log(date,{channel:'会议',category:'需求调研',ownVerified:'已核对本人原话',meeting:'有原文',question:'做法',reply:'反馈',project,...props});
 const history=[abc('a',[meet('2024-02-04','one'),meet('2024-03-01','one'),meet('2024-03-08','three'),
  meet('2024-03-20','one',{meeting:''}),meet('2024-03-21','one',{ownVerified:'待核对'}),log('2024-03-30',{category:'需求调研'})],{deals}),
  abc('b',[meet('2024-02-08','three')],{deals})];
 const movement=S.reviewData(history.slice(0,1),old);
 assert.deepEqual([movement.data.bd.created,movement.data.bd.advanced,movement.data.bd.won,movement.data.bd.lost,movement.data.bd.other,movement.data.results.won],[1,1,0,1,1,1]);
 assert.equal(movement.data.pairs.length,2);
 assert.equal(S.reviewData(history,old).paired.length,1);
 const filtered=S.reviewData(history.slice(0,1),old,{category:'需求调研'});
 assert.equal(filtered.data.touches,4);assert.equal(filtered.data.changes.length,2);
 assert.equal(S.reviewData(history.slice(0,1),old,{type:'续约'}).data.results.won,1);
 assert.equal(S.reviewData(history.slice(0,1),old,{type:'未关联'}).data.touches,1);
 console.log('PASS 按历史阶段核算、撤回签约、采购取消、续约和输单分开，跨期提问限同企业同商机');
 const byDeal=abc('z',[meet('2024-03-02','one'),log('2024-03-05',{project:'two'}),meet('2024-03-09','three'),log('2024-03-10',{project:'three'})],{deals});
 const contract=(signed,deal,lines)=>({signed,deal,lines:JSON.stringify(lines)});
 const lines=[{kind:'新签',currency:'CNY',amount:'200.23'},{kind:'新签',currency:'CNY',amount:'100.20'},
  {kind:'新签',currency:'USD',amount:'70'},{kind:'续约',currency:'CNY',amount:0},{kind:'新签',currency:'CNY',amount:''}];
 byDeal.agreements=[contract('2024-03-11','one',lines),contract('2024-02-01','two',lines),contract('2024-03-13','four',[]),
  contract('2024-04-01','one',lines),contract('','one',lines),{...contract('2024-03-14','one',lines),origin:'seed'}];
 const resultSet=S.reviewData([byDeal],old);
 assert.equal(resultSet.data.metrics['会后继续沟通'][0],'1 / 2');
 assert.equal(resultSet.data.metrics['会后继续沟通'][1][0].r.project,'three');
 assert.equal(resultSet.data.signed.rows.length,2);assert.equal(resultSet.data.signed.missing,2);
 assert.equal(resultSet.prev.signed.rows.length,1);
 assert.deepEqual(Array.from(resultSet.data.signed.amounts),['新签 / CNY 300.43','新签 / USD 70','续约 / CNY 0']);
 assert.equal(S.reviewData([byDeal],old,{category:'全部会议'}).data.signed.rows.length,0);
 assert.equal(S.reviewData([byDeal],old,{type:'新签'}).data.signed.rows.length,1);
 console.log('PASS 会后异日沟通限同商机，实际签约按日期、业务类型和币种分开，保留零额，排除导入与无日期合同');
 const linked=abc('p',[log(dt,{uid:'L',project:'one',outcome:'报价'})],{deals:[{...deals[0],stage:'商务谈判'}],
  tasks:[{activity:'L',done:true},{activity:'L',origin:'seed'},{activity:'other',project:'two'}],
  feedbacks:[{activity:'L',project:'one',state:'已完成'}]});
 const active=a=>S.reviewData([a],week);
 assert.equal(active(linked).open.length,0);assert.equal(active(linked).unplanned.length,1);
 assert.equal(active({...linked,tasks:[{activity:'other',project:'one'}]}).unplanned.length,0);
 assert.equal(active({...linked,state:'停联'}).unplanned.length,0);
 const waiting={...linked,feedbacks:[{activity:'L',project:'one',state:'部分反馈'}]};
 assert.equal(active(waiting).unplanned.length,0);assert.equal(active(waiting).open.length,1);
 assert.equal(S.reviewData([waiting],{...week,live:false}).open.length,0);
 console.log('PASS 仅当前周期列来源待办，区分项目、反馈、已完成、导入和停联');
 const first=get().logs.map((x,i)=>i===1?{...x,outcome:'约见',strength:'未核对不要导出'}:x);
 const todo=log(dt,{kind:'待归类',text:'核对范围甲'}),internal={...todo,text:'核对范围乙'};
 await set({logs:[...first,todo,internal,{...todo,date:week.prior,text:'上周旧条目'},{...todo,origin:'seed',text:'导入历史'}]});
 go('growth');
 assert.match($('.gr-heading').textContent,/月度复盘/);
 action('growthSpan::周度');
 assert.equal(S.filters.span,'周度');assert.match($('.gr-heading').textContent,new RegExp(week.from));
 assert.equal(all('.gr-check').length,1);assert.match($('.gr-check').textContent,/2 条/);
 assert.match($('.gr-overview').textContent,/约见 1 家/);
 click('#stage [data-sale="taskNew:'+id+':OP-1"]');assert.equal($(field('project')).value,'OP-1');close();
 action('growthMetric::会议');action('next');assert(S.offset);
 action('growthSpan::季度');assert.equal(S.offset,0);action('growthSpan::年度');assert.equal(S.filters.span,'年度');
 input(bar('anchor'),'2100-01-01');assert.match($('#stage').textContent,/尚未开始/);assert(!$('[data-sale=reviewMD]'));
 action('growthSpan::周度');action('growthMove::'+week.prior);
 assert.equal(S.filters.anchor,week.prior);assert(!$('.gr-item [data-sale^="taskEdit:"]'));
 const stored=changes.length;
 action('growthJournal');input(field('tryNext'),'先确认时间和范围');await saved();
 action('growthMove::'+week.from);assert.match($('.gr-overview').textContent,/先确认时间和范围/);
 action('growthJournal');input(field('keep'),'每次都约定具体时间');await saved();
 assert.equal(changes.length,stored);action('reviewMD');
 assert.match($(field('reviewText')).value,/每次都约定具体时间/);
 assert.doesNotMatch($(field('reviewText')).value,/预算如何|未核对不要导出|上周旧条目|核对范围甲|导入历史/);
 let download;S.download=(name,text)=>{download={name,text}};
 input(field('reviewText'),'调整后复盘');click('#ok');assert.equal(download.text,'调整后复盘');close();
 assert.equal(changes.length,stored);
 action('growthJournal');input(field('keep'),'本窗口输入');
 w.localStorage.setItem('ga.growth.v1.周度.'+week.from,JSON.stringify({keep:'另一窗口'}));
 click('#ok');await wait(()=>$('#toast').textContent.includes('其他窗口'));
 assert.equal($(field('keep')).value,'本窗口输入');close();
 action('growthSpan::月度');assert.doesNotMatch($('.gr-overview').textContent,/另一窗口/);
 action('growthSpan::周度');assert.match($('.gr-overview').textContent,/另一窗口/);
 input(bar('type'),'新签');assert(!$('.gr-check'));assert(!$('[data-sale=growthJournal]'));action('reviewMD');
 assert.doesNotMatch($(field('reviewText')).value,/另一窗口|未核对不要导出/);close();
 input(bar('type'),'全部');input(bar('category'),'全部会议');assert(!$('.gr-check'));
 input(bar('category'),'全部');click('[data-sale^="growthMetric::channel-"]');assert.match($('#growthRows').textContent,/沟通方式/);
 console.log('PASS 切期、明细翻页、日期限制、待办关联、按期心得与上期提醒、并发保护、编辑导出和筛选隐私');
 input('#query','核对范围');await wait(()=>run('q')==='核对范围');
 assert.match($('#stage').textContent,/没有符合筛选/);
 action('growthClassify');assert.equal(all('[data-classify]').length,2);
 assert.doesNotMatch($('#content').textContent,/上周旧条目|导入历史/);
 input(field('classify'),'对客沟通');click('#scopeCheck');input(field('query'),'范围甲');assert.equal(all('[data-classify]:checked').length,1);
 await saved();const result=async()=> (await serverCall('verify')).a.logs;
 const rows=await result();assert.equal(rows.find(x=>x.text===todo.text).kind,'对客沟通');
 assert.equal(rows.find(x=>x.text===internal.text).kind,'待归类');
 assert.match($('#heading span').textContent,/1 次/);assert.equal(S.filters.span,'周度');
 await run('api("/api/undo",{}).then(()=>reload())');
 assert.equal((await result()).find(x=>x.text===todo.text).kind,'待归类');
 action('growthClassify');input(field('classify'),'内部工作');click('[data-classify]');
 const external=await serverCall('/api/mass',{items:[{id,rev:get().rev,changes:{city:'变更'}}]});
 assert(!external.error);click('#ok');await wait(()=>!$('#ok').disabled);
 assert(!$('#overlay').hidden);assert.equal(all('[data-classify]:checked').length,1);close();
 assert.equal((await result()).find(x=>x.text===todo.text).kind,'待归类');
 go('reports');action('historyReview');assert.match($('#content').textContent,/上周旧条目/);close();
 assert.equal(errors.length,0);
 console.log('PASS 限定本期批量归类、搜索取消隐藏勾选、回读撤销、冲突保护及原全期入口');
})().catch(e=>{console.error(e,$('#toast')?.textContent);process.exitCode=1}).finally(()=>{w.close();server.once("exit",()=>process.exit(process.exitCode||0));server.stdin.end()});
