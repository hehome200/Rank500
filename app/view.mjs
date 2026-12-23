const $=s=>document.querySelector(s),box=$('section'),dlg=$('dialog'),input=$('main input'),year=$('dialog input'),msg=t=>$('dialog strong').textContent=t
const cats=['民营企业500强榜单','制造业民营企业\n500强榜单','服务业民营企业\n100强榜单','分析报告']
let data={},draft={},c=0,y,db,token=0,doc,pg=1,zoom=1,selected
function add(el,tag,text){let n=document.createElement(tag);n.textContent=text;el.append(n);return n}
function btn(el,t,fn,on=false){let b=add(el,'button',t);b.onclick=fn;b.classList.toggle('on',on);b.style.whiteSpace='pre-line';return b}
const years=(d,i)=>Object.keys(d).filter(k=>d[k][i])
function manage(){
draft=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.slice()]))
year.value=Math.max(new Date().getFullYear(),...Object.keys(data).map(k=>+k+1))
msg('');grid();dlg.showModal()
}
function grid(){
let div=$('dialog div');div.replaceChildren()
if(!Object.keys(draft).length){add(div,'h2','请先添加年份，再上传榜单和报告');return}
let t=add(div,'table',''),h=add(t,'tr','')
for(let s of ['年份',...cats])add(h,'th',s)
for(let k of Object.keys(draft).reverse()){
let tr=add(t,'tr',''),td=add(tr,'td',k+' ')
btn(td,'移除',()=>{if(confirm('移除 '+k+' 年全部内容？保存后生效。')){delete draft[k];grid()}})
cats.forEach((_,i)=>{
let cell=add(tr,'td',''),f=draft[k][i]
if(f){add(cell,'small',f.name);add(cell,'em',f.rows?(f.rows.length-1)+' 行':'PDF')}
btn(cell,f?'替换':i===3?'＋ PDF':'＋ XLSX/PDF',()=>{selected=[k,i];input.accept=i===3?'.pdf':'.xlsx,.xls,.pdf';input.value='';input.click()})
if(f)btn(cell,'删除',()=>{if(confirm('删除 '+k+' 年的 '+f.name+'？保存后生效。')){draft[k][i]=null;grid()}})
})
}}
$('#add').onclick=()=>{let k=year.value;if(!/^\d{4}$/.test(k)||+k<1000||draft[k])return msg('请输入未使用的四位年份');draft[k]=[null,null,null,null];year.value=+k+1;msg('');grid()}
let pdf
async function openPDF(f,watch=false){
pdf??=await import('./pdf.min.mjs')
pdf.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
let task=pdf.getDocument({data:new Uint8Array(await f.arrayBuffer()),cMapUrl:new URL('cmaps/',location.href).href,cMapPacked:true,standardFontDataUrl:new URL('standard_fonts/',location.href).href,wasmUrl:new URL('wasm/',location.href).href,isEvalSupported:false});if(watch)loading=task;return task.promise
}
input.onchange=async()=>{
let f=input.files[0];if(!f)return
let [k,i]=selected;dlg.inert=true;msg('正在检查文件…')
try{
let ext=(f.name.match(/\.([^.]+)$/)?.[1]||'').toLowerCase()
if(i===3&&ext!=='pdf')throw Error('请选择 PDF')
if(ext==='pdf'){
let p=await openPDF(f);await p.getPage(1);await p.destroy()
draft[k][i]={name:f.name,file:f}
}else{
const head=new Uint8Array(await f.slice(0,8).arrayBuffer())
if(!((ext==='xlsx'&&head[0]===0x50&&head[1]===0x4b)||(ext==='xls'&&head.join()===[0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1].join())))throw Error('请选择 XLSX、XLS 或 PDF')
let wb=XLSX.read(await f.arrayBuffer(),{sheets:0}),rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,blankrows:false,defval:''})
while(rows.length&&rows[0].filter(Boolean).length<2)rows.shift()
if(rows.length<2)throw Error('第一张工作表缺少表头或数据')
draft[k][i]={name:f.name,rows}
}grid();msg('已导入，尚未保存')
}catch(e){console.error(String(e));msg('导入失败，请检查格式、内容或加密状态')}finally{dlg.inert=false}
}
$('#save').onclick=()=>{
let tx=db.transaction('program','readwrite');tx.onabort=()=>{dlg.inert=false;msg('保存失败，请检查磁盘空间')}
tx.oncomplete=()=>{data=draft;dlg.inert=false;dlg.close();if(!cats.some((_,i)=>years(data,i).length)){manage();msg('已保存，上传文件后即可播放')}else show()}
dlg.inert=true;tx.objectStore('program').put(draft,'current')
}
function cancel(){if(cats.some((_,i)=>years(data,i).length))dlg.close();else manageReset()}
function manageReset(){dlg.close();manage()}
$('#cancel').onclick=cancel;dlg.oncancel=e=>{e.preventDefault();if(!dlg.inert)cancel()}
document.onkeydown=e=>{if(e.ctrlKey&&e.shiftKey&&e.code==='KeyM'&&!dlg.open){e.preventDefault();manage()}}
let loading,painting,render=0,delay,resize,frame
const bar=$('aside')
function fitYears(){
if(!bar.children.length)return
let available=bar.parentElement.clientWidth
let full=bar.children.length*(parseFloat(getComputedStyle(bar).fontSize)*4.65+parseFloat(getComputedStyle(bar).columnGap))<=available
$('#prev').hidden=$('#next').hidden=full
bar.classList.toggle('short',bar.children.length<5)
let gap=parseFloat(getComputedStyle(bar).columnGap),width=bar.clientWidth-2*parseFloat(getComputedStyle(bar).paddingLeft)
let count=Math.max(1,Math.min(bar.children.length,Math.floor((width+gap)/(parseFloat(getComputedStyle(bar).fontSize)*4.65+gap))))
if(full)count=bar.children.length;let unit=(width+gap)/count
for(let b of bar.children)b.style.flex='0 0 '+(unit-gap-.1)+'px'
let idx=Array.from(bar.children).findIndex(b=>b.classList.contains('on'))
let first=Math.round(bar.scrollLeft/unit)
bar.scrollLeft=Math.max(0,Math.min(first,idx),idx-count+1)*unit
bar.dataset.step=unit*count
}
new ResizeObserver(fitYears).observe(bar)
for(let [name,dir] of [['prev',-1],['next',1]])$('#'+name).onclick=()=>bar.scrollBy({left:dir*Number(bar.dataset.step),behavior:'smooth'})
bar.onwheel=e=>{if(e.deltaY)bar.scrollLeft+=e.deltaY}
function show(){
if(!years(data,c).length)c=cats.findIndex((_,i)=>years(data,i).length)
let list=years(data,c);if(!list.includes(y))y=list.at(-1)
if(!$('nav').children.length)cats.forEach((s,i)=>{
 const paths=['M4 27V15H10V27M13 27V5H19V27M22 27V10H28V27M2 27H30','M3 27V14L12 8V15L21 9V15H24V4H28V27ZM8 21H10M15 21H17M22 21H24','M4 13H28M6 13V26M26 13V26M3 27H29M4 10L16 4L28 10M12 17V22M20 17V22','M6 3H20L27 10V29H6ZM20 3V10H27M11 15H21M11 20H21M11 25H17']
 const b=btn($('nav'),'',()=>{if(c!==i){c=i;show()}})
 b.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+paths[i]+'" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
 const label=add(b,'span',['民营企业','制造业民营企业','服务业民营企业','分析报告'][i])
 if(i<3)add(label,'small',i===2?'100强榜单':'500强榜单')
})
Array.from($('nav').children).forEach((b,i)=>{b.disabled=!years(data,i).length;b.classList.toggle('on',i===c)})
if(bar.dataset.keys!==list.join()){
bar.dataset.keys=list.join();bar.replaceChildren()
list.forEach(k=>btn(bar,k,()=>{if(k!==y){y=k;show()}}))
}
for(let b of bar.children)b.classList.toggle('on',b.textContent===y)
let id=++token,f=data[y][c];++render;clearTimeout(delay);clearTimeout(resize);cancelAnimationFrame(frame)
let isPdf=!!f.file
painting?.cancel();painting=null
if(loading)loading.destroy().catch(()=>{})
loading=doc=null;pg=1;zoom=1;box.replaceChildren();box.scrollTo(0,0)
$('output').textContent='';scale.textContent='＋';scale.hidden=!isPdf
fitYears()
box.classList.toggle('report',isPdf)
setTimeout(()=>{if(id===token&&!box.firstChild)box.textContent='正在加载 '+y+' 年…'},350)
delay=setTimeout(async()=>{
try{
if(isPdf){
let file=await f.file.arrayBuffer();if(id!==token)return;let d=await openPDF({arrayBuffer:()=>file},true)
if(id!==token){d.destroy().catch(()=>{});return}
doc=d;paint()
}else{
let rows=f.rows,cols=new Set()
for(let row of rows)row.forEach((v,i)=>{if(v!=null&&String(v).trim())cols.add(i)})
let keys=[...cols].sort((a,b)=>a-b)
box.replaceChildren()
let a=add(box,'article','');let title=add(a,'h1','');add(title,'span',y+'年');add(title,'b','中国'+cats[c].replace('\n',''))
let t=add(a,'table',''),i=0
if(keys.length===5)t.className='five';else if(keys.length===4)t.className='four'
function batch(){
if(id!==token)return
let fragment=document.createDocumentFragment(),end=Math.min(rows.length,i+Math.max(1,Math.floor(300/Math.max(1,keys.length))))
for(;i<end;i++){
let tr=add(fragment,'tr','');for(let k of keys)add(tr,i?'td':'th',rows[i][k]??'')
}
t.append(fragment)
if(i<rows.length)frame=requestAnimationFrame(batch)
}
batch()
}
box.animate([{opacity:.55},{opacity:1}],{duration:160})
}catch{if(id===token)box.textContent='文件无法打开，请重新导入'}
},65)
}
async function paint(){
painting?.cancel();let n=++render,d=doc
try{
let p=await d.getPage(pg),canvas=document.createElement('canvas'),width=box.clientWidth*.95*zoom,v=p.getViewport({scale:Math.min(3200,width*devicePixelRatio*1.3)/p.getViewport({scale:1}).width})
if(n!==render||doc!==d)return
canvas.width=v.width;canvas.height=v.height;canvas.style.width=width+'px'
painting=p.render({canvasContext:canvas.getContext('2d'),viewport:v});await painting.promise
if(n!==render||doc!==d)return
$('output').textContent=pg+' / '+d.numPages;box.replaceChildren(canvas);box.scrollTo(0,0)
}catch{if(n===render&&d===doc)box.textContent='页面加载失败'}
}
function move(dir){
if(doc&&(dir<0?box.scrollTop<2:box.scrollTop+box.clientHeight>=box.scrollHeight-2)){
let next=pg+dir;if(next>=1&&next<=doc.numPages){pg=next;paint()}
}else box.scrollBy({top:dir*box.clientHeight*.85,behavior:'smooth'})
}
$('#up').onclick=()=>move(-1);$('#down').onclick=()=>move(1)
let scale=btn($('footer'),'＋',()=>{if(doc){zoom=zoom===1?1.6:1;scale.textContent=zoom===1?'＋':'−';paint()}});scale.id='scale';scale.style.order=-1
window.onresize=()=>{clearTimeout(resize);resize=setTimeout(()=>{if(doc)paint()},160)}
let req=indexedDB.open('Rank500',1)
req.onupgradeneeded=()=>req.result.createObjectStore('program')
req.onerror=()=>alert('无法打开本地存储')
req.onsuccess=()=>{db=req.result;let r=db.transaction('program').objectStore('program').get('current');r.onsuccess=()=>bootstrap(r.result||{})}

