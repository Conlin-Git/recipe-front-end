import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const surface = document.getElementById('surface')
const status = document.getElementById('status')
const frame = window.frameElement
const host = frame ? parent : window
const embedded = new URLSearchParams(location.search).has('embed')
const calm = matchMedia('(prefers-reduced-motion: reduce)')
document.body.classList.toggle('embedded',embedded)
const flat = document.getElementById('flat')
flat.href = './index.html' + (embedded ? '?embed' : '')
const modelUrl = new URL('./misaka-hunyuan-web-v3.glb', location.href).href

async function start(){
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setClearColor(0x000000,0)
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  surface.append(renderer.domElement)
  const scene = new THREE.Scene()
  const studio = new RoomEnvironment()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const reflections = pmrem.fromScene(studio, .04)
  scene.environment = reflections.texture
  scene.environmentIntensity = .65
  studio.dispose()
  pmrem.dispose()
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.02,12)
  camera.position.set(0,.85,3.3)
  const orbit = new OrbitControls(camera,surface)
  orbit.mouseButtons.RIGHT = THREE.MOUSE.ROTATE
  orbit.target.set(0,.84,0); orbit.enablePan=false; orbit.enableZoom=!embedded
  orbit.minZoom=.68; orbit.maxZoom=1.8
  orbit.minPolarAngle=.25*Math.PI; orbit.maxPolarAngle=.71*Math.PI
  orbit.enableDamping=true;orbit.update()
  scene.add(new THREE.HemisphereLight(0xffffff,0xe4d5c8,2.15))
  const sun=new THREE.DirectionalLight(0xfff5e6,1.35)
  sun.position.set(-2,3,4);scene.add(sun)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  async function fetchModel(cache) {
    const response = await fetch(modelUrl, { cache })
    if (!response.ok) throw new Error('模型请求失败 HTTP ' + response.status)
    return response.arrayBuffer()
  }
  let bytes
  try {
    bytes = await fetchModel('default')
  } catch (error) {
    if (!navigator.onLine) throw error
    bytes = await fetchModel('reload')
  }
  const gltf = await loader.parseAsync(bytes, new URL('.', modelUrl).href)
  const actor=gltf.scene
  // The small hand primitive travels well outside its bind-pose bounding sphere.
  actor.traverse(part=>{if(part.isSkinnedMesh)part.frustumCulled=false})
  scene.add(actor)
  const bounds=new THREE.Box3().setFromObject(actor)
  const standingHeight=bounds.max.y-bounds.min.y
  orbit.target.y=(bounds.max.y+bounds.min.y)/2+.025*standingHeight
  camera.position.y=orbit.target.y+.01
  orbit.update()
  const mixer=new THREE.AnimationMixer(actor)
  const portrait=new URLSearchParams(location.search).get('pose')==='portrait'
  const idle=mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations,portrait?'Portrait_Peace':'Idle_Toss'))
  const fire=mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations,'Railgun'))
  fire.setLoop(THREE.LoopOnce,1);fire.clampWhenFinished=true
  idle.play()
  const thumb=actor.getObjectByName('RThumbTip'),coin=actor.getObjectByName('Arcade_Token'),head=actor.getObjectByName('Head'),chest=actor.getObjectByName('Chest')
  const shoulder=actor.getObjectByName('RUpperArm')
  const wrist=actor.getObjectByName('RHand')
  const bakedArm=new THREE.Quaternion(),parentRotation=new THREE.Quaternion()
  const correction=new THREE.Quaternion(),identity=new THREE.Quaternion()
  const handPosition=new THREE.Vector3(),shoulderPosition=new THREE.Vector3()
  const aimDirection=new THREE.Vector3(),forward=new THREE.Vector3(),coinNormal=new THREE.Vector3()
  function aimArm(point,weight){
    const pivot=screen(shoulder)
    aimDirection.set(point.x-pivot.x,pivot.y-point.y,0)
    if(aimDirection.lengthSq()<1||weight<=0)return
    aimDirection.normalize().applyQuaternion(camera.quaternion)
    chest.getWorldQuaternion(parentRotation)
    forward.set(0,0,1).applyQuaternion(parentRotation)
    // Aim in front of the shoulder even when the camera is behind the model.
    aimDirection.addScaledVector(forward,-aimDirection.dot(forward)).multiplyScalar(.78)
    aimDirection.addScaledVector(forward,.78).normalize()
    wrist.getWorldPosition(handPosition).sub(shoulder.getWorldPosition(shoulderPosition)).normalize()
    parentRotation.invert()
    correction.setFromUnitVectors(handPosition.applyQuaternion(parentRotation),aimDirection.applyQuaternion(parentRotation))
    shoulder.quaternion.premultiply(correction.slerp(identity,1-weight))
  }
  const fx=host.document.createElement('canvas')
  fx.dataset.misakaFx='3d';fx.setAttribute('aria-hidden','true')
  fx.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483646'
  host.document.body.append(fx)
  const ctx=fx.getContext('2d')
  function resize(){
    const w=surface.clientWidth,h=surface.clientHeight
    const span=Math.max(standingHeight*1.09,standingHeight*.48*h/Math.max(w,1))
    camera.top=span/2;camera.bottom=-span/2;camera.left=-span*w/h/2;camera.right=-camera.left
    camera.updateProjectionMatrix();renderer.setSize(w,h,false)
    const dpr=Math.min(host.devicePixelRatio,2)
    fx.width=Math.round(host.innerWidth*dpr);fx.height=Math.round(host.innerHeight*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
  }
  const observer=new ResizeObserver(resize);observer.observe(surface);host.addEventListener('resize',resize);resize()
  const v=new THREE.Vector3()
  function hostPoint(x,y){
    if(!frame)return {x,y}
    const b=frame.getBoundingClientRect()
    return {x:b.left+x*b.width/innerWidth,y:b.top+y*b.height/innerHeight}
  }
  function screen(node){
    node.getWorldPosition(v);v.project(camera)
    return hostPoint((v.x+1)*surface.clientWidth/2,(1-v.y)*surface.clientHeight/2)
  }
  let shot=null,queued=null,recovering=false,visible=true,previous=0,raf=0
  const gaze=new THREE.Vector2(),targetGaze=new THREE.Vector2()
  const gazeRotation=new THREE.Quaternion(),baseHead=new THREE.Quaternion()
  let lastPointer=null,drag=null,didDrag=false
  const controlsTarget=e=>e.target?.closest?.('nav,details')
  function begin(point){
    if(!visible)return
    if(shot){queued=point;return}
    const catchPosition=coin.position.clone()
    const center=screen(chest),aim=Math.atan2(point.x-center.x,Math.max(120,Math.abs(point.y-center.y)))
    const height=coin.getWorldPosition(new THREE.Vector3()).y-thumb.getWorldPosition(new THREE.Vector3()).y
    fire.reset();fire.setEffectiveWeight(1);fire.setEffectiveTimeScale(1/(1+Math.max(0,Math.min(.16,height*.62))))
    fire.play();idle.crossFadeTo(fire,.14,false)
    shot={to:point,origin:null,catchPosition,airborne:height>.029,aim,elapsed:0,rate:fire.getEffectiveTimeScale()};recovering=false
  }
  function bolt(a,launch,b,ms){
    const travel=1-(1-Math.min(1,(ms-200)/150))**2
    const end={x:launch.x+(b.x-launch.x)*travel,y:launch.y+(b.y-launch.y)*travel}
    const dx=end.x-a.x,dy=end.y-a.y,len=Math.hypot(dx,dy)||1
    const fade=Math.min(1,(700-ms)/210)
    ctx.save();ctx.globalAlpha=fade*(calm.matches ? .55 : 1);ctx.lineCap='round';ctx.lineJoin='round'
    const beam=new Path2D();beam.moveTo(a.x,a.y);beam.lineTo(end.x,end.y)
    ctx.strokeStyle='#00E5FF';ctx.shadowColor='#00E5FF';ctx.shadowBlur=12;ctx.lineWidth=7;ctx.stroke(beam)
    ctx.strokeStyle='#fff';ctx.shadowBlur=0;ctx.lineWidth=2.4;ctx.stroke(beam)
    for(let k=0;k<5;k++){
      const arc=new Path2D()
      for(let i=0;i<=7;i++){
        const f=i/7,t=Math.min(1,k/6+f*.27)
        const offset=Math.sin(i*13.1+k*2.7+Math.floor(ms/50))*Math.sin(f*Math.PI)*Math.min(14,len*.07)
        const x=a.x+dx*t-dy/len*offset,y=a.y+dy*t+dx/len*offset
        if(i)arc.lineTo(x,y);else arc.moveTo(x,y)
      }
      ctx.lineWidth=2.2;ctx.strokeStyle='#00e5ff';ctx.stroke(arc);ctx.lineWidth=.8;ctx.strokeStyle='#fff';ctx.stroke(arc)
    }
    if(ms<440){
      ctx.translate(end.x,end.y);ctx.rotate(ms*.008);ctx.scale(.18+.82*Math.abs(Math.cos(ms*.05)),1)
      ctx.beginPath();ctx.ellipse(0,0,5,6,0,0,Math.PI*2);ctx.fillStyle='#dceafa';ctx.fill();ctx.strokeStyle='#748798';ctx.stroke()
    }
    ctx.restore()
  }
  function loop(now){
    raf=0;if(!visible||document.hidden)return
    const dt=Math.min(.06,Math.max(0,previous?(now-previous)/1000:0));previous=now
    mixer.update(dt);orbit.update()
    if(lastPointer){
      const face=screen(head),dx=lastPointer.x-face.x,dy=lastPointer.y-face.y,len=Math.max(60,Math.hypot(dx,dy))
      targetGaze.set(dx/len,dy/len)
    }
    gaze.lerp(targetGaze,1-Math.exp(-dt*10))
    baseHead.copy(head.quaternion)
    gazeRotation.setFromEuler(new THREE.Euler(gaze.y*.045,gaze.x*.095,0))
    head.quaternion.multiply(gazeRotation)
    ctx.clearRect(0,0,host.innerWidth,host.innerHeight)
    const ms=shot?(shot.elapsed+=dt*shot.rate)*1000:0
    const baseChest=chest.quaternion.clone()
    const aiming=Boolean(shot)
    if(aiming){
      const reach=THREE.MathUtils.smoothstep(ms,0,180)*(1-THREE.MathUtils.smoothstep(ms,680,985))
      bakedArm.copy(shoulder.quaternion)
      chest.rotateY(shot.aim*.27*reach)
      aimArm(shot.to,reach)
      if(ms<200||ms>770){
        thumb.getWorldPosition(handPosition)
        const ny=Math.abs(coinNormal.set(0,0,1).applyQuaternion(coin.quaternion).y)
        handPosition.y+=.013*Math.sqrt(Math.max(0,1-ny*ny))+.0012*ny
        if(ms<200)coin.position.lerpVectors(shot.catchPosition,handPosition,shot.airborne?THREE.MathUtils.smoothstep(ms,0,145):1)
        else coin.position.lerp(handPosition,1-THREE.MathUtils.smoothstep(ms,825,985))
      }
      if(ms>=200&&!shot.origin)shot.origin=screen(thumb)
      coin.visible=ms<200||ms>770
      if(ms>=200&&ms<700)bolt(screen(thumb),shot.origin,shot.to,ms)
      if(ms>765&&!recovering){idle.reset().play();fire.crossFadeTo(idle,.21,false);recovering=true}
      if(ms>=999){shot=null;fire.stop();coin.visible=true;if(queued){const p=queued;queued=null;begin(p)}}
    }
    if(!shot&&!portrait&&!calm.matches&&idle.time>1.68&&idle.time<1.78){
      const a=screen(thumb),b=screen(head),size=Math.min(18,Math.hypot(a.x-b.x,a.y-b.y)*.24)
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(a.x-size*.5,a.y-size*.55)
      ctx.lineTo(a.x-size*.32,a.y-size*.6);ctx.lineTo(a.x-size*.68,a.y-size)
      ctx.strokeStyle='#8ce5ff';ctx.lineWidth=1.2;ctx.stroke()
    }
    surface.dataset.state=!shot?'idle':ms<120?'charge':ms<200?'flick':ms<700?'fire':'recover'
    renderer.render(scene,camera)
    if (!status.hidden && surface.clientWidth && surface.clientHeight && !renderer.getContext().isContextLost()) {
      surface.dataset.ready = 'true'
      status.hidden = true
    }
    if(aiming)shoulder.quaternion.copy(bakedArm)
    head.quaternion.copy(baseHead);chest.quaternion.copy(baseChest)
    raf=requestAnimationFrame(loop)
  }
  function wake(){if(!raf&&visible&&!document.hidden){previous=0;raf=requestAnimationFrame(loop)}}
  function pause(){cancelAnimationFrame(raf);raf=0;ctx.clearRect(0,0,host.innerWidth,host.innerHeight)}
  function onVisibility(){if(document.hidden)pause();else wake()}
  const intersection=new host.IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)wake();else pause()})
  intersection.observe(frame||surface)
  const localMove=e=>{lastPointer=hostPoint(e.clientX,e.clientY);if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)didDrag=true}
  const hostMove=e=>{lastPointer={x:e.clientX,y:e.clientY}}
  const hostClick=e=>{if(e.button===0&&!controlsTarget(e))begin({x:e.clientX,y:e.clientY})}
  surface.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};didDrag=false})
  surface.addEventListener('pointerup',()=>drag=null)
  surface.addEventListener('pointermove',localMove)
  surface.addEventListener('click',e=>{if(e.button===0&&!didDrag)begin(hostPoint(e.clientX,e.clientY))})
  surface.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();begin(hostPoint(innerWidth*.82,innerHeight*.23))}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      const offset=camera.position.clone().sub(orbit.target)
      offset.applyAxisAngle(new THREE.Vector3(0,1,0),e.key==='ArrowLeft'?-.22:.22)
      camera.position.copy(orbit.target).add(offset);orbit.update()
    }
  })
  if(frame){host.addEventListener('mousemove',hostMove,{passive:true});host.addEventListener('click',hostClick,true)}
  document.addEventListener('visibilitychange',onVisibility)
  window.addEventListener('pagehide',e=>{
    pause();if(e.persisted)return
    host.removeEventListener('mousemove',hostMove);host.removeEventListener('click',hostClick,true);host.removeEventListener('resize',resize)
    observer.disconnect();intersection.disconnect();fx.remove();orbit.dispose();reflections.dispose();renderer.dispose()
  })
  window.addEventListener('pageshow',wake)
  wake()
}
start().catch(error=>{
  console.error('立绘加载失败',error)
  status.hidden = false
  status.textContent = '3D 暂不可用，可切换原画'
})
