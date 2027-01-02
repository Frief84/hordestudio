const fs=require('node:fs');
const path=require('node:path');
const {chromium, launchOptions}=require('../../scratch/browser_runtime').browserRuntime();

const root=path.resolve(__dirname,'../..');
const worldDir=__dirname;

// The seven Phase 3 test worlds and the expected outcome of the production
// world validator (validateWorldData) for each: all seven are authored
// with production data structures (locations/entities, longTermGoals with
// subgoals, needProfile, npcActivityRules) and must pass. Note: passing
// validateWorldData proves import shape only, not functional simulation.
const worldSpecs=[
  {file:'npc-activity-multistep.json', expect:'pass'},
  {file:'npc-activity-time-dependent.json', expect:'pass'},
  {file:'npc-activity-interruption-world.json', expect:'pass'},
  {file:'npc-activity-blocked-world.json', expect:'pass'},
  {file:'npc-activity-alternative-world.json', expect:'pass'},
  {file:'npc-activity-multiple-npcs.json', expect:'pass'},
  {file:'npc-activity-recurring-needs.json', expect:'pass'}
];

(async()=>{
  const browser=await chromium.launch(launchOptions);
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='validate.test') return route.abort();
    const target=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
    if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()) return route.fulfill({status:404,body:''});
    const mime={'\.html$':'text/html','\.js$':'text/javascript','\.css$':'text/css'};
    const ext=path.extname(target);
    const contentType=mime[Object.keys(mime).find(re=>new RegExp(re).test(ext))]||'application/octet-stream';
    route.fulfill({contentType,body:fs.readFileSync(target)});
  });
  const page=await context.newPage();
  await page.goto('https://validate.test/');
  await page.waitForFunction(()=>typeof getWorldEditorDefinition==='function');

  const validate=async(world,label)=>page.evaluate((data)=>{
    try{
      getWorldEditorDefinition().validateWorldData(data.world,data.label);
      return {ok:true};
    }catch(e){
      return {ok:false,error:e.message};
    }
  },{world,label});

  const results=[];
  for(const spec of worldSpecs){
    const world=JSON.parse(fs.readFileSync(path.join(worldDir,spec.file),'utf8'));
    results.push(Object.assign({},spec,await validate(world,spec.file)));
  }

  // In-memory negative control (no file is written): a deep copy of a
  // passing world with the required `name` field removed. Removing `entities`
  // would not work as a control because the validator treats entities as
  // optional; `name` is required, so this is expected to fail.
  const baseFile='npc-activity-multistep.json';
  const badWorld=JSON.parse(fs.readFileSync(path.join(worldDir,baseFile),'utf8'));
  delete badWorld.name;
  const badResult=await validate(badWorld,'negative-control');

  await browser.close();

  let failures=0;
  console.log('World validator results (production validateWorldData, run in-page):');
  for(const r of results){
    const actual=r.ok?'pass':'fail';
    const match=r.expect===actual;
    if(!match) failures++;
    console.log(`${match?'OK  ':'BAD '}${r.file}: expected ${r.expect}, got ${actual}${r.error?` (${r.error})`:''}`);
  }
  const badActual=badResult.ok?'pass':'fail';
  const badMatch=badActual==='fail';
  if(!badMatch) failures++;
  console.log(`${badMatch?'OK  ':'BAD '}negative-control (${baseFile} copy without required name): expected fail, got ${badActual}${badResult.error?` (${badResult.error})`:''}`);

  if(failures){
    process.exitCode=1;
    console.log(`\n${failures} expectation(s) violated.`);
  }else{
    console.log('\nAll expectations met.');
  }
})().catch(err=>{
  console.error('FATAL:',err);
  process.exitCode=1;
});