for(const [id,name,angle] of [['up','向上翻页',0],['down','向下翻页',180],['prev','较早年份',-90],['next','较晚年份',90]]){
 const b=$('#'+id);b.setAttribute('aria-label',name)
 b.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" style="transform:rotate('+angle+'deg)" aria-hidden="true"><path d="M5 15L12 8L19 15" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2"/></svg>'
}
function bounds(){
 $('#prev').disabled=bar.scrollLeft<2
 $('#next').disabled=bar.scrollWidth-bar.clientWidth-bar.scrollLeft<2
 $('#up').disabled=box.scrollTop<2&&(!doc||pg===1)
 $('#down').disabled=box.scrollHeight-box.clientHeight-box.scrollTop<2&&(!doc||pg===doc.numPages)
}
bar.addEventListener('scroll',bounds);box.addEventListener('scroll',bounds)
let timer
new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(bounds,32)}).observe(box,{childList:true,subtree:true})
window.addEventListener('resize',()=>setTimeout(bounds,200))

async function bootstrap(old){
 data=old
 const revision='zhgs-2026-89e3dfe0'
 const start=()=>cats.some((_,i)=>years(data,i).length)?show():manage()
 const check=db.transaction('program').objectStore('program').get(revision)
 check.onsuccess=async()=>{
  if(check.result)return start()
  try{
   const seed=(await import('./annual.mjs')).default
   let conflicts=0
   for(const [yr,arr] of Object.entries(seed))arr.forEach((v,i)=>{if(v&&old[yr]?.[i])conflicts++})
   const replace=conflicts&&confirm('有 '+conflicts+' 个同年份同分类的文件。确定用中华工商时报数据替换这些文件？取消将保留原文件，只补空缺。')
   const merged=structuredClone(old)
   for(const [yr,arr] of Object.entries(seed)){
    merged[yr]??=[null,null,null,null]
    arr.forEach((item,i)=>{
     if(!item||(!replace&&merged[yr][i]))return
     if(i===3){
      const bytes=Uint8Array.from(atob(item.pdf),ch=>ch.charCodeAt(0))
      item={name:item.name,file:new File([bytes],item.name,{type:'application/pdf'})}
     }
     merged[yr][i]=item
    })
   }
   const tx=db.transaction('program','readwrite'),store=tx.objectStore('program')
   store.put(merged,'current');store.put(true,revision)
   tx.oncomplete=()=>{data=merged;start()}
   tx.onabort=()=>{alert('数据保存失败，请检查磁盘空间');start()}
  }catch(e){console.error(e);alert('无法读取年度数据，请检查 annual.mjs');start()}
 }
}
