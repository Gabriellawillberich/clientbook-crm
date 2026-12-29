'use strict';
// Text and OCR use the same parsers. They produce draft values only.
window.Recognize=(()=>{
 const clean=s=>s.replace(/\r\n?/g,'\n').replace(/[\u200b\ufeff]/g,'').replace(/[０-９：]/g,c=>c.normalize('NFKC')).trim();
 const lines=s=>s.split('\n').map(x=>x.trim()).filter(Boolean);
 const pad=n=>String(n).padStart(2,'0');
 const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
 const fullDate=/(?:19|20)\d\d[-/.年]\d{1,2}[-/.月]\d{1,2}日?/;
 function when(s,base=today()){
  const origin=new Date(base+'T12:00:00');
  const d=s.match(fullDate)||s.match(/\d{1,2}月\d{1,2}日?/);
  const relative=s.match(/今天|明天|后天|昨天|前天|(\d{1,3})天后|(下周|本周|周|星期)([一二三四五六日天])/);
  let date='',time='';
  if(d){
   const parts=d[0].match(/\d+/g).map(Number);
   if(parts.length===2)parts.unshift(origin.getFullYear());
   const [y,m,day]=parts;
   date=[y,pad(m),pad(day)].join('-');
   if(iso(new Date(y,m-1,day))!==date)throw Error('请核对日期「'+d[0]+'」')
  }else if(relative){
   const [word,after,week,wd]=relative;
   let offset=({今天:0,明天:1,后天:2,昨天:-1,前天:-2})[word]??Number(after);
   if(week){
    offset='一二三四五六日'.indexOf(wd==='天'?'日':wd)-(origin.getDay()+6)%7;
    if(week==='下周'||(week!=='本周'&&offset<0))offset+=7
   }
   origin.setDate(origin.getDate()+offset);date=iso(origin)
  }
  const t=s.match(/(?:(凌晨|上午|中午|下午|晚上)\s*)?(\d{1,2})(?::(\d\d)(?::\d\d)?|\s*点(?:(半)|(\d{1,2})分?)?)/);
  if(t){
   let hour=+t[2],minute=+(t[3]||t[5]||(t[4]?30:0));
   if(/下午|晚上|中午/.test(t[1])&&hour<12)hour+=12;
   if(t[1]==='凌晨'&&hour===12)hour=0;
   if(hour>23||minute>59)throw Error('请核对时间「'+t[0].trim()+'」');
   time=pad(hour)+':'+pad(minute)
  }
  return {date,time,rest:s.replace(d?.[0]||relative?.[0]||'',' ').replace(t?.[0]||'',' ').trim()}
 }

 const mobile=/(?<!\d)(?:(?:\+|00)?86[ -]?)?(1[3-9]\d[ -]?\d{4}[ -]?\d{4})(?!\d)/;
 const phone=/(?<!\d)(?:[（(]?0\d{2,3}[)）]?[- ]?)\d{7,8}(?:[-转]\d{1,6})?(?!\d)/;
 const email=/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/i;
 const role=/^(?:决策人|决策者|最终决策人|KP|关键人|对接人|联系人|影响者|使用者|使用人|推荐人|采购人|执行人|技术把关人|反对者|(?:权[利力])?支持者|教练|内线)(?:\s*[/／]\s*KP)?$/i;
 const title=/^(?:HR\w*|[A-Z]{2,8}|.{0,9}(?:总监|主管|负责人|工程师|专员|总裁|总经理|副总|总经理助理|董事长|经理|主任|助理|顾问|总裁办|人事|人力资源))$/i;
 const aliases={
  name:'姓名 联系人姓名 联系人 名字',title:'名片职务-参考 名片职务 职务 职位 岗位 职称',
  mobile:'手机 手机号 手机号码 移动电话',phone:'电话 联系电话 座机 固话 联系方式',
  email:'邮箱 电子邮箱 邮件 Email',sourceRole:'原始角色 角色 决策角色 客户角色',
  sourceTime:'原始时间 创建时间 录入时间 更新时间 时间 日期',notes:'备注',source:'资料来源 来源',referrer:'介绍人 渠道'
 };
 const keys=new Map(Object.entries(aliases).flatMap(([k,v])=>v.split(' ').map(label=>[label,k])));
 const labelMatch=new RegExp('('+[...keys.keys()].sort((a,b)=>b.length-a.length).join('|')+')\\s*:\\s*','gi');
 const keyOf=label=>keys.get(label.replace(/^email$/i,'Email'));
 const stamp=/(?:19|20)\d\d[-/.年]\d{1,2}[-/.月]\d{1,2}日?(?:[ T]\d{1,2}:\d\d(?::\d\d)?)?/;
 const reach=s=>mobile.test(s)||email.test(s)||phone.test(s);
 function contacts(raw){
  let rows=lines(raw);
  const header=rows.findIndex(x=>/姓名/.test(x)&&/手机|电话|邮箱/.test(x)&&!reach(x)&&!x.includes(':'));
  const columns=header>=0?rows[header].split('\t').map(x=>keyOf(x.trim())):[];
  if(header>=0)rows=rows.slice(header+1);
  let p={},people=[];
  const save=()=>{
   if(p.mobile||p.phone||p.email||p.name&&(p.title||p.sourceRole||p.sourceTime))people.push(p);
   p={}
  };
  const put=(k,v)=>{
   if(!v||/^[-—/]+$/.test(v))return;
   if(k==='phone'&&mobile.test(v))k='mobile';
   if(k==='mobile'&&mobile.test(v))v=v.match(mobile)[1].replace(/\D/g,'');
   if(k==='name'&&p.name||k==='mobile'&&p.mobile&&p.mobile!==v)save();
   if(!p[k])p[k]=v;
   else if(p[k]!==v)p.notes=[p.notes,v].filter(Boolean).join(' · ')
  };
  function plain(s,startsName=false){
   const found=s.match(stamp);
   if(found)s=s.replace(found[0],' ');
   const m=s.match(mobile),e=s.match(email),tel=s.replace(m?.[0]||'',' ').match(phone);
   for(const token of [m,e,tel])if(token)s=s.replace(token[0],' ');
   const words=s.replace(/(决策人|决策者)\s*[/／]\s*KP/gi,'$1/KP').trim().split(/[\s,，;；|、]+/).filter(x=>x&&!/^[-—/]+$/.test(x));
   for(const word of words){
    if(role.test(word))put('sourceRole',word);
    else if(keyOf(word)||/^(?:操作|更多|查看|资料|时间|全部|相关)$/.test(word))continue;
    else if(!p.name&&(startsName||!title.test(word))&&/^[\p{L}·.]{1,24}$/u.test(word))put('name',word);
    else if(title.test(word)||p.name&&word.length<=20&&!/\d/.test(word))put('title',word);
    else if(word.length>1&&(p.name||p.mobile||m))put('notes',word);
    startsName=false
   }
   if(m)put('mobile',m[1]);
   if(e)put('email',e[0]);
   if(tel)put('phone',tel[0]);
   if(found)put('sourceTime',found[0])
  }
  for(const [i,row] of rows.entries()){
   const cells=row.split('\t').map(x=>x.trim());
   if(columns.length>=2&&cells.length===columns.length&&columns.includes('name')&&reach(row)){
    save();cells.forEach((v,j)=>{if(columns[j])put(columns[j],v)});continue
   }
   const labels=[...row.matchAll(labelMatch)];
   if(labels.length){
    const before=row.slice(0,labels[0].index).trim();
    if(before)plain(before,true);
    labels.forEach((match,j)=>put(keyOf(match[1]),row.slice(match.index+match[0].length,labels[j+1]?.index).replace(/[,，;；|\s]+$/,'').trim()));
    continue
   }
   const next=rows[i+1]||'';
   const startsName=!reach(row)&&!stamp.test(row)&&!role.test(row)&&/^[\p{L}·.]{1,24}$/u.test(row)&&
    (mobile.test(next)||phone.test(next)||email.test(next)&&!p.mobile);
   const inline=reach(row)&&/^[\p{L}·.]{1,24}(?:\s|,|，|\||(?=1\d{10}))/u.test(row);
   if(startsName||inline||p.mobile&&mobile.test(row)||p.sourceTime&&!stamp.test(row))save();
   plain(row,startsName||inline||!p.name&&!p.mobile&&!p.email&&!p.phone)
  }
  save();
  if(people.length>100)throw Error('请每次识别不超过 100 位联系人');
  return people
 }

 const taskLabel=/^(?:[-•·]|\d+[、.)])?\s*(?:下一步(?:行动)?|下次跟进|待办(?:事项)?|提醒(?:我)?|任务|TODO)\s*:?\s*/i;
 function tasks(raw,base=today()){
  const result=[];
  for(let line of lines(raw.replace(/[；;]/g,'\n'))){
   const metadata=/^(?:截止(?:时间|日期|日)?|预定日期|时间|日期|提醒时间)\s*:/.test(line);
   line=line.replace(/^(?:截止(?:时间|日期|日)?|预定日期|时间|日期|提醒时间)\s*:\s*/, '').replace(taskLabel,'');
   const {date,time,rest}=when(line,base);
   const title=rest.replace(/(?:截止(?:到|至|时间|日期)?|提醒时间)\s*:?\s*$/,'').replace(/^[\s,，:、-]+|[\s,，:。]+$/g,'').trim();
   if((metadata||!title)&&result.length){
    const last=result.at(-1);
    if(date)last.date=date;
    if(time)last.time=time;
    if(title)last.title=[last.title,title].filter(Boolean).join(' ');
   }else if(result.length&&!result.at(-1).title)Object.assign(result.at(-1),{title},date&&{date},time&&{time});
   else if(title||date||time)result.push({title,date,time})
  }
  return result
 }
 function log(raw){
  const rows=lines(raw.replace(/[，,。；; \t]+(?=(?:待办(?:事项)?|下一步(?:行动)?|下次跟进|提醒我|TODO)\s*:?)/gi,'\n')
   .replace(/[，,。；;](?=(?:明天|后天|下周[一二三四五六日天]|\d+天后).{0,12}(?:发|约|提醒|回访|确认|联系|电话|沟通|跟进|提交))/g,'\n待办:'));
  const text=[],todo=[];
  let date='',occurred='',channel='',participants='',inTasks=false;
  for(const row of rows){
   if(taskLabel.test(row)||/^(?:明天|后天|下周[一二三四五六日天]|\d+天后)/.test(row))inTasks=true;
   if(/^(?:跟进记录|沟通记录|跟进内容|跟进时间|发生日期|发生时间|渠道|沟通方式|参与人)\s*:/.test(row))inTasks=false;
   if(inTasks){todo.push(row);continue}
   if(/^(?:联系人|参与人|对接人)\s*:/.test(row)){participants=row.split(':').slice(1).join(':').trim();continue}
   let line=row.replace(/^(?:跟进记录|沟通记录|跟进内容|跟进|内容|沟通方式|渠道|发生日期|发生时间|跟进时间|日期|时间)\s*:\s*/,'');
   if(/^(?:\d{4}[-./年]|\d{1,2}月|今天|昨天|前天|上午|下午|晚上|\d{1,2}:)/.test(line)){
    const parsed=when(line);
    if(!date)date=parsed.date;
    if(!occurred)occurred=parsed.time;
    line=parsed.rest.replace(/^[,，:]+\s*/,'')
   }
   const via=Sales.channels.find(x=>line.startsWith(x)||line.startsWith('通过'+x));
   if(via&&!channel){channel=via;if(line===via)continue}
   if(line)text.push(line)
  }
  return {text:text.join('\n'),channel,date,occurred,participants,tasks:tasks(todo.join('\n'),date||today())}
 }
 function news(raw){
  const url=raw.match(/https?:\/\/[^\s<>，。；]+/i)?.[0]||'';
  const content=[];
  let date='',published='',origin='',type='';
  for(const line of lines(raw.replace(url,''))){
   if(/^(?:原文链接|链接|原文|URL)\s*:?$/i.test(line))continue;
   if(/^(?:来源|公开来源|媒体)\s*:/.test(line)){origin=line.slice(line.indexOf(':')+1).trim();continue}
   if(/^(?:动态类型|事件类型|类别|类型)\s*:/.test(line)){type=line.split(':')[1].trim();continue}
   if(/^发布(?:时间|日期)\s*:/.test(line)){published=when(line).date;continue}
   let title=line.replace(/^(?:事件日期|日期|事件摘要|摘要|标题|企业动态)\s*:\s*/,'');
   if(!date&&fullDate.test(title)){
    const parsed=when(title);date=parsed.date;title=parsed.rest.replace(/^[:，,\s]+/,'')
   }
   if(title)content.push(title)
  }
  const title=content.join(' ');
  return {title,date:date||published,url,origin,published,type:Extras.category({title,type})}
 }
 function parse(kind,text){
  const raw=clean(text);
  if(!raw)return [];
  if(raw.length>30000)throw Error('请分段粘贴，每次不超过 3 万字');
  if(kind==='contacts')return contacts(raw);
  if(kind==='tasks')return tasks(raw);
  return [kind==='news'?news(raw):log(raw)]
 }
 return {parse}
})();
