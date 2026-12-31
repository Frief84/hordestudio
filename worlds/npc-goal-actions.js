(function (root) {
'use strict';
const linked = typeof module !== 'undefined' && module.exports
    ? require('./linked-world-actions') : root.HordeLinkedWorldActions;
const registry = typeof module !== 'undefined' && module.exports
    ? require('./effect-registry') : root.HordeEffectRegistry;
const contextual = typeof module !== 'undefined' && module.exports
    ? require('./contextual-object-resolution') : root.HordeContextualObjectResolution;
const lore = typeof module !== 'undefined' && module.exports
    ? require('../assets/worlds/world-lore') : root.HordeWorldLore;

const GOAL_FIELDS = ['goal', 'goalStatus', 'goalProgress', 'goalDifficulty',
    'goalAutonomy', 'goalMotivation', 'goalSteps', 'goalStepIndex',
    'goalStepReported', 'goalActionIndex', 'goalActionGoal',
    'goalActionProposal', 'goalActionProgress', 'goalBlockedReason', 'goalBlockedDetail',
    'goalWaitStatus',
    'goalCompletion', 'goalCompletionProof', 'goalDeadlineTurn', 'goalAuthoredActionSignature',
    'goalAuthoredDeadlineTurn',
    'goalResolvedTurn', 'goalLastAction', 'goalId', 'goalType',
    'goalHorizon', 'goalOrigin', 'goalParentId', 'goalDependencies',
    'goalPriority', 'goalCreatedTurn', 'goalUpdatedTurn',
    'goalChangeReason', 'goalConfirmedEvents', 'goalPlanDepth',
    'goalRecurrenceCount', 'goalBeatProofs', 'goalAuthorOverride',
    'goalPlanRevision', 'goalRoute', 'goalSearch', 'goalBlockedObservationCount'];
const copy = value => value === undefined ? undefined : structuredClone(value);
const clamp = value => Math.max(0, Math.min(100, Number(value) || 0));
const missingGoalSkills = (npc, state, definition) => {
    const required = Array.isArray(definition?.requiredSkills) ? definition.requiredSkills : [];
    const available = new Set([...(Array.isArray(npc?.skills) ? npc.skills : []),
        ...(Array.isArray(npc?.capabilities) ? npc.capabilities : []),
        ...(Array.isArray(state?.skills) ? state.skills : [])]
        .map(value => objectKey(typeof value === 'string' ? value : value?.id || value?.name)));
    return required.map(value => String(typeof value === 'string' ? value : value?.id || value?.name || ''))
        .filter(value => value && !available.has(objectKey(value)));
};
const objectKey = value => String(value || '').normalize('NFKC').toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stableHash = value => {
    let result = 2166136261;
    for (const char of String(value)) result = Math.imul(result ^ char.charCodeAt(0), 16777619) >>> 0;
    return result.toString(36);
};
const goalSlotId = (npcId, source, index) =>
    `goal_${stableHash(`${npcId}|${source}|${index}`)}`;
const savedGoal = (state, id, text) => state?.goalStates?.[id]
    || (!id ? state?.goalStates?.[text] : null);
const knowsNpcPlace = (npc, session, context, placeId) =>
    typeof context.knowsPlace === 'function'
        ? context.knowsPlace(npc.id, placeId) === true
        : session.entityStates?.[npc.id]?.location === placeId
            || (session.placeDiscoveries?.[npc.id] || []).includes(placeId);
// Select only evidence about this goal at the NPC's current place. Authored
// room prose is visible there; committed events require a direct observation.
// This is an evidence view for the existing resolver, not another resolver.
function npcObjectEvidence(npc, world, session) {
    const state = session.entityStates?.[npc?.id];
    const locationId = state?.location;
    if (!locationId || !state?.goal
        || state.blind === true || state.unconscious === true) return [];
    const common = new Set(['the', 'and', 'for', 'with', 'from', 'this',
        'that', 'are', 'der', 'die', 'das', 'den', 'dem', 'des', 'ein',
        'eine', 'und', 'mit', 'von', 'auf', 'ist']);
    const words = value => new Set(String(value || '').normalize('NFKC')
        .toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(word =>
            !common.has(word)) || []);
    const goalWords = words(state.goal);
    const place = (world.locations || []).find(entry => entry.id === locationId);
    const placeKnowledge = place?.knowledge;
    if (placeKnowledge?.visibility === 'narrator'
        || placeKnowledge?.visibility === 'assigned'
            && !lore?.knowledge(world, npc.id)?.some(fact =>
                fact.source === `location:${locationId}`
                && fact.field === 'description')) return [];
    const witnessed = new Set((state.observations || []).filter(observation =>
        observation?.sourceType === 'witnessed'
        && observation.evidenceMode === 'direct' && observation.eventId)
        .map(observation => String(observation.eventId)));
    const concealedNames = (world.entities || []).filter(entity =>
        entity?.properties?.hidden === true || session.entityStates?.[entity.id]?.hidden === true)
        .map(entity => objectKey(entity.name)).filter(Boolean);
    const candidates = [];
    for (const source of contextual.evidence(world, session, locationId)) {
        if (source.id.startsWith('author_world_')
            && world.knowledge?.visibility !== 'public') continue;
        if (source.source === 'event'
            && !witnessed.has(String(source.id).replace(/^committed_event_/, '')))
            continue;
        // A scene seen by the player is not automatically witnessed by an NPC.
        if (source.source === 'scene') continue;
        let excerpts;
        if (source.source === 'event') {
            let event;
            try { event = JSON.parse(source.text); } catch { continue; }
            const label = typeof event.item === 'string' ? event.item : '';
            const excerpt = label ? `"item":${JSON.stringify(label)}` : '';
            excerpts = excerpt && source.text.includes(excerpt) ? [excerpt] : [];
        } else excerpts = source.text.split(/(?<=[.!?…])\s+|\n+/u);
        for (const excerpt of excerpts) {
            const text = excerpt.trim();
            if (!text || text.length > 420) continue;
            const normalized = objectKey(text);
            if (concealedNames.some(name => normalized.includes(name))) continue;
            const overlap = [...words(text)].filter(word => goalWords.has(word)).length;
            if (!overlap) continue;
            candidates.push({ id: source.id, source: source.source, text,
                score: overlap * 100 - text.length / 20 });
        }
    }
    return candidates.sort((a, b) => b.score - a.score)
        .slice(0, 3).map(({ id, source, text }) => ({ id, source, text }));
}
function priorityRuleScore(rules, npc, state, world, session) {
    const now = session.worldClock?.absoluteMinutes;
    const minute = Number.isFinite(now) ? ((now % 1440) + 1440) % 1440 : null;
    let score = 0;
    const matched = [];
    const unsupported = [];
    for (const rule of (Array.isArray(rules) ? rules : []).slice(0, 12)) {
        if (rule?.source === 'local_danger') {
            unsupported.push({ source: 'local_danger', reason: 'legacy_location_metric_removed' });
            continue;
        }
        const key = String(rule?.key || '').slice(0, 120);
        const weight = Math.max(-50, Math.min(50, Number(rule?.weight) || 0));
        let value;
        if (rule?.source === 'need') value = (state.needs || npc.needs || {})[key];
        if (rule?.source === 'personality') value = npc.personalityTraits?.[key];
        if (rule?.source === 'relationship') {
            const relation = Object.entries(session.npcRelationships || {})
                .find(([pair]) => pair.split('|').includes(npc.id)
                    && pair.split('|').includes(key))?.[1];
            value = typeof relation === 'number' ? relation : relation?.score;
        }
        if (rule?.source === 'obligation') value = (npc.obligations || [])
            .some(item => (typeof item === 'string' ? item : item?.id) === key);
        if (rule?.source === 'motivation') value = (npc.motivations || {})[key];
        if (rule?.source === 'known_news') value = (session.worldNews || [])
            .slice(-80).some(item => item.id === key
                && (item.knownBy == null || item.knownBy.includes(npc.id)));
        if (rule?.source === 'time_window' && minute !== null) {
            const start = Number(rule.fromMinute), end = Number(rule.toMinute);
            value = Number.isFinite(start) && Number.isFinite(end)
                && (start <= end ? minute >= start && minute <= end
                    : minute >= start || minute <= end);
        }
        const threshold = Number(rule?.atLeast);
        const yes = typeof value === 'boolean' ? value
            : Number.isFinite(Number(value)) && Number(value) >=
                (Number.isFinite(threshold) ? threshold : 1);
        if (yes) { score += weight; matched.push({ source: rule.source, key, weight }); }
    }
    return { score, matched, unsupported };
}
// Reaction rules use the same structured predicates as goal priority rules.
// Observation prose and the underlying event are deliberately not inputs.
function evaluateObservationReactions(npc, world, session, turn) {
    const state = session.entityStates?.[npc?.id];
    if (!state || !Array.isArray(world.reactionRules) || !world.reactionRules.length)
        return { evaluated: 0, added: 0 };
    const seen = new Set(state.reactionProcessedObservationIds || []);
    let evaluated = 0, added = 0;
    for (const observation of (state.observations || []).filter(item =>
        item?.id && (item.eventId || item.deliveryEventId)
        && (item.sourceType === 'witnessed' && item.evidenceMode === 'direct'
            || item.sourceType === 'told' && item.evidenceMode === 'hearsay')
        && Number(item.turn) < turn
        && !seen.has(item.id)).slice(0, 16)) {
        seen.add(observation.id);
        evaluated++;
        for (const rule of world.reactionRules.slice(0, 32)) {
            const on = rule?.on;
            if (!on || typeof on !== 'object' || Array.isArray(on)
                || !Object.keys(on).length || !Object.entries(on).every(([key, value]) =>
                    key === 'tag' ? observation.tags?.includes(value)
                        : ['channel', 'kind', 'sourceType', 'evidenceMode'].includes(key)
                            && observation[key] === value)
                || observation.sourceType === 'told' && on.sourceType !== 'told') continue;
            const when = Array.isArray(rule.when) ? rule.when : [];
            if (when.length > 12 || priorityRuleScore(when, npc, state, world,
                session).matched.length !== when.length) continue;
            const template = typeof rule.goal === 'string'
                ? { goal: rule.goal } : rule.goal;
            const name = String(template?.goal || '').trim().slice(0, 200);
            if (!name || name === state.goal) continue;
            state.goalPool ||= [];
            const existing = state.goalPool.find(entry =>
                (typeof entry === 'string' ? entry : entry?.goal) === name);
            if (existing || (npc.goalPool || []).some(entry =>
                (typeof entry === 'string' ? entry : entry?.goal) === name)
                || name === String(npc.goal || npc.agenda || '').trim()
                || state.goalPool.length >= 20) continue;
            const definition = { id: goalSlotId(npc.id,
                `reaction:${observation.id}:${String(rule.id || '')}`, state.goalPool.length),
                goal: name,
                priority: clamp(template.priority ?? 40),
                urgency: clamp(template.urgency ?? 0),
                priorityRules: Array.isArray(template.priorityRules)
                    ? copy(template.priorityRules.slice(0, 12)) : [],
                completion: copy(template.completion),
                sourceObservationId: observation.id,
                sourceEventId: observation.eventId,
                reactionRuleId: String(rule.id || '').slice(0, 100),
                createdTurn: turn };
            const expires = Number(rule.expiresAfterTurns);
            if (Number.isInteger(expires) && expires > 0)
                definition.deadlineTurn = turn + Math.min(expires, 10000);
            state.goalPool.push(definition);
            added++;
        }
    }
    if (evaluated) state.reactionProcessedObservationIds = [...seen];
    return { evaluated, added };
}
const goalDefinition = (npc, goal, state = null) => {
    if (state?.goal === goal && state.goalId) {
        const longTerm = (npc.longTermGoals || []).find((entry, index) =>
            (typeof entry === 'string' ? entry : entry?.goal) === goal
            && (entry?.id || goalSlotId(npc.id, 'long_term', index)) === state.goalId);
        if (longTerm) return { priority: 45, type: 'personal', horizon: 'long',
            origin: 'world_editor', ...(typeof longTerm === 'string'
                ? { goal: longTerm } : longTerm) };
        if ((npc.shortTermGoals || []).some((text, index) => text === goal
            && (npc.shortTermGoalIds?.[index] || goalSlotId(npc.id, 'short_term', index)) === state.goalId))
            return { goal, priority: 55, type: 'personal', horizon: 'short', origin: 'world_editor' };
        for (const [source, entries] of [['authored_pool', npc.goalPool || []],
            ['runtime_pool', state.goalPool || []]]) {
            const match = entries.find((entry, index) => {
                const definition = typeof entry === 'string' ? { goal: entry } : entry;
                return (definition?.id || goalSlotId(npc.id, source, index)) === state.goalId
                    && definition.goal === goal;
            });
            if (match) return typeof match === 'string' ? { goal: match } : match;
        }
    }
    const primary = String(npc.goal || npc.agenda || '').trim();
    if (goal === primary) return { goal, priority: npc.goalPriority ?? 50,
        urgency: npc.goalUrgency, motivation: npc.goalMotivation,
        priorityRules: npc.goalPriorityRules,
        actionSteps: npc.goalActionSteps, completion: npc.goalCompletion,
        difficulty: npc.goalDifficulty, deadlineTurn: npc.goalDeadlineTurn,
        targetId: npc.goalTargetId, significance: npc.goalSignificance,
        requiredSkills: npc.goalRequiredSkills, origin: 'world_editor' };
    const longTerm = (npc.longTermGoals || []).find(entry =>
        (typeof entry === 'string' ? entry : entry?.goal) === goal);
    if (longTerm) return { priority: 45, type: 'personal', horizon: 'long',
        origin: 'world_editor', ...(typeof longTerm === 'string'
            ? { goal: longTerm } : longTerm) };
    if ((npc.shortTermGoals || []).includes(goal)) return { goal, priority: 55,
        type: 'personal', horizon: 'short', origin: 'world_editor' };
    return [...(npc.goalPool || []), ...(state?.goalPool || [])]
        .map(entry => typeof entry === 'string' ? { goal: entry } : entry)
        .find(entry => String(entry?.goal || '').trim() === goal);
};
function snapshotGoal(state) {
    const snapshot = {};
    for (const field of GOAL_FIELDS) if (state[field] !== undefined)
        snapshot[field] = copy(state[field]);
    return snapshot;
}
function rememberNpcGoal(state) {
    if (!state?.goal) return;
    state.goalStates = Object.assign(Object.create(null), state.goalStates || {});
    state.goalStates[state.goalId || state.goal] = snapshotGoal(state);
}
// Activities are the timed lifecycle of a selected goal. The goal selector
// remains responsible for intent and the linked executor for physical effects.
function syncNpcActivities(npc, session, minute, turn) {
    const state = session.entityStates?.[npc?.id];
    if (!state) return;
    state.activityRegister ||= {};
    const entries = { ...(state.goalStates || {}) };
    if (state.goalId && state.goal) entries[state.goalId] = snapshotGoal(state);
    const statuses = new Set(['pending', 'active', 'suspended', 'blocked',
        'completed', 'failed', 'abandoned']);
    for (const [goalId, goal] of Object.entries(entries)) {
        if (!goal?.goal || !goalId) continue;
        const recurrence = Math.max(0, Number(goal.goalRecurrenceCount) || 0);
        const id = `activity:${encodeURIComponent(npc.id)}:${encodeURIComponent(goalId)}:${recurrence}`;
        let activity = state.activityRegister[id];
        if (!activity) activity = state.activityRegister[id] = {
            id, npcId: npc.id, goalId, goal: goal.goal,
            goalType: goal.goalType || 'personal', recurrence,
            status: 'pending', createdAt: minute, startedAt: null,
            endedAt: null, elapsedActiveMinutes: 0, progress: 0,
            confirmedEventIds: [], transitions: []
        };
        const definition = goalDefinition(npc, goal.goal,
            { ...state, goal: goal.goal, goalId });
        if (definition?.trigger) activity.trigger = copy(definition.trigger);
        const duration = Number(definition?.activityDurationMinutes
            ?? definition?.durationMinutes ?? 0);
        activity.durationMinutes = Number.isFinite(duration) && duration > 0
            ? duration : 0;
        const next = statuses.has(goal.goalStatus) ? goal.goalStatus : 'pending';
        if (activity.status === 'active' && minute > activity.lastMinute)
            activity.elapsedActiveMinutes += minute - activity.lastMinute;
        activity.lastMinute = minute;
        activity.waitReason = goal.goalWaitStatus || '';
        const confirmed = goal.goalConfirmedEvents || [];
        activity.confirmedEventIds = [...new Set([...activity.confirmedEventIds,
            ...confirmed])];
        activity.progress = next === 'completed' ? 100 : Math.min(99,
            Math.max(Number(activity.progress) || 0, Number(goal.goalProgress) || 0,
                Math.min(95, activity.confirmedEventIds.length * 10),
                activity.durationMinutes ? 100 * activity.elapsedActiveMinutes
                    / activity.durationMinutes : 0));
        if (next === 'completed' && activity.startedAt == null
            && goal.goalCompletionProof?.eventId) {
            activity.transitions.push({ from: 'pending', to: 'active',
                minute, turn, reason: 'confirmed concurrently',
                progress: activity.progress });
            activity.status = 'active';
            activity.startedAt = minute;
        }
        if (next !== activity.status) {
            const reason = next === 'blocked'
                ? goal.goalBlockedReason || goal.goalActionProgress?.blockedReason || 'blocked prerequisite'
                : next === 'suspended' ? 'interrupted by goal selection'
                : next === 'active' && activity.status === 'suspended'
                    ? 'resumed after interruption'
                : next === 'active' && activity.status === 'blocked'
                    ? 'blockage cleared'
                : goal.goalChangeReason || (next === 'active' ? 'selected' : 'goal status changed');
            activity.transitions.push({ from: activity.status, to: next,
                minute, turn, reason, progress: activity.progress });
            activity.status = next;
            activity.transitionReason = reason;
            if (next === 'active' && activity.startedAt == null)
                activity.startedAt = minute;
            if (['completed', 'failed', 'abandoned'].includes(next))
                activity.endedAt = minute;
        }
        if (goal.goalCompletionProof?.eventId)
            activity.completionProof = copy(goal.goalCompletionProof);
    }
    const current = Object.values(state.activityRegister).find(entry =>
        entry.goalId === state.goalId
        && entry.recurrence === (Number(state.goalRecurrenceCount) || 0)
        && entry.status === 'active');
    if (current && state.lastActiveActivityId !== current.id) {
        if (state.lastActiveActivityId)
            state.activitySwitches = (Number(state.activitySwitches) || 0) + 1;
        state.lastActiveActivityId = current.id;
    }
}
function updateSituationalGoals(npc, world, session, turn) {
    const state = session.entityStates?.[npc?.id];
    if (!state) return;
    state.goalPool ||= [];
    const hasBasicSupply = (world.locations || []).some(place =>
        Number(place.environmentProfile?.foodAccess) > 0
        || Number(place.environmentProfile?.waterAccess) > 0
        || Object.keys(place.basicSupply || {}).length > 0);
    const basicNeeds = !hasBasicSupply ? [] : [
        ['food', 'sustenance', 'hunger', 55, 25, 82, 15],
        ['water', 'sustenance', 'thirst', 50, 20, 86, 5],
        ['sleep', 'rest', 'fatigue', 60, 50, 78, 360],
        ['rest', 'rest', 'physicalExhaustion', 55, 50, 72, 60],
        ['hygiene', 'comfort', 'hygiene', 60, 50, 68, 25]
    ].map(([supply, need, cause, atLeast, value, priority, durationMinutes]) => ({
        id: `basic_${supply}`, goal: `Meet ${supply} need`, priority,
        durationMinutes, trigger: { need, cause, atLeast },
        completion: { type: 'need_at_most', need, cause, value },
        resource: { need, cause, supply } }));
    const condition = Object.entries(state.healthState?.conditions || {})
        .sort((a, b) => Number(b[1]?.severity) - Number(a[1]?.severity))[0];
    if (hasBasicSupply) basicNeeds.push({ id: 'basic_medical', goal: 'Seek medical care',
            priority: 75, durationMinutes: 45,
            trigger: { need: 'health', atLeast: 20 },
            completion: { any: [{ type: 'confirmed_event', eventType: 'supply_use' },
                { type: 'confirmed_event', eventType: 'item_consume' }] },
            resource: { supply: 'medical', conditionId: condition?.[0] || '' } });
    for (const rule of [...(world.npcActivityRules || []).slice(0, 20), ...basicNeeds]) {
        const key = String(rule?.trigger?.need || '');
        const threshold = Number(rule?.trigger?.atLeast);
        const cause = String(rule?.trigger?.cause || '');
        const profile = root.HordeNpcNeeds?.normalizeProfile(npc.needProfile,
            world.settings?.npcNeedsEnabled === true);
        if (profile && (!profile.enabled || profile.needs?.[key]?.enabled === false
            || cause && profile.needs?.[key]?.causes?.[cause]?.enabled === false)) continue;
        const value = Number(key === 'health' ? Number(condition?.[1]?.severity) || 0
            : cause ? state.needState?.causes?.[key]?.[cause]
            : state.needs?.[key]);
        if (!rule?.id || !rule.goal || !key || !Number.isFinite(threshold)
            || !Number.isFinite(value)) continue;
        const id = goalSlotId(npc.id, `situational:${rule.id}`, 0);
        const existing = state.goalPool.find(entry => entry?.id === id);
        const active = value >= threshold;
        if (!active) {
            if (existing) existing.triggerArmed = false;
            const saved = state.goalStates?.[id];
            if (saved?.goalCompletionProof?.eventId && saved.goalStatus !== 'completed') {
                saved.goalStatus = 'completed';
                saved.goalProgress = 100;
                saved.goalChangeReason = 'confirmed need satisfaction';
                if (state.goalId === id) {
                    state.goalStatus = 'completed';
                    state.goalProgress = 100;
                    state.goalChangeReason = saved.goalChangeReason;
                }
            }
            if (saved && !['completed', 'failed', 'abandoned'].includes(saved.goalStatus)) {
                saved.goalStatus = 'abandoned';
                saved.goalChangeReason = `trigger ended: ${key}`;
                saved.goalUpdatedTurn = turn;
                if (state.goalId === id) {
                    state.goalStatus = 'abandoned';
                    state.goalChangeReason = saved.goalChangeReason;
                }
            }
            continue;
        }
        if (existing) {
            existing.urgency = clamp(value - threshold);
            const saved = state.goalStates?.[id];
            if (saved?.goalStatus === 'blocked'
                && Number(saved.goalBlockedObservationCount) !== (state.observations || []).length) {
                saved.goalStatus = 'active';
                saved.goalChangeReason = 'new observation after resource blockage';
                saved.goalUpdatedTurn = turn;
                if (state.goalId === id) {
                    state.goalStatus = 'active';
                }
            }
            if (existing.triggerArmed === false) {
                existing.triggerArmed = true;
                if (saved && ['completed', 'abandoned'].includes(saved.goalStatus)) {
                    saved.goalStatus = 'pending';
                    saved.goalProgress = 0;
                    saved.goalCompletionProof = null;
                    saved.goalConfirmedEvents = [];
                    saved.goalActionProgress = null;
                    saved.goalBlockedReason = '';
                    saved.goalRecurrenceCount = (Number(saved.goalRecurrenceCount) || 0) + 1;
                    saved.goalChangeReason = `trigger returned: ${key}`;
                    saved.goalUpdatedTurn = turn;
                    if (state.goalId === id) {
                        state.goalStatus = 'pending';
                        state.goalProgress = 0;
                        state.goalCompletionProof = null;
                        state.goalConfirmedEvents = [];
                        state.goalActionProgress = null;
                        state.goalBlockedReason = '';
                        state.goalRecurrenceCount = saved.goalRecurrenceCount;
                        state.goalChangeReason = saved.goalChangeReason;
                        state.goalUpdatedTurn = turn;
                    }
                }
            }
            continue;
        }
        if (state.goalPool.length >= 30) continue;
        state.goalPool.push({ id, goal: String(rule.goal).slice(0, 200),
            type: 'situational', horizon: 'situational', origin: 'need_rule',
            priority: clamp(rule.priority ?? 60), urgency: clamp(value - threshold),
            durationMinutes: Math.max(0, Number(rule.durationMinutes) || 0),
            completion: copy(rule.completion), resource: copy(rule.resource),
            trigger: copy(rule.trigger), triggerArmed: true,
            createdTurn: turn, reason: `need ${key} >= ${threshold}` });
    }
}
function materializeAuthoredSubgoals(npc, state, parents, turn) {
    if (!parents.some(parent => Array.isArray(parent.subgoals)
        && parent.subgoals.length)) return;
    state.goalPool ||= [];
    const visit = (parent, parentId, depth, ancestors) => {
        if (depth >= 4 || !Array.isArray(parent.subgoals)
            || parent.subgoals.length > 5) return;
        const children = parent.subgoals.map((entry, index) => ({
            ...(typeof entry === 'string' ? { goal: entry } : entry),
            id: entry?.id || goalSlotId(npc.id, `authored_child:${parentId}`, index) }));
        if (children.some((entry, index) => !entry.goal || ancestors.has(entry.goal)
            || children.findIndex(other => other.goal === entry.goal) !== index
            || state.goalPool.some(other => other.id === entry.id && other.parentId !== parentId)))
            return;
        for (let index = 0; index < children.length; index++) {
            const child = children[index];
            const dependencies = child.dependsOn || [];
            if (!Array.isArray(dependencies) || dependencies.some(position =>
                !Number.isInteger(position) || position < 0 || position >= index)) return;
        }
        if (state.goalPool.length + children.filter(child =>
            !state.goalPool.some(entry => entry.id === child.id)).length > 20) return;
        for (let index = 0; index < children.length; index++) {
            const child = children[index];
            if (!state.goalPool.some(entry => entry.id === child.id))
                state.goalPool.push({ ...child, parentId,
                    dependsOn: (child.dependsOn || []).map(position => children[position].id),
                    type: parent.type === 'situational' ? 'situational' : 'personal',
                    horizon: parent.horizon || 'long',
                    origin: 'world_editor', priority: clamp(child.priority ?? 60),
                    goalPlanDepth: depth + 1, createdTurn: turn });
            visit(child, child.id, depth + 1, new Set([...ancestors, child.goal]));
        }
    };
    for (const parent of parents) visit(parent, parent.id, 0,
        new Set([parent.goal]));
}
function selectNpcGoal(npc, world, session, turn, context = {}) {
    const state = session.entityStates?.[npc?.id];
    if (!state || state.goalAutonomy === 'paused') return null;
    updateSituationalGoals(npc, world, session, turn);
    if (npc.playable === true && !root.HordeNpcPersonality?.config(world, npc).playable) return null;
    const primary = String(npc.goal || npc.agenda || '').trim();
    const personality = root.HordeNpcPersonality;
    const personalityActive = personality?.eligible(world, session, npc);
    const motivations = personalityActive ? personality.evaluate(world, session, npc,
        Number(session.worldClock?.absoluteMinutes) || turn, null, context) : [];
    // Interests can supply a modest free-time goal after stronger authored and
    // situational goals resolve. Only places this NPC already knows are used.
    if (personalityActive && state.goalAutonomy === 'high') {
        const interests = personality.semantic(npc)?.categories?.interests || [];
        state.goalPool ||= [];
        for (const place of (world.locations || []).slice(0, 30)) {
            if (state.goalPool.length >= 20) break;
            const name = objectKey(place.name);
            if (!name || !knowsNpcPlace(npc, session, context, place.id)
                || !interests.some(entry => objectKey(entry.value) === name)) continue;
            const id = goalSlotId(npc.id, `interest:${place.id}`, 0);
            if (state.goalPool.some(entry => entry.id === id)) continue;
            state.goalPool.push({ id, goal: `Visit ${place.name}`, type: 'personal',
                horizon: 'short', origin: 'personality', priority: 20,
                recurring: true, recurrenceAfterTurns: 288,
                completion: { type: 'actor_location', locationId: place.id },
                reason: `interest in ${place.name}` });
        }
    }
    const personalGoals = [
        ...(Array.isArray(npc.shortTermGoals) ? npc.shortTermGoals : []).map((goal, index) => ({ goal, priority: 55,
            id: npc.shortTermGoalIds?.[index] || goalSlotId(npc.id, 'short_term', index) })),
        ...(Array.isArray(npc.longTermGoals) ? npc.longTermGoals : []).map((entry, index) => ({
            ...(typeof entry === 'string' ? { goal: entry } : entry),
            priority: typeof entry === 'object' && entry?.priority != null
                ? entry.priority : 45,
            horizon: 'long', origin: 'world_editor',
            id: typeof entry === 'object' && entry?.id
                ? entry.id : goalSlotId(npc.id, 'long_term', index) })),
        ...(personalityActive ? Object.entries(state.personalityState?.developed?.goals || {})
            .filter(([, strength]) => Number(strength) > 0)
            .map(([goal, strength]) => ({ goal, priority: 40 + Math.min(20, Number(strength)),
                origin: 'personality', id: `goal_${stableHash(`${npc.id}|developed|${goal}`)}` })) : [])];
    materializeAuthoredSubgoals(npc, state, personalGoals, turn);
    const derivedGoals = personalityActive ? motivations.filter(entry =>
        (entry.id.startsWith('need:') || entry.id.startsWith('health:')) && entry.score >= 40)
        .map(entry => ({ goal: entry.goal, id: `goal_${stableHash(`${npc.id}|${entry.id}`)}`,
            priority: 35,
            motivationDerived: true, recurring: true })) : [];
    const entries = (items, source) => items.map((item, index) => ({
        ...(typeof item === 'string' ? { goal: item } : item),
        ...(source === 'authored_pool' ? { origin: 'world_editor' } : {}),
        id: typeof item === 'object' && item?.id
            ? item.id : goalSlotId(npc.id, source, index) }));
    const authoredPrimary = (npc.longTermGoals || []).some(entry =>
        String(typeof entry === 'string' ? entry : entry?.goal || '').trim() === primary);
    const definitions = [...(authoredPrimary ? []
        : [{ ...goalDefinition(npc, primary, state), id: goalSlotId(npc.id, 'primary', 0) }]),
        ...entries(npc.goalPool || [], 'authored_pool'),
        ...entries(state.goalPool || [], 'runtime_pool'),
        ...personalGoals, ...derivedGoals].filter(entry => entry?.goal);
    const autonomy = state.goalAutonomy || 'medium';
    // Low follows authored plans. Medium reacts to circumstances; high also
    // gives newly formed plans room to compete with an established agenda.
    const eligibleDefinitions = autonomy === 'low'
        ? definitions.filter(entry => !entry.motivationDerived
            && !entry.reactionRuleId && entry.origin !== 'personality'
            && (entry.origin !== 'need_rule' || Number(entry.urgency) >= 80))
        : definitions.filter(entry => !(entry.origin === 'personality'
            && entry.completion?.type === 'actor_location'
            && state.location === entry.completion.locationId));
    // Older timelines stored the first 200 characters of an authored goal.
    // Restore it only when that prefix identifies exactly one full definition.
    const oldGoal = String(state.goal || '').trim();
    if (oldGoal.length === 200) {
        const matches = definitions.filter(entry =>
            String(entry.goal).trim().startsWith(oldGoal));
        if (matches.length === 1 && String(matches[0].goal).trim() !== oldGoal) {
            const fullGoal = String(matches[0].goal).trim();
            state.goal = fullGoal;
            if (state.goalActionGoal === oldGoal) state.goalActionGoal = fullGoal;
            if (state.goalActionProgress?.goal === oldGoal)
                state.goalActionProgress.goal = fullGoal;
            if (state.goalStates?.[oldGoal] && !state.goalStates[fullGoal])
                state.goalStates[fullGoal] = { ...state.goalStates[oldGoal], goal: fullGoal };
            if (state.goalStates?.[oldGoal]) delete state.goalStates[oldGoal];
        }
    }
    if (state.goal && !definitions.some(entry => String(entry.goal).trim() === state.goal))
        definitions.unshift({ goal: state.goal,
            id: state.goalId || goalSlotId(npc.id, 'timeline', 0) });
    state.goalStates = Object.assign(Object.create(null), state.goalStates || {});
    // Migrate old text-keyed snapshots into the same timeline map. When a
    // legacy description occurs twice, its single old snapshot belongs to the
    // first matching definition; the second starts with independent state.
    for (const definition of definitions) {
        const text = String(definition.goal).trim();
        if (state.goalStates[text] && !state.goalStates[definition.id]) {
            state.goalStates[definition.id] = { ...state.goalStates[text],
                goal: text, goalId: definition.id };
            delete state.goalStates[text];
        }
    }
    if (state.goal) {
        const current = definitions.find(entry => entry.id === state.goalId)
            || (!state.goalId ? definitions.find(entry =>
                String(entry.goal).trim() === state.goal) : null);
        if (current) state.goalId = current.id;
    }
    rememberNpcGoal(state);
    const options = npcGoalOptions(npc, world, session, context);
    const knownEvents = new Map((session.turnEvents || []).filter(event =>
        event?.id && event.committed === true).map(event => [event.id, event]));
    const adverseEvent = event => !!event && (
        ['threat', 'attack', 'combat', 'loss'].includes(event.type)
        || event.type === 'interaction' && ['threaten', 'attack', 'intimidate'].includes(event.action)
        || event.type === 'quest' && ['failed', 'fail'].includes(event.action)
        || event.type === 'condition' && event.action === 'add'
        || event.type === 'inventory' && ['remove', 'lose'].includes(event.action)
        || event.type === 'status' && ['dead', 'gone'].includes(event.next_status || event.value));
    const profile = personalityActive ? personality.semantic(npc) : null;
    const traits = (profile?.categories?.traits || []).map(entry => entry.value.toLocaleLowerCase());
    const riskDisposition = traits.some(value => /cautious|risk.averse|vorsichtig/.test(value)) ? 1.5
        : traits.some(value => /bold|adventurous|mutig|abenteuerlustig/.test(value)) ? 0.7 : 1;
    const ranks = eligibleDefinitions.slice(0, 100).map((raw, order) => {
        // Keep the full authored identity for scoring and diagnostics. Truncating
        // here made distinct goals with a shared prefix appear as duplicates.
        const goal = String(raw.goal).trim();
        const id = raw.id;
        const definition = { ...(id === goalSlotId(npc.id, 'primary', 0)
            ? goalDefinition(npc, goal, state) : {}), ...raw };
        const saved = state.goalStates[id] || {};
        saved.goalId = id;
        saved.goal = goal;
        saved.goalType ||= definition.type || (definition.motivationDerived ? 'situational' : 'personal');
        saved.goalHorizon ||= definition.horizon || (goal === primary ? 'long' : 'unspecified');
        saved.goalOrigin ||= definition.origin || (goal === primary || (npc.longTermGoals || []).some(entry =>
            (typeof entry === 'string' ? entry : entry?.goal) === goal)
            || (npc.shortTermGoals || []).includes(goal) ? 'world_editor' : 'goal_pool');
        saved.goalParentId ||= definition.parentId || '';
        saved.goalDependencies ||= Array.isArray(definition.dependsOn) ? definition.dependsOn.slice(0, 12) : [];
        saved.goalCreatedTurn ??= Number(definition.createdTurn) || turn;
        saved.goalUpdatedTurn ??= turn;
        saved.goalChangeReason ||= 'initialized';
        saved.goalConfirmedEvents ||= [];
        saved.goalPlanDepth ??= Number(definition.goalPlanDepth) || 0;
        state.goalStates[id] = saved;
        if (saved.goalStatus === 'completed' && definition.recurring === true
            && turn > Number(saved.goalResolvedTurn || 0)
            && (definition.motivationDerived === true
                || Number(definition.recurrenceAfterTurns) > 0
                    && turn - Number(saved.goalResolvedTurn || 0)
                        >= Number(definition.recurrenceAfterTurns))) {
            saved.goalStatus = 'pending';
            saved.goalProgress = 0;
            saved.goalActionIndex = 0;
            saved.goalStepIndex = 0;
            saved.goalStepReported = -1;
            saved.goalBeatProofs = {};
            saved.goalCompletionProof = null;
            saved.goalConfirmedEvents = [];
            saved.goalActionProgress = null;
            saved.goalBlockedReason = '';
            saved.goalRecurrenceCount = (Number(saved.goalRecurrenceCount) || 0) + 1;
            saved.goalChangeReason = 'recurring need or interval';
            saved.goalUpdatedTurn = turn;
        }
        const status = saved.goalStatus || 'active';
        if (['completed', 'failed', 'abandoned'].includes(status)) return null;
        if (definition.deadlineTurn && turn > definition.deadlineTurn) {
            state.goalStates[id] = { ...saved, goal, goalStatus: 'failed',
                goalResolvedTurn: turn, goalChangeReason: 'deadline expired' };
            if (state.goalId === id) {
                state.goalStatus = 'failed';
                state.goalResolvedTurn = turn;
                state.goalChangeReason = 'deadline expired';
            }
            return null;
        }
        const progress = clamp(saved.goalProgress);
        const urgency = clamp(definition.urgency ?? definition.priorityUrgency);
        const priority = clamp(definition.priority ?? (goal === primary ? 50 : 40));
        const deadline = Number(saved.goalDeadlineTurn ?? definition.deadlineTurn);
        const deadlineBoost = Number.isFinite(deadline) && deadline > 0
            ? Math.max(0, 25 - Math.max(0, deadline - turn) * 3) : 0;
        const actionSteps = definition.actionSteps || [];
        const next = actionSteps[saved.goalActionIndex || 0];
        const named = options.some(option => {
            const target = world.locations?.find(item => item.id === option.targetId)
                || world.entities?.find(item => item.id === option.targetId);
            return target?.name?.length >= 3 && goal.toLocaleLowerCase()
                .includes(target.name.toLocaleLowerCase());
        });
        const executable = !!next || named || !!saved.goalActionProposal;
        const rules = priorityRuleScore(definition.priorityRules, npc,
            { ...state, ...saved }, world, session);
        const blocked = status === 'blocked' && (!saved.goalActionProgress?.effect ||
            goalStepKey(npc, { effect: saved.goalActionProgress.effect }, world,
                { ...session, entityStates: { ...session.entityStates,
                    [npc.id]: { ...state, ...saved } } }) === saved.goalActionProgress.key);
        const motivation = motivations.find(entry => entry.goal.toLowerCase() === goal.toLowerCase());
        const motivationBoost = motivation ? motivation.score * 0.5 : 0;
        const scheduleBoost = autonomy === 'low' && motivation?.factors?.schedule ? 15 : 0;
        const fear = clamp(state.personalityState?.emotions?.fear?.intensity);
        const riskWeight = personalityActive ? personality.config(world, npc).weights.risk : 1;
        const injury = Math.max(0, ...Object.values(state.healthState?.conditions || {})
            .map(condition => clamp(condition?.severity)));
        const difficulty = clamp(definition.difficulty ?? (goal === primary ? npc.goalDifficulty : null) ?? 50);
        const namedOptions = options.filter(option => {
            const target = world.locations?.find(item => item.id === option.targetId)
                || world.entities?.find(item => item.id === option.targetId);
            return target?.name?.length >= 3 && goal.toLocaleLowerCase()
                .includes(target.name.toLocaleLowerCase());
        });
        const riskMemories = (state.observations || []).filter(entry =>
            entry && (entry.sourceType === 'witnessed' || entry.source === 'witnessed'
                || entry.sourceType === 'reported_news' || entry.source === 'reported_news')
            && namedOptions.some(option => {
                const target = world.locations?.find(item => item.id === option.targetId)
                    || world.entities?.find(item => item.id === option.targetId);
                const event = knownEvents.get(entry.eventId);
                return target?.name && (String(entry.text || '').toLocaleLowerCase()
                    .includes(target.name.toLocaleLowerCase())
                    || event?.location_id === option.targetId || event?.target_id === option.targetId);
            }) && ([entry.kind, ...(entry.tags || [])].some(tag =>
                /^(danger|threat|injury|loss|dangerous|bedrohung|gefahr|verletzung|verlust)$/i.test(String(tag)))
                || adverseEvent(knownEvents.get(entry.eventId))))
            .slice(-3);
        const knownRisk = riskMemories.reduce((highest, entry) => Math.max(highest,
            70 * Math.max(0, Math.min(1, Number(entry.confidence ?? 1)))), 0);
        const riskPenalty = Math.max(fear, injury, knownRisk) * difficulty / 100
            * riskWeight * riskDisposition;
        const missingSkills = missingGoalSkills(npc, state, definition);
        const dependencies = saved.goalDependencies.map(id => Object.values(state.goalStates)
            .find(item => item?.goalId === id)).filter(item => item?.goalStatus !== 'completed');
        const dependencyBlocked = dependencies.length > 0;
        const planContinuationBoost = saved.goalParentId
            && saved.goalParentId === state.goalId && !dependencyBlocked ? 25 : 0;
        const significanceBoost = clamp(definition.significance ?? 0) * 0.3;
        const planned = String(state.plannedActivity || '').trim().toLocaleLowerCase();
        const scheduleAffinity = planned && goal.toLocaleLowerCase() === planned ? 15 : 0;
        const autonomyBoost = autonomy === 'high' && (definition.motivationDerived
            || definition.reactionRuleId || definition.origin === 'need_rule'
            || definition.origin === 'personality') ? 12 : 0;
        const score = priority + urgency * 0.6 + deadlineBoost + rules.score + motivationBoost + scheduleBoost + autonomyBoost
            + significanceBoost + scheduleAffinity
            + progress * 0.04 + (id === state.goalId ? 8 : 0) + planContinuationBoost
            - riskPenalty - missingSkills.length * 100 - (blocked ? 120 : 0)
            - (dependencyBlocked ? 200 : 0) - (!executable ? 12 : 0);
        saved.goalPriority = score;
        return { goal, id, definition, saved, status, score, order, blocked,
            factors: { priority, urgency, deadlineBoost, progress,
                ruleScore: rules.score, matchedRules: rules.matched,
                unsupportedRules: rules.unsupported,
                currentBonus: id === state.goalId ? 8 : 0,
                planContinuationBoost, executable, blocked,
                dependencyBlocked, dependencies: saved.goalDependencies,
                motivationBoost, scheduleBoost, scheduleAffinity,
                motivation: motivation || null, significanceBoost,
                riskPenalty, fear, injury, knownRisk,
                riskMemoryIds: riskMemories.map(entry => entry.eventId || entry.id),
                difficulty, riskWeight, riskDisposition, autonomyBoost, missingSkills } };
    }).filter(Boolean).sort((a, b) => b.score - a.score || a.order - b.order);
    const winner = ranks[0];
    const refreshAuthoredGoal = selected => {
        if (!selected || selected.definition.origin !== 'world_editor') return;
        const definition = selected.definition;
        const signature = JSON.stringify(definition.actionSteps || []);
        if (state.goalAuthoredActionSignature != null
            && state.goalAuthoredActionSignature !== signature) {
            state.goalActionIndex = 0;
            delete state.goalActionProgress;
            state.goalStatus = 'active';
            state.goalChangeReason = 'editor action plan changed';
            state.goalUpdatedTurn = turn;
        }
        state.goalAuthoredActionSignature = signature;
        state.goalDifficulty = clamp(definition.difficulty ?? 50);
        if (definition.deadlineTurn != null) state.goalDeadlineTurn = definition.deadlineTurn;
        else if (state.goalAuthoredDeadlineTurn != null) delete state.goalDeadlineTurn;
        state.goalAuthoredDeadlineTurn = definition.deadlineTurn ?? null;
        if (definition.completion) state.goalCompletion = copy(definition.completion);
        else delete state.goalCompletion;
    };
    state.goalSelection = { turn, selectedGoal: winner?.goal || '',
        selectedGoalId: winner?.id || '',
        waitReason: winner ? '' : 'no eligible goal; waiting for a need, schedule, or known opportunity',
        candidates: ranks.slice(0, 5).map(entry => ({ goal: entry.goal,
            goalId: entry.id,
            score: entry.score, factors: entry.factors })) };
    if (!winner || winner.id === state.goalId) {
        if (winner) {
            if (winner.saved.goalStatus === 'pending') {
                state.goalStatus = 'active';
                state.goalProgress = 0;
                state.goalActionIndex = 0;
                state.goalStepIndex = 0;
                state.goalStepReported = -1;
                state.goalBeatProofs = {};
                state.goalCompletionProof = null;
                state.goalConfirmedEvents = [];
                state.goalActionProgress = null;
                state.goalBlockedReason = '';
                state.goalRecurrenceCount = winner.saved.goalRecurrenceCount;
                state.goalChangeReason = winner.saved.goalChangeReason;
                state.goalUpdatedTurn = turn;
            }
            if (Number.isFinite(state.goalPriority)
                && Math.abs(state.goalPriority - winner.score) >= 1) {
                state.goalChangeReason = `priority ${Math.round(state.goalPriority)} → ${Math.round(winner.score)}`;
                state.goalUpdatedTurn = turn;
            }
            state.goalPriority = winner.score;
            state.goalId = winner.saved.goalId;
            state.goalType = winner.saved.goalType;
            state.goalHorizon = winner.saved.goalHorizon;
            state.goalOrigin = winner.saved.goalOrigin;
            state.goalParentId = winner.saved.goalParentId;
            state.goalDependencies = winner.saved.goalDependencies;
            state.goalCreatedTurn ??= winner.saved.goalCreatedTurn;
            state.goalPlanDepth ??= winner.saved.goalPlanDepth;
            state.goalCompletion ||= copy(winner.definition.completion);
            state.goalStatus ||= 'active';
            refreshAuthoredGoal(winner);
        }
        return winner || null;
    }
    const current = ranks.find(entry => entry.id === state.goalId);
    const personalitySettings = personalityActive ? personality.config(world, npc) : null;
    const commitmentUntil = Number(state.personalityState?.goalCommitmentUntil) || 0;
    const advancingPlan = winner.saved.goalParentId === current?.saved.goalId;
    const autonomyMargin = autonomy === 'low' ? Math.max(20, personalitySettings?.switchMargin ?? 0)
        : autonomy === 'high' ? 0 : (personalitySettings?.switchMargin ?? 4);
    if (current && !advancingPlan && (winner.score < current.score + autonomyMargin
        || Number(session.worldClock?.absoluteMinutes) < commitmentUntil)) {
        state.goalSelection.selectedGoal = current.goal;
        state.goalSelection.selectedGoalId = current.id;
        return current;
    }
    if (personalityActive) state.personalityState.goalCommitmentUntil =
        (Number(session.worldClock?.absoluteMinutes) || 0) + personalitySettings.commitmentMinutes;
    if (state.goal && state.goalStates[state.goalId]?.goalStatus === 'active') {
        state.goalStates[state.goalId].goalStatus = 'suspended';
        state.goalStatus = 'suspended';
        const progressState = state.goalStates[state.goalId].goalActionProgress;
        if (progressState && progressState.status !== 'interrupted') {
            progressState.resumeStatus = progressState.status;
            progressState.status = 'interrupted';
        }
        syncNpcActivities(npc, session,
            Number(session.worldClock?.absoluteMinutes) || turn,
            Number(session.turnCount) || turn);
    }
    const actionAutonomy = state.goalAutonomy;
    for (const field of GOAL_FIELDS) delete state[field];
    Object.assign(state, copy(winner.saved));
    state.goal = winner.goal;
    state.goalUpdatedTurn = turn;
    state.goalChangeReason = `selected: ${Math.round(winner.score)}`;
    state.goalDerivedFromMotivation = winner.definition.motivationDerived === true;
    state.goalStatus = ['interrupted', 'suspended', 'blocked', 'pending'].includes(state.goalStatus)
        ? 'active' : (state.goalStatus || 'active');
    if (state.goalActionProgress?.status === 'interrupted') {
        state.goalActionProgress.status = state.goalActionProgress.resumeStatus || 'proposed';
        delete state.goalActionProgress.resumeStatus;
    }
    state.goalProgress ??= 0;
    state.goalDifficulty ??= clamp(winner.definition.difficulty ?? 50);
    state.goalAutonomy = ['paused', 'low', 'medium', 'high'].includes(actionAutonomy)
        ? actionAutonomy : 'medium';
    state.goalMotivation ||= winner.definition.motivation || '';
    state.goalSteps ||= (winner.definition.steps || []).slice(0, 20);
    state.goalStepIndex ??= 0;
    state.goalStepReported ??= -1;
    state.goalActionIndex ??= 0;
    state.goalCompletion ||= copy(winner.definition.completion);
    state.goalDeadlineTurn ??= winner.definition.deadlineTurn;
    refreshAuthoredGoal(winner);
    return winner;
}

// A decision is an ordinary goal step plus its provenance. The catalogue is
// deliberately limited to facts available at the actor's current place.
function npcGoalOptions(npc, world, session, context = {}) {
    const actor = npc?.id, state = session.entityStates?.[actor];
    const place = state?.location;
    if (!actor || !place) return [];
    const options = [];
    const add = (label, type, payload, targetId, prerequisites = []) => options.push({
        label, effect: { type, payload }, targetId, prerequisites,
        source: 'npc_local_state', goal: state.goal, actorId: actor
    });
    const current = world.locations?.find(item => item.id === place);
    for (const exit of current?.exits || []) {
        const target = world.locations?.find(item => item.id ===
            (typeof exit === 'string' ? exit : exit.targetLocationId || exit.to));
        if (!target || !knowsNpcPlace(npc, session, context, target.id)) continue;
        // A closed, configured door needs its own confirmed transition before
        // a named destination can become an immediately executable move.
        const closedDoor = typeof exit === 'object' && exit.doorId
            && (exit.requiredItem || exit.allowCheckUnlock || exit.lockState === 'locked')
            && session.unlockedExits?.[exit.doorId] !== true;
        if (!closedDoor) add(`go to ${target.name || target.id}`, 'actor_move',
            { actor_id: actor, to_location_id: target.id }, target.id,
            ['known_route', 'access', 'travel_time']);
        if (closedDoor)
            add(`open ${exit.doorId}`, 'interactable_transition',
                { actor_id: actor, target_id: exit.doorId, to_state: 'open' },
                exit.doorId, ['adjacent_door', 'required_item', 'access']);
    }
    const held = (state.inventory || []).map(entry => {
        const key = typeof entry === 'string' ? entry : entry?.id || entry?.name;
        return (world.entities || []).find(item => item.type === 'item'
            && (item.id === key || item.name === key));
    }).filter(Boolean).filter((item, index, all) => all.findIndex(other =>
        other.id === item.id) === index);
    const localAnchors = (world.entities || []).filter(item => item.type !== 'item'
        && item.type !== 'npc' && item.id && (session.entityStates?.[item.id]?.location
            || item.locationId || item.location || item.startLocation) === place
        && session.entityStates?.[item.id]?.reachable !== false
        && item.properties?.reachable !== false).slice(0, 4);
    const presentActors = (world.entities || []).filter(item => item.type === 'npc'
        && item.id !== actor && session.entityStates?.[item.id]?.location === place)
        .slice(0, 4);
    if (session.playerLocation === place) presentActors.push({ id: 'player', name: 'player' });
    for (const item of held.slice(0, 4)) {
        add(`put down ${item.name || item.id}`, 'item_transfer',
            { actor_id: actor, item_id: item.id, from_id: actor, to_id: place },
            item.id, ['owned', 'reachable']);
        for (const anchor of localAnchors)
            add(`place ${item.name || item.id} on ${anchor.name || anchor.id}`,
                'item_transfer', { actor_id: actor, item_id: item.id,
                    from_id: actor, to_id: place, anchor_id: anchor.id,
                    relation: 'on' }, anchor.id, ['owned', 'local_anchor']);
        for (const recipient of presentActors)
            add(`give ${item.name || item.id} to ${recipient.name || recipient.id}`,
                'item_transfer', { actor_id: actor, item_id: item.id,
                    from_id: actor, to_id: recipient.id }, recipient.id,
                ['owned', 'recipient_present']);
    }
    for (const item of world.entities || []) {
        if (item.type !== 'item') continue;
        const itemState = session.entityStates?.[item.id];
        const location = itemState?.location ?? item.locationId ?? item.location;
        const opened = id => !id || (() => {
            const barrier = world.entities?.find(candidate => candidate.id === id);
            return !!barrier && ['open', 'removed', 'cleared', 'broken'].includes(
                session.entityStates?.[id]?.interactableState
                || barrier.interactable?.initialState);
        })();
        if (location !== place || itemState?.expired
            || !opened(itemState?.containerId || item.properties?.containerId)
            || !opened(itemState?.blockedBy || item.properties?.blockedBy)
            || itemState?.reachable === false
            || itemState?.hidden === true || item.properties?.hidden === true
            || item.properties?.reachable === false) continue;
        add(`take ${item.name || item.id}`, 'item_transfer',
            { actor_id: actor, item_id: item.id, from_id: place, to_id: actor },
            item.id, ['observed_local_item', 'reachable', 'unowned']);
        for (const anchor of localAnchors) if (anchor.id !== (itemState?.anchorId
            || item.properties?.anchorId))
            add(`move ${item.name || item.id} onto ${anchor.name || anchor.id}`,
                'item_transfer', { actor_id: actor, item_id: item.id,
                    from_id: place, to_id: place, anchor_id: anchor.id,
                    relation: 'on' }, anchor.id, ['observed_local_item', 'local_anchor']);
    }
    for (const entity of (world.entities || []).filter(entry =>
        entry.type === 'interactable' && entry.id
        && (session.entityStates?.[entry.id]?.location
            ?? entry.locationId ?? entry.startLocation) === place
        && session.entityStates?.[entry.id]?.hidden !== true
        && entry.properties?.hidden !== true
        && session.entityStates?.[entry.id]?.reachable !== false
        && entry.properties?.reachable !== false).slice(0, 8)) {
        const currentState = session.entityStates?.[entity.id]?.interactableState
            || entity.interactable?.initialState || 'unknown';
        for (const transition of (entity.interactable?.transitions || []).filter(entry =>
            entry.from === currentState).slice(0, 4))
            add(`set ${entity.name || entity.id} to ${transition.to}`,
                'interactable_transition', { actor_id: actor,
                    target_id: entity.id, to_state: transition.to }, entity.id,
                ['observed_local_object', 'reachable', 'allowed_transition']);
    }
    // Optional NPC metadata belongs to the registered effect. A provider must
    // supply local candidates and a matching event witness; the linked reducer
    // remains the final authority for permissions and resource use.
    for (const descriptor of registry.technicalEffects.values()) {
        if (!descriptor.npcAction || typeof descriptor.npcAction.options !== 'function') continue;
        const candidates = descriptor.npcAction.options({ npc, world, session,
            locationId: place, context }) || [];
        for (const candidate of candidates.slice(0, 16)) {
            if (!candidate?.payload || candidate.payload.actor_id !== actor) continue;
            add(String(candidate.label || descriptor.name), descriptor.name,
                candidate.payload, candidate.targetId || '',
                candidate.prerequisites || []);
        }
    }
    return options;
}

// Find a route only through places the actor knows. Every returned step is an
// ordinary registered option and still passes the linked reducer's checks.
function npcGoalRouteStep(npc, world, session, context, options, overrideTargetId = '') {
    const state = session.entityStates?.[npc?.id];
    const definition = goalDefinition(npc, state?.goal, state) || {};
    if (!overrideTargetId && !definition.targetId
        && definition.completion?.type !== 'actor_location'
        && definition.completion?.type !== 'inventory_contains'
        && !/^(go|move|travel|visit|reach|gehe|besuche)\b/iu.test(state?.goal || ''))
        return null;
    const named = (world.locations || []).filter(place =>
        String(place.name || '').length >= 3
        && String(state?.goal || '').toLocaleLowerCase()
            .includes(place.name.toLocaleLowerCase()));
    let targetId = overrideTargetId || definition.targetId || definition.completion?.type === 'actor_location'
        && definition.completion.locationId || (named.length === 1 ? named[0].id : '');
    if (!targetId && definition.completion?.type === 'inventory_contains')
        targetId = definition.completion.itemId;
    if (targetId && !(world.locations || []).some(place => place.id === targetId)) {
        const target = world.entities?.find(item => item.id === targetId);
        const observed = (state.observations || []).slice().reverse().find(item =>
            item && (item.entityId === targetId || item.targetId === targetId
                || target?.name && String(item.text || '').toLocaleLowerCase()
                    .includes(target.name.toLocaleLowerCase()))
            && (item.locationId || item.sourceLocationId)
            && (item.sourceType === 'witnessed'
                || item.sourceType === 'told' || item.sourceType === 'reported_news'));
        targetId = observed?.locationId || observed?.sourceLocationId || '';
    }
    if (!targetId || targetId === state.location
        || !knowsNpcPlace(npc, session, context, targetId)) return null;
    const locations = new Map((world.locations || []).map(place => [place.id, place]));
    if (!locations.has(targetId)) return null;
    const queue = [{ id: state.location, first: null, cost: 0 }];
    const best = new Map([[state.location, 0]]);
    let localObstacle = null;
    while (queue.length) {
        queue.sort((a, b) => a.cost - b.cost);
        const node = queue.shift();
        if (node.cost !== best.get(node.id)) continue;
        if (node.id === targetId) {
            state.goalRoute = { targetId, status: 'available' };
            return node.first;
        }
        const place = locations.get(node.id);
        for (const exit of place?.exits || []) {
            const toId = typeof exit === 'string' ? exit : exit.targetLocationId || exit.to;
            if (!locations.has(toId) || !knowsNpcPlace(npc, session, context, toId)) continue;
            const doorId = typeof exit === 'object' && exit.doorId;
            const closed = doorId && (exit.requiredItem || exit.allowCheckUnlock
                || exit.lockState === 'locked') && session.unlockedExits?.[doorId] !== true;
            let first = node.first;
            let cost = node.cost + 1;
            if (closed) {
                const required = exit.requiredItem;
                const owns = !required || (state.inventory || []).some(item =>
                    (typeof item === 'string' ? item : item?.id || item?.name) === required);
                if (!owns && node.id === state.location) {
                    const key = options.find(option => option.effect.type === 'item_transfer'
                        && option.effect.payload.to_id === npc.id
                        && option.effect.payload.item_id === required);
                    if (!key) {
                        localObstacle ||= { targetId, status: 'blocked',
                            blockedReason: 'missing_access_item',
                            requiredItem: required || '', doorId: String(doorId) };
                        continue;
                    }
                    first ||= { ...key, reason: 'route prerequisite' };
                    cost += 2;
                } else if (!owns) continue;
                if (node.id === state.location && !first) {
                    const open = options.find(option => option.effect.type === 'interactable_transition'
                        && option.effect.payload.target_id === doorId
                        && option.effect.payload.to_state === 'open');
                    if (!open) {
                        localObstacle ||= { targetId, status: 'blocked',
                            blockedReason: 'closed_connection', doorId: String(doorId) };
                        continue;
                    }
                    first = { ...open, reason: 'route obstacle' };
                }
                cost++;
            }
            if (node.id === state.location && !first) {
                const move = options.find(option => option.effect.type === 'actor_move'
                    && option.effect.payload.to_location_id === toId);
                if (!move) continue;
                first = { ...move, reason: 'known route' };
            }
            if (cost < (best.get(toId) ?? Infinity)) {
                best.set(toId, cost);
                queue.push({ id: toId, first, cost });
            }
        }
    }
    if (localObstacle) state.goalRoute = localObstacle;
    return null;
}
function npcGoalSearchStep(npc, world, session, context, options) {
    const state = session.entityStates?.[npc?.id];
    const definition = goalDefinition(npc, state?.goal, state) || {};
    if (!['inventory_contains', 'confirmed_event'].includes(definition.completion?.type)
        && !/^(take|pick up|collect|gather|obtain|acquire|holen|nehmen|sammeln|besorgen)\b/iu
            .test(state?.goal || '')) return null;
    const named = (world.entities || []).filter(item => item.type === 'item'
        && String(item.name || '').length >= 3
        && String(state?.goal || '').toLocaleLowerCase()
            .includes(item.name.toLocaleLowerCase()));
    const targetId = definition.completion?.type === 'inventory_contains'
        ? definition.completion.itemId : definition.completion?.type === 'confirmed_event'
            ? definition.completion.targetId : named.length === 1 ? named[0].id : '';
    if (!targetId) return null;
    const search = state.goalSearch && state.goalSearch.goalId === state.goalId
        ? state.goalSearch : { goalId: state.goalId, visited: [] };
    if (!search.visited.includes(state.location)) search.visited.push(state.location);
    state.goalSearch = search;
    for (const place of world.locations || []) {
        if (search.visited.includes(place.id)
            || !knowsNpcPlace(npc, session, context, place.id)) continue;
        const step = npcGoalRouteStep(npc, world, session, context, options, place.id);
        if (step) return { ...step, reason: 'search known places for target' };
    }
    return null;
}

function decideNpcGoalStep(npc, world, session, context = {}) {
    const state = session.entityStates?.[npc?.id];
    if (!state?.goal || !['active', 'blocked'].includes(state.goalStatus)) return null;
    const previous = state.goalActionProgress;
    const candidates = npcGoalOptions(npc, world, session, context);
    const options = previous?.status === 'blocked' && previous.goalId === state.goalId
        ? candidates.filter(option =>
        !(previous.goalId === state.goalId
            && previous.key === goalStepKey(npc, option, world, session)
            && JSON.stringify(previous.effect) === JSON.stringify(option.effect)))
        : candidates;
    const definition = goalDefinition(npc, state.goal, state) || {};
    if (missingGoalSkills(npc, state, definition).length) return null;
    if (definition.completion?.type === 'confirmed_event' && definition.completion.targetId) {
        const targetStep = options.find(option =>
            option.targetId === definition.completion.targetId
            && option.effect.type === definition.completion.eventType);
        if (targetStep) return { ...targetStep, reason: 'authored completion target' };
    }
    if (definition.resource?.supply) {
        const supply = definition.resource.supply;
        const effectForItem = id => {
            const item = (world.entities || []).find(entry => entry.type === 'item'
                && (entry.id === id || id?.startsWith(`${entry.id}_`)));
            if (!item) return false;
            return (world.locations || []).some(place =>
                place.basicSupply?.[supply]?.mode === 'concrete'
                && place.basicSupply[supply].entityId === item.id)
                || item.properties?.needEffects?.some(change =>
                    change.need === definition.resource.need
                    && change.cause === definition.resource.cause && Number(change.delta) < 0);
        };
        const availableItem = id => Number(session.entityStates?.[id]?.quantity ?? 1) > 0
            && session.entityStates?.[id]?.expired !== true;
        const consume = options.find(option => option.effect.type === 'item_consume'
            && effectForItem(option.effect.payload.item_id));
        if (consume) return { ...consume, reason: `confirmed ${supply} from held item` };
        const take = options.find(option => option.effect.type === 'item_transfer'
            && option.effect.payload.to_id === npc.id
            && effectForItem(option.effect.payload.item_id)
            && availableItem(option.effect.payload.item_id));
        if (take) return { ...take, reason: `acquire concrete ${supply}` };
        const use = options.find(option => option.effect.type === 'supply_use'
            && option.effect.payload.supply === supply);
        if (use) {
            state.goalRoute = { targetId: state.location, status: 'available',
                supply, reason: 'local explicit supply' };
            return { ...use, reason: `explicit ${supply} at current place` };
        }
        let blocked = null;
        const candidates = [];
        for (const place of world.locations || []) {
            if (place.id === state.location || !knowsNpcPlace(npc, session, context, place.id)) continue;
            const entry = place.basicSupply?.[supply];
            const abstract = (supply === 'food' || supply === 'water')
                ? Number(place.environmentProfile?.[supply === 'food' ? 'foodAccess' : 'waterAccess']) > 0
                : entry?.mode === 'abstract';
            const entity = entry?.mode === 'concrete'
                ? (world.entities || []).find(item => item.id === entry.entityId) : null;
            const present = entity && (session.entityStates?.[entity.id]?.location
                || entity.locationId || entity.startLocation) === place.id;
            const concrete = present && session.entityStates?.[entity.id]?.reachable !== false
                && entity.properties?.reachable !== false
                && session.entityStates?.[entity.id]?.hidden !== true
                && entity.properties?.hidden !== true
                && (entity.type === 'interactable' || entity.type === 'item'
                    && availableItem(entity.id));
            if (!abstract && !concrete) {
                if (entry && candidates.length < 20) candidates.push({ locationId: place.id,
                    available: false, reason: 'depleted_or_unreachable_supply' });
                continue;
            }
            const route = npcGoalRouteStep(npc, world, session, context, options, place.id);
            if (route) {
                if (candidates.length < 20) candidates.push({ locationId: place.id,
                    available: true, reason: 'known reachable supply' });
                state.goalRoute = { ...state.goalRoute, supply, candidates };
                return { ...route, reason: `known ${supply} at ${place.name || place.id}` };
            }
            if (candidates.length < 20) candidates.push({ locationId: place.id,
                available: false, reason: state.goalRoute?.blockedReason || 'no_known_route' });
            if (state.goalRoute?.status === 'blocked') blocked ||= state.goalRoute;
        }
        state.goalRoute = { ...(blocked || { status: 'blocked',
            blockedReason: 'no_available_supply' }), supply, candidates };
        return null;
    }
    if (definition.resource?.need) {
        const suitable = itemId => ((world.entities || []).find(item => item.id === itemId)
            || (world.entities || []).find(item => item.type === 'item'
                && itemId?.startsWith(`${item.id}_`)))
            ?.properties?.needEffects?.some(change => change.need === definition.resource.need
                && (!definition.resource.cause || change.cause === definition.resource.cause)
                && Number(change.delta) < 0);
        const consume = options.find(option => option.effect.type === 'item_consume'
            && suitable(option.effect.payload.item_id));
        if (consume) return { ...consume, reason: 'satisfies situational need' };
        const interact = options.find(option => option.effect.type === 'interactable_transition'
            && suitable(option.effect.payload.target_id));
        if (interact) return { ...interact, reason: 'use local resource' };
        const take = options.find(option => option.effect.type === 'item_transfer'
            && option.effect.payload.to_id === npc.id
            && suitable(option.effect.payload.item_id));
        if (take) return { ...take, reason: 'acquire usable resource' };
        const known = (state.observations || []).slice().reverse().map(observation => {
            if (!['witnessed', 'told', 'reported_news'].includes(observation?.sourceType)
                || !(observation.locationId || observation.sourceLocationId)) return null;
            const resource = (world.entities || []).find(item => suitable(item.id)
                && (observation.entityId === item.id || observation.targetId === item.id
                    || String(item.name || '').length >= 3
                        && String(observation.text || '').toLocaleLowerCase()
                            .includes(item.name.toLocaleLowerCase())));
            return resource ? { observation, resource } : null;
        }).find(Boolean);
        if (known) return npcGoalRouteStep(npc, world, session, context,
            options, known.resource.id);
        // Search reachable, known places without consulting unseen item positions.
        const search = state.goalSearch?.goalId === state.goalId
            ? state.goalSearch : { goalId: state.goalId,
                originId: state.location, visited: [] };
        if (!search.visited.includes(state.location)) search.visited.push(state.location);
        state.goalSearch = search;
        for (const place of world.locations || []) {
            if (search.visited.includes(place.id)
                || !knowsNpcPlace(npc, session, context, place.id)) continue;
            const route = npcGoalRouteStep(npc, world, session, context, options, place.id);
            if (route) return { ...route, reason: 'search known places for resource' };
        }
        if (search.originId && state.location !== search.originId) {
            const home = npcGoalRouteStep(npc, world, session, context,
                options, search.originId);
            if (home) return { ...home, reason: 'return after exhausted resource search' };
        }
    }
    const pending = state.goalActionProposal;
    if (pending?.goal === state.goal
        && (!pending.goalId || pending.goalId === state.goalId)) {
        if (pending.contextualAuthorization || pending.discoveryRequest)
            return { label: pending.label, effect: pending.effect,
                targetId: pending.effect.payload.item_id
                    || pending.effect.payload.target_id || pending.effect.payload.id,
                source: pending.source || 'world_agent',
                contextualAuthorization: pending.contextualAuthorization,
                discoveryRequest: pending.discoveryRequest };
        const selected = options.find(option => option.effect.type === pending.effect?.type
            && JSON.stringify(option.effect.payload) === JSON.stringify(pending.effect?.payload));
        if (selected) return { ...selected,
            source: pending.source || 'world_agent', reason: pending.reason || '' };
    }
    // Exact named targets offer a deterministic choice without interpreting
    // arbitrary language as a promise of success. Ambiguity waits for the agent.
    const goal = state.goal.normalize('NFKC').toLocaleLowerCase();
    const matches = options.filter(option => {
        const target = world.locations?.find(item => item.id === option.targetId)
            || world.entities?.find(item => item.id === option.targetId);
        const name = String(target?.name || '').normalize('NFKC').toLocaleLowerCase();
        return name.length >= 3 && goal.includes(name);
    }).filter(option => option.effect.type !== 'interactable_transition');
    if (matches.length === 1) return { ...matches[0], source: 'exact_named_target' };
    // The noun identifies the object; the verb identifies the operation on it.
    // Never choose a different operation merely because it names the same item.
    const verb = goal.match(/^(consume|eat|drink|take|pick up|collect|gather|drop|put down|give|move|go to)\b/u)?.[1];
    const action = verb === 'eat' || verb === 'drink' ? 'consume'
        : ['collect', 'gather', 'pick up'].includes(verb) ? 'take'
        : verb === 'drop' ? 'put down' : verb;
    const intended = action && matches.filter(option => option.label.toLocaleLowerCase().startsWith(`${action} `));
    if (intended?.length === 1) return { ...intended[0], source: 'exact_named_target' };
    return npcGoalRouteStep(npc, world, session, context, options)
        || npcGoalSearchStep(npc, world, session, context, options);
}

function acceptNpcGoalProposal(npc, proposal, world, session, context = {}) {
    const state = session.entityStates?.[npc?.id];
    const planRequest = Array.isArray(proposal?.plan) && !proposal.effect;
    const revisingParent = planRequest && proposal.revise === true
        && proposal.goal_id === state?.goalParentId
        && state?.goalStates?.[proposal.goal_id]?.goal === proposal.goal
        && state.goalStatus === 'blocked';
    if (!state?.goal || !['active', 'waiting', 'blocked'].includes(state.goalStatus)
        || proposal?.npc_id !== npc.id
        || !revisingParent && (proposal?.goal !== state.goal
            || proposal.goal_id && proposal.goal_id !== state.goalId)) return false;
    // The World Agent may decompose the selected goal using only its supplied
    // local view. Children enter the same runtime pool and selector as every
    // other goal; this is a plan proposal, never a world-state effect.
    if (planRequest) {
        const plan = proposal.plan;
        const parent = revisingParent ? state.goalStates[proposal.goal_id]
            : state.goalStates?.[state.goalId] || state;
        const parentId = parent.goalId || proposal.goal_id || state.goalId
            || goalSlotId(npc.id, 'timeline', 0);
        const existing = (state.goalPool || []).filter(entry => entry?.parentId === parentId);
        const revising = existing.length > 0 && proposal.revise === true
            && existing.some(entry => ['blocked', 'failed'].includes(
                state.goalStates?.[entry.id]?.goalStatus));
        const retained = revising ? existing.filter(entry =>
            state.goalStates?.[entry.id]?.goalStatus === 'completed'
                && state.goalStates[entry.id].goalCompletionProof?.eventId) : [];
        if (!plan.length || plan.length > 5 || (state.goalPool || []).length
            - (revising ? existing.length - retained.length : 0) + plan.length > 20)
            return false;
        if (existing.length && !revising || Number(parent.goalPlanDepth || 0) >= 4) return false;
        const goals = plan.map(entry => String(entry?.goal || '').trim().slice(0, 200));
        if (goals.some(goal => goal.length < 4)) return false;
        const namedParentTargets = [...(world.entities || []), ...(world.locations || [])]
            .filter(record => String(record?.name || '').length >= 3
                && parent.goal.toLocaleLowerCase().includes(
                    record.name.toLocaleLowerCase()));
        if (namedParentTargets.some(record => ![...retained.map(entry => entry.goal),
            ...goals].some(goal => goal.toLocaleLowerCase()
                .includes(record.name.toLocaleLowerCase()))))
            return false;
        const availableTargets = new Set(npcGoalOptions(npc, world, session, context)
            .map(option => option.targetId));
        const remembered = [parent.goal, ...(state.observations || []).slice(-40)
            .map(item => item?.text || ''), ...(session.worldNews || [])
            .filter(item => item?.knownBy?.includes(npc.id)).slice(-40)
            .map(item => item.text || '')].join(' ').toLocaleLowerCase();
        for (const goal of goals) for (const record of [...(world.entities || []),
            ...(world.locations || [])]) {
            const name = String(record?.name || '').trim();
            if (name.length < 3 || !goal.toLocaleLowerCase().includes(name.toLocaleLowerCase()))
                continue;
            if (!availableTargets.has(record.id)
                && !remembered.includes(name.toLocaleLowerCase())) return false;
        }
        const revision = (Number(parent.goalPlanRevision) || 0) + 1;
        const ids = goals.map((_, index) => goalSlotId(npc.id,
            `child:${parentId}:${revision}`, index));
        if (ids.some(id => Object.values(state.goalStates || {}).some(saved => saved?.goalId === id)))
            return false;
        for (let index = 0; index < plan.length; index++) {
            const deps = plan[index]?.depends_on || [];
            if (!Array.isArray(deps) || deps.some(value => !Number.isInteger(value)
                || value < 0 || value >= index)) return false;
        }
        state.goalPool ||= [];
        if (revising) {
            for (const entry of existing.filter(item => !retained.includes(item))) {
                const saved = state.goalStates?.[entry.id];
                if (saved) {
                    saved.goalStatus = 'abandoned';
                    saved.goalChangeReason = 'plan revised after blocked action';
                    saved.goalUpdatedTurn = session.turnCount || 0;
                }
            }
            state.goalPool = state.goalPool.filter(entry =>
                entry?.parentId !== parentId || retained.includes(entry));
            if (revisingParent && existing.some(entry => entry.id === state.goalId)) {
                state.goalStatus = 'abandoned';
                state.goalChangeReason = 'plan revised after blocked action';
                state.goalUpdatedTurn = session.turnCount || 0;
            }
        }
        for (let index = 0; index < plan.length; index++) {
            const entry = plan[index];
            state.goalPool.push({ id: ids[index], goal: goals[index], parentId,
                dependsOn: (entry.depends_on || []).map(position => ids[position]),
                priority: clamp(entry.priority ?? 60),
                type: parent.goalType || parent.type || 'personal',
                horizon: ['short', 'long', 'situational'].includes(entry.horizon)
                    ? entry.horizon : 'short', origin: 'npc_plan',
                createdTurn: session.turnCount || 0,
                goalPlanDepth: Number(parent.goalPlanDepth || 0) + 1,
                reason: String(entry.reason || '').slice(0, 200) });
        }
        parent.goalPlanDepth = Number(parent.goalPlanDepth || 0);
        parent.goalPlanRevision = revision;
        parent.goalChangeReason = `${revising ? 'plan revised' : 'plan created'}: ${goals.length} subgoals`;
        parent.goalUpdatedTurn = session.turnCount || 0;
        if (!revisingParent) {
            state.goalPlanRevision = revision;
            state.goalChangeReason = parent.goalChangeReason;
            state.goalUpdatedTurn = parent.goalUpdatedTurn;
        }
        return true;
    }
    let selected = npcGoalOptions(npc, world, session, context).find(option =>
        option.effect.type === proposal.effect?.type
        && JSON.stringify(option.effect.payload) === JSON.stringify(proposal.effect?.payload));
    const locationId = state.location;
    if (!selected && proposal.object_assessment
        && context.allowObjectEvidence !== false
        && ['item_transfer', 'interactable_transition'].includes(proposal.effect?.type)) {
        const assessment = proposal.object_assessment;
        const allowedEvidence = npcObjectEvidence(npc, world, session);
        const decision = contextual.resolve(assessment, { input: state.goal,
            target: assessment.name, world, session, locationId,
            allowedEvidence });
        if (decision.status === 'existing') {
            selected = npcGoalOptions(npc, world, session, context).find(option =>
                option.effect.type === proposal.effect.type
                && (proposal.effect.type === 'item_transfer'
                    ? option.effect.payload.item_id === decision.objectId
                        && option.effect.payload.to_id === npc.id
                    : option.effect.payload.target_id === decision.objectId
                        && option.effect.payload.to_state === assessment.desired_state));
        } else if (decision.kind === 'item' && decision.status === 'established'
            && proposal.effect.type === 'item_transfer'
            && assessment.operation === 'take' && !assessment.desired_state) {
            selected = { label: String(proposal.label || state.goal).slice(0, 160),
                effect: { type: 'item_transfer', payload: { actor_id: npc.id,
                    item_id: decision.objectId, from_id: locationId, to_id: npc.id } },
                targetId: decision.objectId,
                contextualAuthorization: { proposal: assessment, input: state.goal,
                    target: assessment.name, locationId } };
        } else if (decision.kind === 'interactable' && decision.status === 'established'
            && proposal.effect.type === 'interactable_transition'
            && assessment.operation === 'manipulate' && decision.desiredState) {
            selected = { label: String(proposal.label || state.goal).slice(0, 160),
                effect: { type: 'interactable_transition', payload: {
                    actor_id: npc.id, target_id: decision.objectId,
                    to_state: decision.desiredState } },
                targetId: decision.objectId,
                contextualAuthorization: { proposal: assessment, input: state.goal,
                    target: assessment.name, locationId } };
        }
    }
    if (!selected && proposal.discovery_request && proposal.effect?.type === 'item_introduce') {
        const request = proposal.discovery_request;
        const name = String(request.name || '').trim().slice(0, 160);
        const containerId = String(request.container_id || '');
        const container = containerId && world.entities?.find(item => item.id === containerId);
        const local = container && (session.entityStates?.[containerId]?.location
            ?? container.locationId ?? container.startLocation) === locationId;
        if (name && name.length >= 2
            && objectKey(state.goal).includes(objectKey(name))
            && (!containerId || local)) {
            const slug = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '').slice(0, 40) || 'object';
            const id = `discovery_${stableHash(`${world.id}|${session.id}|${locationId}|${objectKey(name)}|${containerId}`)}_${slug}`
                .slice(0, 119);
            selected = { label: String(proposal.label || state.goal).slice(0, 160),
                effect: { type: 'item_introduce', payload: { id, name,
                    actor_id: npc.id, location_id: locationId, cause: 'discovery',
                    ...(containerId ? { container_id: containerId } : {}) } },
                targetId: id, discoveryRequest: { name, containerId } };
        }
    }
    if (!selected) return false;
    const old = state.goalActionProgress;
    if (old?.status === 'blocked'
        && old.key === goalStepKey(npc, selected, world, session)
        && JSON.stringify(old.effect) === JSON.stringify(selected.effect)) return false;
    state.goalActionProposal = { goal: state.goal, goalId: state.goalId,
        effect: selected.effect,
        label: selected.label,
        source: 'world_agent', reason: String(proposal.reason || '').slice(0, 200),
        ...(selected.contextualAuthorization
            ? { contextualAuthorization: selected.contextualAuthorization } : {}),
        ...(selected.discoveryRequest ? { discoveryRequest: selected.discoveryRequest } : {}) };
    state.goalActionProgress = { npcId: npc.id, goal: state.goal,
        goalId: state.goalId,
        effect: selected.effect, actorId: npc.id, targetId: selected.targetId,
        status: 'proposed', key: goalStepKey(npc, selected, world, session) };
    state.goalBlockedReason = '';
    delete state.goalWaitStatus;
    state.goalStatus = 'active';
    return true;
}

// Only facts that can invalidate this actor's next step belong in the retry
// key. It is saved with the goal, so a blocked action stays quiet across reloads
// and becomes eligible again when the local world actually changes.
function goalStepKey(npc, step, world, session) {
    const actor = npc?.id, state = session.entityStates?.[actor] || {};
    const effect = step?.effect || {}, payload = effect.payload || {};
    const place = world.locations?.find(item => item.id === state.location);
    const target = session.entityStates?.[payload.item_id || payload.target_id
        || payload.container_id] || {};
    const exit = (place?.exits || []).find(item => typeof item === 'object'
        && (item.doorId === payload.target_id || item.targetLocationId === payload.to_location_id));
    return JSON.stringify({ goalId: state.goalId, goal: state.goal,
        effect, location: state.location,
        inventory: state.inventory, target, exit,
        unlocked: exit?.doorId ? session.unlockedExits?.[exit.doorId] === true : null });
}

function npcGoalStepSatisfied(npc, step, world, session) {
    const state = session.entityStates?.[npc?.id], effect = step?.effect;
    const payload = effect?.payload || {};
    if (!state || payload.actor_id !== npc.id) return false;
    if (effect.type === 'actor_move')
        return state.location === payload.to_location_id;
    if (effect.type === 'interactable_transition')
        return session.entityStates?.[payload.target_id]?.interactableState
            === payload.to_state || payload.to_state === 'open'
            && session.unlockedExits?.[payload.target_id] === true;
    if (effect.type === 'item_transfer' && payload.to_id === npc.id) {
        const item = world.entities?.find(entry => entry.id === payload.item_id);
        return (state.inventory || []).some(entry => [
            typeof entry === 'string' ? entry : entry.id,
            typeof entry === 'string' ? entry : entry.name
        ].includes(payload.item_id) || !!item && [
            typeof entry === 'string' ? entry : entry.name
        ].includes(item.name));
    }
    if (effect.type === 'item_transfer') {
        const itemState = session.entityStates?.[payload.item_id];
        if (world.locations?.some(place => place.id === payload.to_id))
            return itemState?.location === payload.to_id
                && Number(itemState.quantity ?? 1) > 0
                && (!payload.anchor_id || itemState.anchorId === payload.anchor_id);
        const destination = payload.to_id === 'player'
            ? session.inventory : session.entityStates?.[payload.to_id]?.inventory;
        return Array.isArray(destination) && destination.some(entry =>
            (typeof entry === 'string' ? entry : entry.id) === payload.item_id);
    }
    const satisfied = registry.technicalEffects.get(effect.type)?.npcAction?.satisfied;
    if (typeof satisfied === 'function') return !!satisfied({ npc, step, world, session });
    return false;
}

function inspectNpcGoalStep(npc, step, world, session, turn, context = {}) {
    const state = session.entityStates?.[npc?.id];
    if (!state?.goal || !step) return { ok: false, reason: 'missing_goal_step' };
    const missingSkills = missingGoalSkills(npc, state,
        goalDefinition(npc, state.goal, state));
    if (missingSkills.length) return { ok: false, reason: 'missing_skills', missingSkills };
    const previous = state.goalActionProgress;
    if (previous?.goal === state.goal && previous.goalId === state.goalId
        && previous.lastCheckedTurn === turn)
        return { ok: false, reason: 'already_checked_this_turn' };
    const key = goalStepKey(npc, step, world, session);
    if (previous?.goal === state.goal && previous.goalId === state.goalId
        && previous.status === 'blocked'
        && previous.key === key && JSON.stringify(previous.effect) === JSON.stringify(step.effect))
        return { ok: false, reason: 'unchanged_blockage', key };
    if (step.source && !step.contextualAuthorization && !step.discoveryRequest
        && !npcGoalOptions(npc, world, session, context).some(option =>
        option.effect.type === step.effect?.type
        && JSON.stringify(option.effect.payload) === JSON.stringify(step.effect?.payload)))
        return { ok: false, reason: 'stale_goal_proposal', key };
    return { ok: true, key };
}

function recordNpcGoalStep(npc, step, session, turn, inspection, result) {
    const state = session.entityStates?.[npc.id];
    if (!state) return;
    state.goalActionProgress = { npcId: npc.id, goal: state.goal,
        goalId: state.goalId,
        index: state.goalActionIndex || 0, effect: step.effect,
        actorId: npc.id, targetId: step.targetId || step.effect?.payload?.target_id
            || step.effect?.payload?.item_id || step.effect?.payload?.to_location_id || '',
        status: result.ok ? 'executed' : 'blocked',
        lastResult: result.ok ? 'confirmed' : result.reason,
        blockedReason: result.ok ? '' : result.reason,
        blockedDetail: result.ok ? '' : result.detail || '',
        lastCheckedTurn: turn, key: inspection.key,
        eventId: result.ok ? result.event?.id || '' : '' };
}

function relevantNpcMemories(state, news, npcId, options = [], limit = 3) {
    const common = new Set(['the', 'and', 'for', 'with', 'from', 'this',
        'that', 'was', 'are', 'ist', 'und', 'der', 'die', 'das', 'ein', 'eine',
        'den', 'dem', 'des', 'von', 'mit', 'auf']);
    const words = value => new Set(String(value || '').normalize('NFKC')
        .toLocaleLowerCase().match(/[\p{L}\p{N}_]{3,}/gu)?.filter(word =>
            !common.has(word)) || []);
    const topic = words([state.goal, state.goalMotivation,
        ...options.map(option => `${option.label} ${option.targetId || ''}`)].join(' '));
    const observations = (state.observations || []).slice(-80).map((item, index) => ({
        item, source: 'observation', order: index + 80,
        text: typeof item === 'string' ? item : item.text || '' }));
    const knownNews = (news || []).filter(item => Array.isArray(item.knownBy)
        && item.knownBy.includes(npcId)).slice(-80).map((item, index) => ({
        item, source: 'report', order: index + 80, text: item.text || '' }));
    const rank = entries => entries.map(entry => {
        const overlap = [...words(entry.text)].filter(word => topic.has(word)).length;
        const confidence = Number(entry.item?.confidence);
        return { ...entry, score: overlap * 10 + entry.order / 1000
            + (Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0) };
    }).sort((a, b) => b.score - a.score || b.order - a.order)
        .slice(0, limit).map(({ item, source, text }) => ({
            ...(item && typeof item === 'object' ? item : {}), text,
            source: source === 'report' ? 'reported_news'
                : item?.source || 'observation' }));
    return { observations: rank(observations), knownNews: rank(knownNews) };
}

function goalCompletionProof(npc, step, world, session, event) {
    const state = session.entityStates?.[npc.id];
    const rule = state?.goalCompletion || (state?.goal === String(npc.goal || npc.agenda || '').trim()
        ? npc.goalCompletion : null);
    if (!state?.goal || !event?.id || event.actor_id !== npc.id) return null;
    const children = (state.goalPool || []).filter(entry => entry?.parentId === state.goalId);
    if (children.length && !children.every(entry =>
        state.goalStates?.[entry.id]?.goalStatus === 'completed'
        && state.goalStates[entry.id].goalCompletionProof?.eventId)) return null;
    // Rules describe verified state or a witnessed event. They cannot apply an
    // effect; callers evaluate them only after the linked executor commits.
    const matches = condition => {
        if (!condition || typeof condition !== 'object') return false;
        if (Array.isArray(condition.all)) return condition.all.length > 0
            && condition.all.every(matches);
        if (Array.isArray(condition.any)) return condition.any.length > 0
            && condition.any.some(matches);
        if (condition.type === 'actor_location')
            return state.location === condition.locationId;
        if (condition.type === 'inventory_contains')
            return (state.inventory || []).some(item => {
                const wanted = world.entities?.find(entity => entity.id === condition.itemId);
                return [typeof item === 'string' ? item : item.id,
                    typeof item === 'string' ? item : item.name]
                    .includes(condition.itemId)
                    || !!wanted && [typeof item === 'string' ? item : item.name]
                        .includes(wanted.name);
            });
        if (condition.type === 'exit_open')
            return session.unlockedExits?.[condition.doorId] === true;
        if (condition.type === 'need_at_most')
            return Number.isFinite(Number(condition.cause
                ? state.needState?.causes?.[condition.need]?.[condition.cause]
                : state.needs?.[condition.need]))
                && Number(condition.cause
                    ? state.needState.causes[condition.need][condition.cause]
                    : state.needs[condition.need]) <= Number(condition.value);
        if (condition.type === 'confirmed_event')
            return (event.type === condition.eventType
                || step.effect?.type === condition.eventType)
                && (!condition.targetId || event.target_id === condition.targetId
                    || event.item === condition.targetId
                    || step.effect?.payload?.target_id === condition.targetId
                    || step.effect?.payload?.item_id === condition.targetId);
        return false;
    };
    if (rule && matches(rule)) return { eventId: event.id, condition: rule };
    if (rule) return null;
    if (Array.isArray(state.goalSteps) && state.goalSteps.length > 1
        && state.goalSteps.every((_, index) => state.goalBeatProofs?.[index]?.eventId)) {
        const namedTargets = [...(world.entities || []), ...(world.locations || [])]
            .filter(record => String(record?.name || '').length >= 3
                && state.goal.toLocaleLowerCase().includes(record.name.toLocaleLowerCase()));
        if (namedTargets.every(record => state.goalSteps.some(beat =>
            String(beat).toLocaleLowerCase().includes(record.name.toLocaleLowerCase()))))
            return { eventId: event.id,
                childEventIds: state.goalSteps.map((_, index) =>
                    state.goalBeatProofs[index].eventId),
                condition: { type: 'all_confirmed_beats' } };
    }
    // Legacy authored sequences retain their final confirmed action as proof.
    const authoredSteps = goalDefinition(npc, state.goal, state)?.actionSteps;
    if (authoredSteps?.length
        && state.goalActionIndex === authoredSteps.length)
        return { eventId: event.id, condition: { type: 'authored_final_step' } };
    const item = world.entities?.find(entry => entry.id === step.effect?.payload?.item_id);
    const simpleItemGoal = item?.name && new RegExp(
        `^(?:take|pick up|collect|gather|obtain|acquire|holen|nehmen|sammeln|besorgen)\\s+(?:the |a |den |die |das )?${item.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'iu');
    if (simpleItemGoal?.test(state.goal.trim())
        && step.effect?.type === 'item_transfer'
        && step.effect.payload.to_id === npc.id
        && npcGoalStepSatisfied(npc, step, world, session))
        return { eventId: event.id, condition: { type: 'inventory_contains', itemId: item.id } };
    const target = world.locations?.find(place => place.id === state.location);
    if (step.effect?.type === 'actor_move' && target?.name?.length >= 3
        && new RegExp(`^(?:go to|move to|travel to|visit|reach|gehe zu|besuche)\\s+${target.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'iu')
            .test(state.goal.trim()))
        return { eventId: event.id, condition:
            { type: 'actor_location', locationId: state.location } };
    return null;
}

// Certify an authored beat only when its named target and action agree with a
// committed registry effect and the resulting state. Ambiguous prose stays open.
function confirmNpcGoalBeat(npc, step, world, session, event, targetGoal = null) {
    const state = session.entityStates?.[npc?.id];
    if (!state || !event?.id || event.actor_id !== npc.id
        || !npcGoalStepSatisfied(npc, step, world, session)) return null;
    const goalState = targetGoal || state;
    const effect = step.effect || {}, payload = effect.payload || {};
    const target = effect.type === 'actor_move'
        ? world.locations?.find(item => item.id === payload.to_location_id)
        : world.entities?.find(item => item.id === (payload.item_id || payload.target_id));
    const name = String(target?.name || '').normalize('NFKC').toLocaleLowerCase();
    if (name.length < 3) return null;
    const verbs = effect.type === 'actor_move' ? /\b(go|went|move|moved|travel|traveled|arrive|arrived|ging|gehen|reiste|erreichte)\b/iu
        : effect.type === 'item_transfer' && payload.to_id === npc.id
            ? /\b(take|took|pick|picked|collect|collected|obtain|obtained|bought|buy|nahm|nehmen|kaufte)\b/iu
            : effect.type === 'interactable_transition'
                ? /\b(open|opened|close|closed|unlock|unlocked|öffnete|schloss)\b/iu : null;
    if (!verbs) return null;
    const proofs = goalState.goalBeatProofs || {};
    const matches = (goalState.goalSteps || []).map((beat, index) => ({ beat, index }))
        .filter(({ beat, index }) => !proofs[index]
            && typeof beat === 'string' && beat.normalize('NFKC').toLocaleLowerCase().includes(name)
            && verbs.test(beat));
    if (matches.length !== 1) return null;
    const { index } = matches[0];
    const proof = { eventId: event.id, effectType: effect.type,
        targetId: target.id, beat: matches[0].beat };
    goalState.goalBeatProofs = { ...proofs, [index]: proof };
    while (goalState.goalBeatProofs[goalState.goalStepIndex || 0])
        goalState.goalStepIndex = (goalState.goalStepIndex || 0) + 1;
    goalState.goalStepReported = index;
    return { index, ...proof };
}

function confirmNpcGoalBeats(npc, step, world, session, event) {
    const state = session.entityStates?.[npc?.id];
    if (!state) return [];
    const confirmed = [];
    const own = confirmNpcGoalBeat(npc, step, world, session, event);
    if (own) confirmed.push({ goalId: state.goalId, ...own });
    let parentId = state.goalParentId;
    const visited = new Set();
    while (parentId && !visited.has(parentId)) {
        visited.add(parentId);
        const parent = Object.values(state.goalStates || {}).find(item =>
            item?.goalId === parentId);
        if (!parent) break;
        const proof = confirmNpcGoalBeat(npc, step, world, session, event, parent);
        if (proof) {
            parent.goalConfirmedEvents = [...new Set([...(parent.goalConfirmedEvents || []),
                event.id])].slice(-30);
            confirmed.push({ goalId: parentId, ...proof });
        }
        parentId = parent.goalParentId;
    }
    return confirmed;
}

function completeParentFromConfirmedChildren(state, turn, eventId) {
    if (!state?.goalParentId || !eventId) return false;
    let parentId = state.goalParentId;
    const visited = new Set();
    let completed = false;
    while (parentId && !visited.has(parentId)) {
        visited.add(parentId);
        const parent = state.goalStates?.[parentId];
        const children = (state.goalPool || []).filter(entry => entry?.parentId === parentId);
        if (!parent || !children.length || !children.every(entry =>
            state.goalStates?.[entry.id]?.goalStatus === 'completed'
            && state.goalStates[entry.id].goalCompletionProof?.eventId)) break;
        parent.goalStatus = 'completed';
        parent.goalProgress = 100;
        parent.goalResolvedTurn = turn;
        parent.goalUpdatedTurn = turn;
        parent.goalChangeReason = 'all planned subgoals confirmed';
        parent.goalCompletionProof = { eventId,
            childEventIds: children.map(entry =>
                state.goalStates[entry.id].goalCompletionProof.eventId),
            condition: { type: 'confirmed_subgoals' } };
        completed = true;
        parentId = parent.goalParentId;
    }
    return completed;
}
function confirmConcurrentNpcGoals(npc, step, world, session, event, turn) {
    const state = session.entityStates?.[npc?.id];
    if (!state || !event?.id) return [];
    const confirmed = [];
    for (const saved of Object.values(state.goalStates || {})) {
        if (!saved?.goal || saved.goalId === state.goalId
            || ['completed', 'failed', 'abandoned'].includes(saved.goalStatus)) continue;
        const view = { ...state, ...saved,
            goalCompletion: saved.goalCompletion,
            goalSteps: saved.goalSteps,
            goalActionIndex: saved.goalActionIndex,
            goalBeatProofs: saved.goalBeatProofs,
            goalParentId: saved.goalParentId,
            goalPool: state.goalPool, goalStates: state.goalStates };
        const candidate = { ...session, entityStates: { ...session.entityStates,
            [npc.id]: view } };
        const proof = goalCompletionProof(npc, step, world, candidate, event);
        if (!proof) continue;
        saved.goalStatus = 'completed';
        saved.goalProgress = 100;
        saved.goalResolvedTurn = turn;
        saved.goalUpdatedTurn = turn;
        saved.goalCompletionProof = proof;
        saved.goalConfirmedEvents = [...new Set([...(saved.goalConfirmedEvents || []),
            event.id])].slice(-30);
        saved.goalChangeReason = `completed by concurrent confirmed action ${event.id}`;
        confirmed.push(saved.goalId);
        if (saved.goalParentId) completeParentFromConfirmedChildren({ ...state,
            goalParentId: saved.goalParentId }, turn, event.id);
    }
    return confirmed;
}

// Authored NPC plans contain only ordinary, state-changing linked operations.
// Each tick attempts one step against the current world; a blocked step stays pending.
function executeNpcGoalStep(npc, step, world, session, context = {}) {
    const actor = npc?.id;
    const effect = step?.effect;
    const payload = effect?.payload;
    const location = session.entityStates?.[actor]?.location;
    if (!actor || !location || !payload || typeof payload !== 'object'
        || Array.isArray(payload) || payload.actor_id !== actor
        || !(['item_transfer', 'item_introduce', 'interactable_transition', 'actor_move'].includes(effect.type)
            || !!registry.technicalEffects.get(effect.type)?.npcAction?.event))
        return { ok: false, reason: 'invalid_goal_action' };
    if (effect.type === 'item_introduce' && (!step.discoveryRequest
        || payload.cause !== 'discovery' || payload.location_id !== location
        || payload.id !== step.targetId))
        return { ok: false, reason: 'invalid_goal_discovery' };
    if (effect.type === 'item_transfer'
        && payload.from_id !== location && payload.from_id !== actor)
        return { ok: false, reason: 'invalid_goal_transfer' };
    if (effect.type === 'actor_move'
        && (payload.mode || payload.companion_ids?.length || !payload.to_location_id))
        return { ok: false, reason: 'invalid_goal_move' };
    if (effect.type === 'interactable_transition'
        && (!payload.target_id || !payload.to_state))
        return { ok: false, reason: 'invalid_goal_transition' };
    const actionBase = `npc_goal_${actor}_${context.simulationMinute ?? session.turnCount ?? 1}_${
        session.entityStates?.[actor]?.goalActionIndex || 0}_${stableHash(JSON.stringify(effect))}`;
    let actionId = actionBase;
    for (let suffix = 1; (session.turnEvents || []).some(event =>
        event.action_id === actionId); suffix++) actionId = `${actionBase}_${suffix}`;
    const passageId = `${actionId}_passage`;
    const event = { id: `${actionId}_event`, action_id: actionId,
        passage_id: passageId, actor_id: actor, status: 'completed' };
    if (effect.type === 'item_transfer') Object.assign(event,
        { type: 'inventory', action: payload.to_id === actor ? 'pickup'
            : payload.to_id === location ? 'place' : 'give', item: payload.item_id });
    if (effect.type === 'item_introduce') Object.assign(event,
        { type: 'discovery', target_id: payload.id, item: payload.name });
    if (effect.type === 'interactable_transition') Object.assign(event,
        { type: 'environment', target_id: payload.target_id, action: payload.to_state });
    if (effect.type === 'actor_move') Object.assign(event,
        { type: 'movement', from_location_id: location,
            to_location_id: payload.to_location_id });
    const extension = registry.technicalEffects.get(effect.type)?.npcAction;
    if (extension) Object.assign(event, extension.event({ npc, step, world,
        session, locationId: location }) || {});
    // Extension metadata may add witness fields, but cannot change provenance.
    Object.assign(event, { id: `${actionId}_event`, action_id: actionId,
        passage_id: passageId, actor_id: actor, status: 'completed' });
    const authorization = step.contextualAuthorization;
    const evidence = authorization ? npcObjectEvidence(npc, world, session) : null;
    if (authorization && (authorization.locationId !== location
        || !evidence.some(source => source.id === authorization.proposal.evidence_id
            && source.text.includes(authorization.proposal.evidence_quote))))
        return { ok: false, reason: 'npc_object_evidence_changed' };
    const introduction = authorization && ['item_transfer', 'interactable_transition']
        .includes(effect.type)
        ? { id: payload.item_id || payload.target_id, name: authorization.proposal.name,
            location_id: location, actor_id: actor,
            kind: effect.type === 'item_transfer' ? 'item' : 'interactable',
            state_family: effect.type === 'item_transfer' ? 'none'
                : ['open', 'closed'].includes(payload.to_state) ? 'closure'
                    : ['on', 'off'].includes(payload.to_state) ? 'power' : 'custom' }
        : null;
    const introductionEvent = introduction ? { id: `${actionId}_discovery`,
        action_id: actionId, passage_id: passageId, actor_id: actor,
        status: 'completed', type: 'discovery', target_id: introduction.id,
        item: introduction.name } : null;
    const plan = { actions: [{ action_id: actionId, kind: 'physical',
        status: 'resolved', request: String(step.label || effect.type),
        response_id: passageId, action_effects: { [effect.type]: [payload],
            ...(introduction ? { contextual_object_introduce: [introduction] } : {}) } }],
    events: [...(introductionEvent ? [introductionEvent] : []), event],
    narrative: [{ id: passageId, action_id: actionId,
        text: String(step.label || effect.type) }] };
    const result = linked.executeLinkedActions(plan, world, session,
        { ...context, requireEffectWitnesses: true,
            ...(introduction ? { contextualObjectAuthorizations: new Map([
                [introduction.id, { ...authorization, allowedEvidence: evidence }]]) } : {}) });
    if (effect.type === 'item_introduce' && result.ok
        && result.outcomes.get(actionId) === 'failed')
        return { ok: false, reason: 'discovery_not_found',
            candidate: result.working.prepare() };
    if (!result.ok || result.outcomes.get(actionId) !== 'succeeded'
        || result.verifiedEffects.length !== 1
        || result.verifiedEffects[0].effects?.length !== (introduction ? 2 : 1)
        || !result.verifiedEvents.some(proof => proof.id === event.id))
        return { ok: false, reason: result.outcomes?.get(actionId) === 'blocked'
            ? 'goal_action_blocked' : result.errors?.[0]?.reason || 'goal_action_blocked',
            detail: result.blockedReasons?.get(actionId)
                || result.actionFailures?.find(item => item.action_id === actionId)?.reason
                || result.errors?.[0]?.reason || '' };
    return { ok: true, candidate: result.working.prepare(), event,
        events: result.verifiedEvents };
}
const api = { executeNpcGoalStep, npcGoalOptions, decideNpcGoalStep,
    selectNpcGoal, rememberNpcGoal, syncNpcActivities, goalDefinition, evaluateObservationReactions,
    runtimeGoalId: goalSlotId,
    acceptNpcGoalProposal, goalStepKey, inspectNpcGoalStep, recordNpcGoalStep,
    relevantNpcMemories, npcObjectEvidence, goalCompletionProof,
    completeParentFromConfirmedChildren,
    confirmConcurrentNpcGoals,
    npcGoalStepSatisfied, confirmNpcGoalBeat, confirmNpcGoalBeats };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.HordeNpcGoalActions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
