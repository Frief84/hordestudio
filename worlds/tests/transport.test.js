const test = require('node:test');
const assert = require('node:assert/strict');
require('../app/travel.js');
const travel = globalThis.HordeWorldTravel.create({
    worldForSession: (world) => world,
    resolveWorldExitTarget: (world, exit) => world.locations.find(place => place.id === exit.targetLocationId) || null,
    worldLocationTravelBlock: () => false,
    worldActorEntryPermission: () => ({ allowed: true }),
    worldExitRequirement: () => ({ ok: true }),
    getWorldTimeData: (world, session) => {
        session.worldClock = { absoluteMinutes: session.worldClock?.absoluteMinutes ?? 0,
            turnCount: session.turnCount || 1, bonusTimeMinutes: 0 };
        return { currentTotalMinutes: session.worldClock.absoluteMinutes };
    }
});

function fixture() {
    const world = {
        id: 'transport_test', locations: [
            { id: 'station', name: 'Station', exits: [{ targetLocationId: 'market', mode: 'bus', travelTime: 12, routeName: 'Line 1' }] },
            { id: 'market', name: 'Market', exits: [] }
        ], entities: []
    };
    const session = { id: 's1', turnCount: 1, playerLocation: 'station', entityStates: {},
        worldClock: { absoluteMinutes: 0, turnCount: 1, bonusTimeMinutes: 0 } };
    globalThis.HordeWorldPlayerView = {
        allowedExits: (view, session, location) => (location.exits || []).map((exit, index) => ({
            exit, index, target: view.locations.find(place => place.id === exit.targetLocationId) }))
    };
    return { world, session };
}

test('vehicle trip is clock-bound: board, wait, then disembark at the stop', () => {
    const { world, session } = fixture();
    const leg = { from: world.locations[0], to: world.locations[1], travelTime: 12, routeName: 'Line 1', mode: 'bus' };
    const ready = travel.prepareVehicleTrip(world, session, leg);
    assert.ok(ready.cabin && ready.driver, JSON.stringify(ready));
    assert.equal(ready.trip.arrival, 12);
    const result = travel.boardVehicleTrip(world, session, ready, []);
    assert.equal(result.ok, true);
    assert.equal(session.playerLocation, ready.cabin.id);
    const enRoute = travel.vehicleTripStatus(world, session);
    assert.equal(enRoute.remaining, 12);
    assert.equal(enRoute.atStop, false);
    // Disembarking before the clock reaches the stop is blocked, not forced.
    assert.match(travel.disembarkVehicleTrip(world, session).error, /between stops/);
    assert.equal(session.playerLocation, ready.cabin.id);
    session.worldClock.absoluteMinutes = 12;
    assert.equal(travel.vehicleTripStatus(world, session).atStop, true);
    const out = travel.disembarkVehicleTrip(world, session);
    assert.equal(out.ok, true);
    assert.equal(session.playerLocation, 'market');
    assert.equal(session.vehicleTrip, undefined);
    // The player-view contract global is exposed by the travel factory.
    assert.equal(globalThis.HordeWorldTransport.status, travel.vehicleTripStatus);
});

test('onward service at a stop reuses the same cabin and driver', () => {
    const { world, session } = fixture();
    world.locations[1].exits = [{ targetLocationId: 'depot', mode: 'bus', travelTime: 9, routeName: 'Line 1' }];
    world.locations.push({ id: 'depot', name: 'Depot', exits: [] });
    const leg = { from: world.locations[0], to: world.locations[1], travelTime: 12, routeName: 'Line 1', mode: 'bus' };
    const ready = travel.prepareVehicleTrip(world, session, leg);
    assert.equal(travel.boardVehicleTrip(world, session, ready, []).ok, true);
    session.worldClock.absoluteMinutes = 12;
    const continuations = travel.vehicleContinuations(world, session);
    assert.equal(continuations.length, 1);
    assert.equal(continuations[0].target.id, 'depot');
    const onward = travel.prepareVehicleTrip(world, session,
        { from: world.locations[1], to: world.locations[2], travelTime: 9, routeName: 'Line 1', mode: 'bus' }, true);
    assert.equal(onward.error, undefined, JSON.stringify(onward));
    assert.equal(onward.cabin.id, ready.cabin.id, 'same cabin');
    assert.equal(travel.boardVehicleTrip(world, session, onward, []).ok, true);
    assert.equal(session.vehicleTrip.arrival, 21);
});

test('vehicle command parser only returns grounded actions', () => {
    const { world, session } = fixture();
    const action = travel.parseVehicleCommand(world, session, 'Take the bus to Market');
    assert.equal(action.kind, 'travel');
    assert.equal(action.locationId, 'market');
    assert.equal(action.exitIndex, 0);
    assert.equal(travel.parseVehicleCommand(world, session, 'Take the bus and then talk'), null);
    assert.equal(travel.parseVehicleCommand(world, session, 'Ride the rocket'), null);
});
