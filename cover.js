(function(){
 let targets=[],fraction=.5;
 function inspect(){
  targets=[];
  for(const el of document.querySelectorAll('body, img, video, body > div')){
   if(el.closest('.backstretch'))continue;
   const r=el.getBoundingClientRect(),s=getComputedStyle(el);
   if(Math.abs(r.width-innerWidth)>3||Math.abs(r.height-innerHeight)>3||Math.abs(r.top)>3||Math.abs(r.left)>3)continue;
   const media=el.tagName==='IMG'||el.tagName==='VIDEO';
   if(media?s.objectFit==='cover':s.backgroundSize==='cover'&&s.backgroundImage.startsWith('url(')){
    targets.push([el,media?'object-position':'background-position']);
   }
  }
 }
 let before=0;
 window.addEventListener('mousemove',function(e){
  if(!before||performance.now()-before>1500){inspect();before=performance.now()}
  if(e.clientY<0||e.clientY>innerHeight)return;
  fraction=Math.max(0,Math.min(1,(e.clientY/innerHeight-.055)/.89));
  for(const [el,property] of targets)el.style.setProperty(property,'50% '+(fraction*100)+'%','important');
 },true);
})();
