(() => {
'use strict';
const artwork = JSON.parse(document.getElementById('artwork').textContent);
const $=id=>document.getElementById(id);
const rig=$('rig'), figure=$('viewport');
const hostFrame=window.frameElement, host=hostFrame ? parent : window;
document.body.classList.toggle('embedded',Boolean(hostFrame));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const defaults={shoulder:[106.5,118],left:[126.4,76.7],right:[157.6,82.4],tip:[140,140]};
const idleDefaults={shoulder:[77,146],left:[91.08,70.48],right:[123.48,67.6],tip:[44.28,134.56]};
const idleKey='misaka:side-pose:v1';
const storageKey='misaka:full-pose:v1';
const limit=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const unit=n=>limit(n,0,1);
const ease=n=>{n=unit(n);return n*n*(3-2*n)};
const mix=(a,b,t)=>a+(b-a)*t;
// Visible landmarks in the registered drawing, in rig pixels (50% alpha contour).
const crown=17, waist=259, sole=591.5;
const legExtension=(waist-crown)*(1+Math.sqrt(5))/2-(sole-waist);
const stretchStart=350, stretchEnd=522;
const legY=y=>y+legExtension*unit((y-stretchStart)/(stretchEnd-stretchStart));
const rigHeight=608+legExtension;
figure.style.setProperty('--rig-aspect',299/rigHeight);
rig.style.height=rigHeight+'px';
const bump=t=>Math.sin(Math.PI*unit(t));
const pos=(node,x,y)=>{node.style.left=x+'px';node.style.top=y+'px'};
const pivot=(node,p)=>node.style.transformOrigin=p[0]+'px '+p[1]+'px';
function readPoints(initial=defaults,key=storageKey){
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  return Object.fromEntries(Object.entries(initial).map(([k,p])=>{
    const q=saved?.[k];
    return [k,Array.isArray(q)&&q.length===2&&q.every((n,i)=>Number.isFinite(n)&&n>=0&&n<([299,608][i])) ? q : [...p]];
  }));
}
let points=readPoints(), idlePoints=readPoints(idleDefaults,idleKey);
function plane(parentNode,name){
  const node=document.createElement('div');node.className='plane';node.id=name;
  parentNode.append(node);return node;
}
function picture(parentNode,name){
  const [x,y,src,width,height]=artwork.parts[name], img=new Image();
  img.style.width=width+'px';img.style.height=height+'px';
  img.alt='';img.className='sprite';img.draggable=false;img.src=src;pos(img,x,y);
  parentNode.append(img);return img;
}
function marker(parentNode,key){
  const node=document.createElement('i');node.className='anchor';node.dataset.label=key;
  parentNode.append(node);return node;
}
const limbs={};
// A nine-slice sprite stretches only the middle rows. The overlapping knee
// pixels use the same mapping on both bones, and the shoe artwork stays 1:1.
function legSprite(parentNode,name){
  const [x,y,src,width,height]=artwork.parts[name];
  const top=limit(stretchStart-y,0,height);
  const bottom=limit(y+height-stretchEnd,0,height);
  const sprite=document.createElement('div');
  sprite.className='sprite';
  pos(sprite,x,legY(y));
  Object.assign(sprite.style,{
    width:width+'px',height:(legY(y+height)-legY(y))+'px',
    borderImageSource:'url("'+src+'")',
    borderImageSlice:(100*top/height)+'% 0 '+(100*bottom/height)+'% 0 fill',
    borderImageWidth:top+'px 0 '+bottom+'px 0',
  });
  parentNode.append(sprite);
}
const standingLegs={};
for (const side of ['far','near']){
  const shoe=picture(rig,side+'Shoe');
  const [x,y]=artwork.parts[side+'Shoe'];
  pos(shoe,x,legY(y));
  standingLegs[side]=artwork.idleLegs[side].map(([x,y])=>[x,legY(y)]);
}
for (const side of ['far','near']){
  for (const bone of ['Shin','Thigh']){
    const name=side+bone;limbs[name]=plane(rig,name);pivot(limbs[name],[0,0]);legSprite(limbs[name],name);
  }
}
const hips=plane(rig,'hips');
const attackLayer=plane(hips,'attack-pose'), idleLayer=plane(hips,'idle-pose');
let stance='idle', blend=0;
attackLayer.hidden=true;
function showBlend(amount){
  blend=unit(amount);stance=blend<.5?'idle':'attack';
  const ink=ease((blend-.34)/.32);
  attackLayer.hidden=blend===0;idleLayer.hidden=blend===1;
  attackLayer.style.opacity=Math.sin(ink*Math.PI/2);idleLayer.style.opacity=Math.cos(ink*Math.PI/2);
}
const upper=plane(attackLayer,'upper');
const skirt=plane(hips,'hem');
picture(upper,'torso');picture(skirt,'skirt');pivot(skirt,[149,258]);pivot(upper,[145,249]);
const head=plane(upper,'head'), locks=plane(head,'hair');
pivot(head,[142,111]);pivot(locks,[105,63]);picture(locks,'locks');picture(head,'head');
const ns='http://www.w3.org/2000/svg';
function svgElement(tag,attrs,parentNode){
  const n=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  parentNode.append(n);return n;
}
const attackOpenings={
  left:'M-8.2 -2.1 Q-3.4 -9.1 4.8 -4.4 Q8 -2 7.3 1.3 Q4.7 7 -2 5.6 Q-6.2 4.9 -8.2 -2.1Z',
  right:'M-7.3 -1.8 Q-1 -8.8 5.3 -3.8 Q8 -1.8 8 0 Q6 6.2 -.1 6.3 Q-5.5 5.7 -7.3 -1.8Z'
};
const idleOpenings={
  left:'M-9 .2 Q-7 -6.1 2 -6.4 Q6 -6.1 8 -3.4 Q9 0 5 4.7 Q1 9 -4 6 Q-8 4 -9 .2Z',
  right:'M-7 .5 Q-6 -5.4 .5 -5.8 Q5 -6 7.6 -2.2 Q8 2 4 5.8 Q0 9 -4 6 Q-7 3 -7 .5Z'
};
function createEyes(parentNode,initial,openings,prefix){
 const eyes={};
 for(const [name,path] of Object.entries(openings)){
  const holder=document.createElement('div');holder.className='sprite';parentNode.append(holder);
  const svg=svgElement('svg',{width:21,height:18,viewBox:'-10 -9 21 18'},holder);
  const clip=svgElement('clipPath',{id:'clip-'+prefix+name},svgElement('defs',{},svg));
  svgElement('path',{d:path},clip);
  const lid=svgElement('g',{},svg);
  svgElement('path',{d:path,fill:'#f3e9db'},lid);
  const [x,y,src,width,height]=artwork.parts[prefix ? prefix+name[0].toUpperCase()+name.slice(1)+'Iris' : name+'Iris'];
  const iris=svgElement('image',{href:src,x:x-initial[name][0],y:y-initial[name][1],width,height,preserveAspectRatio:'none'},svgElement('g',{'clip-path':'url(#clip-'+prefix+name+')'},lid));
  svgElement('path',{d:prefix ? path.split(' Q').slice(0,3).join(' Q') : name==='left'?'M-8 -2 Q-3 -8.6 4 -4.5 Q6.7 -3.5 7.8 -1.6':'M-7 -2 Q0 -8.4 5 -3.7 Q7 -2 8 0',fill:'none',stroke:'#48312e','stroke-width':1.25,'stroke-linecap':'round'},lid);
  const lash=svgElement('path',{d:'M-7 0 Q0 4.7 7.4 .6',fill:'none',stroke:'#523732','stroke-width':1.2,opacity:0},svg);
  eyes[name]={holder,lid,iris,lash};
}
 return eyes;
}
const eyes=createEyes(head,defaults,attackOpenings,'');
const arm=plane(upper,'right-arm');
const attackBicep=plane(arm,'attack-bicep'),attackForearm=plane(arm,'attack-forearm');
picture(attackBicep,'arm');picture(attackForearm,'forearm');
const thumb=plane(attackForearm,'thumb');picture(thumb,'thumb');
const pins={shoulder:marker(upper,'shoulder'),left:marker(head,'left'),right:marker(head,'right'),tip:marker(thumb,'tip')};
const sideUpper=plane(idleLayer,'side-upper');
picture(sideUpper,'idleTorso');pivot(sideUpper,[151,253]);
const sideHead=plane(sideUpper,'side-head');pivot(sideHead,[105,114]);picture(sideHead,'idleHead');
const sideEyes=createEyes(sideHead,idleDefaults,idleOpenings,'idle');
const sideArm=plane(sideUpper,'side-arm');
const idleBicep=plane(sideArm,'idle-bicep'),idleForearm=plane(sideArm,'idle-forearm');
picture(idleBicep,'idleArm');picture(idleForearm,'idleForearm');
const idlePins={shoulder:marker(sideUpper,'shoulder'),left:marker(sideHead,'left'),right:marker(sideHead,'right'),tip:marker(idleForearm,'tip')};
const idleElbow=marker(sideArm,'elbow'),attackElbow=marker(arm,'elbow');
pos(idleElbow,39,213);pos(attackElbow,119,141);
const livePins=()=>stance==='idle'?idlePins:pins;
for(const group of [idleBicep,idleForearm,attackBicep,attackForearm])pivot(group,[0,0]);
// Samples near the hand give a screen-to-arm basis, including parent perspective.
function armBasis(node){
  return [[75,100],[175,100],[75,200]].map(([x,y])=>{
    const pin=marker(node,'');delete pin.dataset.label;pos(pin,x,y);return pin;
  });
}
const sideBasis=armBasis(sideArm),frontBasis=armBasis(arm);
const coin=new Image();coin.src=artwork.parts.coin[2];
const preview=document.querySelector('.portrait-preview');
Promise.allSettled(Array.from(rig.querySelectorAll('img'), image=>image.decode())).then(()=>preview.remove());
const main=$('stage');
function refresh(){
  pivot(arm,points.shoulder);pivot(thumb,[points.tip[0]+3,points.tip[1]+12]);
  pivot(sideArm,idlePoints.shoulder);
  for(const [markers,eyeNodes,coords] of [[pins,eyes,points],[idlePins,sideEyes,idlePoints]]){
    for(const [k,node] of Object.entries(markers)){
      pos(node,...coords[k]);
    }
    for(const k of ['left','right'])pos(eyeNodes[k].holder,coords[k][0]-10,coords[k][1]-9);
  }
}
if(location.protocol==='file:')$('model-link').parentElement.hidden=true;
if(new URLSearchParams(location.search).has('embed'))$('model-link').href='./model.html?embed';
window.addEventListener('storage',e=>{if(!e.key||e.key===storageKey||e.key===idleKey){points=readPoints();idlePoints=readPoints(idleDefaults,idleKey);refresh()}});
refresh();

const fx=host.document.createElement('canvas');fx.dataset.misakaFx='';
fx.setAttribute('aria-hidden','true');
fx.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;background:transparent;z-index:2147483646';
const pen=fx.getContext('2d');
let scale=1,dpr=1,width=0,height=0;
function resize(){
  scale=figure.getBoundingClientRect().width/299;rig.style.transform='scale('+scale+')';
  width=host.innerWidth;height=host.innerHeight;dpr=Math.min(host.devicePixelRatio||1,2);
  if(fx.width!==Math.round(width*dpr)||fx.height!==Math.round(height*dpr)){
    fx.width=Math.round(width*dpr);fx.height=Math.round(height*dpr);
  }
  pen.setTransform(dpr,0,0,dpr,0,0);
}
function screen(x,y){
  if(!hostFrame)return {x,y};
  const r=hostFrame.getBoundingClientRect();
  return {x:r.left+x*r.width/innerWidth,y:r.top+y*r.height/innerHeight};
}
function anchor(pin){const r=pin.getBoundingClientRect();return screen(r.x,r.y)}
function legs(x,y,bend){
  for (const side of ['near','far']){
    const [hip,knee,ankle]=standingLegs[side], sign=side==='near'?-1:1;
    const h=[hip[0]+x,hip[1]+y],k=[knee[0]+x*.4+sign*bend,knee[1]+y*.45];
    // One set of thighs and shins follows the common waist; shoes stay planted.
    link(limbs[side+'Thigh'],hip,knee,h,k);
    link(limbs[side+'Shin'],knee,ankle,k,ankle);
  }
}
let pointer=null,gx=0,gy=0,previous=0,raf=0,attack=null,idleStart=performance.now();
let nextBlink=idleStart+2350,blinkStart=-Infinity,nextSpark=idleStart+1800,sparkSeed=0;
let lastCoin=null,coinSpin=0,coinVelocity={x:0,y:0},coinTime=0,queuedTarget=null;
let visible=true,connected=false,observer;
function setGaze(dt){
  const face=anchor(livePins().left),dx=pointer?pointer.x-face.x:0,dy=pointer?pointer.y-face.y:0;
  const distance=Math.max(45*scale,Math.hypot(dx,dy),1),a=1-Math.exp(-dt/80);
  gx+=(dx/distance-gx)*a;gy+=(dy/distance-gy)*a;
}
function drawEyes(now,tension){
  if(now>=nextBlink){blinkStart=now;nextBlink=now+2900+Math.random()*2600}
  const elapsed=now-blinkStart;
  const lid=elapsed<175 ? (elapsed<72?1-ease(elapsed/72):ease((elapsed-72)/103)) : 1;
  for(const e of [...Object.values(sideEyes),...Object.values(eyes)]){
    e.iris.setAttribute('transform','translate('+(gx*1.55)+' '+(gy*1.05)+')');
    e.lid.setAttribute('transform','scale(1 '+(lid*(1-tension*.12))+')');
    e.lash.setAttribute('opacity',Math.max(0,1-lid*2.5));
  }
}
const period=2760, releaseTime=470, flightTime=990;
function idleMotion(now){
  const cycle=(now-idleStart)%period;
  const travel=unit((cycle-releaseTime)/flightTime);
  const load=bump((cycle-240)/210);
  const flick=bump((cycle-402)/200);
  const catchDown=bump((cycle-releaseTime-flightTime+20)/245);
  return {wrist:4*load-11*flick+6*catchDown,thumb:-16*flick+6*catchDown,
    flight:4*travel*(1-travel),travel,air:cycle>releaseTime&&cycle<releaseTime+flightTime};
}
function actionMotion(ms){
  const wind=ease(ms/120), snap=ease((ms-120)/80);
  const recoil=Math.max(0,ms-200);
  const hit=(1-Math.exp(-recoil/22))**2*Math.exp(-recoil/155)*1.5;
  const rest=ease((ms-700)/300);
  const spring=ms>700?Math.sin((ms-700)/300*Math.PI*2)*Math.exp(-(ms-700)/105):0;
  return {charge:wind*(1-snap), thrust:snap*Math.exp(-((recoil/56)**2)),
    aim:wind*(1-rest),hit,spring,flick:bump((ms-120)/126)};
}
function pose(now,ms,idle) {
  const calm=reduced.matches ? .25 : 1;
  const a=attack?actionMotion(ms):{charge:0,thrust:0,aim:0,hit:0,spring:0,flick:0};
  const sign=attack?.dir||1;
  const breath=Math.sin(now/740)*.95*calm,wind=Math.sin(now/920)*calm;
  const x=sign*(-4*a.charge+8*a.thrust-10*a.hit+2.8*a.spring)*calm;
  const y=breath+(9*a.charge-2*a.thrust+4*a.hit)*calm;
  legs(x,y,(6*a.charge+3*a.hit)*calm);
  hips.style.transform='translate('+x+'px,'+y+'px)';
  skirt.style.transform='skewX('+(wind*.9+sign*(a.hit*10-a.thrust*3+a.spring*2)*calm)+'deg)';
  if(blend<1){
    sideUpper.style.transform='skewX('+(-11*blend)+'deg) perspective(640px) rotateX('+(-gy*1.8*calm)+'deg) rotateY('+(gx*3*calm)+'deg)';
    sideHead.style.transform='perspective(470px) rotateY('+(gx*4.5*calm)+'deg) rotate('+((gx*1.4+wind*.7)*calm)+'deg)';
    sideArm.style.transform='rotate('+(-idle.wrist*.82*calm*(1-blend))+'deg)';
  }
  if(blend>0){
  upper.style.transform='translate('+2*blend+'px,'+9*blend+'px) skewX('+(11*(1-blend))+'deg) perspective(640px) rotateX('+(-gy*2.1-6*a.charge+3*a.thrust)*calm+'deg) rotateY('+(gx*3+sign*5*a.aim)*calm+'deg) rotate('+sign*(3.6*a.charge-3.8*a.thrust+4.4*a.hit)*calm+'deg)';
  head.style.transform='perspective(470px) rotateY('+(gx*5.5*calm)+'deg) rotateX('+(-gy*3.5*calm)+'deg) rotate('+((gx*1.8+wind*.7)*calm-sign*a.hit*2.7)+'deg)';
  locks.style.transform='rotate('+(wind*2.4+sign*(a.hit*14-a.thrust*5)*calm)+'deg)';
  const wrist=attack?0:idle.wrist, aim=attack?.angle||0;
  arm.style.transform='rotate('+((wrist+aim*a.aim)*calm)+'deg) scale('+(1+a.aim*.24*calm)+','+(1+a.aim*.08*calm)+')';
  thumb.style.transform='rotate('+((attack?-32*a.flick:idle.thumb)*calm)+'deg)';
  }
  alignPoses();
  drawEyes(now,a.aim);
}
// Reproject both drawings onto the same eye and fingertip positions during the turn.
// The elbow shortens in perspective; its shoulder stays attached to the uniform.
function alignPoses(){
  for(const h of [head,sideHead])h.style.translate='';
  for(const segment of [idleBicep,idleForearm,attackBicep,attackForearm])segment.style.transform='';
  if(blend<=0||blend>=1||scale<=0)return;
  const idleEye=anchor(idlePins.left), attackEye=anchor(pins.left);
  const dx=(attackEye.x-idleEye.x)/scale, dy=(attackEye.y-idleEye.y)/scale;
  sideHead.style.translate=dx*blend+'px '+dy*blend+'px';
  head.style.translate=dx*(blend-1)+'px '+dy*(blend-1)+'px';
  const from=anchor(idlePins.tip),to=anchor(pins.tip);
  const hand={x:mix(from.x,to.x,blend),y:mix(from.y,to.y,blend)-scale*19*Math.sin(blend*Math.PI)};
  const e0=anchor(idleElbow),e1=anchor(attackElbow);
  const elbow={x:mix(e0.x,e1.x,blend),y:mix(e0.y,e1.y,blend)+5*scale*Math.sin(blend*Math.PI)};
  function mapToArm(basis){
    const [o,u,v]=basis.map(anchor),ux=u.x-o.x,uy=u.y-o.y,vx=v.x-o.x,vy=v.y-o.y;
    const det=ux*vy-uy*vx;
    return p=>[75+100*((p.x-o.x)*vy-(p.y-o.y)*vx)/det,
              100+100*(ux*(p.y-o.y)-uy*(p.x-o.x))/det];
  }
  for(const [upperArm,forearm,basis,coords,restElbow,tip] of [
      [idleBicep,idleForearm,sideBasis,idlePoints,[39,213],from],
      [attackBicep,attackForearm,frontBasis,points,[119,141],to]]){
    const local=mapToArm(basis), e=local(elbow), target=local(hand);
    link(upperArm,coords.shoulder,restElbow,coords.shoulder,e);
    link(forearm,restElbow,local(tip),e,target);
  }
}
// Rotate each link and extend it only along its length, preserving the hand's width.
function link(node,a,b,c,d){
  const ux=b[0]-a[0],uy=b[1]-a[1],vx=d[0]-c[0],vy=d[1]-c[1];
  const old=Math.hypot(ux,uy),next=Math.hypot(vx,vy);
  if(old<.01||next<.01)return;
  const nx=ux/old,ny=uy/old,tx=vx/next,ty=vy/next,k=next/old;
  const xx=tx*k*nx+ty*ny,yx=ty*k*nx-tx*ny;
  const xy=tx*k*ny-ty*nx,yy=ty*k*ny+tx*nx;
  node.style.transform='matrix('+[xx,yx,xy,yy,c[0]-xx*a[0]-xy*a[1],c[1]-yx*a[0]-yy*a[1]].join(',')+')';
}

function trackCoin(at,spin,now){
  const elapsed=now-coinTime;
  coinVelocity=lastCoin&&elapsed>0&&elapsed<100
    ? {x:(at.x-lastCoin.x)/elapsed,y:(at.y-lastCoin.y)/elapsed}
    : {x:0,y:0};
  coinTime=now;lastCoin=at;coinSpin=spin;
}
function token(at,r,spin,alpha=1){
  if(!coin.complete||!coin.naturalWidth||alpha<=0)return;
  const face=Math.abs(Math.cos(spin)),w=.10+.90*face;
  pen.save();pen.globalAlpha*=unit(alpha);pen.translate(at.x,at.y);pen.rotate(-.21+Math.sin(spin*.34)*.09);
  pen.scale(w,1);pen.drawImage(coin,-r,-r,2*r,2*r);
  pen.beginPath();pen.arc(0,0,r*.87,spin*.17-1.7,spin*.17-.55);pen.strokeStyle='rgba(255,255,255,'+(.35+.65*face)+')';pen.lineWidth=r*.12;pen.stroke();pen.restore();
}
function line(path,color,width,blur=0){
  pen.strokeStyle=color;pen.lineWidth=width;pen.shadowColor='#00E5FF';pen.shadowBlur=blur;
  pen.stroke(path);pen.shadowBlur=0;
}
// Stable pseudo-random vertices for each short exposure, with fixed endpoints.
function noise(n){const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)}
function arc(a,b,seed,spread,n=10){
  const p=new Path2D();p.moveTo(a.x,a.y);const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
  for(let i=1;i<=n;i++){
    const t=i/n, j=(noise(i+seed)*2-1)*spread*Math.sin(t*Math.PI);
    p.lineTo(a.x+dx*t-dy*j/len,a.y+dy*t+dx*j/len);
  }
  return p;
}
function electric(a,b,seed,spread,weight){
  const path=arc(a,b,seed,spread);
  line(path,'#00E5FF',weight*2.7,4);line(path,'#fff',weight);
}
function ring(at,r,alpha){
  if(alpha<=0)return;
  const p=new Path2D();p.ellipse(at.x,at.y,r,r*.75,-.3,0,Math.PI*2);
  pen.save();pen.globalAlpha*=unit(alpha);line(p,'#00E5FF',3.5,8);line(p,'white',1);pen.restore();
}
function effects(now,ms,idle){
  const tip=anchor(livePins().tip);
  if(blend>0&&blend<1){
    const from=anchor(idlePins.tip),to=anchor(pins.tip);
    tip.x=mix(from.x,to.x,blend);tip.y=mix(from.y,to.y,blend);
  }
  const r=limit(scale*7.5,3.5,12),hold={x:tip.x,y:tip.y-r*.85};
  pen.lineCap='round';pen.lineJoin='round';
  if(!attack){
    const height=reduced.matches?8:Math.max(0,Math.min(108,118*scale,hold.y-r-2));
    const at={x:hold.x+Math.sin(idle.travel*Math.PI*2)*scale*2,y:hold.y-height*idle.flight};
    const spin=idle.air?idle.travel*Math.PI*8:Math.sin(now/650)*.16;
    trackCoin(at,spin,now);token(at,r,spin);
    if(now>nextSpark+145){nextSpark=now+1700+Math.random()*2000;sparkSeed=Math.random()*600}
    if(!reduced.matches&&now>=nextSpark&&now<nextSpark+145){
      pen.save();pen.globalAlpha=.63*bump((now-nextSpark)/145);
      const shoulder=anchor(idlePins.shoulder),side=noise(sparkSeed)>.5?1:-1;
      const a={x:shoulder.x+side*24*scale,y:shoulder.y+35*scale},b={x:a.x+side*20*scale,y:a.y-29*scale};
      electric(a,b,sparkSeed+Math.floor((now-nextSpark)/50),6*scale,.85);pen.restore();
    }
    return;
  }
  const s=attack,calm=reduced.matches,seed=s.seed+(calm?0:Math.floor(ms/47)*19);
  if(ms<200){
    const t=unit(ms/118),arrival=ease(t),carry=118*t*(1-t)**2;
    const start=s.caught||hold;
    const at={x:mix(start.x,hold.x,arrival)+s.velocity.x*carry,y:mix(start.y,hold.y,arrival)+s.velocity.y*carry};
    trackCoin(at,s.spin+ms*.036,now);token(at,r,coinSpin);
    pen.save();pen.globalAlpha=calm ? .35 : .74;
    for(let i=0;i<3;i++){
      const ang=i*2.094+ms*.012,rad=r*(1.7+i*.24);
      electric(lastCoin,{x:lastCoin.x+Math.cos(ang)*rad,y:lastCoin.y+Math.sin(ang)*rad},seed+i*12,r*.38,.8);
    }
    pen.restore();
    if(ms>=120)ring(tip,r*(1+3.8*ease((ms-120)/100)),1-(ms-120)/110);
  }else if(ms<700){
    const start=s.origin||hold,t=unit((ms-200)/156),dist=1-(1-t)**2;
    const dx=s.to.x-start.x,dy=s.to.y-start.y,len=Math.hypot(dx,dy)||1;
    const at=n=>({x:start.x+dx*n,y:start.y+dy*n});
    const end=at(dist),fade=unit((700-ms)/260);
    pen.save();pen.globalAlpha=fade*(calm ? .47 : 1);
    const beam=new Path2D();beam.moveTo(start.x,start.y);beam.lineTo(end.x,end.y);
    line(beam,'#00E5FF',calm?4:9,calm?2:14);line(beam,'#FFFFFF',calm?1.5:3.3);
    for(let i=0;i<s.forks;i++){
      const a=(i+.17)/s.forks*dist,b=Math.min(dist,a+.23*dist),side=i%2?1:-1;
      const spread=Math.min(22,len*.08)*(calm ? .45 : 1),p=at(b);
      p.x-=dy/len*side*spread;p.y+=dx/len*side*spread;
      electric(at(a),p,seed+i*13,spread*.7,1);
    }
    if(t<1||ms<445){
      for(let i=4;i>=1;i--){
        const lag=unit((ms-200-i*10)/156);token(at(1-(1-lag)**2),r,ms*.052-i*.5,(5-i)*.10*unit((445-ms)/85));
      }
      token(end,r,s.spin+7.2+(ms-200)*.052,unit((445-ms)/85));
    }
    if(ms<285)ring(start,r*(3+(ms-200)*.035),1-(ms-200)/85);
    pen.restore();lastCoin=null;
  }else{
    const t=ease((ms-730)/165);trackCoin(hold,0,now);token(hold,r*t,0,t);
  }
}
function amountAt(ms){
  return ms<200?ease(ms/148):1-ease((ms-710)/278);
}
function frame(now){
  raf=0;if(!visible||!connected||document.hidden)return;
  const dt=previous?Math.min(85,now-previous):16;previous=now;
  const elapsed=attack?Math.max(0,now-attack.start):0;
  // An airborne coin gets a longer catch; the timing rejoins the normal recoil at release.
  let ms=attack ? elapsed-attack.catchDelay*ease(elapsed/(200+attack.catchDelay)) : 0;
  if(attack&&ms>=1000){
    idleStart=now;attack=null;ms=0;showBlend(0);
    if(queuedTarget){const next=queuedTarget;queuedTarget=null;fire(next);}
  }
  const idle=attack ? {...attack.idle,wrist:attack.idle.wrist*Math.exp(-ms/95)} : idleMotion(now);
  showBlend(attack?amountAt(ms):0);
  setGaze(dt);
  // Sample the exact release pose even when a frame skips across the 200 ms boundary.
  if(attack&&ms>=200&&ms<700&&!attack.origin){
    pose(now,200,idle);
    const tip=anchor(pins.tip);
    attack.origin={x:tip.x,y:tip.y-limit(scale*7.5,3.5,12)*.85};
  }
  pose(now,ms,idle);
  main.dataset.state=!attack?'idle':ms<120?'charge':ms<200?'flick':ms<700?'fire':'recover';
  pen.clearRect(0,0,width,height);effects(now,ms,idle);
  raf=requestAnimationFrame(frame);
}
function fire(to){
  if(!visible||!connected)return;
  if(attack){queuedTarget=to;return}
  const shoulder=anchor(livePins().shoulder),natural=Math.atan2(points.tip[1]-points.shoulder[1],points.tip[0]-points.shoulder[0]);
  const a=Math.atan2(to.y-shoulder.y,to.x-shoulder.x)-natural;
  const angle=Math.atan2(Math.sin(a),Math.cos(a))*180/Math.PI;
  const start=performance.now(), idle=idleMotion(start);
  const catchDelay=reduced.matches?0:idle.flight*105;
  attack={start,catchDelay,idle,to,caught:lastCoin,velocity:coinVelocity,spin:coinSpin,origin:null,angle:limit(angle,-154,154),dir:to.x>=shoulder.x?1:-1,seed:Math.random()*1000,forks:4+Math.floor(Math.random()*3)};
  pointer=to;wake();
}
const localMove=e=>pointer=screen(e.clientX,e.clientY),outsideMove=e=>pointer={x:e.clientX,y:e.clientY};
const localClick=e=>{if(!e.target?.closest?.('.view-links'))fire(screen(e.clientX,e.clientY))};
const outsideClick=e=>fire({x:e.clientX,y:e.clientY});
const blur=()=>{pointer=null};
function wake(){if(!raf&&connected&&visible&&!document.hidden){previous=0;raf=requestAnimationFrame(frame)}}
function pause(){cancelAnimationFrame(raf);raf=0;pen.clearRect(0,0,width,height)}
const visibility=()=>document.hidden?pause():wake();
const sizeObserver=new ResizeObserver(resize);
function connect(){
  if(connected)return;connected=true;host.document.body.append(fx);resize();sizeObserver.observe(figure);
  window.addEventListener('mousemove',localMove,{passive:true});window.addEventListener('click',localClick);
  host.addEventListener('blur',blur);host.addEventListener('resize',resize);document.addEventListener('visibilitychange',visibility);
  if(hostFrame){
    host.addEventListener('mousemove',outsideMove,{passive:true});host.addEventListener('click',outsideClick,true);
    observer=new host.IntersectionObserver(entries=>{visible=entries[0].isIntersecting;visible?wake():pause()});
    observer.observe(hostFrame);
  }
  points=readPoints();idlePoints=readPoints(idleDefaults,idleKey);refresh();wake();
}
function disconnect(){
  connected=false;pause();fx.remove();observer?.disconnect();sizeObserver.disconnect();attack=null;queuedTarget=null;lastCoin=null;showBlend(0);
  window.removeEventListener('mousemove',localMove);window.removeEventListener('click',localClick);
  host.removeEventListener('blur',blur);host.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility);
  if(hostFrame){host.removeEventListener('mousemove',outsideMove);host.removeEventListener('click',outsideClick,true)}
}
window.addEventListener('pageshow',connect);window.addEventListener('pagehide',disconnect);connect();
})();
