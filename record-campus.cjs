const {chromium}=require('playwright-core'),fs=require('fs'),http=require('http'),cp=require('child_process'),path=require('path');
const dir='Campus-4K', origin='http://127.0.0.1:8000';
fs.mkdirSync(dir,{recursive:true});

const token='/'+require('crypto').randomUUID();
let encoder;
const server=http.createServer((req,res)=>{
 if(req.url!==token||req.headers.origin!==origin){res.writeHead(403).end();return}
 res.setHeader('Access-Control-Allow-Origin',origin);
 if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Headers','content-type');res.setHeader('Access-Control-Max-Age','7200');res.setHeader('Access-Control-Allow-Methods','POST');res.end();return}
 req.pipe(encoder.stdin,{end:false});req.on('end',()=>res.end('ok'));
});
async function run(){
 server.listen(0,'127.0.0.1');
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--disable-background-timer-throttling']});
 try{
 const p=await b.newPage({viewport:{width:3072,height:2160}});
 p.on('pageerror',console.error);p.on('console',m=>{if(['error','log'].includes(m.type()))console.log(m.text().slice(0,300))});
 await p.route('**/src/main.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('src/main.js','utf8')
 .replace('  animate();','  window.rig = cameraRig;').replace('antialias: true','antialias: false')
 .replace('height * 0.085','height * 0.125').replace('Math.max(1.88','Math.max(1.95')}));
 await p.route('**/OutputShader.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync('node_modules/three/examples/jsm/shaders/OutputShader.js','utf8').replace(/(#endif\s*)}(?=\x60)/,'$1 gl_FragColor.g += 1.0-gl_FragColor.a; gl_FragColor.a=1.0; }')}));
 await p.goto(origin);await p.waitForFunction(()=>window.initError||window.sceneReady?.(),null,{timeout:120000});
 await p.unrouteAll();
 await p.evaluate(()=>{
 if(window.initError)throw Error(window.initError);
 document.querySelector('#shoot-toggle').click();
 const {renderer,camera}=window.__viewer,target=window.rig.controls.target, radius=camera.position.distanceTo(target)/Math.SQRT2;
 camera.zoom=1.51;
 camera.updateProjectionMatrix();
 const slider=document.querySelector('#shoot-progress');
 slider.value=100;
 slider.dispatchEvent(new Event('input'));
 const hall=window.__viewer.scene.getObjectByName('新食堂'); if(!hall)throw Error('C-1 missing'); const gl=renderer.getContext(), pixels=new Uint8Array(3072*2160*4);
 // Measure all four diagonal views before starting the encoder.
 for(let angle=0;angle<360;angle+=45){
   const a=angle*Math.PI/180;
   camera.position.set(radius*Math.sin(a),radius,radius*Math.cos(a)).add(target);
   camera.lookAt(target);
   renderAt(15,false,true,true);
   gl.readPixels(0,0,3072,2160,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   let left=3072,right=0,top=2160,bottom=0;
   for(let y=0;y<2160;y+=2)for(let x=0;x<3072;x+=2){
     if(pixels[(y*3072+x)*4+1]>248)continue;
     left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   console.log('margins '+angle+' '+[left,3072-right,top,2160-bottom]);
   if(Math.min(left,3072-right,top,2160-bottom)<30||right<=left)throw Error('check framing');
 }
 window.recordClip=async(url,count)=>{
 let start=performance.now();
 for(let i=-8;i<count;i++){
 const a=(30-i/10)*Math.PI/180;
 camera.position.set(radius*Math.sin(a),radius,radius*Math.cos(a)).add(target);camera.lookAt(target);
 renderAt(15,false,i===-8,true);
 if(i<0)continue; if(!hall.visible||!hall.children[0].visible)throw Error('C-1 hidden');
 if(gl.isContextLost())throw Error('lost GPU');
 if(i===0)gl.readPixels(0,0,3072,2160,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 if(i===0)console.log('corner '+pixels.slice(0,4));
 if(pixels[1]<250)throw Error('missing green');
 const res=await fetch(url,{method:'POST',body:await new Promise(resolve=>renderer.domElement.toBlob(resolve,'image/jpeg',0.99))});
 if(!res.ok)throw Error('write failed');
 if(i===10||i%300===99)console.log((i+1)+' frames '+Math.round((performance.now()-start)/1000)+'s');
 }
 };
 });
 {
 const name='FSVC-Complete-C1-4K60', count=3600;
 const file=path.join(dir,name+'.mp4');
 if(fs.existsSync(file))throw Error('File exists');
 const out=path.join(dir,name+'.partial.mp4');
 const codec='-c:v libx264 -preset veryfast -crf 12';
 console.log(name,codec);
 encoder=cp.spawn('ffmpeg',('-y -loglevel error -f image2pipe -vcodec mjpeg -framerate 60 -i pipe:0 -vf scale=in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv,format=yuv420p,pad=3840:2160:384:0,fillborders=left=384:right=384:mode=smear -colorspace bt709 -color_primaries bt709 -color_trc bt709 '+codec+' -g 30 -movflags +faststart').split(' ').concat(out),{stdio:['pipe','ignore','inherit'],windowsHide:true});
 const done=new Promise(resolve=>encoder.on('close',code=>{if(code)server.closeAllConnections();resolve(code)}));
 await p.evaluate(args=>window.recordClip(...args),['http://127.0.0.1:'+server.address().port+token,count]);
 encoder.stdin.end();if(await done)throw Error('encoding failed');fs.renameSync(out,file);console.log(file);
 }
 }finally{encoder?.stdin.end();server.close();await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})



