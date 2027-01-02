'use strict';
const assert=require('node:assert/strict');
const {executeLinkedActions}=require('../worlds/linked-world-actions');
const world={id:'safety',entities:[{id:'key',name:'Bronze key',type:'item'},{id:'guide',name:'Guide',type:'npc'}],locations:[{id:'a',name:'Foyer',exits:[{targetLocationId:'b',travelTime:60}]},{id:'b',name:'Vault',exits:[{targetLocationId:'a',travelTime:60}]}]};
const initial={id:'safety_session',playerLocation:'a',inventory:[],entityStates:{player:{location:'a'},key:{location:'b'},guide:{location:'b',inventory:['Coin']}},unlockedExits:{},locationStates:{},npcRelationships:{},engineEvents:[],turnCount:1,bonusTimeMinutes:0,worldStateVersion:1};
const action=(id,kind,effects)=>({action_id:id,kind,status:'resolved',action_effects:effects});
const run=(actions,session=initial)=>executeLinkedActions({actions,events:[],narrative:actions.map(a=>({action_id:a.action_id,text:'The requested step completes.'}))},world,structuredClone(session));
for(const transfer of [{item_id:'key',from_id:'b',to_id:'player'},{item_id:'Coin',from_id:'guide',to_id:'player'}]){const r=run([action('take','physical',{item_transfer:[transfer]})]);assert.equal(r.outcomes.get('take'),'blocked');assert.equal(r.blockedReasons.get('take'),'item_out_of_reach');assert.deepEqual(r.working.getSession('inventory'),[]);}
const local=structuredClone(initial);local.entityStates.key.location='a';const pickup=run([action('take','physical',{item_transfer:[{item_id:'key',from_id:'a',to_id:'player'}]})],local);assert(pickup.ok);assert.deepEqual(pickup.working.getSession('inventory'),[{id:'key',name:'Bronze key',quantity:1}]);
const movement={actor_move:[{actor_id:'player',to_location_id:'b'}]};
const look=run([action('look','observation',movement)]);assert.equal(look.outcomes.get('look'),'blocked');assert.equal(look.blockedReasons.get('look'),'unrequested_player_movement');assert.equal(look.working.getSession('playerLocation'),'a');
const travel=run([action('go','travel',movement)]);assert(travel.ok);assert.equal(travel.outcomes.get('go'),'succeeded');assert.equal(travel.working.getSession('playerLocation'),'b');assert.equal(travel.working.getSession('bonusTimeMinutes'),0,'route time is billed by the World turn controller');
const stated=run([action('go','travel',{...movement,time_advance:[{minutes:60}]})]);assert(stated.ok);assert.equal(stated.working.getSession('bonusTimeMinutes'),60,'a stated journey duration and engine minimum must not add twice');
const waitThenTravel=run([action('wait','wait',{time_advance:[{minutes:30}]}),action('go','travel',movement)]);assert(waitThenTravel.ok);assert.equal(waitThenTravel.working.getSession('bonusTimeMinutes'),30,'the engine applies the explicit wait once; the controller bills route time separately');
assert.equal(initial.playerLocation,'a');assert.deepEqual(initial.inventory,[]);assert.equal(initial.bonusTimeMinutes,0);
console.log('PASS linked safety: spatial pickup/transfer, observation scope, movement scope, explicit-time deduplication, separate waits and immutable canonical input.');
