const fs=require('node:fs');
const path=require('node:path');
const {validateWorld}=require('./validateWorld.js');

if (process.argv.length < 3) {
  console.error('Usage: node loadAndValidateWorld.js <world-file>');
  process.exit(1);
}
const worldPath=process.argv[2];
const world=JSON.parse(fs.readFileSync(worldPath, 'utf8'));
validateWorld(world, path.basename(worldPath));
