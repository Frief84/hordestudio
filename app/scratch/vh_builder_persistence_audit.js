const vm = require('node:vm');
const assert = require('node:assert/strict');
const { buildContext } = require('./app_source');

const context = {
    safeJsonClone: value => JSON.parse(JSON.stringify(value)),
    normalizeCompanionLifeProfile: value => ({ places: value.places || [] }),
    normalizeCompanionLifeRuntime: value => value,
    companionLocalMinuteInfo: () => ({ dateKey: 'test' }),
    companionSituationAt: () => ({})
};
buildContext(vm, ['applyBuiltCompanionLife'], context);
const built = {
    institutions: [{ id: 'class-attendance', label: 'Class attendance', scheduleId: 'class',
        minimumAttendance: 0.5, fee: 0, missedStress: 2 }],
    places: [], rooms: [{ id: 'room' }], peopleLives: [{ personId: 'friend' }],
    routes: [{ from: 'a', to: 'b' }], referencePlan: [{ id: 'ref' }],
    finance: { enabled: true }, styleProfiles: [{ id: 'style' }]
};
const companion = { id: 'c' };
context.applyBuiltCompanionLife(companion, built, 1);
for (const key of ['institutions', 'rooms', 'peopleLives', 'routes', 'referencePlan', 'finance'])
    assert.equal(JSON.stringify(companion.lifeSetupPolicies[key]), JSON.stringify(built[key]));
built.rooms[0].id = 'mutated';
assert.equal(companion.lifeSetupPolicies.rooms[0].id, 'room');
assert.equal(companion.lifeStyleProfiles[0].id, 'style');
console.log('PASS: builder preserves executable policies and clones reviewed draft data.');
