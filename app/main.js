const {app,BrowserWindow}=require('electron'),path=require('node:path')
app.setPath('userData',path.join(app.getPath('appData'),'Rank500'))
let w
if(!app.requestSingleInstanceLock())app.quit()
else {
app.on('second-instance',()=>w?.focus())
app.whenReady().then(()=>{
w=new BrowserWindow({fullscreen:true,autoHideMenuBar:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
w.removeMenu()
w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
w.webContents.on('will-navigate',e=>e.preventDefault())
w.loadFile('index.html')
})
}
