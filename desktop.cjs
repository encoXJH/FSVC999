const {app,BrowserWindow,dialog}=require('electron');
const path=require('node:path');
let server,win;
app.setName('工地频道');
if(!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{win?.restore();win?.focus();});
  app.on('window-all-closed',()=>app.quit());
  app.on('before-quit',()=>server?.close());
  app.whenReady().then(async()=>{
    process.env.PORT='18889';
    process.env.GAME_TTS_CACHE=path.join(app.getPath('userData'),'voice-cache');
    const local=await import('./server.mjs');
    server=local.server;
    if(!await local.ready) throw new Error('本地端口 18889 不可用，请关闭占用端口的程序。');
    const origin='http://127.0.0.1:18889';
    win=new BrowserWindow({width:1440,height:900,minWidth:960,minHeight:600,show:false,
      backgroundColor:'#071419',icon:path.join(__dirname,'assets/favicon-180.png'),
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false}});
    win.removeMenu();
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',(e,url)=>{if(new URL(url).origin!==origin)e.preventDefault();});
    win.webContents.session.setPermissionRequestHandler((_,permission,cb)=>cb(permission==='fullscreen'));
    win.webContents.on('before-input-event',(e,input)=>{
      if(input.type==='keyDown' && input.key==='F11' && !input.isAutoRepeat){
        e.preventDefault();win.setFullScreen(!win.isFullScreen());
      }
    });
    win.once('ready-to-show',()=>{win.maximize();win.show();});
    await win.loadURL(origin+'/');
  }).catch(e=>{dialog.showErrorBox('工地频道',e.message);app.quit();});
}
