'use strict';
function downloadCSV(data){
 if(!data.length)return toast('没有可导出的记录');
 let columns=uniq(['id',...visibleCols()]);
 const cell=v=>{let s=str(v);return '"'+(/^[\s]*[=+\-@]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'};
 const csv=[columns.map(k=>cell(labels[k])).join(','),...data.map(a=>columns.map(k=>cell(val(a,k))).join(','))].join('\r\n');
 let d=document.createElement('a');d.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));d.download=titleNow()+'-'+today()+'.csv';d.click();setTimeout(()=>URL.revokeObjectURL(d.href),4000)
}
function printRows(data){
 if(!data.length)return toast('没有可打印的记录');
 let el=modal('A4 横版 · 打印预览','<div class="grid gap" id="printCols">'+visibleCols().map((k,i)=>checkbox(k,labels[k],i<6)).join('')+'</div><div class="line gap"><span>最多 6 列</span><button id="printPage" class="flat push">仅当前页</button><button id="everything" class="tint">全部 '+data.length+' 条</button></div><div id="miniPrint"></div>'+bottom('打印 / 保存 PDF'),1150);
 let list=data.length>300&&!sel.size?chunk():data,html='';
 function build(){
  let cs=$$('#printCols input:checked').map(x=>x.dataset.f);html='';
  if(!cs.length||cs.length>6){$('#miniPrint').textContent='请选择 1 到 6 列';return}
  let pages=Math.ceil(list.length/14),size=Math.ceil(list.length/pages);
  for(let i=0;i<pages;i++){
   let batch=list.slice(i*size,(i+1)*size);
   html+='<article class="sheet"><div class="between"><h2>'+E(titleNow())+'</h2><strong>ClientBook　·　'+today()+'</strong></div><div class="printTable" style="grid-template-columns:'+cs.map(k=>k==='name'?'1.6fr':'1fr').join(' ')+';grid-template-rows:10mm repeat('+batch.length+',minmax(0,1fr))">'+cs.map(k=>'<strong>'+E(labels[k])+'</strong>').join('')+batch.map(a=>cs.map(k=>'<div><span>'+E(val(a,k)||'—')+'</span></div>').join('')).join('')+'</div><div class="between muted"><span>共 '+list.length+' 条企业记录</span><span>'+(i+1)+' / '+pages+'</span></div></article>'
  }
  $('#miniPrint').innerHTML=html
 }
 $('#printPage').onclick=()=>{list=chunk();build()};$('#everything').onclick=()=>{list=data;build()};$('#printCols').onchange=build;build();
 bindSave(el,()=>{if(!html)return toast('请核对列数');$('#printview').innerHTML=html;$('#printview').hidden=false;window.print();$('#printview').hidden=true;$('#printview').replaceChildren()})
}

