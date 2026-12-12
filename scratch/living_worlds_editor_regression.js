'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
(async () => {
 const browser = await chromium.launch(launchOptions);
 try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
   const url = new URL(route.request().url());
   if (url.hostname !== 'living-audit.test') return route.abort();
   const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
   if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404,body:''});
   return route.fulfill({contentType: {'.js':'text/javascript','.html':'text/html','.css':'text/css'}[path.extname(file)] || 'application/octet-stream', body:fs.readFileSync(file)});
  });
  await page.goto('https://living-audit.test/');
  await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
  const bundled = await page.evaluate(() => state.worlds
   .filter(world => /Vaelora: The Living Realm|Bellwether, 2005|The Shattered Crown of Aldenmere|Policy Panic at Bramble/.test(world.name || ''))
   .map(world => ({ name: world.name, locationCount: world.locations?.length || 0,
    hasMetrics: (world.locations || []).some(location =>
     ['danger', 'prosperity', 'simulateDanger', 'simulateProsperity'].some(key => key in location)),
    seededMetrics: Object.values(seedLocationStatesFromWorld(world)).some(location =>
     'danger' in location || 'prosperity' in location) })));
  assert.equal(bundled.length, 4, 'four bundled worlds did not load');
  assert(bundled.every(world => world.locationCount > 0 && !world.hasMetrics && !world.seededMetrics));
  await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); document.getElementById('modal-overlay').classList.add('hidden'); document.getElementById('create-new-world-btn').click(); });
  await page.locator('.world-studio-tab[data-tab="w-basics"]').click();
  await page.locator('#w-studio-name').fill('Audit isolated world');
  const id = await page.evaluate(async () => { await saveWorld(); return state.editingWorld.id; });
  const doorInspector = await page.evaluate(() => {
   const world = state.editingWorld;
   const a = { id: 'audit_a', name: 'Audit A', mapType: 'room', exits: [{ text: 'to Audit B', targetLocationId: 'audit_b' }] };
   const b = { id: 'audit_b', name: 'Audit B', mapType: 'room', exits: [{ text: 'to Audit A', targetLocationId: 'audit_a' }] };
   world.locations.push(a, b);
   world.entities.push({ id: 'audit_door', name: 'Door to Audit B', type: 'interactable' },
    { id: 'audit_npc', name: 'Linda', type: 'npc' });
   ensureWorldDoorIds(world);
   openWorldRecordInspector('location', a.id, 'connections');
   const fire = (selector, value) => {
    const input = document.querySelector('#world-record-body ' + selector);
    if (input.type === 'checkbox') input.checked = value; else input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
   };
   fire('.exit-lockable', true);
   fire('.exit-lock-key', 'Cell key');
   fire('.exit-locked-initially', true);
   const link = HordeMapEditor.connections(world).find(item => item.entries.some(entry => entry.from.id === a.id));
   const fromLocation = HordeMapEditor.connectionLock(link);
   const sameDoorId = a.exits[0].doorId === b.exits[0].doorId;
   HordeMapEditor.setConnectionLock(world, link, { lockable: true, key: 'Brass key', locked: false, allowCheckUnlock: true });
   renderWorldLocations();
   const body = document.getElementById('world-record-body');
   const fromMap = { key: body.querySelector('.exit-lock-key').value,
    locked: body.querySelector('.exit-locked-initially').checked,
    check: body.querySelector('.exit-check-unlock').checked };
   const people = [...body.querySelectorAll('.loc-access-person, .loc-awareness-person')]
    .map(input => input.dataset.personId);
   closeWorldRecordInspector();
   world.locations.splice(world.locations.indexOf(a), 1);
   world.locations.splice(world.locations.indexOf(b), 1);
   world.entities = world.entities.filter(entity => !['audit_door', 'audit_npc'].includes(entity.id));
   return { fromLocation, fromMap, sameDoorId, people };
  });
  assert.deepEqual(doorInspector.fromLocation, { lockable: true, key: 'Cell key',
   locked: true, allowCheckUnlock: false });
  assert.deepEqual(doorInspector.fromMap, { key: 'Brass key', locked: false, check: true });
  assert.equal(doorInspector.sameDoorId, true);
  assert(doorInspector.people.includes('audit_npc'));
  assert(!doorInspector.people.includes('audit_door'));
  const inspector = await page.evaluate(() => {
   const location = { id: 'lw09_room', name: 'Isolated Room', mapType: 'room',
    exits: [], conditions: ['under curfew'], danger: 80, prosperity: 5 };
   state.editingWorld.locations.push(location);
   openWorldRecordInspector('location', location.id, 'simulation');
   const buttons = [...document.querySelectorAll('#world-record-tabs .world-record-tab')];
   const sections = [...document.querySelectorAll('#world-record-body [data-inspector-section]')];
   const initial = worldRecordInspector.tab;
   const visible = [];
   for (const button of buttons) {
    button.click();
    visible.push(sections.filter(section => !section.hidden).map(section => section.dataset.inspectorSection));
   }
   const result = { initial, tabs: buttons.map(button => button.dataset.tab),
    sections: sections.map(section => section.dataset.inspectorSection), visible,
    legacyFields: !!document.querySelector('.loc-danger, .loc-prosperity, .loc-conditions') };
   closeWorldRecordInspector();
   state.editingWorld.locations.pop();
   return result;
  });
  assert.equal(inspector.initial, 'overview');
  assert(!inspector.tabs.includes('simulation'));
  assert(!inspector.sections.includes('simulation'));
  assert(!inspector.legacyFields);
  inspector.visible.forEach((sections, index) =>
   assert(sections.includes(inspector.tabs[index]), `inspector tab ${inspector.tabs[index]} has no section`));
  for (const tab of await page.locator('.world-studio-tab').all()) {
   await tab.click();
   const target = await tab.getAttribute('data-tab');
   assert(await page.locator('#tab-' + target).isVisible(), target);
  }
  await page.screenshot({path:path.join(process.env.TEMP || __dirname,'living-worlds-editor-desktop.png')});
  await page.reload();
  await page.waitForFunction(id => state.worlds.some(w => w.id === id), id);
  await page.evaluate(id => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); openWorldStudio(id); }, id);
  const result = await page.evaluate(async id => {
   const before = JSON.stringify(state.worlds.find(w => w.id === id));
   const original = saveState;
   document.getElementById('w-studio-name').value = 'Unsaved edit';
   saveState = async () => { throw Error('audit storage failure'); };
   let failed = false;
   try { await saveWorld(); } catch(error) { failed = error.message === 'audit storage failure'; }
   finally { saveState = original; }
   return {failed, unchanged: before === JSON.stringify(state.worlds.find(w => w.id === id)), draft:state.editingWorld.name};
  }, id);
  assert(result.failed);
  assert.equal(result.unchanged, true, 'failed editor save must not publish an unsaved world to the live library');
  assert.equal(result.draft, 'Unsaved edit', 'the edit remains available for retry');
  const newFailure = await page.evaluate(async () => {
   createNewWorld(); const id = state.editingWorld.id; const original = saveState;
   saveState = async () => { throw Error('audit new world failure'); };
   try { await saveWorld(); } catch {} finally { saveState = original; }
   return {absent:!state.worlds.some(w=>w.id===id), draft:state.editingWorld.id===id};
  });
  assert(newFailure.absent && newFailure.draft);
  assert.deepEqual(errors, []);
  console.log('PASS: create, save, reload, edit and failed-save isolation');
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
