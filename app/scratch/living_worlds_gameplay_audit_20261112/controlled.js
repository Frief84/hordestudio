'use strict';
const fs=require('node:fs');const path=require('node:path');
const resolved=require('../../worlds/resolved-intent');const scene=require('../../worlds/scene-draft');
const dir=__dirname;const world=JSON.parse(fs.readFileSync('C:/Users/Frieder/Downloads/Haus_am_Apfelbaum.horde_world','utf8'));
const refs=[...world.locations,...world.entities];
const specs=[
 ['observation','Ich sehe mir den Flur an.','observation'],['observation','Ich betrachte die Küche.','observation'],
 ['observation','Ich schaue in den Garten.','observation'],['observation','Ich untersuche die Wände.','observation'],
 ['movement','Ich gehe in die Küche.','travel','loc_kueche'],['movement','Ich betrete den Garten.','travel','loc_garten'],
 ['movement','Ich gehe zum Schuppen.','travel','loc_schuppen'],['movement','Ich kehre in den Flur zurück.','travel','loc_flur'],
 ['dialog','Ich sage: „Hallo.“','speech'],['dialog','Ich frage nach dem Wetter.','question'],
 ['gesture','Ich winke.','gesture'],['gesture','Ich nicke langsam.','gesture'],
 ['activity','Ich sitze auf dem Boden.','activity'],['activity','Ich bleibe stehen.','activity'],
 ['wait','Ich warte eine Minute.','wait'],['wait','Ich warte auf eine Antwort.','wait'],
 ['item','Ich nehme die Axt.','transfer','axt'],['item','Ich nehme die Tasse.','transfer','tasse'],
 ['item','Ich lege die Axt ab.','transfer','axt'],['item','Ich übergebe die Tasse an Jonas.','transfer','tasse'],
 ['interaction','Ich öffne das Fenster.','interaction','fenster'],['interaction','Ich schließe die Tür.','interaction','tuer'],
 ['interaction','Ich öffne die Kiste.','interaction','kiste'],['interaction','Ich benutze den Schlauch.','interaction','schlauch'],
 ['invalid','Ich reise zur Mondstation.','travel','mondstation'],['invalid','Ich rede mit dem Drachen.','question','drache'],
 ['source','Ich sehe mich um und gehe in die Küche.','observation',null,'Ich sehe mich um'],
 ['source','Ich nicke und sage Hallo.','gesture',null,'Ich nicke'],
 ['source','Wenn es regnet, bleibe ich im Haus.','activity',null,'bleibe ich im Haus'],
 ['source','Ich frage Mara, ob sie Hilfe braucht.','question',null,'Ich frage Mara'],
 ['alias','Ich gehe in die Küche.','travel','Küche'],['alias','Ich gehe in den Garten.','travel','Garten'],
 ['alias','Ich frage Mara nach der Arbeit.','question','Mara'],['alias','Ich frage Jonas nach dem Schlauch.','question','Jonas'],
 ['alias','Ich grüße Elif.','speech','Elif'],['ambiguous','Ich suche einen Ausgang.','travel','ausgang'],
 ['unknown','Ich nehme den silbernen Schlüssel.','transfer','silberner_schluessel'],
 ['unknown','Ich öffne den Tresor.','interaction','tresor'],
 ['unknown','Ich gehe ins Labor.','travel','labor'],['unknown','Ich beobachte den Roboter.','observation','roboter'],
 ['observation','Ich mustere die Garderobe.','observation'],['observation','Ich prüfe die Hintertür.','observation'],
 ['movement','Ich laufe zum Wohnzimmer.','travel','loc_wohnzimmer'],['movement','Ich schlendere zum Haus.','travel','loc_haus'],
 ['dialog','Ich rufe laut Guten Morgen.','speech'],['dialog','Ich frage nach dem Mittagessen.','question'],
 ['gesture','Ich hebe die Hand.','gesture'],['activity','Ich knie mich hin.','activity'],
 ['invalid','Ich greife nach dem goldenen Pokal.','transfer','goldener_pokal'],
 ['source','Ich sehe mich um und nicke Mara zu.','observation',null,'Ich sehe mich um']
];
const out=[];for(let i=0;i<specs.length;i++){
 const [category,input,kind,target,quote]=specs[i];const step={source_quote:quote||input,kind};
 if(kind==='travel')step.destination_id=target;
 if(kind==='transfer'){step.item_id=target;step.operation=input.includes('lege')?'drop':input.includes('übergebe')?'give':'take';if(step.operation==='give')step.recipient_id='npc_jonas';}
 if(kind==='interaction'){step.target_id=target;step.operation=input.includes('schließe')?'close':input.includes('öffne')?'open':'use';}
 if(kind==='observation'&&target)step.target_id=target;
 if(kind==='question'){step.utterance=input;if(target)step.recipient_id=target;}
 if(kind==='speech'){step.utterance=input;if(target)step.recipient_id=target;}
 if(kind==='activity')step.activity=input;
 if(kind==='wait'&&input.includes('Minute'))step.minutes=1;
 const raw={protocol:'resolved_intent_v1',steps:[step]};
 const normalized=resolved.normalizeProposal(raw,{input,references:refs,people:world.entities.filter(e=>e.type==='npc')});
 const coverage=scene.playerRequestCoverage(input,normalized.steps.map(x=>({request:x.source_quote})));
 const validation=resolved.validate(normalized,{input,references:refs});
 const result={id:`C${String(i+61).padStart(3,'0')}`,category,input,mode:'controlled_validator',model:null,modelCalls:0,worldId:world.id,timelineId:null,request:raw,normalized,coverage,validation,stageReached:'semantic_validation',status:coverage.ok&&validation.ok?'PASS':'FAIL',interpretation:'Nur Validator-Grenztest; keine Modellantwort, Aktionsauflösung, Erzählung oder Speicherung'};
 out.push(result);
 fs.appendFileSync(path.join(dir,'controlled_turns.jsonl'),JSON.stringify(result)+'\n');
}
fs.writeFileSync(path.join(dir,'controlled_matrix.json'),JSON.stringify(out,null,2));
console.log('controlled',out.length,'pass',out.filter(x=>x.status==='PASS').length,'fail',out.filter(x=>x.status==='FAIL').length);
