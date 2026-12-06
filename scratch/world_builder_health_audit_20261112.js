const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { buildContext } = require('./app_source');
const context = { console: { warn() {}, log() {}, error() {} }, globalThis: {}, crypto: { randomUUID: () => 'audit-uuid' } };
buildContext(vm, ['worldDirectoryHealth', 'validateWorldPathways', 'buildWorldLintReport', 'upgradeWorldSchemaData', 'worldSchemaVersion', 'validateWorldReferences', 'calibrateStructuralFindings'], context);
const base = { id:'audit',name:'Audit',schemaVersion:4,contextSize:32768,startLocationId:'a',regions:[{id:'r',name:'Vale',description:'Valley',tags:['valley']}],locations:[{id:'a',name:'Square',regionId:'r',mapType:'outdoor',description:'A square',tags:['town'],exits:[{targetLocationId:'b',text:'to Shop',mode:'walk',travelTime:5}]},{id:'b',name:'Shop',regionId:'r',mapType:'building',description:'A shop',tags:['shop'],exits:[{targetLocationId:'a',text:'to Square',mode:'walk',travelTime:5}]}],entities:[],groups:[],factions:[],lorebook:[] };
const clone = x => JSON.parse(JSON.stringify(x));
const scenarios = [
 ['clean', x=>{}],
 ['missing start', x=>{x.startLocationId='missing'}],
 ['dangling exit', x=>{x.locations[0].exits[0].targetLocationId='missing'}],
 ['missing reciprocal', x=>{x.locations[1].exits=[]}],
 ['orphan', x=>{x.locations.push({id:'c',name:'Cave',regionId:'r',mapType:'area',description:'A cave',tags:['cave'],exits:[]})}],
 ['bad parent', x=>{x.locations[1].parentLocationId='missing'}],
 ['thin optional descriptions', x=>{x.locations[0].tags=[];x.locations[0].description=''}],
 ['bad npc location', x=>{x.entities.push({id:'npc',name:'Mara',type:'npc',startLocation:'missing',homeLocation:'a',description:'Keeper',persona:'Quiet',schedule:[{locationId:'a'}],goal:'Trade',groupIds:['g']})}],
 ['bad item location', x=>{x.entities.push({id:'item',name:'Key',type:'item',startLocation:'missing',description:'Brass key'})}],
 ['bad lore', x=>{x.lorebook.push({keyword:'',text:'Legend'})}],
 ['bad lock description', x=>{x.locations[0].exits[0].text='locked door to Shop'}],
];
const results=scenarios.map(([name,mutate])=>{const world=clone(base);mutate(world);let directory,lint,pathways,references,calibration,error;try{directory=context.worldDirectoryHealth(world)}catch(e){error='readiness: '+e.message}try{lint=context.buildWorldLintReport(world)}catch(e){error=(error||'')+' lint: '+e.message}try{pathways=context.validateWorldPathways(world)}catch(e){error=(error||'')+' pathways: '+e.message}try{calibration=context.calibrateStructuralFindings(world,null).map(x=>x.type)}catch(e){error=(error||'')+' calibration: '+e.message}try{references=context.validateWorldReferences(world)}catch(e){error=(error||'')+' references: '+e.message}return {name,score:directory?.score,issues:directory?.issues.map(i=>i.area+': '+i.detail),lint:lint?.map(i=>i.msg),pathways,broken:references?.broken,calibration,error}});
fs.writeFileSync(path.join(__dirname,'world_builder_health_audit_20261112.json'),JSON.stringify(results,null,2));
console.log(JSON.stringify(results,null,2));



