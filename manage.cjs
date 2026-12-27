'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),crypto=require('crypto'),cp=require('child_process');
const root=fs.readFileSync(path.join(__dirname,'workshop.txt'),'utf8').trim(); assert(path.isAbsolute(root)&&path.basename(root)==='431960');
const ff=fs.readFileSync(path.join(__dirname,'ffmpeg.txt'),'utf8').trim();
const here=__dirname,local=f=>path.join(here,f),backup=local('backup');
const read=f=>fs.readFileSync(f),text=f=>read(f).toString('utf8').replace(/^\uFEFF/,'');
const mode=process.argv[2]||'watch';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const exists=fs.existsSync;
const recordsFile=path.join(backup,'records.json'),stateFile=local('state.json');
const records=exists(recordsFile)?JSON.parse(text(recordsFile)):{};
const state=exists(stateFile)?JSON.parse(text(stateFile)):{};
const pan=text(local('pan.js')),origin=text(local('scene.txt'));
const stats={changed:0,waiting:0,failed:0,checked:0};
function log(...a){console.log(new Date().toLocaleString('zh-CN'),...a)}
function safe(p){
 const st=fs.lstatSync(p,{throwIfNoEntry:false});
 if(st&&(st.isSymbolicLink()||(!st.isDirectory()&&(!st.isFile()||st.nlink!==1))))throw Error('跳过链接文件 '+p);
 return st;
}
function item(id,name){
 assert(/^\d+$/.test(id)&&/^(?:js\/slide\.js|[^\\\/:*?"<>|\x00-\x1f]+)$/.test(name)&&!/[. ]$/.test(name));
 const dir=path.join(root,id);safe(dir);if(name.includes('/'))safe(path.join(dir,'js'));
 const f=path.join(dir,name);safe(f);return f;
}
function temp(f){return f+'.mousepan-'+crypto.randomUUID()+'.tmp'}
function write(f,b){const t=temp(f);try{fs.writeFileSync(t,b,{flag:'wx'});fs.renameSync(t,f)}finally{if(exists(t))fs.unlinkSync(t)}}
function save(f,o){write(f,JSON.stringify(o,null,2))}
function chunk(fd,n,start){
 const b=Buffer.alloc(n);let pos=0;
 while(pos<n){const k=fs.readSync(fd,b,pos,n-pos,start+pos);if(!k)throw Error('文件尚未写完');pos+=k}
 return b;
}
function stream(f,start,end,fn){
 const fd=fs.openSync(f,'r');try{
 const b=Buffer.allocUnsafe(1024*1024);
 while(start<end){const n=fs.readSync(fd,b,0,Math.min(end-start,b.length),start);if(!n)throw Error('文件读取中断');fn(b.subarray(0,n));start+=n}
 }finally{fs.closeSync(fd)}
}
function digest(f){
 if(!exists(f))return null;
 const h=crypto.createHash('sha256');stream(f,0,fs.statSync(f).size,b=>h.update(b));return h.digest('hex');
}
function stamp(f){const s=safe(f);return s?[s.size,s.mtimeMs,s.ctimeMs].join(':'):'-'}
function checkSpace(f,n){const v=fs.statfsSync(f);if(v.bavail*v.bsize<n+1.5e9)throw Error('剩余空间不足，暂不处理')}
function active(id){return ['downloads','temp'].some(name=>exists(path.resolve(root,'../../',name,'431960',id)))}
function commit(id,name,t,expected){
 const key=id+'/'+name,f=item(id,name),r=records[key],old=digest(f),next=digest(t);
 assert(next);
 if(old===next)return false;
 if(expected!==undefined&&old!==expected)throw Error('内容在处理期间改变');
 if(name.startsWith('desktop-pan.')&&old&&(!r||r.modified!==old))throw Error('已存在同名自定义文件');
 if(active(id))throw Error('Steam 正在下载');
 const prior=r&&old===r.modified?r.previous:old;
 if(prior&&prior===old){
  const b=path.join(backup,prior);
  if(!exists(b)){
   checkSpace(backup,fs.statSync(f).size);
   const bt=temp(b);
   try{fs.copyFileSync(f,bt,fs.constants.COPYFILE_EXCL);assert.equal(digest(bt),prior);fs.renameSync(bt,b)}
   finally{if(exists(bt))fs.unlinkSync(bt)}
  }
  assert.equal(digest(b),prior);
 }
 if(digest(f)!==old||active(id))throw Error('文件正在更新');
 records[key]={previous:prior,modified:next};save(recordsFile,records);
 fs.renameSync(t,f);return true;
}
function install(id,name,b,expected){
 const t=temp(item(id,name));try{fs.writeFileSync(t,b,{flag:'wx'});return commit(id,name,t,expected)}finally{if(exists(t))fs.unlinkSync(t)}
}
function restore(){
 const blocked=new Set();
 const order=Object.keys(records).sort((a,b)=>Number(a.includes('/desktop-pan.'))-Number(b.includes('/desktop-pan.')));
 for(const key of order){
  const [id,...parts]=key.split('/'),name=parts.join('/'),r=records[key];
  try{
   if(!/^(scene\.pkg|scene\.json|project\.json|js\/slide\.js|desktop-pan\.(webm|html|js)|[^/\\]+\.html?)$/i.test(name))throw Error('文件名不匹配');
   const f=item(id,name);
   if(blocked.has(id)||!exists(f))continue;
   if(active(id))throw Error('正在下载');
   const old=digest(f);
   if(old===r.previous)continue;
   if(old!==r.modified)throw Error('文件后来有改动，保留现状');
   if(r.previous){
    assert(/^[a-f0-9]{64}$/.test(r.previous));const b=path.join(backup,r.previous);
    assert.equal(digest(b),r.previous);
    const t=temp(f);try{fs.copyFileSync(b,t,fs.constants.COPYFILE_EXCL);assert.equal(digest(t),r.previous);fs.renameSync(t,f)}finally{if(exists(t))fs.unlinkSync(t)}
   }else if(name.startsWith('desktop-pan.'))fs.unlinkSync(f);
   log('已还原',key);
  }catch(e){blocked.add(id);log('跳过还原',key,e.message)}
 }
 save(stateFile,{});log('还原完成，未还原项目数',blocked.size);if(blocked.size)process.exitCode=1;
}
function adjust(scene){
 const g=scene.general||{},proj=g.orthogonalprojection;
 if(!proj||g.cameraparallax||g.camerashake||g.zoom&&g.zoom!==1)return;
 const {width,height}=proj;
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height-width*9/16<=1)return;
 const layers=scene.objects.filter(o=>o.parent==null&&!o.sound&&o.origin);
 if(!layers.length||layers.some(o=>typeof o.origin!=='string'))return;
 if(!layers.some(o=>o.image&&typeof o.size==='string'&&Math.abs(parseFloat(o.size)-width)<1))return;
 for(const o of layers){
  const y=Number(o.origin.trim().split(/\s+/)[1]);assert(Number.isFinite(y));
  o.origin={value:o.origin,script:origin.replace('HEIGHT',height).replace('WIDTH',width).replace('BASEY',y)};
 }
 return Buffer.from(JSON.stringify(scene));
}
function sceneProject(id){
 const f=item(id,'scene.pkg');
 if(!exists(f)){
  const json=item(id,'scene.json');if(!exists(json))throw Error('缺少场景文件');
  const b=read(json),next=adjust(JSON.parse(b.toString().replace(/^\uFEFF/,'')));
  return next&&install(id,'scene.json',next,hash(b));
 }
 const mark=stamp(f),size=fs.statSync(f).size,fd=fs.openSync(f,'r');
 let n=0,head,start,end,bytes;
 try{
  const data=chunk(fd,Math.min(size,1024*1024),0);
  function int(){let x=data.readUInt32LE(n);n+=4;return x}
  function str(){const len=int();assert(len<4096&&n+len<=data.length);n+=len;return data.toString('utf8',n-len,n)}
  assert(/^PKGV\d+$/.test(str()));const count=int();assert(count<100000);
  const entries=Array.from({length:count},()=>({name:str(),index:n,offset:int(),size:int()}));
  const e=entries.find(a=>a.name==='scene.json');if(!e)return;
  assert(e.size<32*1024*1024);start=n+e.offset;end=start+e.size;assert(end<=size);
  bytes=adjust(JSON.parse(chunk(fd,e.size,start).toString().replace(/^\uFEFF/,'')));if(!bytes)return;
  head=data.subarray(0,n);
  for(const a of entries){
   assert(n+a.offset+a.size<=size);
   if(a===e)head.writeUInt32LE(bytes.length,a.index+4);
   else if(a.offset>=e.offset+e.size)head.writeUInt32LE(a.offset+bytes.length-e.size,a.index);
   else assert(a.offset+a.size<=e.offset);
  }
 }finally{fs.closeSync(fd)}
 checkSpace(path.dirname(f),size+bytes.length);
 const t=temp(f);
 try{
  const out=fs.openSync(t,'wx');
  try{
   const append=b=>{let at=0;while(at<b.length)at+=fs.writeSync(out,b,at,b.length-at)};
   append(head);stream(f,n,start,append);append(bytes);stream(f,end,size,append);
  }finally{fs.closeSync(out)}
  assert.equal(fs.statSync(t).size,size+bytes.length-(end-start));
  const expected=digest(f);if(mark!==stamp(f))throw Error('场景文件仍在改变');
  return commit(id,'scene.pkg',t,expected);
 }finally{if(exists(t))fs.unlinkSync(t)}
}
const inputs=['-nostdin','-hide_banner','-protocol_whitelist','file','-format_whitelist','mov,matroska,webm,avi,asf,flv,mpegts,mpeg'];
function probe(f){
 const p=cp.spawnSync(ff,[...inputs,'-i',f],{encoding:'utf8',windowsHide:true,timeout:20000});
 if(p.error)throw p.error;
 const s=p.stderr||'',m=s.match(/Video:.*?\b(\d{2,5})x(\d{2,5})\b/),d=s.match(/Duration: (\d+):(\d+):([\d.]+)/);
 if(!m||!d)throw Error('未识别视频尺寸或时长');
 const flip=/rotation of -?(90|270)\.0+ degrees/.test(s);
 return {width:Number(m[flip?2:1]),height:Number(m[flip?1:2]),duration:d.slice(1).reduce((a,v)=>a*60+Number(v),0),vp9:s.includes('Video: vp9')};
}
function original(id,j){
 if(j.file!=='desktop-pan.html')return j;
 const r=records[id+'/project.json'];if(!r||!r.previous)return j;
 assert(/^[a-f0-9]{64}$/.test(r.previous));return JSON.parse(text(path.join(backup,r.previous)));
}
function videoProject(id,j,pj,mark){
 const src=item(id,j.file),srcStamp=stamp(src);
 if(!/\.(mp4|m4v|mov|mkv|webm|avi|wmv|flv)$/i.test(j.file))return;
 if(!exists(src))throw Error('等待视频文件');
 const {width,height,duration}=probe(src);
 if(width*9>=height*16-16)return;
 const dst=item(id,'desktop-pan.webm'),t=temp(dst);
 checkSpace(path.dirname(dst),Math.max(fs.statSync(src).size,2500000*duration));
 log('正在转换视频',id,width+'x'+height);
 try{
  const args=[...inputs,'-n','-v','error','-i',src,'-map','0:v:0','-map','0:a:0?','-c:a','libopus','-b:a','160k','-c:v','libvpx-vp9','-threads','6','-tile-columns','2','-row-mt','1','-deadline','realtime','-cpu-used','7','-b:v',width>1400?'20M':'9M','-crf','18','-g','120','-f','webm',t];
  cp.execFileSync(ff,args,{windowsHide:true,timeout:14400000,stdio:['ignore','ignore','pipe']});
  const test=probe(t);assert(test.vp9&&test.width===width&&test.height===height&&Math.abs(duration-test.duration)<.6);
  if(stamp(src)!==srcStamp||digest(pj)!==mark||active(id))throw Error('视频已更新，稍后再试');
  commit(id,'desktop-pan.webm',t);
  install(id,'desktop-pan.js',Buffer.from(pan));
  install(id,'desktop-pan.html',read(local('video.html')));
  j.type='web';j.file='desktop-pan.html';j.general=j.general||{};j.general.properties=j.general.properties||{};
  j.general.properties.panvolume={type:'slider',text:'视频音量',min:0,max:100,value:0,order:1};
  install(id,'project.json',Buffer.from(JSON.stringify(j,null,2)),mark);
  return true;
 }finally{if(exists(t))fs.unlinkSync(t)}
}
function webProject(id,j){
 if(id==='884307090'){
  const f=item(id,'js/slide.js'),b=read(f),s=b.toString();
  if(!s.includes('DesktopPanV2')&&s.includes('$.backstretch('))return install(id,'js/slide.js',Buffer.concat([b,Buffer.from('\n'+pan)]),hash(b));
  return;
 }
 if(!j.file||!/^[^/\\]+\.html?$/i.test(j.file)||j.file==='desktop-pan.html')return;
 const f=item(id,j.file);
 if(!exists(f)||fs.statSync(f).size>3000000)return;
 const b=read(f),s=b.toString();
 if(!Buffer.from(s).equals(b)||/DesktopPanV2|<canvas\b|webgl|spine-webgl|live2d|parallax|content-security-policy/i.test(s))return;
 if(!/<(?:img|video)\b|background(-image)?\s*:|backstretch/i.test(s)||!/<\/body\s*>/i.test(s))return;
 const insert='\n<script>\n'+pan+'\n'+text(local('cover.js'))+'\n</script>\n';
 return install(id,j.file,Buffer.from(s.replace(/<\/body\s*>/i,x=>insert+x)),hash(b));
}
function project(id){
 const pj=item(id,'project.json');if(!exists(pj))return {sign:'none'};
 if(safe(pj).size>8e6)throw Error('项目配置过大');
 const j=JSON.parse(text(pj)),orig=original(id,j),type=String(orig.type||'').toLowerCase();
 const files=[pj],add=f=>files.push(item(id,f));
 if(type==='scene'){add('scene.pkg');add('scene.json')}
 if(id==='884307090')add('js/slide.js');
 if((type==='video'||type==='web')&&orig.file&&/^[^\/\\:]+$/.test(orig.file))add(orig.file);
 if(j.file==='desktop-pan.html')for(const f of ['desktop-pan.html','desktop-pan.webm','desktop-pan.js'])add(f);
 return {pj,j,orig,type,sign:files.map(stamp).join(';'),source:type==='video'?stamp(files[1]):'',mark:hash(read(pj))};
}
function processOne(id,p,prev){
 const {j,orig,type,pj,mark}=p;
 if(!j)return;
 if(type==='scene')return sceneProject(id);
 if(type==='video'){
  if(j.file==='desktop-pan.html'&&['desktop-pan.html','desktop-pan.webm','desktop-pan.js'].every(n=>exists(item(id,n)))&&(!prev||prev.source===p.source))return;
  return videoProject(id,orig,pj,mark);
 }
 if(type==='web')return webProject(id,j);
}
function run(){
 fs.mkdirSync(backup,{recursive:true});
 if(!exists(root))throw Error('Steam 库暂不可用');
 if(mode==='restore')return restore();
 const ids=fs.readdirSync(root).filter(id=>/^\d{1,20}$/.test(id));
 const pending=[];
 for(const id of ids){
  if(exists(local('paused'))||exists(local('stop')))break;
  try{
   const p=project(id),prev=state[id];
   if(!p.j)continue;
   if(mode!=='scan'&&prev&&prev.sign===p.sign&&!prev.failed)continue;
   if(prev&&prev.failed&&prev.sign===p.sign&&prev.retry>Date.now()&&mode!=='scan'){stats.failed++;continue}
   if(active(id)){stats.waiting++;continue}
   pending.push({id,p,prev});
  }catch(e){stats.failed++;log('暂时跳过',id,e.message)}
 }
 if(pending.length){log('等待文件稳定，候选项目',pending.length);Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,12000)}
 for(const {id,p,prev} of pending.sort((a,b)=>Number(a.p.type==='video')-Number(b.p.type==='video'))){
  if(exists(local('paused'))||exists(local('stop')))break;
  try{
   if(active(id)||project(id).sign!==p.sign){stats.waiting++;continue}
   const changed=processOne(id,p,prev);
   stats.checked++;
   if(changed){stats.changed++;log('已应用',id,p.type)}
   const fresh=changed?project(id):p;
   state[id]={sign:fresh.sign,source:fresh.source};save(stateFile,state);
  }catch(e){
   stats.failed++;log('稍后重试',id,e.message.slice(0,200));
   state[id]={sign:p.sign,failed:true,retry:Date.now()+1800000,source:prev&&prev.source};save(stateFile,state);
  }
 }
 for(const id of Object.keys(state))if(!exists(path.join(root,id)))delete state[id];
 save(stateFile,state);
 log('检查完成，已检查',stats.checked,'新应用',stats.changed,'等待',stats.waiting,'异常',stats.failed);
 if(stats.waiting)process.exitCode=2;else if(stats.failed)process.exitCode=1;
}
run();
