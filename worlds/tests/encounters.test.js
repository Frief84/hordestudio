const test = require('node:test');
const assert = require('node:assert/strict');
const encounters = require('../encounters.js');

const sequence = rolls => {
    let index = 0;
    return sides => {
        assert.equal(sides, 20);
        return rolls[index++];
    };
};

test('bout starts with initiative and rejects invalid rolls and partners', () => {
    const bad = encounters.start({ npcId: 'a', name: 'Ada', locationId: 'room' }, () => 21);
    assert.equal(bad.ok, false);
    assert.equal(encounters.start({ npcId: '', name: 'Ada', locationId: 'room' }, () => 10).ok, false);
    const started = encounters.start({ npcId: 'a', name: 'Ada', locationId: 'room' }, sequence([12, 8]));
    assert.equal(started.ok, true);
    assert.equal(started.state.status, 'active');
    assert.equal(started.state.range, 'far');
    assert.match(encounters.summary(started.state), /Round 1\/8/);
    assert.deepEqual(encounters.options(started.state).map(action => action.verb),
        ['advance', 'guard', 'wait', 'withdraw']);
});

test('advance then attack scores and NPC turns run through the state machine', () => {
    const started = encounters.start({ npcId: 'a', name: 'Ada', locationId: 'room' }, sequence([12, 8]));
    let result = encounters.act(started.state, 'advance', sequence([]));
    assert.equal(result.ok, true);
    assert.equal(result.state.range, 'near');
    // Player hits (15 vs 11), NPC answers with a hit (13 vs 11).
    result = encounters.act(result.state, 'attack', sequence([15, 13, 5]));
    assert.equal(result.ok, true);
    assert.equal(result.state.playerPoints, 1);
    assert.equal(result.state.npcPoints, 1);
    assert.equal(result.state.round, 2);
    assert.equal(result.state.ap, 2);
});

test('withdraw ends the bout and finished states reject further actions', () => {
    const started = encounters.start({ npcId: 'a', name: 'Ada', locationId: 'room' }, sequence([12, 8]));
    const result = encounters.act(started.state, 'withdraw', sequence([]));
    assert.equal(result.ok, true);
    assert.equal(result.state.status, 'withdrawn');
    assert.equal(encounters.act(result.state, 'wait', sequence([])).ok, false);
    assert.deepEqual(encounters.options(result.state), []);
});

test('session helpers guard presence and clear finished bouts', () => {
    const session = { playerLocation: 'room', entityStates: { a: { location: 'room', status: 'active' } } };
    const npc = { id: 'a', type: 'npc', name: 'Ada' };
    assert.equal(encounters.beginEncounter({ id: 'w' }, session, { ...npc, id: 'missing' }, () => 10).ok, false);
    const begun = encounters.beginEncounter({ id: 'w' }, session, npc, sequence([12, 8]));
    assert.equal(begun.ok, true);
    assert.equal(session.encounter.npcId, 'a');
    assert.equal(encounters.beginEncounter({ id: 'w' }, session, npc, sequence([12, 8])).ok, false);
    const done = encounters.performEncounterAction(session, 'withdraw', sequence([]));
    assert.equal(done.ok, true);
    assert.equal(session.encounter, undefined);
});
