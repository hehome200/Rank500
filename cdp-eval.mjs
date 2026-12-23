import {spawn} from 'node:child_process'
import fs from 'node:fs'
const [url, outFile, waitMs='15000'] = process.argv.slice(2)
const port = 9337
const profile = process.env.CDP_PROFILE || '/home/hehome200/.local/share/1tistory/operator/session-temp/codebuddy-source-owner/rank500-20261222/.chrome-profile'
const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1920,1080',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'about:blank'], {stdio:'ignore'})
const sleep = ms => new Promise(r=>setTimeout(r,ms))
async function getWs(){ for(let i=0;i<50;i++){ try{ const r=await fetch(`http://127.0.0.1:${port}/json/list`); const j=await r.json(); const p=j.find(x=>x.type==='page'); if(p) return p.webSocketDebuggerUrl }catch{} await sleep(200)} throw Error('no chrome') }
const ws = new WebSocket(await getWs())
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej})
let id=0; const pending=new Map()
ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id&&pending.has(m.id)){pending.get(m.id)(m); pending.delete(m.id)}}
function send(method,params={}){return new Promise(res=>{const i=++id; pending.set(i,res); ws.send(JSON.stringify({id:i,method,params}))})}
async function evalJs(expr){const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true}); return r.result?.result?.value ?? r.result?.exceptionDetails?.text ?? null}
try{
  await send('Page.enable'); await send('Runtime.enable')
  await send('Page.navigate',{url})
  const deadline=Date.now()+Number(waitMs); let val=null
  while(Date.now()<deadline){ await sleep(300); val=await evalJs(`(document.getElementById('out')?.textContent)||''`); if(val && val!=='loading') break }
  fs.writeFileSync(outFile, String(val||'TIMEOUT'))
  console.log('WROTE', outFile, String(val||'').length)
}finally{ ws.close(); chrome.kill('SIGKILL') }
