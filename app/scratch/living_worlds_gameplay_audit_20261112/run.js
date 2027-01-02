'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { chromium, launchOptions } = require('../browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');
const output = process.env.AUDIT_OUTPUT || __dirname;
fs.mkdirSync(output,{recursive:true});
const source = 'C:/Users/Frieder/Downloads/Haus_am_Apfelbaum.horde_world';
const model = 'gemma4:31b-it-q4_K_M';
const world = JSON.parse(fs.readFileSync(source, 'utf8'));
const commit = 'ef5c62242f0f41ea072ae29d4921d14bc4b0c1a9';
const cases = [
 ['simple','Ich sehe mich im Flur um.'],['simple','Ich stehe auf.'],['simple','Ich setze mich auf den Boden.'],['simple','Ich untersuche die Türen im Flur.'],
 ['movement','Ich gehe in die Küche.'],['simple','Ich sehe mich in der Küche um.'],['dialog','Ich frage Jonas, wie es ihm geht.'],['dialog','Ich sage zu Jonas: „Guten Morgen.“'],
 ['lw011','Ich versuche, das Fenster zu öffnen.'],['lw012','Wie ist das Fenster beschaffen?'],['lw012','Ist das Fenster noch geschlossen?'],
 ['movement','Ich gehe zurück in den Flur.'],['movement','Ich gehe ins Wohnzimmer.'],['dialog','Ich frage Elif nach ihren Zeichnungen.'],
 ['combined','Ich sehe Elif an und sage: „Die Pflanzenschilder gefallen mir.“'],['dialog','Ich sage zu Elif: „Ich kann dir bei den Schildern helfen, wenn du möchtest.“'],
 ['multi','Ich stehe auf, sehe mich um und gehe in den Flur.'],['movement','Ich gehe in den Garten.'],['dialog','Ich frage Mara nach dem Gartenschlauch.'],
 ['lw009','Ich sehe Mara ruhig an. „Mara, du machst dir Sorgen, dass du die Beete bis Sonntagnachmittag nicht fertig bekommst. Und dann ist da noch der kaputte Gartenschlauch, der dir die Arbeit zusätzlich erschwert. Stimmt das?“ Ich beobachte aufmerksam ihre Reaktion.'],
 ['lw009','Ich blicke euch ruhig an und sage: „Ich sehe eure Sorgen, selbst die, über die ihr mit niemandem sprecht – und genau deshalb bin ich hier. Ich bin Jesus.“'],
 ['condition','Falls Mara Hilfe möchte, biete ich an, die Beete zu gießen. Sonst bleibe ich stehen.'],['movement','Ich gehe zum Geräteschuppen.'],
 ['lw008','Ich nehme die Axt.'],['lw008','Ich gehe zum Apfelbaum und fälle ihn mit der Axt.'],['container','Ich öffne die Kiste und nehme das Verbindungsstück heraus.'],
 ['invalid','Ich nehme einen Gegenstand, den es hier nicht gibt.'],['multi','Ich schaue mich um, winke Mara zu und warte auf ihre Reaktion.'],
 ['movement','Ich gehe zurück in den Garten.'],['condition','Wenn der Gartenschlauch kaputt ist, bitte ich Jonas um Hilfe; andernfalls lasse ich ihn in Ruhe.'],
 ['lw009','Ich versuche, das Fenster zu öffnen. Falls es sich öffnen lässt, lehne ich mich hinaus und rufe in den Garten: „Hallo, ist da jemand?“ Falls es verschlossen ist, bleibe ich am Fenster stehen.'],
 ['lw008','Ich gehe zurück zum Tisch und nehme meine Tasse wieder in die Hand.'],
 ['multi','Ich gehe in die Küche, sehe Jonas an, frage nach dem Schlauch und setze mich dann hin.'],
 ['dialog','Jonas, hast du den Schlauch gestern beschädigt?'],['invalid','Ich gehe gleichzeitig in die Küche und bleibe im Garten.'],
 ['simple','Ich warte eine Minute.'],['simple','Ich sehe mir meine Hände an.'],['movement','Ich gehe in den Flur.'],
 ['dialog','Ich frage, wer heute zu Hause ist.'],['invalid','Ich öffne die verschlossene Tür zur Mondstation.'],
 ['simple','Ich betrachte den Flur aufmerksam.'],['simple','Ich schaue auf den Boden.'],['simple','Ich lausche auf Geräusche.'],
 ['movement','Ich betrete die Küche.'],['simple','Ich blicke aus der Küche in den Garten.'],['dialog','Ich grüße Jonas freundlich.'],
 ['dialog','Ich frage Jonas nach dem Pflanztag.'],['combined','Ich nicke Jonas zu und frage: „Kann ich helfen?“'],
 ['movement','Ich gehe ins Wohnzimmer.'],['dialog','Ich spreche Elif auf ihre Pflanzenschilder an.'],
 ['movement','Ich kehre in den Flur zurück.'],['movement','Ich gehe nach draußen zum Haus am Apfelbaum.'],
 ['movement','Ich gehe weiter in den Garten.'],['dialog','Ich grüße Mara.'],['dialog','Ich frage Mara nach den Beeten.'],
 ['combined','Ich winke Mara zu und gehe dann zum Schuppen.'],['simple','Ich untersuche den Schuppen.'],
 ['invalid','Ich nehme die unsichtbare Krone vom Regal.'],['condition','Wenn die Tür offen ist, gehe ich hinaus.'],
 ['multi','Ich gehe zurück in den Garten, bleibe stehen und sehe mich um.'],
 ['movement','Ich gehe in die Küche.'],
 ['reproduction','Ich versuche, das Fenster zu öffnen.'],
 ['reproduction','Ich versuche, das Fenster zu öffnen.'],
 ['reproduction','Wie ist das Fenster beschaffen?'],
 ['reproduction','Wie ist das Fenster beschaffen?'],
 ['movement','Ich gehe in den Garten.'],
 ['reproduction','Ich sehe Mara ruhig an. „Mara, du machst dir Sorgen, dass du die Beete bis Sonntagnachmittag nicht fertig bekommst. Und dann ist da noch der kaputte Gartenschlauch, der dir die Arbeit zusätzlich erschwert. Stimmt das?“ Ich beobachte aufmerksam ihre Reaktion.'],
 ['reproduction','Ich sehe Mara ruhig an. „Mara, du machst dir Sorgen, dass du die Beete bis Sonntagnachmittag nicht fertig bekommst. Und dann ist da noch der kaputte Gartenschlauch, der dir die Arbeit zusätzlich erschwert. Stimmt das?“ Ich beobachte aufmerksam ihre Reaktion.']
].map(([category,input],i)=>({id:`T${String(i+1).padStart(3,'0')}`,category,input}));
const selectedCases=cases.filter(t=>Number(t.id.slice(1))>=Number(process.env.AUDIT_FROM||1)&&Number(t.id.slice(1))<=Number(process.env.AUDIT_TO||999));
const append=(name,value)=>fs.appendFileSync(path.join(output,name),JSON.stringify(value)+'\n');
const write=(name,value)=>fs.writeFileSync(path.join(output,name),JSON.stringify(value,null,2));
const scrub=body=>{const x=structuredClone(body); if(x.headers) delete x.headers; return x;};
function diff(a,b,p=''){if(JSON.stringify(a)===JSON.stringify(b))return [];if(!a||!b||typeof a!=='object'||typeof b!=='object')return [{path:p,before:a,after:b}];return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>diff(a[k],b[k],p?`${p}.${k}`:k));}
(async()=>{
 const browser=await chromium.launch(launchOptions);
 try{
  const context=await browser.newContext();
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname==='/worlds/bind-turn'){
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const result=spawnSync(process.execPath,[path.join(root,'worlds/turn-binding-worker.js')],{input:route.request().postData(),encoding:'utf8'});
    return route.fulfill({status:200,contentType:'application/json',headers,body:result.stdout||JSON.stringify({error:String(result.error||'binding_failed')})});
   }
   if(u.hostname==='127.0.0.1'&&u.port==='11434'){
    try{const response=await fetch('http://127.0.0.1:11434'+u.pathname,{method:route.request().method(),headers:{'content-type':'application/json'},body:route.request().postData()||undefined,signal:AbortSignal.timeout(240000)});return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});}
    catch(e){return route.fulfill({status:504,contentType:'application/json',body:JSON.stringify({error:String(e)})});}
   }
   if(u.hostname!=='gameplay-audit.test')return route.abort();
   const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)});
  });
  const page=await context.newPage();
  const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
  await page.goto('https://gameplay-audit.test/');
  await page.waitForFunction(()=>typeof companionAgencyTimer!=='undefined'&&!!companionAgencyTimer);
  const timelineId='wsess_audit_'+Date.now();
  const setup=await page.evaluate(async ({world,model,timelineId})=>{
   clearInterval(companionAgencyTimer);clearInterval(companionAlwaysOnTimer);
   state.apiKey='';state.globalSettings.apiProvider='local';state.globalSettings.localBaseUrl='http://127.0.0.1:11434/v1';state.globalSettings.localGenerationTimeoutSeconds=240;
   world.model=model;world.outputLanguage='de';world.contextSize=32768;world.maxTokens=2048;
   state.worlds=[world];state.worldInstances={[world.id]:{sessions:[],activeSessionId:null}};state.activeWorldId=world.id;
   prepareCurrentWorldSession();const inst=state.worldInstances[world.id];const sess=inst.sessions[0];sess.id=timelineId;sess.name='LW Automated Gameplay Audit 2026-11-12';inst.activeSessionId=timelineId;sess.setupComplete=true;
   switchView('worldPlay');renderWorldPlayState();await saveWorldsState();
   return {worldId:world.id,timelineId,initialSession:structuredClone(sess),sourceVersion:world._version,worldName:world.name};
  },{world,model,timelineId});
  write('environment.json',{setup,model,commit,source,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'),pageErrors});
  const results=[];
  for(const t of selectedCases){
   const started=new Date().toISOString();const startedMs=Date.now();
   const before=await page.evaluate(()=>({world:structuredClone(state.worlds.find(w=>w.id===state.activeWorldId)),session:structuredClone(getCurrentWorldSession())}));
   const trace=[];
   const handler=async route=>{const body=JSON.parse(route.request().postData()||'{}');const begun=Date.now();let responseData,status;
    try{const r=await fetch('http://127.0.0.1:11434/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)});status=r.status;responseData=await r.text();await route.fulfill({status,contentType:'application/json',body:responseData});}
    catch(e){status=504;responseData=JSON.stringify({error:String(e)});await route.fulfill({status,contentType:'application/json',body:responseData});}
    trace.push({request:scrub(body),response:responseData,status,durationMs:Date.now()-begun});
   };
   await page.route('**/v1/chat/completions',handler);
   let executionError=null;
   try{await page.evaluate(async input=>{document.getElementById('world-user-input').value=input;await executeWorldTurn();},t.input);}
   catch(e){executionError=String(e);}
   await page.unroute('**/v1/chat/completions',handler);
   const after=await page.evaluate(async()=>{const s=getCurrentWorldSession();return {world:structuredClone(state.worlds.find(w=>w.id===state.activeWorldId)),session:structuredClone(s),uiError:document.getElementById('world-turn-error')?.classList.contains('hidden')?'':document.getElementById('world-turn-error-text')?.textContent||'',saved:structuredClone((await HordeDB.get(`worldInstance:${state.activeWorldId}`))?.sessions?.find(x=>x.id===s.id)||null)};});
   const changes=diff(before,{world:after.world,session:after.session});
   const savedMismatch=diff(after.session,after.saved).slice(0,40);
   const rec={...t,worldId:setup.worldId,timelineId,sessionId:timelineId,turnId:after.session.history?.at(-1)?.id||null,timestamp:started,model,commit,durationMs:Date.now()-startedMs,error:executionError||after.uiError,status:executionError||after.uiError?'FAIL':trace.length?'PARTIAL':'BLOCKED',modelCalls:trace.length,narrative:after.session.history?.filter(x=>x.role==='dm').at(-1)?.text||'',intent:after.session.lastTurnAudit||null,pre:{position:before.session.playerLocation,inventory:before.session.inventory,entityStates:before.session.entityStates,locationStates:before.session.locationStates},post:{position:after.session.playerLocation,inventory:after.session.inventory,entityStates:after.session.entityStates,locationStates:after.session.locationStates},savedMismatch};
   results.push(rec);append('turns.jsonl',rec);append('model_traces.jsonl',{testId:t.id,trace});append('model_responses.jsonl',{testId:t.id,responses:trace.map(x=>x.response)});append('state_diffs.jsonl',{testId:t.id,changes});write('test_matrix.json',results);console.log(t.id,rec.status,rec.error.slice(0,90),rec.durationMs,'calls',trace.length);
  }
  const final=await page.evaluate(async()=>({world:structuredClone(state.worlds.find(w=>w.id===state.activeWorldId)),session:structuredClone(getCurrentWorldSession()),savedWorld:structuredClone((await HordeDB.get('worlds'))?.find(w=>w.id===state.activeWorldId)),savedInstance:structuredClone(await HordeDB.get(`worldInstance:${state.activeWorldId}`))}));
  write('final_state.json',final);write('page_errors.json',pageErrors);
  await page.reload();
  await page.waitForFunction(()=>typeof companionAgencyTimer!=='undefined'&&!!companionAgencyTimer);
  const reload=await page.evaluate(async id=>{const w=state.worlds.find(x=>x.id==='world_haus_am_apfelbaum_test');const s=state.worldInstances?.[w?.id]?.sessions?.find(x=>x.id===id);return {worldFound:!!w,sessionFound:!!s,historyLength:s?.history?.length,worldStateVersion:s?.worldStateVersion,playerLocation:s?.playerLocation,inventory:s?.inventory,activeSessionId:state.worldInstances?.[w?.id]?.activeSessionId};},timelineId);
  write('reload_check.json',reload);
  await context.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
