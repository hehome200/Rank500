import {spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT='/home/hehome200/.local/share/1tistory/operator/session-temp/codebuddy-source-owner/rank500-20261222'
const SITE=path.join(ROOT,'testsite')
const HTTP_PORT=8795, CDP_PORT=9339
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const results=[]
function check(name,ok,detail=''){results.push({name,ok,detail});console.log((ok?'PASS':'FAIL'),name,detail||'')}

const server=spawn('python3',['-m','http.server',String(HTTP_PORT),'--bind','127.0.0.1','--directory',SITE],{stdio:'ignore'})

async function startChrome(profile){
  const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1920,1080',`--remote-debugging-port=${CDP_PORT}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore'})
  let wsUrl
  for(let i=0;i<60;i++){
    try{const r=await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);const j=await r.json();const p=j.find(x=>x.type==='page');if(p){wsUrl=p.webSocketDebuggerUrl;break}}catch{}
    await sleep(200)
  }
  if(!wsUrl) throw Error('chrome did not start')
  const ws=new WebSocket(wsUrl)
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej})
  let id=0;const pending=new Map();const errors=[]
  ws.onmessage=e=>{
    const m=JSON.parse(e.data)
    if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}
    if(m.method==='Runtime.exceptionThrown'){errors.push(m.params.exceptionDetails?.text||'exception')}
  }
  const send=(method,params={})=>new Promise(res=>{const i=++id;pending.set(i,res);ws.send(JSON.stringify({id:i,method,params}))})
  const evaluate=async(expr)=>{
    const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true})
    if(r.result?.exceptionDetails) throw Error('page eval error: '+(r.result.exceptionDetails.exception?.description||r.result.exceptionDetails.text))
    return r.result?.result?.value
  }
  await send('Page.enable');await send('Runtime.enable')
  const waitFor=async(expr,timeout=30000,label='condition')=>{
    const end=Date.now()+timeout
    let last
    while(Date.now()<end){
      try{last=await evaluate(expr);if(last)return last}catch(e){last=e.message}
      await sleep(250)
    }
    throw Error('timeout waiting '+label+' last='+JSON.stringify(last))
  }
  const navigate=async(url)=>{
    await send('Page.navigate',{url})
    await sleep(300)
  }
  const reload=async()=>{await send('Page.reload');await sleep(300)}
  const screenshot=async(file)=>{
    const r=await send('Page.captureScreenshot',{format:'png'})
    fs.writeFileSync(file,Buffer.from(r.result.data,'base64'))
  }
  return {chrome,send,evaluate,waitFor,navigate,reload,screenshot,errors,close:()=>{try{ws.close()}catch{};chrome.kill('SIGKILL')}}
}

const openManage=`(async()=>{document.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,shiftKey:true,code:'KeyM'}));await new Promise(r=>setTimeout(r,100));return document.querySelector('dialog').open})()`
const waitApp=`(()=>{const s=document.querySelector('section');return document.querySelectorAll('nav button').length===4&&s&&s.firstChild&&!s.textContent.includes('正在加载')})()`
const rowText=(year)=>`(()=>{const tr=[...document.querySelectorAll('dialog table tr')].find(r=>r.children[0]?.textContent.trim().startsWith('${year}'));return tr?[...tr.children].map(td=>td.textContent.replace(/\\s+/g,' ').trim()):null})()`
const uploadJs=(year,cat,url,name)=>`(async()=>{
 const tr=[...document.querySelectorAll('dialog table tr')].find(r=>r.children[0]?.textContent.trim().startsWith('${year}'));
 const cell=tr.children[${cat+1}];
 const btn=[...cell.querySelectorAll('button')].find(b=>b.textContent.includes('＋')||b.textContent==='替换');
 btn.click();
 const res=await fetch('${url}');if(!res.ok)throw Error('fetch ${url} '+res.status);
 const blob=await res.blob();
 const dt=new DataTransfer();dt.items.add(new File([blob],'${name}',{type:'${name.endsWith('.pdf')?'application/pdf':'application/octet-stream'}'}));
 const input=document.querySelector('main input');
 input.files=dt.files;
 input.dispatchEvent(new Event('change'));
 for(let i=0;i<400;i++){await new Promise(r=>setTimeout(r,100));const m=document.querySelector('dialog strong').textContent;if(m==='已导入，尚未保存'||m.startsWith('导入失败'))return m}
 return 'timeout:'+document.querySelector('dialog strong').textContent;
})()`

