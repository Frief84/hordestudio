'use strict';
// Reproducible, isolated Phase 3.3 worlds derived from the reviewed household.
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const base = JSON.parse(fs.readFileSync(path.join(root, 'household.json'), 'utf8'));
const write = (name, world) => fs.writeFileSync(path.join(root, `${name}.json`),
    `${JSON.stringify(world, null, 2)}\n`);

const school = structuredClone(base);
school.id = 'phase33-school'; school.name = 'Phase 3.3 boarding school';
school.entities = ['ada', 'ben', 'cyra'].map((id, index) => ({
    ...structuredClone(base.entities[0]), id, name: id,
    startLocation: index ? 'bedroom' : 'hall', goal: 'Go to Hall' }));
write('school', school);

const alternative = structuredClone(base);
alternative.id = 'phase33-alternative'; alternative.name = 'Blocked supply with alternate kitchen';
alternative.locations.find(place => place.id === 'kitchen').exits[0] = {
    targetLocationId: 'hall', text: 'Hall', doorId: 'locked_kitchen',
    requiredItem: 'missing_key', lockState: 'locked' };
alternative.locations.find(place => place.id === 'hall').exits[0] = {
    targetLocationId: 'kitchen', text: 'Kitchen', doorId: 'locked_kitchen',
    requiredItem: 'missing_key', lockState: 'locked' };
alternative.locations.push({ id: 'well', name: 'Well',
    environmentProfile: { waterAccess: 100, foodAccess: 100 },
    exits: [{ targetLocationId: 'hall', text: 'Hall' }] });
alternative.locations[0].exits.push({ targetLocationId: 'well', text: 'Well' });
write('alternative', alternative);

const missing = structuredClone(base);
missing.id = 'phase33-missing'; missing.name = 'Missing basic supply';
for (const place of missing.locations) {
    delete place.environmentProfile; delete place.basicSupply;
}
missing.locations.find(place => place.id === 'bathroom').basicSupply = {
    hygiene: { mode: 'abstract' } };
missing.entities[0].needProfile.needs.sustenance.causes.hunger.start = 90;
missing.entities[0].needProfile.needs.sustenance.causes.thirst.start = 90;
missing.entities[0].needProfile.needs.sustenance.causes.hunger.rate = 5;
missing.entities[0].needProfile.needs.sustenance.causes.thirst.rate = 5;
write('missing', missing);

const finite = structuredClone(base);
finite.id = 'phase33-finite'; finite.name = 'Finite concrete food and water';
const kitchen = finite.locations.find(place => place.id === 'kitchen');
delete kitchen.environmentProfile;
kitchen.basicSupply = { food: { mode: 'concrete', entityId: 'food' },
    water: { mode: 'concrete', entityId: 'water' } };
finite.entities.push({ id: 'food', type: 'item', name: 'Food',
    locationId: 'kitchen', quantity: 3 });
finite.entities.push({ id: 'water', type: 'item', name: 'Water',
    locationId: 'kitchen', quantity: 3 });
write('finite', finite);

const care = structuredClone(base);
care.id = 'phase33-care'; care.name = 'Rest and targeted medical care';
delete care.locations.find(place => place.id === 'bedroom').basicSupply.sleep;
care.entities[0].needProfile.needs.rest.causes.fatigue.rate = 0;
care.entities[0].healthProfile.initialConditions = [
    { id: 'sprain', kind: 'injury', severity: 60 },
    { id: 'bruise', kind: 'injury', severity: 40 } ];
write('care', care);

const concrete = structuredClone(base);
concrete.id = 'phase33-concrete'; concrete.name = 'Concrete reusable facilities';
for (const [locationId, kind, id] of [
    ['bedroom', 'sleep', 'bed'], ['bedroom', 'rest', 'chair'],
    ['bathroom', 'hygiene', 'sink'], ['clinic', 'medical', 'kit'] ]) {
    const place = concrete.locations.find(entry => entry.id === locationId);
    place.basicSupply[kind] = { mode: 'concrete', entityId: id };
    concrete.entities.push({ id, name: id, type: 'interactable', locationId,
        interactable: { initialState: 'ready', transitions: [] } });
}
concrete.entities[0].healthProfile.initialConditions = [
    { id: 'sprain', kind: 'injury', severity: 60 } ];
concrete.entities[0].needProfile.needs.rest.causes.physicalExhaustion.start = 90;
write('concrete', concrete);

const interrupted = structuredClone(base);
interrupted.id = 'phase33-interruption';
interrupted.name = 'Need interrupts a long activity';
interrupted.entities[0].goal = 'Go to Clinic';
interrupted.entities[0].longTermGoals = [{ id: 'visit_clinic', goal: 'Go to Clinic',
    priority: 55, durationMinutes: 1200,
    completion: { type: 'actor_location', locationId: 'clinic' } }];
interrupted.entities[0].needProfile.needs.sustenance.causes.hunger.rate = 8;
interrupted.entities[0].needProfile.needs.sustenance.causes.thirst.rate = 8;
write('interruption', interrupted);
