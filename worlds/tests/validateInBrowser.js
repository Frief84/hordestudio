const fs=require('node:fs');
const path=require('node:path');
const {chromium, launchOptions}=require('../../scratch/browser_runtime').browserRuntime();

const root=path.resolve(__dirname,'../..');
const worldDir=path.join(__dirname);

const worldFiles=[
    {name:'npc-activity-needs-baseline-v1.json',label:'Good'},
    {name:'npc-activity-blocked-world.json',label:'Bad'}
];

const phase3Files=[
    'npc-activity-blocked-world.json',
    'npc-activity-recurring-needs.json',
    'npc-activity-multistep.json',
    'npc-activity-multiple-npcs.json',
    'npc-activity-interruption-world.json',
    'npc-activity-time-dependent.json',
    'npc-activity-fulltick-24h-v1.json'
];

(async()=>{
    const browser=await chromium.launch(launchOptions);
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    await context.route('**/*', route=>{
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
    const logs=[];
    page.on('console',msg=>logs.push(msg.text()));
    await page.goto('https://validate.test/');
    await page.waitForFunction(()=>typeof getWorldEditorDefinition==='function');
    const results=[];
    for(const wf of worldFiles){
        const world=JSON.parse(fs.readFileSync(path.join(worldDir,wf.name),'utf8'));
        const res=await page.evaluate((data)=>{ try{ getWorldEditorDefinition().validateWorldData(data.world,data.label); return {ok:true}; } catch(e){ return {ok:false,error:e.message}; }},{world, label:wf.label});
        results.push({label:wf.label,file:wf.name,ok:res.ok,error:res.error});
        console.log(`Validation ${wf.label} world (${wf.name}): ${res.ok?'PASS':'FAIL'}${res.error?' - '+res.error:''}`);
    }
    // Phase 3
    for(const name of phase3Files){
        const world=JSON.parse(fs.readFileSync(path.join(worldDir,name),'utf8'));
        const res=await page.evaluate((data)=>{ try{ getWorldEditorDefinition().validateWorldData(data.world,data.label); return {ok:true}; } catch(e){ return {ok:false,error:e.message}; }},{world, label:name});
        results.push({label:'Phase3',file:name,ok:res.ok,error:res.error});
        console.log(`Phase 3 world ${name}: ${res.ok?'PASS':'FAIL'}${res.error?' - '+res.error:''}`);
    }
    await browser.close();
    const mdLines=[
        '# NPC Activity Phase‑3 Validation Report',
        '',
        '| World | File | Result | Error |',
        '|---|---|---|---|'
    ];
    for(const r of results){
        mdLines.push(`| ${r.label} | ${r.file} | ${r.ok?'PASS':'FAIL'} | ${r.error||''} |`);
    }
    fs.writeFileSync(path.join(__dirname,'docs/audits/NPC_ACTIVITY_PHASE3_VERIFICATION.md'),mdLines.join('\n'));
})();
