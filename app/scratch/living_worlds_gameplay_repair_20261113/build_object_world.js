'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const source = 'C:/Users/Frieder/Downloads/Haus_am_Apfelbaum.horde_world';
const output = path.join(__dirname, 'Haus_am_Apfelbaum_Gameplay_Object_Test.horde_world');
const bytes = fs.readFileSync(source);
const world = JSON.parse(bytes);
world.id = 'world_haus_am_apfelbaum_gameplay_object_test_20261113';
world.name = 'Haus am Apfelbaum – Gameplay Object Test';
world.gameRules.modules.inventory = true;
world.hudConfig ||= {};
world.hudConfig.showInventory = true;
// Autonomous NPC movement would make scripted ownership tests nondeterministic.
world.worldAgent = { ...(world.worldAgent || {}), enabled: false };
const item = (id, name, location, description, extra = {}) => ({
    id, type: 'item', name, description, startLocation: location, locationId: location,
    quantity: 1, ...extra
});
world.entities.push(
    item('item_axt', 'Axt', 'loc_schuppen', 'Eine einzelne Axt im Geräteschuppen.',
        { aliases: ['Beil'] }),
    item('item_tasse', 'Tasse', 'loc_kueche', 'Eine einzelne Tasse auf dem Küchentisch.'),
    item('item_truhe', 'Truhe', 'loc_schuppen', 'Eine feste Truhe im Geräteschuppen.', {
        properties: { reachable: false }, interactable: { initialState: 'closed',
            transitions: [{ from: 'closed', to: 'open' }, { from: 'open', to: 'closed' }] }
    }),
    { id: 'obj_fenster', type: 'interactable', name: 'Fenster',
        description: 'Das Küchenfenster.', startLocation: 'loc_kueche',
        locationId: 'loc_kueche', interactable: { initialState: 'closed',
            transitions: [{ from: 'closed', to: 'open' }, { from: 'open', to: 'closed' }] } },
    { id: 'obj_apfelbaum', type: 'interactable', name: 'Apfelbaum',
        description: 'Der Apfelbaum im Garten.', startLocation: 'loc_garten',
        locationId: 'loc_garten', interactable: { initialState: 'standing', transitions: [] } },
    item('item_gartenschlauch', 'Gartenschlauch', 'loc_garten',
        'Ein defekter Gartenschlauch.', { interactable: {
            initialState: 'defekt', transitions: [] } }),
    item('item_verbindungsstueck', 'Verbindungsstück', 'loc_schuppen',
        'Ein Verbindungsstück in der Truhe.', { properties: { containerId: 'item_truhe' } }),
    item('item_schnur', 'Schnur', 'loc_schuppen',
        'Eine Schnur in der Truhe.', { properties: { containerId: 'item_truhe' } }),
    { id: 'obj_kuechentisch', type: 'interactable', name: 'Küchentisch',
        description: 'Der Tisch in der Küche.', startLocation: 'loc_kueche',
        locationId: 'loc_kueche', interactable: { initialState: 'standing', transitions: [] } }
);
const ids = new Set(world.locations.map(x => x.id));
for (const entity of world.entities) {
    if (entity.startLocation && !ids.has(entity.startLocation))
        throw new Error(`Invalid location for ${entity.id}`);
    if (entity.properties?.containerId
        && !world.entities.some(x => x.id === entity.properties.containerId))
        throw new Error(`Invalid container for ${entity.id}`);
}
if (new Set(world.entities.map(x => x.id)).size !== world.entities.length)
    throw new Error('Duplicate entity ID');
fs.writeFileSync(output, JSON.stringify(world, null, 2));
fs.writeFileSync(path.join(__dirname, 'world_manifest.json'), JSON.stringify({
    source, sourceSha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    copy: output, copySha256: crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex'),
    worldId: world.id, worldName: world.name, inventory: world.gameRules.modules.inventory,
    objectIds: world.entities.filter(x => x.type !== 'npc').map(x => x.id),
    npcIds: world.entities.filter(x => x.type === 'npc').map(x => x.id)
}, null, 2));
console.log(output);
