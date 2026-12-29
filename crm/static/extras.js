(function GAExtras() {
  'use strict';
  const ui = () => window.CRM;
  const arr = a => Array.isArray(a) ? a : [];
  const str = a => String(a ?? '').trim();
  const esc = a => String(a ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = v => str(v).normalize('NFKC').toLowerCase();
  const unique = accounts => Array.from(new Map(arr(accounts).filter(a => a?.id).map(a => [a.id,a])).values());
  const textError = err => str(err?.message || err) || '请稍后重试';
  const dayMs = 86400000;
  const days = date => Math.floor((Date.parse(ui().today()) - Date.parse(str(date).slice(0,10))) / dayMs);
  const num = n => Number(n || 0).toLocaleString('zh-CN');
  const validUrl = raw => {
    try {
      const u = new URL(str(raw));
      return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u : null;
    } catch (_) { return null; }
  };
  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem('ga-extra-'+key) || '';
      if (value === null) localStorage.removeItem('ga-extra-'+key);
      else localStorage.setItem('ga-extra-'+key,value);
      return true;
    } catch (_) { return value === undefined ? '' : false; }
  }
  const btn = (code, title, style='', disabled=false) =>
    `<button type="button" class="gx-btn ${style}" data-gx="${esc(code)}" ${disabled ? 'disabled':''}>${esc(title)}</button>`;
  const opt = (value,text,selected=false) => `<option value="${esc(value)}" ${selected?'selected':''}>${esc(text)}</option>`;
  const paging = (name, page, max, count) => `<div class="gx-line gx-page"><span>共 ${num(count)} 条</span>
    ${btn(name+'Prev','上一页','gx-compact', page<=0)} <span>${page+1} / ${max+1}</span> ${btn(name+'Next','下一页','gx-compact',page>=max)}</div>`;
  function listen(root, fn) {
    root.addEventListener('click', async e => {
      const hit = e.target.closest('[data-gx]');
      if (!hit || !root.contains(hit) || hit.disabled) return;
      e.stopPropagation();
      try { await fn(hit.dataset.gx, hit, e); } catch(err) { ui().toast(textError(err)); }
    });
  }
  function dialog(title, html, size) {
    const node = ui().modal(title, `<div class="gx">${html}</div>`, size);
    return node.querySelector('.gx');
  }
  function saveDownload(name, data, mime) {
    const href = URL.createObjectURL(new Blob([data], {type:mime}));
    const link = document.createElement('a');
    link.href = href; link.download = name;
    document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),30000);
  }
  // Treat every column, including untrusted pasted text, as plain text in spreadsheet software.
  function csvCell(v) {
    let s = String(v ?? '').replace(/\0/g,'');
    if (/^\s*[=+\-@\t\r\n＝＋－＠]/u.test(s)) s = "'" + s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  const csv = rows => '\ufeff'+rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const active = a => isCo(a) && !a.deleted && !a.archived && !/停联|暂停|暂缓|归档|拒联|勿扰|已删除|退订/.test([a.state,a.status,a.stage].join(' '));
  const mailReason = c => {
    const status=str(c.status);
    if (/退订|拒联|勿扰|停联|离职|无效|退信|归属待核|已回复|待核/.test(status)) return status;
    if (c.optout || c.blocked || c.unsubscribed) return '停联';
    return ['正常','在职','已核实','可联系','可联'].includes(status) ? '' : '联系状态待核';
  };
  const goodAddress = email => /^[^\s<>"(),;:，；@]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)
    && !/@(?:example\.(com|org|net)|[^@]+\.(?:invalid|test|example))$/i.test(email)
    && !/^(?:no[-_.]?reply|donotreply|mailer-daemon)@/i.test(email);
  const roleScore = c => (c.primary ? 100 : 0) + (/招聘|talent|recruit/i.test(c.title) ? 35 : 0)
    + (/hr|人力|人事|human resource/i.test(c.title) ? 15 : 0)
    + (/总监|总裁|负责人|总经理|经理|head|director|manager|lead/i.test(c.title) ? 10 : 0);
  // All known aliases of a blocked mailbox remain blocked when selected in another panel.
  function candidates(accounts, all) {
    const blocked=new Map(), owners=new Map(), shared=new Set(), recent=new Set();
    for(const a of all) {
      for(const c of arr(a.contacts)) {
        const email=normalize(c.email);
        if(!email) continue;
        const why=mailReason(c);
        if(why && (!blocked.has(email) || /退订|停联|退信/.test(why))) blocked.set(email,why);
        if (!active(a) && /拒联|停联|退订/.test([a.state,a.status,a.stage].join(' '))) blocked.set(email,'停联');
        const owner=owners.get(email);
        if (owner && (owner.id!==a.id || (owner.name && c.name && owner.name!==normalize(c.name)))) shared.add(email);
        if (!owner || (!owner.name && c.name)) owners.set(email,{id:a.id,name:normalize(c.name)});
      }
      for(const l of arr(a.logs)) {
        const m=str(l.text).match(/^\[邮件已联系\]\s*(\S+@\S+)/);
        if (m && days(l.date)<14) recent.add(normalize(m[1]));
      }
    }
    const rows=[], used=new Set(), selected=new Set();
    for(const a of unique(accounts)) {
      const contacts=arr(a.contacts).slice().sort((a,b)=>roleScore(b)-roleScore(a));
      const stage=[a.state,a.status,a.stage].join(' ');
      const companyBlock=!active(a) ? '已暂停、停联或归档'
        : /已回复|回复待|沟通中|已沟通|洽谈|跟进中|方案沟通|已成交/.test(stage) || contacts.some(c => /已回复/.test(c.status)) ? '已进入单独跟进'
        : arr(a.tasks).some(t=>!t.done && t.date) ? '已有跟进预约' : '';
      let picked=false;
      for(const c of contacts.length ? contacts : [{}]) {
        const email=normalize(c.email);
        const why=!email ? '缺少邮箱' : blocked.get(email) || mailReason(c) || companyBlock
          || (!goodAddress(email) ? '邮箱格式或用途待核' : '')
          || (shared.has(email) ? '多主体或多人共用' : '')
          || (used.has(email) ? '邮箱重复' : '')
          || (recent.has(email) || [c.lastMail,c.lastEmail].some(d=>d && days(d)<14) ? '14 天内已联系' : '');
        const index=rows.length;
        rows.push({index,a,c,email,why});
        if (!why) {
          used.add(email);
          if (!picked) { selected.add(index); picked=true; }
        }
      }
    }
    return {rows,selected};
  }
  function compose(r, subject, body) {
    const values={'公司':r.a.name,'全称':r.a.legal,'姓名':r.c.name,'职位':r.c.title,'行业':r.a.industry,'城市':r.a.city};
    const missing=new Set();
    const fill=t=>t.replace(/\{\{?([^{}\n]+)\}\}?/g, (src,key)=>{
      const v=Object.prototype.hasOwnProperty.call(values,key) && str(values[key]);
      if (v) return v;
      missing.add(key); return src;
    });
    const title=fill(subject).replace(/[\r\n]+/g,' ').trim(), text=fill(body).trim();
    const issue=(!title || !text) ? '请填写主题和正文' : missing.size ? '缺少字段或变量未定义：'+[...missing].join('、') : '';
    return {r,title,text,issue};
  }

  function mail(accounts) {
    accounts=unique(accounts);
    if (!accounts.length) return ui().toast('先勾选企业，再创建邮件草稿');
    const {rows,selected}=candidates(accounts,ui().all());
    const eligible=rows.filter(r=>!r.why);
    const defaultSubject='与{公司}交流招聘管理';
    const defaultBody='您好！\n\n想了解贵公司在招聘协作和人才管理方面的需求。如果您方便，我可以发一份相关场景的简要介绍，供您参考。\n\n如不希望再收到此类邮件，回复告知即可。';
    const root=dialog('批量邮件 · 本地草稿',`
      <div class="gx-totals">
        <span>企业 <b>${num(accounts.length)}</b></span>
        <span>可选邮箱 <b>${num(eligible.length)}</b></span>
        <span>已排除 <b>${num(rows.length-eligible.length)}</b></span>
        <span>已选 <b data-gx-count></b></span>
      </div>
      <div class="gx-mail">
        <section>
          <div class="gx-line"><strong>核对收件人</strong>${btn('one','每家优先选一位','gx-link')}${btn('clear','清空选择','gx-link')}</div>
          <p class="gx-note">每家默认优先选择一位 HR 或招聘负责人，可手动增减。近 14 天已登记邮件、已有预约或已进入单独沟通的企业默认跳过。</p>
          <div class="gx-line">
            <select data-gx-filter aria-label="筛选收件人"><option value="ok">可选</option><option value="chosen">已选择</option><option value="out">已排除</option></select>
            <input data-gx-q type="search" class="gx-flex" placeholder="公司、姓名、职位、邮箱或排除原因" aria-label="搜索联系人">
          </div>
          <div data-gx-list class="gx-list"></div>
          <div data-gx-paging></div>
        </section>
        <section>
          <div class="gx-line"><strong>邮件模板</strong>${btn('keep','保存模板到本机','gx-link')}${btn('reset','恢复默认','gx-link')}</div>
          <input data-gx-subject aria-label="邮件主题" placeholder="邮件主题" maxlength="220" value="${esc(store('subject')||defaultSubject)}">
          <textarea data-gx-body rows="6" aria-label="邮件正文" placeholder="正文与签名" maxlength="6000">${esc(store('body')||defaultBody)}</textarea>
          <div class="gx-line gx-vars">插入变量 ${['公司','全称','姓名','职位','行业','城市'].map(k=>btn('field'+k,k,'gx-compact')).join('')}</div>
          <div class="gx-line"><strong>逐封预览</strong>${btn('previous','上一封','gx-link')}${btn('next','下一封','gx-link')}</div>
          <article data-gx-preview class="gx-preview"></article>
        </section>
      </div>
      <div class="gx-line gx-foot">
        <span class="gx-note gx-flex">仅本地生成，不发送邮件。请确认收件人同意接收。</span>
        ${btn('mark','登记已联系')}${btn('copy','复制本封')}${btn('csv','导出所选草稿 CSV','gx-primary')}
      </div>
      <div data-gx-confirm hidden class="gx-confirm"></div>`,1080);
    const $=s=>root.querySelector(`[data-gx-${s}]`);
    let page=0,current=selected.values().next().value??-1,lastInput=$('body');
    const chosen=()=>[...selected].map(n=>rows[n]);
    const chosenMessage=r=>compose(r,$('subject').value,$('body').value);
    $('filter').value=eligible.length?'ok':'out';
    function redraw() {
      $('count').textContent=num(selected.size);
      const query=normalize($('q').value),filter=$('filter').value;
      const visible=rows.filter(r=>{
        if (filter==='out'?!r.why:filter==='chosen'?!selected.has(r.index):r.why) return false;
        return !query || normalize([r.a.name,r.a.legal,r.c.name,r.c.title,r.email,r.why].join(' ')).includes(query);
      });
      const size=30,max=Math.max(0,Math.ceil(visible.length/size)-1);
      page=Math.max(0,Math.min(page,max));
      $('list').innerHTML=visible.slice(page*size,page*size+size).map(r=>`
         <div class="gx-option ${current===r.index?'gx-on':''}">
           ${!r.why?`<input type="checkbox" data-gx-select="${r.index}" aria-label="选择 ${esc(r.email)}" ${selected.has(r.index)?'checked':''}>`:''}
           <button type="button" class="gx-recipient" data-gx="preview${r.index}" ${r.why?'disabled':''}>
             <b>${esc(r.a.name)} · ${esc(r.c.name||'未填姓名')}</b>
             <small>${esc(r.c.title||'')} ${esc(r.email||'无邮箱')}</small>
           </button>
           ${r.why?`<span class="gx-pill gx-warning">${esc(r.why)}</span>`:''}
         </div>`).join('')||`<div class="gx-empty">${filter==='out'?'当前没有符合条件的排除项':'没有符合条件的联系人'}</div>`;
      $('paging').innerHTML=paging('rec',page,max,visible.length);
      preview();
    }
    function preview() {
      $('confirm').hidden=true;
      const r=rows[current];
      if (!r) {
        $('preview').innerHTML=`<span class="gx-note">选择可用联系人后即可预览。查看「已排除」了解原因。</span>`;
        return;
      }
      const msg=chosenMessage(r);
      $('preview').innerHTML=`<div class="gx-note">${esc(r.email)} · ${selected.has(current)?'已选择':'仅预览'}</div>
        ${msg.issue?`<div class="gx-error">${esc(msg.issue)}</div>`:''}
        <b>${esc(msg.title)}</b><div class="gx-text">${esc(msg.text)}</div>`;
    }
    $('list').onchange=e=>{
      const id=Number(e.target.dataset.gxSelect);
      if(!rows[id]||rows[id].why) return;
      if(e.target.checked){ selected.add(id);current=id; }
      else{selected.delete(id); if(current===id) current=selected.values().next().value??-1;}
      redraw();
    };
    $('filter').onchange=$('q').oninput=()=>{page=0;redraw();$('list').scrollTop=0;};
    for (const field of [$('body'),$('subject')]) {
      field.oninput=preview;
      field.onfocus=()=>{lastInput=field;};
    }
    function verify(batch) {
      if (!batch.length) throw new Error('请先选择要导出的收件人');
      const all=ui().all(),latest=new Map(all.map(a=>[a.id,a]));
      const keys=new Set(batch.map(r=>r.a.id));
      const updated=[...keys].map(id=>latest.get(id)).filter(Boolean);
      const approved=new Set(candidates(updated,all).rows.filter(r=>!r.why).map(r=>r.a.id+'|'+r.email));
      for(const r of batch) {
        if(latest.get(r.a.id)?.rev!==r.a.rev || !approved.has(r.a.id+'|'+r.email))
          throw new Error('档案或联系状态已变化，请关闭草稿重新选择。');
      }
    }
    function generate(batch) {
      verify(batch);
      const msgs=batch.map(chosenMessage);
      const bad=msgs.find(m=>m.issue);
      if (bad) {current=bad.r.index;redraw();throw new Error(bad.r.a.name+' · '+bad.issue);}
      return msgs;
    }
    listen(root,async (action,target)=>{
      switch(action) {
        case 'recPrev':case 'recNext':
          page+=action==='recPrev'?-1:1; $('list').scrollTop=0; break;
        case 'clear':selected.clear();current=-1;break;
        case 'one': {
          const ids=new Set(); selected.clear();
          for (const r of eligible) if(!ids.has(r.a.id)){ids.add(r.a.id); selected.add(r.index);}
          current=selected.values().next().value??-1;page=0;$('filter').value='ok';break;
        }
        case 'previous':case 'next': {
          const indexes=[...selected]; if(!indexes.length) return ui().toast('请先选择收件人');
          const i=indexes.indexOf(current);
          current=indexes[(i<0?0:i+(action==='previous'?-1:1)+indexes.length)%indexes.length];break;
        }
        case 'keep': {
          if(!$('subject').value.trim()||!$('body').value.trim()) return ui().toast('请先填写主题和正文');
          return ui().toast(store('subject',$('subject').value)&&store('body',$('body').value)?'模板已保存在当前浏览器':'浏览器未允许本地保存');
        }
        case 'reset':
          $('subject').value=defaultSubject;$('body').value=defaultBody;
          store('subject',null);store('body',null);preview();return;
        case 'copy': {
          if(!rows[current])return ui().toast('请先选择收件人');
          const [{title,text}]=generate([rows[current]]);
          await navigator.clipboard.writeText(title+'\n\n'+text);
          return ui().toast('已复制本封主题和正文');
        }
        case 'csv': {
          const msgs=generate(chosen());
          const data=[['企业ID','公司','姓名','邮箱','主题','正文'],...msgs.map(({r,title,text})=>[displayId(r.a.id),r.a.name,r.c.name,r.email,title,text])];
          saveDownload('ClientBook-邮件草稿-'+ui().today()+'.csv',csv(data),'text/csv;charset=utf-8');
          return ui().toast(`已生成 ${msgs.length} 份草稿，没有发送或登记`);
        }
        case 'mark': {
          const msgs=generate(chosen());
          $('confirm').innerHTML=`<strong>请核实已通过外部邮箱联系了所选 ${msgs.length} 位收件人。</strong>
            <p>此操作会在 ${new Set(msgs.map(m=>m.r.a.id)).size} 家企业的时间线上记录主题和邮箱，随后 14 天内自动排除这些地址。仅下载过草稿时请取消。</p>
            <div class="gx-line"><label>联系日期 <input type="date" data-gx-day value="${ui().today()}" max="${ui().today()}"></label>
            ${btn('cancelMark','取消')}${btn('confirmMark','确认已联系','gx-primary')}</div>`;
          $('confirm').hidden=false; $('confirm').scrollIntoView({block:'nearest'}); return;
        }
        case 'cancelMark':$('confirm').hidden=true;return;
        case 'confirmMark': {
          const date=$('day').value;
          if(!date||date>ui().today())return ui().toast('请确认实际联系日期');
          const updates=new Map();
          for (const {r,title} of generate(chosen())) {
            const {id,rev}=r.a;
            if (!updates.has(id))updates.set(id,{id,rev,changes:{logs:[...arr(r.a.logs)]}});
            updates.get(id).changes.logs.push({date,text:`[邮件已联系] ${r.email} ｜ ${title}`});
          }
          target.disabled=true;
          try {
            await ui().api('/api/mass',{items:[...updates.values()]});
            if(root.isConnected)ui().close();
            ui().toast(`已登记 ${updates.size} 家企业的联系记录`);
            await ui().reload();
          } finally {target.disabled=false;}
          return;
        }
        default:
          if(action.startsWith('field')){
            lastInput.setRangeText('{'+action.slice(5)+'}',lastInput.selectionStart,lastInput.selectionEnd,'end');
            lastInput.focus();preview();return;
          }
          if(action.startsWith('preview')) current=Number(action.slice(7));
      }
      redraw();
    });
    redraw();
  }
  const groups=['投融资','扩张投产','招聘变化','组织与经营','其他'];
  function category(event) {
    if(groups.includes(event.type))return event.type;
    const text=[event.type,event.title].join(' ');
    if(/融资|并购|收购|投资|募资|上市|增资|IPO/i.test(text))return groups[0];
    if(/扩张|投产|投运|开店|新建|扩建|签约|开工|落地|产线|生产基地|园区|扩产/.test(text))return groups[1];
    if(/招聘|入职|校招|扩招|招工|人才|社招|裁员/.test(text))return groups[2];
    if(/管理层|组织|经营|调整|业绩|财报|变更|搬迁|董事|总裁|总经理/.test(text))return groups[3];
    return groups[4];
  }
  const keyOf=n=>JSON.stringify([n.title,n.date,n.url,n.type,n.read,n.verified]);
  async function saveOne(a, changes, note, modal) {
    await ui().patch(a,changes);
    await ui().reload();
    if (modal?.isConnected) ui().close();
    ui().toast(note);
  }
  function changeNews(a,index,entry,next) {
    const news=[...arr(a.news)];
    if(index!==null && (!news[index] || keyOf(news[index])!==keyOf(entry))) throw new Error('动态已变化，请刷新后再试');
    if(next==null) news.splice(index,1);
    else if(index===null) news.unshift(next);
    else news[index]=next;
    return {news};
  }
  // A short result list avoids adding thousands of hidden <option> elements.
  function chooseAccount(container,accounts,initial) {
    const input=container.querySelector('[data-gx-company-search]');
    const select=container.querySelector('[data-gx-company]');
    const options=new Map(accounts.map(a=>[a.id,a]));
    function fill() {
      const q=normalize(input.value),hits=[];
      for(const a of accounts) {
        if(!q || normalize([a.name,a.id,a.legal,...arr(a.aliases)].join(' ')).includes(q)) hits.push(a);
        if(hits.length>=50)break;
      }
      select.innerHTML=opt('',hits.length?'请选择企业':'未找到匹配企业')+
        hits.map(a=>opt(a.id,`${a.name} · ${displayId(a.id)}`,a.id===initial || hits.length===1)).join('');
    }
    input.addEventListener('input',fill);fill();
    return ()=>options.get(select.value);
  }
  const searchSelect=()=>`<div class="gx-line">
    <input class="gx-flex" type="search" data-gx-company-search placeholder="按公司名、品牌或 ID 查找" aria-label="搜索企业">
    <select class="gx-flex" data-gx-company aria-label="选择企业"></select></div>`;
  function editNews(accounts, current=null) {
    const {a,entry={},index=null}=current||{};
    const root=dialog(a?'修改企业动态':'补录企业动态',`
      <form class="gx-form">
        ${a?`<div class="gx-line">${Sales.btn('newsTask:'+a.id+':'+index,'安排待办','tint')}${Sales.btn('newsLog:'+a.id+':'+index,'记跟进','link')}</div>`:searchSelect()}
        <label>事件摘要<input name="title" maxlength="500" value="${esc(entry.title)}" placeholder="例如，闵行生产基地新增一条产线" required></label>
        <div class="gx-line">
          <label class="gx-flex">事件日期<input type="date" name="date" value="${esc(entry.date||(!a?ui().today():''))}" required></label>
          <label class="gx-flex">动态类型<select name="type">${groups.map(t=>opt(t,t,category(entry)===t)).join('')}</select></label>
        </div>
        <div class="gx-line">
          <label class="gx-flex">公开来源<input name="origin" value="${esc(entry.origin)}"></label>
          <label class="gx-flex">发布日期<input type="date" name="published" value="${esc(entry.published)}"></label>
        </div>
        <label>原文链接（选填）<input type="url" name="url" value="${esc(entry.url)}" placeholder="https://…"></label>
        <label class="gx-check"><input type="checkbox" name="verified" ${!a||entry.verified?'checked':''}>已核实主体与事件，可显示在总表</label>
        <div class="gx-line gx-foot">${a?btn('remove','删除动态','gx-danger'):''}<span class="gx-flex"></span>
          ${btn('cancel','取消')}<button type="submit" class="gx-btn gx-primary">保存动态</button>
        </div>
      </form>`,640);
    const getAccount=a?()=>a:chooseAccount(root,accounts,accounts.length===1?accounts[0].id:'');
    listen(root,async (action,target)=>{
      if(action==='cancel') return desk.dismiss();
      if(action==='remove' && confirm('确定删除这条动态吗？企业档案和关联待办将保留。')){
        target.disabled=true;
        try {await saveOne(a,changeNews(a,index,entry,null),'已移除动态',root);}
        finally{target.disabled=false;}
      }
    });
    const form=root.querySelector('form');
    window.SmartFill?.form(form,'news',{attr:'name',defaults:a?{}:{date:ui().today(),type:form.elements.type.value},
      after:()=>{form.elements.verified.checked=false}});
    form.onsubmit=async e=>{
      e.preventDefault();e.stopPropagation();
      if(desk.frozen()||window.SmartFill?.pending(form))return;
      const account=getAccount();
      if(!account)return ui().toast('请先选择企业');
      const {title,date,url,type,verified,origin,published}=form.elements;
      if(!str(title.value)) return ui().toast('请填写事件摘要');
      if(str(url.value)&&!validUrl(url.value))return ui().toast('请填写 HTTP 或 HTTPS 原文链接');
      const next={...entry,title:str(title.value),date:date.value,url:str(url.value),origin:str(origin.value),published:published.value,type:type.value,verified:verified.checked,read:a?!!entry.read:true};
      if(arr(account.news).some((n,i)=>i!==index && (n.date===next.date&&normalize(n.title)===normalize(next.title)||next.url&&next.url===n.url)))return ui().toast('这家公司已有同一事件或原文链接');
      const submit=form.querySelector('[type=submit]');
      submit.disabled=true;submit.dataset.saving='1';
      try{await saveOne(account,changeNews(account,index,entry,next),'动态已保存',root);}
      catch(err){ui().toast(textError(err));}
      finally{submit.disabled=false;delete submit.dataset.saving;}
    };
  }
  let currentJob=store('jobId'), stats=null, pollTimer, polling=false, statusBox=null, unavailable='';
  function showProgress() {
    if(!statusBox?.isConnected) return;
    const j=stats;
    if(!currentJob&&!j&&!unavailable){ statusBox.hidden=true; return; }
    statusBox.hidden=false;
    const running=currentJob&&!j?.finished;
    statusBox.innerHTML=`<div class="gx-line">
      <strong>${running?'正在查询企业动态':'最近一次查询'}</strong>
      <span class="gx-flex">${esc(unavailable||j?.message||'')}</span>
      ${unavailable && currentJob?btn('retryJob','重新获取进度','gx-link'):''}
      ${running?btn('stopJob','停止查询','gx-link'):''}
      ${!running&&j?.failedIds?.length?btn('failed','重试失败企业','gx-link'):''}
      ${!running||unavailable?btn('dismiss','收起','gx-link'):''}
      </div>
      ${j?`<div class="gx-line gx-metrics"><b>已查 ${num(j.done)} / ${num(j.total)} 家</b><span>新增 ${num(j.added)} 条</span><span>跳过 ${num(j.skipped)} 家</span><span>失败 ${num(j.failed)} 家</span></div>`:''}`;
  }
  function updateProgressSoon(delay=1800){
    clearTimeout(pollTimer);
    pollTimer=setTimeout(poll,delay);
  }
  async function poll() {
    if(polling||!currentJob)return;
    const token=currentJob;
    polling=true;
    try {
      const status=await ui().api('/api/job?id='+encodeURIComponent(token));
      if(currentJob!==token)return;
      unavailable='';stats=status;
      if(status.finished) {
        currentJob='';store('jobId',null);
        ui().toast(`查询结束，新增 ${num(status.added)} 条待核动态，${num(status.failed)} 家失败`);
        await ui().reload();
      } else updateProgressSoon();
    }catch(err){unavailable='进度暂不可用 · '+textError(err);}
    finally{polling=false;showProgress();}
  }
  function refresh(accounts, scopeName='所选企业', scheduleMode=false) {
    const allowed=unique(accounts).filter(a=>isCo(a)&&!a.deleted&&!a.archived&&!/归档|已删除/.test([a.state,a.stage].join(' ')));
    if(!allowed.length&&!scheduleMode)return ui().toast('此范围没有可查询的企业');
    const root=dialog(scheduleMode?'定期检查企业动态':'刷新企业动态',`
      <strong>${esc(scopeName)}</strong>
      <div class="gx-callout">查询会把所选企业的公开名称作为关键词发送至 Google 新闻（近 90 天），不包含联系人或跟进笔记。网络和公开来源可能不完整，查询结果需核实后才进入总表。</div>
      <div class="gx-form">
        <label>检查范围<select data-gx-range>
          ${opt('scope',`${scopeName} · ${num(allowed.length)} 家`)}
          ${allowed.length>1?opt('single','只查一家企业'):''}
        </select></label>
        <div data-gx-single hidden>${searchSelect()}</div>
        ${scheduleMode?`<div data-gx-previous class="gx-note">正在读取当前设置…</div>
        <label>更新周期<select data-gx-period>
          ${opt('off','关闭定期查询')}${opt('daily','每天')}${opt('weekly','每周')}${opt('monthly','每月')}
        </select></label>
        <p class="gx-note">本机服务运行时执行。保存会替换原有订阅，并固定此刻的企业 ID。面板成员变化后，重新保存即可更新订阅范围。</p>`:''}
        <div data-gx-message class="gx-note"></div>
        <div class="gx-line gx-foot"><span class="gx-flex"></span>${btn('cancel','取消')}${btn('submit',scheduleMode?'保存订阅':'开始查询','gx-primary',scheduleMode)}</div>
      </div>`,610);
    const $=key=>root.querySelector(`[data-gx-${key}]`);
    const confirmBtn=root.querySelector('[data-gx=submit]');
    const getAccount=chooseAccount(root,allowed,'');
    const targets=()=>$('range').value==='single'?[getAccount()].filter(Boolean):allowed;
    function explain(){
      $('single').hidden=$('range').value!=='single';
      const count=targets().length;
      $('message').textContent=scheduleMode&&$('period').value==='off'?'将关闭定期查询，已有动态保留。':
        count?`将${scheduleMode?'定期':''}查询 ${num(count)} 家企业。${count>100?'建议先选少量重点企业，减少等待。':''}`:'请选择企业';
    }
    root.addEventListener('input',explain);root.addEventListener('change',explain);explain();
    if(scheduleMode)ui().api('/api/schedule').then(config=>{
      $('previous').textContent=config.enabled?`当前订阅 · ${config.name||'已选企业'}（${num(arr(config.ids).length)} 家）${config.last?' · 上次 '+config.last:''}`:'当前尚未启用定期检查';
      $('period').value=config.enabled?config.period:'off';confirmBtn.disabled=false;explain();
    }).catch(err=>{$('previous').textContent='设置读取失败 · '+textError(err);});
    listen(root,async (action,target)=>{
      if (action==='cancel')return ui().close();
      const items=targets(),ids=items.map(a=>a.id);
      if(!ids.length && !(scheduleMode && $('period').value==='off'))return ui().toast('选择要查询的企业');
      const name=items.length===1?items[0].name:scopeName;
      target.disabled=true;
      try {
        if(scheduleMode) {
          const period=$('period').value,enabled=period!=='off';
          await ui().api('/api/schedule',{enabled,period:enabled?period:'weekly',ids:enabled?ids:[],name});
          if(root.isConnected)ui().close();
          ui().toast(enabled?'已保存定期查询范围和周期':'已关闭定期查询');
        }else{
          if(currentJob&&!unavailable) return ui().toast('已有查询进行中，请在企业动态中查看进度');
          const result=await ui().api('/api/refresh',{ids});
          if(!result.job)throw new Error('查询未启动，请重试');
          currentJob=String(result.job);stats={total:ids.length,done:0};unavailable='';
          store('jobId',currentJob);
          if(root.isConnected)ui().close();
          ui().toast('查询已启动，可在企业动态中查看进度');
          showProgress();updateProgressSoon(150);
        }
      }finally{target.disabled=false;}
    });
  }
  let viewState={};
  function news(root, accounts, scopeName='全部企业') {
    const groupsList=groups;
    accounts=unique(accounts);
    const panels=arr(ui().panels()).filter(p=>!p.archived);
    const stateKey=String(scopeName);
    if(viewState.name!==stateKey) viewState={name:stateKey,scope:'',query:'',kind:'',status:'',period:'',page:0};
    const state=viewState;
    if(!panels.find(p=>p.id===state.scope))state.scope='';
    root.innerHTML=`<div class="gx gx-news">
      <div class="gx-line gx-header">
        <select data-gx-range aria-label="查询面板">${opt('',scopeName)}${panels.map(p=>opt(p.id,p.name,p.id===state.scope)).join('')}</select>
        <input class="gx-flex" type="search" data-gx-query value="${esc(state.query)}" aria-label="搜索公司" placeholder="按企业名、品牌或 ID 筛选">
        ${btn('schedule','订阅设置','gx-link')}${btn('add','＋ 补录动态')}${btn('refresh','刷新动态','gx-primary')}
      </div>
      <div class="gx-progress" aria-live="polite" data-gx-progress hidden></div>
      <div class="gx-summary" data-gx-summary></div>
      <div class="gx-line gx-subhead">
        <strong>业务动态</strong>
        <select data-gx-period aria-label="按时间筛选">${['','7','30','90'].map(n=>opt(n,n?'近 '+n+' 天':'全部时间',n===state.period)).join('')}</select>
        <select data-gx-status aria-label="按状态筛选">${['','待核实','已核实','未读','已读'].map(t=>opt(t,t||'全部状态',t===state.status)).join('')}</select>
        <span class="gx-flex"></span>
        <div class="gx-line gx-chips" data-gx-kinds></div>
      </div>
      <div class="gx-results" data-gx-list></div>
      <div class="gx-line gx-tail">
        <span class="gx-note gx-flex">网络结果先核对企业与事件，再确认纳入总表。动态不会自动改变跟进日期。</span>
        <span data-gx-pages></span>
      </div>
    </div>`;
    const box=root.querySelector('.gx-news');
    const $=s=>box.querySelector(`[data-gx-${s}]`);
    statusBox=$('progress');showProgress();
    if(currentJob&&!polling&&!pollTimer) updateProgressSoon(50);
    let scope=[],scopeLabel='',visible=[];
    const byId=new Map(ui().all().map(a=>[a.id,a]));
    function rows(){
      const panel=panels.find(p=>p.id===state.scope);
      const base=panel?unique(arr(panel.ids).map(id=>byId.get(id))):accounts;
      const q=normalize(state.query);
      scope=q?base.filter(a=>normalize([a.id,displayId(a.id),a.name,a.legal,a.brand,...arr(a.aliases)].join(' ')).includes(q)):base;
      scopeLabel=(panel?.name||scopeName)+(q?' · 筛选后':'');
      const feed=[];
      let last='',success='';
      for(const a of scope) {
        if(str(a.checkAt)>last)last=str(a.checkAt);
        if(str(a.successAt)>success)success=str(a.successAt);
        arr(a.news).forEach((entry,index)=>feed.push({entry,a,index,kind:category(entry),stamp:str(entry.date||entry.published).slice(0,10)}));
      }
      const scoped=feed.filter(({kind,stamp})=>(!state.kind||state.kind===kind)&&
        (!state.period||days(stamp)>=0&&days(stamp)<Number(state.period))).sort((a,b)=>b.stamp.localeCompare(a.stamp));
      const byCompany=[...new Map(scoped.slice().reverse().map(x=>[x.a.id,x])).values()].sort((a,b)=>b.stamp.localeCompare(a.stamp));
      const metric=(key,label,n,unit='条')=>'<button type="button" data-gx="scope:'+key+'" aria-pressed="'+
        (state.grouped?key==='企业':key===(state.status||'全部'))+'"><span>'+label+'</span><b>'+num(n)+' '+unit+'</b></button>';
      $('summary').innerHTML=`<div class="gx-line">
          <strong>当前范围 · ${num(scope.length)} 家企业</strong>
          <span class="gx-flex"></span><span class="gx-note">上次检查 ${esc(last||'暂无')}　最近成功 ${esc(success||'暂无')}</span>
        </div>
        <div class="gx-counter">
          ${metric('企业','每家最新动态',byCompany.length,'家')}
          ${metric('全部','全部动态',scoped.length)}
          ${metric('待核实','事件待核实',scoped.filter(f=>!f.entry.verified).length)}
          ${metric('未读','未读动态',scoped.filter(f=>!f.entry.read).length)}
        </div>`;
      $('kinds').innerHTML=['',...groupsList].map((t,i)=>btn('kind'+i,t||'全部','gx-compact '+(state.kind===t?'gx-primary':''))).join('');
      visible=state.grouped?byCompany:scoped.filter(({entry})=>!state.status||
        [entry.read?'已读':'未读',entry.verified?'已核实':'待核实'].includes(state.status));
      const size=25,max=Math.max(0,Math.ceil(visible.length/size)-1);
      state.page=Math.max(0,Math.min(state.page,max));
      const tableRows=visible.slice(state.page*size,(state.page+1)*size).map(({entry,a,kind,stamp},ordinal)=>{
        const u=validUrl(entry.url), i=ordinal+state.page*size;
        return `<tr>
          <td><button type="button" class="gx-account" data-gx="company:${i}">${esc(a.name)}</button><small>${esc(displayId(a.id))}</small></td>
          <td><span class="gx-pill ${kind==='投融资'?'gx-warning':''}">${esc(kind)}</span></td>
          <td><button type="button" data-sale="newsItem:${a.id}:${a.news.indexOf(entry)}" class="gx-event-title link" title="查看或修改动态">${esc(entry.title)}</button>
            <small>${esc(stamp||'日期待补')}${entry.date?'':' · 发布'} · ${entry.verified?'已核实':'待核实'}
            ${u?` · <a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer" title="${esc(u.hostname)}">${esc(entry.origin||'查看原文')} ↗</a>`:''}
            </small></td>
          <td><div class="gx-line gx-actions">
            ${btn('read:'+i,entry.read?'标为未读':'标为已读','gx-link')}
            ${entry.verified?'':Sales.btn('newsItem:'+a.id+':'+a.news.indexOf(entry),'核实','gx-link')}
            ${Sales.btn('newsTask:'+a.id+':'+a.news.indexOf(entry),'安排待办','tint')+Sales.btn('newsLog:'+a.id+':'+a.news.indexOf(entry),'记跟进','link')}
          </div></td>
        </tr>`;
      }).join('');
      $('list').innerHTML=tableRows?`<table class="gx-table"><thead><tr><th>公司抬头</th><th>动态类型</th><th>事件与来源</th><th>操作</th></tr></thead><tbody>${tableRows}</tbody></table>`
        :`<div class="gx-empty"><strong>${!scope.length?'没有匹配的企业':feed.length?'当前筛选没有结果':'还没有企业动态'}</strong>
        <div>${!scope.length?'可切换面板或调整搜索内容':feed.length?'可更换时间、状态或动态类型':'选择企业或面板后点击「刷新动态」，也可以手动补录'}</div></div>`;
      $('pages').innerHTML=paging('events',state.page,max,visible.length);
    }
    $('range').onchange=e=>{state.page=0;state.scope=e.target.value;state.query='';$('query').value='';rows();};
    $('query').oninput=e=>{state.page=0;state.query=e.target.value;rows();};
    for(const field of ['period','status'])$(field).onchange=e=>{state.page=0;state[field]=e.target.value;if(field==='status')state.grouped=false;rows();};
    listen(box,async (code,target)=>{
      if(code.startsWith('scope:')){
        const key=code.slice(6);
        state.grouped=key==='企业'&&!state.grouped;
        state.status=key==='企业'||key==='全部'||key===state.status?'':key;
        $('status').value=state.status;state.page=0;rows();return;
      }
      if(code.startsWith('kind')){state.kind=['',...groupsList][Number(code.slice(4))];state.page=0;return rows();}
      switch(code) {
        case 'refresh':return refresh(scope,scopeLabel);
        case 'schedule':return refresh(scope,scopeLabel,true);
        case 'add':return scope.length?editNews(scope):ui().toast('请先选择企业或面板');
        case 'failed':return refresh(arr(stats?.failedIds).map(id=>byId.get(id)),'最近查询失败的企业');
        case 'eventsPrev':case 'eventsNext':state.page+=(code==='eventsPrev'?-1:1); rows();$('list').scrollTop=0;return;
        case 'retryJob':return poll();
        case 'dismiss':stats=null;currentJob='';unavailable='';store('jobId',null);showProgress();return;
        case 'stopJob':
          target.disabled=true;
          try{await ui().api('/api/job/stop',{id:currentJob});ui().toast('已请求停止，已完成的结果会保留');updateProgressSoon(150);}
          finally{target.disabled=false;}return;
      }
      const [action,index]=code.split(':'),item=visible[Number(index)];
      if(!item)return;
      if(action==='company')return ui().open(item.a.id);
      if(action==='read'){
        target.disabled=true;
        const {a,entry,index:i}=item;
        try{await saveOne(a,changeNews(a,i,entry,{...entry,read:!entry.read}),entry.read?'已恢复为未读':'已标为已读');}
        finally{target.disabled=false;}
      }
    });
    rows();
  }
  window.Extras = {mail, news, refresh, editNews, category};
})();

