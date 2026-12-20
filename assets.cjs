// Explicit asset routes keep source sequences in place and avoid exposing the workspace.
const sequenceAssets = {
 '/favicon.ico': ['public/favicon.ico','image/x-icon'],
 '/style.css': ['public/style.css','text/css'],
 '/app.js': ['public/app.js','text/javascript'],
 '/contact.js': ['public/contact.js','text/javascript'],
 '/meet-sora.js': ['public/meet-sora.js','text/javascript'],
 '/meet-sora.css': ['public/meet-sora.css','text/css'],
 '/frames/meet-sora/manifest.json': ['public/frames/meet-sora/manifest.json','application/json'],
 '/frames/meet-sora/poster.webp': ['public/frames/meet-sora/frame_0001.webp','image/webp'],
 '/frames/meet-sora/mobile/poster.webp': ['public/frames/meet-sora/mobile/frame_0001.webp','image/webp'],
 '/services-sequence.js': ['public/services-sequence.js','text/javascript'],
 '/frames/services/manifest.json': ['public/frames/services/manifest.json','application/json'],
 '/frames/services/poster.webp': ['public/frames/services/frame_0001.webp','image/webp'],
 '/frames/services/mobile/poster.webp': ['public/frames/services/mobile/frame_0001.webp','image/webp'],
 '/brand.css': ['public/brand.css', 'text/css'],
 '/brand.js': ['public/brand.js', 'text/javascript'],
 '/sora-viewer.js': ['public/sora-viewer.js', 'text/javascript'],
 '/models/sora-desktop.glb': ['sora-desktop.glb', 'model/gltf-binary'],
 '/models/sora-mobile.glb': ['sora-mobile.glb', 'model/gltf-binary'],
 '/models/sora-master.glb': ['sora-master.glb', 'model/gltf-binary'],
 '/vendor/three/three.module.js': ['node_modules/three/build/three.module.js', 'text/javascript'],
 '/vendor/three/three.core.js': ['node_modules/three/build/three.core.js', 'text/javascript'],
 '/fonts/manrope.woff2': ['node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2','font/woff2'],
 '/fonts/fraunces.woff2': ['node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-italic.woff2','font/woff2'],
 '/sequence.css': ['public/sequence.css', 'text/css'],
 '/scroll-sequence.js': ['public/scroll-sequence.js', 'text/javascript'],
 '/sequence-init.js': ['public/sequence-init.js', 'text/javascript'],
 '/preloader.js': ['public/preloader.js', 'text/javascript'],
 '/preloader.css': ['public/preloader.css', 'text/css'],
 '/fonts/michroma-loader.woff2': ['public/fonts/michroma-latin.woff2', 'font/woff2'],
 '/fonts/space-grotesk-loader.woff2': ['public/fonts/space-grotesk-latin.woff2', 'font/woff2'],
 '/vendor/gsap.min.js': ['node_modules/gsap/dist/gsap.min.js', 'text/javascript'],
 '/vendor/ScrollTrigger.min.js': ['node_modules/gsap/dist/ScrollTrigger.min.js', 'text/javascript'],
 '/animations/sora/poster.webp': ['public/animations/sora/poster.webp', 'image/webp'],
 '/animations/sora/manifest.json': ['public/animations/sora/manifest.json', 'application/json'],
};

for(const addon of [
 'loaders/GLTFLoader.js','controls/OrbitControls.js','environments/RoomEnvironment.js',
 'utils/BufferGeometryUtils.js','utils/SkeletonUtils.js'
]){
 sequenceAssets['/vendor/three/addons/'+addon]=['node_modules/three/examples/jsm/'+addon,'text/javascript'];
}
module.exports=sequenceAssets;
