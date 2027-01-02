// AP29: travelThroughWorldExit boards a vehicle exit into a cabin trip;
// disembark is clock-bound. Real HordeWorldTravel, stubbed session ports.
'use strict';
const assert = require('node:assert/strict');
require('../worlds/app/travel.js');
require('../worlds/app/session-controller.js');

const travelPorts = {
    worldForSession: world => world,
    resolveWorldExitTarget: (world, exit) => world.locations.find(p => p.id === exit.targetLocationId) || null,
    worldLocationTravelBlock: () => false,
    worldActorEntryPermission: () => ({ allowed: true }),
    worldExitRequirement: () => ({ ok: true }),
    getWorldTimeData: (world, session) => {
        session.worldClock = { absoluteMinutes: session.worldClock?.absoluteMinutes ?? 0, turnCount: session.turnCount || 1, bonusTimeMinutes: 0 };
        return { currentTotalMinutes: session.worldClock.absoluteMinutes };
    },
    getLocationRef: (world, id) => world.locations.find(p => p.id === id) || null,
    isImplicitWorldContainmentEdge: () => false,
    normalizeWorldTravelMode: mode => mode || 'walk'
};
const travel = globalThis.HordeWorldTravel.create(travelPorts);
// Runtime wires getWorldTravelLeg into the travel instance as a live getter.
travelPorts.getWorldTravelLeg = travel.getWorldTravelLeg;
globalThis.HordeWorldPlayerView = {
    allowedExits: (view, session, location) => (location.exits || []).map((exit, index) => ({
        exit, index, target: view.locations.find(p => p.id === exit.targetLocationId) }))
};

const world = { id: 'ap29', locations: [
    { id: 'station', name: 'Station', exits: [{ targetLocationId: 'market', mode: 'bus', travelTime: 12, routeName: 'Line 1', fare: { resourceId: 'coins', amount: 2 } }] },
    { id: 'market', name: 'Market', exits: [{ targetLocationId: 'harbor', mode: 'bus', travelTime: 8, routeName: 'Line 1', fare: { resourceId: 'coins', amount: 3 } }] },
    { id: 'harbor', name: 'Harbor', exits: [] }
], entities: [] };
const session = { id: 's1', turnCount: 1, playerLocation: 'station', playerStats: { coins: 10 }, entityStates: {}, worldClock: { absoluteMinutes: 0 } };
const messages = [];
const speeches = [];

const controller = globalThis.HordeWorldSessionController.create({
    state: { activeWorldId: 'ap29' },
    getCurrentWorldSession: () => session,
    normalizePlayerRulesState: () => ({ status: 'active' }),
    worldTurnInProgress: false, worldMutationInProgress: false,
    showToast: () => {},
    resolveWorldExitTarget: (w, exit) => w.locations.find(p => p.id === exit.targetLocationId) || null,
    worldForSession: w => w,
    getLocationRef: (w, id) => w.locations.find(p => p.id === id) || null,
    getExitTravelTime: travel.getExitTravelTime,
    worldExitRequirement: () => ({ ok: true }),
    worldLocationTravelBlock: () => null,
    vehicleMode: travel.vehicleMode,
    prepareVehicleTrip: travel.prepareVehicleTrip,
    boardVehicleTrip: travel.boardVehicleTrip,
    disembarkVehicleTrip: travel.disembarkVehicleTrip,
    vehicleContinuations: travel.vehicleContinuations,
    attemptWorldStateMutation: (w, s, apply, accepts) => {
        const result = apply();
        if (!accepts(result)) return { accepted: false, result };
        return { accepted: true, result, commit: () => {}, rollback: () => {} };
    },
    addWorldMessage: (role, text) => { messages.push({ role, text }); },
    executeWorldTurn: async input => { speeches.push(input); },
    saveWorldsState: async () => {},
    playWorldLocationBgm: () => {},
    renderWorldPlayState: () => {}
});

(async () => {
    const boarded = await controller.handleVehicleChatCommand(world, session, 'board the bus to Market, then I say hello');
    assert.equal(boarded.ok, true, JSON.stringify(boarded));
    assert.match(session.playerLocation, /^cabin_/);
    assert.equal(session.vehicleTrip.arrival, 12);
    assert.equal(session.playerStats.coins, 8);
    assert.deepEqual(speeches, ['I say hello']);
    const early = await controller.disembarkVehicle(world, session);
    assert.equal(early.ok, false, 'disembark before the stop must be blocked');
    assert.match(session.playerLocation, /^cabin_/);
    session.worldClock.absoluteMinutes = 12;
    const onward = travel.vehicleContinuations(world, session)[0];
    assert.equal(onward.target.id, 'harbor');
    session.playerStats.coins = 0;
    assert.equal((await controller.handleVehicleChatCommand(world, session, 'stay aboard to Harbor')).ok, false);
    assert.equal(session.vehicleTrip.toId, 'market');
    session.playerStats.coins = 8;
    const continued = await controller.handleVehicleChatCommand(world, session, 'stay aboard to Harbor');
    assert.equal(continued.ok, true, JSON.stringify(continued));
    assert.equal(session.vehicleTrip.toId, 'harbor');
    assert.equal(session.vehicleTrip.arrival, 20);
    assert.equal(session.playerStats.coins, 5);
    assert.equal((await controller.disembarkVehicle(world, session)).ok, false);
    session.worldClock.absoluteMinutes = 20;
    const out = await controller.handleVehicleChatCommand(world, session, 'get out');
    assert.equal(out.ok, true, JSON.stringify(out));
    assert.equal(session.playerLocation, 'harbor');
    assert.equal(session.vehicleTrip, undefined);
    assert.deepEqual(messages.filter(message => message.role === 'user').map(message => message.text),
        ['board the bus to Market, then I say hello', 'stay aboard to Harbor', 'get out']);
    console.log('PASS wp03_ap29_vehicle_test: exit-click boarding, onward ride, clock-bound disembark');
})().catch(error => { console.error(error); process.exitCode = 1; });
