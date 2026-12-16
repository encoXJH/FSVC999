import {cpSync,existsSync,mkdirSync,renameSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const target=resolve('交付','工地频道');
const runtime=resolve(process.argv[2]||'node_modules/electron/dist');
if(!existsSync(join(runtime,'electron.exe')))throw Error('请提供已解压的 Windows x64 Electron 运行时目录');
const app=join(target,'resources/app');
mkdirSync(app,{recursive:true});
cpSync(runtime,target,{recursive:true,filter:p=>!p.endsWith('default_app.asar')});
renameSync(join(target,'electron.exe'),join(target,'工地频道.exe'));
for(const f of ['desktop.cjs','server.mjs','index.html','src','assets','node_modules/three','CREDITS.md']){
  cpSync(resolve(f),join(app,f),{recursive:true,filter:p=>!p.endsWith('debug.js')});
}
const {name,version,main,type}=JSON.parse(readFileSync('package.json','utf8'));
writeFileSync(join(app,'package.json'),JSON.stringify({name,version,main,type,productName:'工地频道'}));
console.log(target);
