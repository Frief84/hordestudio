const fs=require('node:fs');
const path=require('node:path');
const {validateWorld}=require('./validateWorld.js');

if (process.argv.length < 3) {
  console.error('Usage: node loadTestWorld.js <world-file> [--hours <h> [--output <file>]]');
  process.exit(1);
}
const worldPath=process.argv[2];
const world=JSON.parse(fs.readFileSync(worldPath, 'utf8'));
validateWorld(world, path.basename(worldPath));
// Stats from production data structures: goals live on entities
// (longTermGoals/shortTermGoals/goalPool), resources are item entities.
const npcs=world.entities.filter(e=>e.type==='npc');
const goals=world.entities.reduce((sum, e) => sum
    + (Array.isArray(e.longTermGoals) ? e.longTermGoals.length : 0)
    + (Array.isArray(e.shortTermGoals) ? e.shortTermGoals.length : 0)
    + (Array.isArray(e.goalPool) ? e.goalPool.length : 0), 0);
const resources=world.entities.filter(e=>e.type==='item').length;
console.log(`NPCs: ${npcs.length}`);
console.log(`Goals: ${goals}`);
console.log(`Resources: ${resources}`);
console.log('Loaded world successfully.');
