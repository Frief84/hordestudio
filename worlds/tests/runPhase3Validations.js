const fs=require('node:fs');
const path=require('node:path');
const {validateWorld}=require('./validateWorld.js');
const worldFiles=[
  'npc-activity-blocked-world.json',
  'npc-activity-recurring-needs.json',
  'npc-activity-multistep.json',
  'npc-activity-multiple-npcs.json',
  'npc-activity-interruption-world.json',
  'npc-activity-time-dependent.json',
  'npc-activity-alternative-world.json'
];

worldFiles.forEach(f=>{
  const full=path.join(__dirname,f);
  let world;
  try{
    world=JSON.parse(fs.readFileSync(full,'utf8'));
  }catch(e){
    console.error('Invalid JSON for',f,':',e.message);
    return;
  }
  try{validateWorld(world,path.basename(f));}
  catch(e){console.error('Validation failed for',f,':',e.message);}
});
