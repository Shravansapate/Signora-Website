import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Uses the supplied GLBs as-is. Render only for controls, loading, and finite expressions.
export class SoraViewer {
 constructor(root) {
  this.root=root; this.host=root.querySelector('.viewer-host');
  this.status=root.querySelector('.viewer-status'); this.events=new AbortController();
  this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
  this.disposed=false; this.visible=true; this.epoch=0;
  this.detachedTextures=new WeakMap();
 }
 async init() {
  try {
   this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
   this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
   this.renderer.setClearColor(0x000000,0);
   this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.85;
   this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
   // The key light and floor are fixed. Only model or pose changes cast
   // a new shadow, so orbit and zoom can reuse the existing shadow map.
   this.renderer.shadowMap.autoUpdate=false;
   this.host.append(this.renderer.domElement);
   this.scene=new THREE.Scene();
   this.camera=new THREE.PerspectiveCamera(34,1,.1,100);
   this.controls=new OrbitControls(this.camera,this.renderer.domElement);
   this.renderer.domElement.style.touchAction='pan-y';
   this.controls.enablePan=false;this.controls.enableZoom=false;this.controls.enableDamping=false;
   this.controls.minPolarAngle=.4;this.controls.maxPolarAngle=Math.PI*.64;
   this.controls.addEventListener('change',()=>this.invalidate());
   const pmrem=new THREE.PMREMGenerator(this.renderer), room=new RoomEnvironment();
   this.environment=pmrem.fromScene(room,.04);this.scene.environment=this.environment.texture;this.scene.environmentIntensity=.5;
   pmrem.dispose();room.dispose();
   this.scene.add(new THREE.HemisphereLight(0xfff9e7,0x727661,1.2));
   const key=new THREE.DirectionalLight(0xfff2cf,2);key.position.set(3,6,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-3;key.shadow.camera.right=3;key.shadow.camera.top=5;key.shadow.camera.bottom=-1;key.shadow.normalBias=.035;this.scene.add(key);
   const rim=new THREE.DirectionalLight(0xd6edc5,1);rim.position.set(-4,3,-2);this.scene.add(rim);
   const floor=new THREE.Mesh(new THREE.CylinderGeometry(1.55,1.65,.24,64),new THREE.MeshStandardMaterial({color:0xcac9b8,roughness:.85}));
   floor.position.y=-.13;floor.receiveShadow=true;this.scene.add(floor);
   this.reset();this.resize();
   this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(this.host);
   this.intersection=new IntersectionObserver(([entry])=>{this.visible=entry.isIntersecting;if(this.visible)this.invalidate();else this.pause();});this.intersection.observe(this.root);
   const signal=this.events.signal;
   document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause();else this.invalidate();},{signal});
   window.addEventListener('pagehide',event=>{if(event.persisted)this.pause();else this.destroy();},{signal});
   window.addEventListener('pageshow',()=>this.invalidate(),{signal});
   this.root.addEventListener('click',event=>{const button=event.target.closest('[data-sora-action]');if(button)this.action(button.dataset.soraAction);},{signal});
   this.reduced.addEventListener('change',()=>{if(this.reduced.matches){this.animationEnd=0;this.invalidate();}},{signal});
   this.root.querySelector('[data-sora-gesture]').addEventListener('change',event=>this.play(event.target.value),{signal});
   this.root.querySelector('[data-sora-quality]').addEventListener('change',()=>this.load().catch(()=>{}),{signal});
   this.host.addEventListener('keydown',event=>{
    const keys={ArrowLeft:'left',ArrowRight:'right','+':'in','=':'in','-':'out',Home:'reset'};
    if(keys[event.key]){event.preventDefault();this.action(keys[event.key]);}
   },{signal});
   this.renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();this.status.textContent='The 3D view was interrupted. Reload this page to try again.';this.pause();},{signal});
   await this.load();
   return this;
  } catch(error) {
   this.status.textContent='The 3D view is unavailable on this device. You can still explore Signora’s products and story.';
   this.root.classList.remove('viewer-loading','viewer-ready');this.root.dataset.viewerError=error.message;
   this.destroy();return this;
  }
 }
 async load() {
  const epoch=++this.epoch;
  this.manager?.abort();
  this.root.classList.add('viewer-loading');
  const studio=this.root.querySelector('[data-sora-quality]').value==='master';
  const variant=studio?'master':matchMedia('(max-width: 767px)').matches?'mobile':'desktop';
  this.asset=`/models/sora-${variant}.glb`;
  this.status.textContent=studio?'Loading studio detail…':'Loading SORA…';
  this.manager=new THREE.LoadingManager();
  try {
   const gltf=await new GLTFLoader(this.manager).loadAsync(this.asset);
   if(this.disposed||epoch!==this.epoch){this.disposeModel(gltf.scene);return;}
   if(this.model){this.mixer?.stopAllAction();this.mixer?.uncacheRoot(this.model);this.scene.remove(this.model);this.disposeModel(this.model);}
   this.model=gltf.scene;this.clips=gltf.animations;
   this.model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;
    for(const material of (Array.isArray(object.material)?object.material:[object.material])){
     if(material.name.includes('Ivory_Ceramic')){
      if(material.roughnessMap || material.metalnessMap)
       this.detachedTextures.set(material,[material.roughnessMap,material.metalnessMap].filter(Boolean));
      material.roughnessMap=null;material.metalnessMap=null;material.roughness=.48;material.metalness=.06;
     }
     if(material.name.includes('Lime_')){material.emissiveIntensity=.9;material.toneMapped=false;}
    }
   }});
   const box=new THREE.Box3().setFromObject(this.model),size=box.getSize(new THREE.Vector3());
   this.model.scale.setScalar(3.7/size.y);
   const scaled=new THREE.Box3().setFromObject(this.model),center=scaled.getCenter(new THREE.Vector3());
   this.model.position.set(-center.x,-scaled.min.y,-center.z);
   this.scene.add(this.model);
   this.mixer=new THREE.AnimationMixer(this.model);
   this.root.dataset.modelVariant=variant;
   this.root.querySelector('.viewer-toolbar').hidden=false;
   this.root.classList.add('viewer-ready');this.root.classList.remove('viewer-loading');
   this.reset();
   this.root.querySelector('[data-sora-gesture]').value='';
   if(!this.reduced.matches && this.clips.some(clip=>clip.name==='Idle')) this.play('Idle');
   this.status.textContent='SORA is ready. Drag to rotate, or use the controls.';
   this.invalidate();
  }catch(error){if(epoch!==this.epoch||this.disposed)return;this.root.classList.remove('viewer-loading');this.status.textContent='SORA couldn’t load. Please try the playground again.';throw error;}
 }
 reset(){this.camera.position.set(.8,2.1,7.7);this.controls.target.set(0,1.85,0);this.controls.update();this.renderer.shadowMap.needsUpdate=true;this.invalidate();}
 action(action){
  if(action==='reset'){this.root.querySelector('[data-sora-gesture]').value='';delete this.root.dataset.gesture;this.mixer?.stopAllAction();this.animationEnd=0;this.reset();this.status.textContent='View reset.';return;}
  if(action==='left'||action==='right'){
   const delta=action==='left'?.28:-.28;
   const offset=this.camera.position.clone().sub(this.controls.target);offset.applyAxisAngle(new THREE.Vector3(0,1,0),delta);this.camera.position.copy(this.controls.target).add(offset);
  } else {
   const offset=this.camera.position.clone().sub(this.controls.target),factor=action==='in'?.86:1.16;
   const length=THREE.MathUtils.clamp(offset.length()*factor,4.5,12);offset.setLength(length);this.camera.position.copy(this.controls.target).add(offset);
  }
  this.controls.update();this.invalidate();
 }
 play(name){
  const clip=this.clips?.find(clip=>clip.name===name);if(!clip)return;
  this.mixer.stopAllAction();const action=this.mixer.clipAction(clip);action.reset().setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();
  this.root.dataset.gesture=name;
  this.renderer.shadowMap.needsUpdate=true;
  this.status.textContent=`SORA: ${name.toLowerCase()}. Character expression, not sign language.`;
  if(this.reduced.matches){this.mixer.update(clip.duration*.55);this.animationEnd=0;}else this.animationEnd=performance.now()+clip.duration*1000;
  this.lastTime=performance.now();this.invalidate();
 }
 resize(){
  if(!this.renderer||this.disposed)return;
  const {width,height}=this.host.getBoundingClientRect();
  if(!width||!height||(width===this.width&&height===this.height))return;
  this.width=width;this.height=height;
  this.renderer.setSize(width,height,false);
  this.camera.aspect=width/height;this.camera.updateProjectionMatrix();this.invalidate();
 }
 invalidate(){
  if(this.raf||this.disposed||!this.visible||document.hidden||!this.model)return;
  this.raf=requestAnimationFrame(time=>{
   this.raf=0;
   if(this.animationEnd){
    this.mixer.update(Math.max(0,Math.min((time-(this.lastTime||time))/1000,.05)));
    this.lastTime=time;
    this.renderer.shadowMap.needsUpdate=true;
    if(time>=this.animationEnd)this.animationEnd=0;
   }
   this.renderer.render(this.scene,this.camera);
   if(this.animationEnd>time)this.invalidate();
  });
 }
 pause(){cancelAnimationFrame(this.raf);this.raf=0;this.lastTime=performance.now();}
 disposeModel(model){
  const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
  model.traverse(object=>{
   if(object.geometry)geometries.add(object.geometry);
   if(object.skeleton)skeletons.add(object.skeleton);
   if(!object.material)return;
   for(const material of Array.isArray(object.material)?object.material:[object.material]){
    materials.add(material);
    for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
    for(const texture of this.detachedTextures.get(material)||[])textures.add(texture);
    this.detachedTextures.delete(material);
   }
  });
  skeletons.forEach(skeleton=>skeleton.dispose());
  textures.forEach(texture=>{texture.dispose();texture.source?.data?.close?.();});
  materials.forEach(material=>material.dispose());
  geometries.forEach(geometry=>geometry.dispose());
 }
 destroy(){if(this.disposed)return;this.disposed=true;this.epoch++;this.pause();this.events.abort();this.manager?.abort();this.observer?.disconnect();this.intersection?.disconnect();this.controls?.dispose();this.mixer?.stopAllAction();if(this.scene)this.disposeModel(this.scene);this.environment?.dispose();this.renderer?.dispose();this.renderer?.forceContextLoss();this.renderer?.domElement.remove();this.root.classList.remove('viewer-ready');}
}
