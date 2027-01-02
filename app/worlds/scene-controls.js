/* Player-visible room choices bound to the existing resolved World turn.
 * Read-only projection and binding only: no state, time or effect writes.
 * Execution stays with the controller's resolved_intent_v1 validation,
 * draft, effect and commit pipeline. */
(function (root) {
'use strict';

const list = value => Array.isArray(value) ? value : [];
const stateOf = (session, id) => session.entityStates?.[id] || {};
const positionOf = (entity, session) => {
    const state = stateOf(session, entity.id);
    return Object.hasOwn(state, 'location') ? state.location
        : entity.locationId ?? entity.location ?? entity.startLocation;
};
const propertyOf = (entity, session, name) => {
    const state = stateOf(session, entity.id);
    return Object.hasOwn(state, name) ? state[name] : entity.properties?.[name];
};
const stateName = (entity, session) => stateOf(session, entity.id).interactableState
    || entity.interactable?.initialState || '';
const visible = (entity, session) => [entity, entity.properties || {}, stateOf(session, entity.id)]
    .every(value => value.visible !== false && value.invisible !== true
        && value.hidden !== true && value.secret !== true && value.reachable !== false);
const nameOf = (entity, fallback = '') => String(entity?.name || fallback || entity?.id || '').slice(0, 120);
const isOpen = (entity, session) => stateName(entity, session) === 'open';
const isPresent = (entity, session) => positionOf(entity, session) === session.playerLocation
    && (!entity.sessionOrigin || entity.sessionOrigin === session.id)
    && visible(entity, session);

function viewOf(world, session) {
    if (!world || !session?.id || !session.playerLocation) return null;
    return root.HordeLinkedWorldActions?.previewAuthoredSceneItems(
        world, session, session.playerLocation)?.world || world;
}

// Door state mirrors the read-only rules in worlds/perception.js and
// worlds/app/travel.js: session.unlockedExits owns the committed state,
// the exit only supplies the authored initial state.
function doorState(exit, session) {
    const saved = session.unlockedExits?.[exit.doorId];
    if (saved === true) return 'open';
    if (['closed', 'locked', 'sealed'].includes(saved)) return saved;
    if (['locked', 'sealed'].includes(exit.doorInitialState)
        || ['locked', 'sealed'].includes(exit.lockState)) return 'locked';
    if (exit.doorInitialState === 'closed') return 'closed';
    if (exit.requiredItem || exit.allowCheckUnlock) return 'locked';
    return 'closed';
}
function isPhysicalDoor(exit) {
    if (!exit || typeof exit !== 'object' || !exit.doorId) return false;
    if (typeof exit.physicalDoor === 'boolean') return exit.physicalDoor;
    return !!(exit.doorInitialState || exit.requiredItem || exit.allowCheckUnlock
        || exit.lockState === 'locked' || exit.lockable === true
        || !String(exit.doorId).startsWith('door:'));
}
function physicalDoors(world, session, location, resolveExit, visited) {
    if (!world || !session?.id || !location) return [];
    const seen = new Set();
    const doors = [];
    for (const [index, exit] of list(location.exits).entries()) {
        if (!isPhysicalDoor(exit) || seen.has(exit.doorId)) continue;
        seen.add(exit.doorId);
        const target = typeof resolveExit === 'function' ? resolveExit(world, exit) : null;
        doors.push({
            id: exit.doorId, exitIndex: index, targetId: target?.id || '',
            name: String(exit.label || exit.text || exit.name
                || (target ? `door to ${target.name}` : exit.doorId)).slice(0, 120),
            current: doorState(exit, session),
            requiredItem: String(exit.requiredItem
                || (exit.lockable ? exit.lockKeyItem : '') || '').slice(0, 160),
            closedListenText: String(exit.closedListenText || '').slice(0, 500),
            visited: !!visited?.has(target?.id)
        });
    }
    return doors;
}

function roomContents(world, session) {
    const view = viewOf(world, session);
    if (!view || !session.playerLocation) return null;
    const here = list(view.entities).filter(entity => entity?.id && isPresent(entity, session));
    return {
        locationId: session.playerLocation,
        items: here.filter(entity => entity.type === 'item'),
        fixtures: here.filter(entity => entity.interactable),
        entities: here
    };
}

// Names of the items a player can actually see inside a container.
// A closed, locked or otherwise non-open container conceals its contents.
function visibleContents(container, room, session) {
    if (!container || !session || !room) return null;
    if (container.interactable && !isOpen(container, session)) return null;
    const names = list(room.items).filter(item =>
        propertyOf(item, session, 'containerId') === container.id
        && visible(item, session) && item.type === 'item')
        .map(item => item.name).filter(Boolean);
    return names.length ? names : [];
}

function placement(item, room, session) {
    if (!item || !session) return '';
    const byId = new Map(list(room?.items).concat(list(room?.fixtures), list(room?.entities))
        .filter(entry => entry?.id).map(entry => [entry.id, entry]));
    const containerId = propertyOf(item, session, 'containerId');
    if (containerId) {
        const container = byId.get(containerId);
        return container ? `in the ${nameOf(container).toLowerCase()}` : 'in a container';
    }
    const anchorId = propertyOf(item, session, 'anchorId');
    if (anchorId) {
        const anchor = byId.get(anchorId);
        const relation = ['on', 'under', 'near'].includes(propertyOf(item, session, 'spatialRelation'))
            ? propertyOf(item, session, 'spatialRelation') : 'on';
        return anchor ? `${relation} the ${nameOf(anchor).toLowerCase()}` : `${relation} a surface`;
    }
    return '';
}

function accessible(entity, session, byId, visiting = new Set()) {
    if (visiting.has(entity.id) || visiting.size > 64) return false;
    visiting.add(entity.id);
    for (const field of ['containerId', 'blockedBy']) {
        const barrierId = propertyOf(entity, session, field);
        if (!barrierId) continue;
        const barrier = byId.get(barrierId);
        if (!barrier || !['open', 'removed', 'cleared', 'broken'].includes(
            stateName(barrier, session)) || !accessible(barrier, session, byId, visiting)) return false;
    }
    visiting.delete(entity.id);
    return true;
}

function optionsFromView(view, session, modules = {}) {
    const nearby = list(view.entities).filter(entity => entity?.id && isPresent(entity, session));
    const byId = new Map(nearby.map(entity => [entity.id, entity]));
    const choices = [];
    for (const entity of nearby.filter(row => row.type !== 'npc' && accessible(row, session, byId))) {
        const name = nameOf(entity);
        choices.push({ key: `observe:${entity.id}`, label: `Inspect ${name}`,
            step: { kind: 'observation', target_id: entity.id } });
        if (modules.inventory && entity.type === 'item' && !entity.interactable
            && Number(stateOf(session, entity.id).quantity ?? entity.quantity ?? 1) > 0)
            choices.push({ key: `take:${entity.id}`, label: `Take ${name}`,
                step: { kind: 'transfer', operation: 'take', item_id: entity.id } });
        for (const transition of list(entity.interactable?.transitions)) {
            if (transition?.from !== stateName(entity, session) || !transition.to) continue;
            const operation = { open: 'open', closed: 'close', locked: 'lock' }[transition.to]
                || 'use';
            const label = String(transition.actionLabel || `${operation} ${name}`).slice(0, 160);
            choices.push({ key: `transition:${entity.id}:${transition.to}`,
                label, step: { kind: 'interaction', operation, target_id: entity.id,
                    to_state: transition.to } });
        }
    }
    const held = modules.inventory ? list(session.inventory).filter(entry => entry?.id
        && !entry.equipped && !Object.values(session.equipment || {}).includes(entry.id)) : [];
    for (const entry of held) {
        const entity = list(view.entities).find(row => row.id === entry.id && row.type === 'item');
        if (!entity) continue;
        const name = nameOf(entity, entry.name);
        choices.push({ key: `drop:${entry.id}`, label: `Put down ${name}`,
            step: { kind: 'transfer', operation: 'drop', item_id: entry.id } });
        for (const anchor of nearby.filter(row => (row.type === 'interactable' || !!row.interactable)
            && row.id !== entry.id && accessible(row, session, byId))) {
            choices.push({ key: `place:${entry.id}:on:${anchor.id}`,
                label: `Put ${name} on ${nameOf(anchor)}`,
                step: { kind: 'transfer', operation: 'drop', item_id: entry.id,
                    anchor_id: anchor.id, relation: 'on' } });
        }
        for (const container of nearby.filter(row => row.interactable && isOpen(row, session)
            && accessible(row, session, byId))) {
            choices.push({ key: `place:${entry.id}:in:${container.id}`,
                label: `Put ${name} in ${nameOf(container)}`,
                step: { kind: 'transfer', operation: 'drop', item_id: entry.id,
                    container_id: container.id } });
        }
    }
    const location = list(view.locations).find(place => place.id === session.playerLocation);
    const doors = physicalDoors(view, session, location);
    for (const door of doors) {
        if (door.current === 'open')
            choices.push({ key: `door:${door.id}:closed`, label: `Close ${door.name}`,
                step: { kind: 'interaction', operation: 'close', target_id: door.id, to_state: 'closed' } });
        else if (door.current === 'closed')
            choices.push({ key: `door:${door.id}:open`, label: `Open ${door.name}`,
                step: { kind: 'interaction', operation: 'open', target_id: door.id, to_state: 'open' } });
        else if (['locked', 'sealed'].includes(door.current)) {
            choices.push({ key: `door:${door.id}:unlock`, label: `Unlock ${door.name}`,
                step: { kind: 'interaction', operation: 'unlock', target_id: door.id, to_state: 'open' } });
        }
        if ((door.current === 'closed' || door.current === 'open') && door.requiredItem)
            choices.push({ key: `door:${door.id}:locked`, label: `Lock ${door.name}`,
                step: { kind: 'interaction', operation: 'lock', target_id: door.id, to_state: 'locked' } });
    }
    if (modules.npcTopics !== false) {
        for (const npc of nearby.filter(row => row.type === 'npc' && row.reachable !== false)) {
            const status = stateOf(session, npc.id).status;
            if (['dead', 'gone', 'departed'].includes(status)) continue;
            for (const topic of list(npc.dialogueTopics).slice(0, 3)) {
                const text = String(topic?.topic || '').trim().slice(0, 120);
                if (!text) continue;
                const utterance = `Tell me about ${text}.`;
                choices.push({ key: `ask:${npc.id}:${text}`, label: `Ask ${nameOf(npc)} about ${text}`,
                    step: { kind: 'question', target_ids: [npc.id], recipient_id: npc.id,
                        utterance, social_purpose: 'conversation' },
                    sourceQuote: utterance });
            }
        }
    }
    return choices;
}

function options(world, session, modules = {}) {
    const view = viewOf(world, session);
    return view ? optionsFromView(view, session, modules) : [];
}

// Shadow-state simulation for sequence validation only. Each step is
// checked against the state produced by the previous steps, so a
// take-then-place or open-then-take sequence binds in one turn while a
// repeated or out-of-order click fails closed. Nothing here mutates the
// real session or world.
function shadowSession(session) {
    return {
        ...session,
        entityStates: JSON.parse(JSON.stringify(session.entityStates || {})),
        inventory: list(session.inventory).map(entry => ({ ...entry })),
        unlockedExits: { ...(session.unlockedExits || {}) }
    };
}
function applyToShadow(shadow, step, view) {
    const stateFor = id => shadow.entityStates[id] ||= {};
    if (step.kind === 'transfer') {
        if (step.operation === 'take') {
            if (!list(shadow.inventory).some(entry => entry?.id === step.item_id))
                shadow.inventory.push({ id: step.item_id });
            const state = stateFor(step.item_id);
            state.location = 'player';
            delete state.containerId; delete state.anchorId; delete state.spatialRelation;
        } else if (['drop', 'move'].includes(step.operation)) {
            shadow.inventory = list(shadow.inventory).filter(entry => entry?.id !== step.item_id);
            const state = stateFor(step.item_id);
            state.location = shadow.playerLocation;
            if (step.container_id) state.containerId = step.container_id;
            else delete state.containerId;
            if (step.anchor_id) {
                state.anchorId = step.anchor_id;
                state.spatialRelation = step.relation || 'on';
            } else {
                delete state.anchorId; delete state.spatialRelation;
            }
        }
    } else if (step.kind === 'interaction' && step.to_state) {
        const isDoor = list(view.locations).some(place => list(place.exits).some(
            exit => typeof exit === 'object' && exit.doorId === step.target_id));
        if (isDoor) shadow.unlockedExits[step.target_id] = step.to_state === 'open' ? true : step.to_state;
        else stateFor(step.target_id).interactableState = step.to_state;
    }
}

function bind(world, session, keys, modules = {}) {
    if (!Array.isArray(keys) || keys.length < 1 || keys.length > 8
        || keys.some(key => typeof key !== 'string' || key.length > 250)) return null;
    const view = viewOf(world, session);
    if (!view) return null;
    const shadow = shadowSession(session);
    const steps = [];
    for (const key of keys) {
        const matches = optionsFromView(view, shadow, modules).filter(choice => choice.key === key);
        if (matches.length !== 1) return null;
        const choice = matches[0];
        const step = { source_quote: choice.sourceQuote || `${choice.label}.`, ...choice.step };
        steps.push(step);
        applyToShadow(shadow, step, view);
    }
    return { input: steps.map(step => step.source_quote).join(' '),
        intent: { protocol: 'resolved_intent_v1', steps } };
}

const api = Object.freeze({ options, bind, roomContents, visibleContents, physicalDoors, placement });
if (typeof module === 'object') module.exports = api;
root.HordeWorldSceneControls = api;
})(globalThis);
