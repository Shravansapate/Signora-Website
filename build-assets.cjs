'use strict';
// Publish the same URLs as the local Node handler, including virtual poster
// names. Scroll sequences use display-resolution WebP delivery variants.
const fs = require('node:fs');
const path = require('node:path');
const routes = require('./assets.cjs');

function assets() {
  const files = new Map(Object.entries(routes).map(([url, [source]]) => [url, source]));
  for (const name of fs.readdirSync('public/images')) {
    if (/^[a-z0-9-]+\.webp$/.test(name)) files.set('/images/'+name, 'public/images/'+name);
  }
  for (const base of ['/animations/sora','/frames/services','/frames/meet-sora']) {
    const manifest = JSON.parse(fs.readFileSync('public'+base+'/manifest.json','utf8'));
    for (const mode of ['desktop','mobile']) {
      const {pattern, frameCount, startIndex=1, frameStep=1} = manifest[mode];
      // Secondary mobile reels retain the sparse original frame numbers.
      const indices = mode === 'mobile' && manifest.starts ||
        Array.from({length:manifest.sourceCount || frameCount},(_,i)=>startIndex+i*frameStep);
      for (const i of indices) {
        const frame = pattern.replace('%04d', String(i).padStart(4,'0'));
        const url = path.posix.resolve(base,frame);
        const source = base === '/animations/sora'
          ? 'signora_sora_'+mode+'_optimized/'+frame
          : 'public'+url;
        files.set(url,source);
      }
    }
  }
  return files;
}

if (require.main === module) {
  const output = process.argv.includes('--public') ? 'public' : 'dist';
  const files = assets();
  for (const mode of ['desktop','mobile']) {
    const base = '/animations/sora/'+mode;
    const directory = path.join(output,base);
    if (!fs.existsSync(directory)) continue;
    for (const name of fs.readdirSync(directory)) {
      const url = base+'/'+name;
      if (/^frame_\d{4}\.webp$/.test(name) && !files.has(url))
        fs.unlinkSync(path.join(directory,name));
    }
  }
  for (const [url,source] of files) {
    const target = path.join(output,url);
    if (!fs.statSync(source).size) throw new Error('Empty asset '+source);
    if (path.resolve(source) === path.resolve(target)) continue;
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(source,target);
  }
  console.log('Published '+files.size+' static assets to '+output);
}
module.exports = assets;