try{
  // ---------- Phase A: v1.1 fresh ----------
  const A=await startChrome(path.join(ROOT,'.chrome-v11-fresh'))
  try{
    await A.navigate(`http://127.0.0.1:${HTTP_PORT}/app/index.html`)
    await A.waitFor(waitApp,60000,'v1.1 initial seed')
    check('v1.1 首次启动种子数据加载', await A.evaluate(`document.querySelector('aside button.on')?.textContent`), await A.evaluate(`document.querySelector('aside button.on')?.textContent`))
    const pText=await A.evaluate(`document.querySelector('dialog p').textContent`)
    check('管理说明含PDF与升级保留提示', pText.includes('XLSX / PDF')&&pText.includes('升级程序不会清除'), pText)

    await A.evaluate(openManage)
    await A.waitFor(`document.querySelector('dialog').open`,5000,'manage open')
    await A.evaluate(`(()=>{const i=document.querySelector('dialog input');i.value='2015';document.querySelector('#add').click()})()`)
    await A.waitFor(`!!${rowText(2015)}`,5000,'2015 row')
    check('添加2015年份', true)

    let m=await A.evaluate(uploadJs(2015,0,'/testdata/2018%E6%A6%9C%E5%8D%95.pdf','2018中国民营企业500强榜单.pdf'))
    check('榜单分类上传PDF成功', m==='已导入，尚未保存', m)
    let rt=await A.evaluate(rowText(2015))
    check('管理页显示PDF状态', rt[1].includes('2018中国民营企业500强榜单.pdf')&&rt[1].includes('PDF'), rt.join(' | '))

    m=await A.evaluate(uploadJs(2015,1,'/testdata/2026%E6%A6%9C%E5%8D%95.xlsx','2026榜单.xlsx'))
    check('榜单分类上传XLSX仍可用', m==='已导入，尚未保存', m)
    rt=await A.evaluate(rowText(2015))
    check('XLSX显示行数', rt[2].includes('500 行'), rt.join(' | '))

    m=await A.evaluate(uploadJs(2015,2,'/testdata/2023%E6%A6%9C%E5%8D%95.xls','2023榜单.xls'))
    check('榜单分类上传XLS可用', m==='已导入，尚未保存', m)

    m=await A.evaluate(uploadJs(2015,3,'/testdata/2026%E6%8A%A5%E5%91%8A.pdf','2026报告.pdf'))
    check('分析报告上传PDF仍可用', m==='已导入，尚未保存', m)
    rt=await A.evaluate(rowText(2015))
    check('2015行四项齐全', rt[1].includes('PDF')&&rt[2].includes('500 行')&&rt[3].includes('500 行')&&rt[4].includes('PDF'), rt.join(' | '))
    await A.screenshot(path.join(ROOT,'shot-manage.png'))

    await A.evaluate(`document.querySelector('#save').click()`)
    await A.waitFor(`!document.querySelector('dialog').open`,10000,'dialog closed')
    await A.waitFor(waitApp,15000,'show after save')
    // switch to 2015 in category 0 (500强 PDF)
    await A.evaluate(`(()=>{const b=[...document.querySelectorAll('aside button')].find(b=>b.textContent==='2015');b.click()})()`)
    await A.waitFor(`document.querySelector('output').textContent.startsWith('1 / ')`,30000,'pdf view first page')
    const pdfState=await A.evaluate(`({out:document.querySelector('output').textContent,canvas:!!document.querySelector('section canvas'),canvasW:document.querySelector('section canvas')?.width||0,report:document.querySelector('section').classList.contains('report'),scaleHidden:document.querySelector('#scale').hidden,title:document.querySelector('section').textContent.slice(0,30)})`)
    check('榜单PDF在播放页渲染', pdfState.out==='1 / 48'&&pdfState.canvas&&pdfState.canvasW>0&&pdfState.report&&!pdfState.scaleHidden, JSON.stringify(pdfState))
    await A.screenshot(path.join(ROOT,'shot-pdf-list.png'))

    // zoom
    const w1=pdfState.canvasW
    await A.evaluate(`document.querySelector('#scale').click()`)
    await A.waitFor(`document.querySelector('#scale').textContent==='−'`,5000,'zoom label')
    await sleep(700)
    const w2=await A.evaluate(`document.querySelector('section canvas')?.width||0`)
    check('PDF缩放按钮可用', w2>w1, `${w1} -> ${w2}`)
    // page next
    await A.evaluate(`(()=>{const s=document.querySelector('section');s.scrollTop=s.scrollHeight;document.querySelector('#down').click()})()`)
    await A.waitFor(`document.querySelector('output').textContent.startsWith('2 / ')`,15000,'page 2')
    check('PDF翻页可用', true, await A.evaluate(`document.querySelector('output').textContent`))

    // nav to category 1 xlsx table for 2015
    await A.evaluate(`document.querySelectorAll('nav button')[1].click()`)
    await A.waitFor(`/2015/.test(document.querySelector('section h1')?.textContent||'')&&document.querySelectorAll('section table tr').length>100`,15000,'xlsx table view')
    check('2015制造业表格视图正常', true, await A.evaluate(`document.querySelector('section h1').textContent`))
    // back to category 0 PDF
    await A.evaluate(`document.querySelectorAll('nav button')[0].click()`)
    await A.waitFor(`document.querySelector('output').textContent.startsWith('1 / ')`,20000,'pdf again')
    check('切回PDF正常', true)

    // reload persistence
    await A.reload()
    await A.waitFor(waitApp,60000,'reload app')
    const yearsAfter=await A.evaluate(`[...document.querySelectorAll('aside button')].map(b=>b.textContent)`)
    check('刷新后2015数据保留', yearsAfter.includes('2015'), yearsAfter.join(','))
    await A.evaluate(`(()=>{const b=[...document.querySelectorAll('aside button')].find(b=>b.textContent==='2015');b.click()})()`)
    await A.waitFor(`document.querySelector('output').textContent.startsWith('1 / 48')`,30000,'reload pdf')
    check('刷新后2015榜单PDF可直接打开', true)
    await A.evaluate(openManage)
    await A.waitFor(`document.querySelector('dialog').open`,5000,'manage reopen')
    await sleep(200)
    rt=await A.evaluate(rowText(2015))
    check('刷新后管理页数据保留', rt&&rt[1].includes('PDF')&&rt[2].includes('500 行')&&rt[4].includes('2026报告.pdf'), rt?.join(' | '))
    const marker=await A.evaluate(`new Promise((res,rej)=>{const q=indexedDB.open('Rank500');q.onsuccess=()=>{const db=q.result;const r=db.transaction('program').objectStore('program').get('zhgs-2026-89e3dfe0');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}})`)
    check('种子revision标记保持不变', marker===true, String(marker))
    check('v1.1页面无JS异常', A.errors.length===0, A.errors.join(';'))
  } finally { A.close() }

  // ---------- Phase B: v1.0 -> v1.1 upgrade keeps data ----------
  const B=await startChrome(path.join(ROOT,'.chrome-upgrade'))
  try{
    await B.navigate(`http://127.0.0.1:${HTTP_PORT}/v10/index.html`)
    await B.waitFor(waitApp,60000,'v1.0 initial seed')
    await B.evaluate(openManage)
    await B.waitFor(`document.querySelector('dialog').open`,5000,'v1.0 manage open')
    await B.evaluate(`(()=>{const i=document.querySelector('dialog input');i.value='2014';document.querySelector('#add').click()})()`)
    await B.waitFor(`!!${rowText(2014)}`,5000,'v1.0 2014 row')
    let m=await B.evaluate(uploadJs(2014,0,'/testdata/2026%E6%A6%9C%E5%8D%95.xlsx','v10已上传榜单.xlsx'))
    check('v1.0上传表格成功', m==='已导入，尚未保存', m)
    m=await B.evaluate(uploadJs(2014,3,'/testdata/2026%E6%8A%A5%E5%91%8A.pdf','v10已上传报告.pdf'))
    check('v1.0上传报告PDF成功', m==='已导入，尚未保存', m)
    await B.evaluate(`document.querySelector('#save').click()`)
    await B.waitFor(`!document.querySelector('dialog').open`,10000,'v1.0 saved')

    // upgrade: load v1.1 in same origin/profile
    await B.navigate(`http://127.0.0.1:${HTTP_PORT}/app/index.html`)
    await B.waitFor(waitApp,60000,'v1.1 after upgrade')
    const yearsAfter=await B.evaluate(`[...document.querySelectorAll('aside button')].map(b=>b.textContent)`)
    check('升级后2014已上传数据保留', yearsAfter.includes('2014'), yearsAfter.join(','))
    await B.evaluate(openManage)
    await B.waitFor(`document.querySelector('dialog').open`,5000,'upgraded manage open')
    await sleep(250)
    const rt=await B.evaluate(rowText(2014))
    check('升级后管理页显示原文件', rt&&rt[1].includes('v10已上传榜单.xlsx')&&rt[1].includes('500 行')&&rt[4].includes('v10已上传报告.pdf'), rt?.join(' | '))
    // upload a PDF into previously xlsx category on upgraded app and save
    let m2=await B.evaluate(uploadJs(2014,1,'/testdata/2018%E6%A6%9C%E5%8D%95.pdf','升级后新增PDF.pdf'))
    check('升级后可继续添加PDF榜单', m2==='已导入，尚未保存', m2)
    await B.evaluate(`document.querySelector('#save').click()`)
    await B.waitFor(`!document.querySelector('dialog').open`,10000,'upgraded saved')
    await B.reload()
    await B.waitFor(waitApp,60000,'upgraded reload')
    const navDisabled=await B.evaluate(`[...document.querySelectorAll('nav button')].map(b=>b.disabled)`)
    check('升级后全部类别可用且持久化', navDisabled.every(x=>!x), JSON.stringify(navDisabled))
    const marker=await B.evaluate(`new Promise((res,rej)=>{const q=indexedDB.open('Rank500');q.onsuccess=()=>{const db=q.result;const r=db.transaction('program').objectStore('program').get('zhgs-2026-89e3dfe0');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}})`)
    check('升级后revision标记不变', marker===true, String(marker))
    check('升级测试无JS异常', B.errors.length===0, B.errors.join(';'))
  } finally { B.close() }
} catch(e){
  console.error('TEST ERROR', e.stack||e)
  process.exitCode=1
} finally {
  server.kill('SIGKILL')
}
const failed=results.filter(r=>!r.ok)
console.log(`\nSUMMARY total=${results.length} pass=${results.length-failed.length} fail=${failed.length}`)
if(failed.length) process.exitCode=1
