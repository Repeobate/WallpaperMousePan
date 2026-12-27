;(function () {
  'use strict';
  // DesktopPanV2. Only adjust the overflowing axis of a cover image.
  var target=.5, position=.5, last=0, pending=false;
  function paint(){
    var photos=document.querySelectorAll('.backstretch img');
    for(var i=0;i<photos.length;i++){
      var p=photos[i];
      if(!p.naturalWidth)continue;
      var overflow=innerWidth*p.naturalHeight/p.naturalWidth-innerHeight;
      if(overflow>1){
        p.style.setProperty('top',(-overflow*position)+'px','important');
        p.dataset.panAdjusted='1';
      }else if(p.dataset.panAdjusted){
        p.style.removeProperty('top');
        delete p.dataset.panAdjusted;
      }
    }
    var vid=document.getElementById('desktopPanVideo');
    if(vid)vid.style.objectPosition='50% '+(100*position)+'%';
  }
  function step(now){
    position+=(target-position)*(1-Math.exp(-Math.min(80,now-last)/90));
    last=now;
    pending=Math.abs(target-position)>.0001;
    if(!pending)position=target;
    paint();
    if(pending)requestAnimationFrame(step);
  }
  function request(){
    if(pending)return;
    pending=true;last=performance.now();requestAnimationFrame(step);
  }
  window.addEventListener('mousemove',function(e){
    if(e.clientY<0||e.clientY>innerHeight||e.clientX<0||e.clientX>innerWidth)return;
    target=Math.max(0,Math.min(1,(e.clientY/innerHeight-.055)/.89));
    request();
  },true);
  window.addEventListener('resize',request);
  document.addEventListener('load',function(e){if(e.target.tagName==='IMG')request()},true);
  if(window.jQuery)window.jQuery(window).on('backstretch.after',request);
  request();
})();
