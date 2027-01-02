'use strict';
const fs = require('node:fs');
/*
 * Reusable activity-state assertions for Phase-3 simulation reports.
 *
 * Every assertion inspects only state that the production engine actually
 * recorded in a simulation report (finalState / metrics snapshots taken
 * after production ticks). No lifecycle state is invented here: an
 * assertion either observes a recorded fact (PASS/FAIL) or reports that
 * the recorded data cannot decide the question (UNVERIFIED).
 *
 * Used by worlds/tests/phase3-simulation-adapter.js for the world-specific
 * assertions, and by its CLI to independently re-evaluate a stored report:
 *
 *   node worlds/tests/verifyActivityState.js <report.json>
 *
 * The CLI re-runs the assertions against the report's recorded state and
 * exits non-zero if any re-evaluated assertion differs from the stored
 * result (i.e. the report does not verify).
 */

function result(id, description, ok, evidence) {
    return { id, description, status: ok ? 'PASS' : 'FAIL', evidence };
}
function unverified(id, description, evidence) {
    return { id, description, status: 'UNVERIFIED', evidence };
}
const evidence = value => String(value).slice(0, 600);

const inventoryHas = (inventory, itemId) => (inventory || []).some(item =>
    typeof item === 'string' ? item === itemId : item?.id === itemId || item?.name === itemId);
const locationHistoryOf = npc => (npc.locationHistory || []).map(entry => entry.location);
const hungerCauseValues = npc => (npc.needHistory || [])
    .map(entry => entry.causes?.sustenance?.hunger)
    .filter(value => Number.isFinite(value));

function countThresholdRises(values, threshold) {
    let rises = 0, below = true;
    for (const value of values) {
        if (value >= threshold && below) rises++;
        below = value < threshold;
    }
    return rises;
}

function goalCompletedById(npc, goalId) {
    const goal = npc.goalStates?.[goalId];
    return goal && goal.goalStatus === 'completed' && !!goal.goalCompletionProof?.eventId;
}
function goalCompletedByText(npc, text) {
    return Object.values(npc.goalStates || {}).some(goal =>
        goal.goal === text && goal.goalStatus === 'completed' && !!goal.goalCompletionProof?.eventId);
}

function assertNpcLocation(metrics, npcId, expected) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.location`, `NPC ${npcId} ends in ${expected}`,
        npc.location === expected, `final=${npc.location}`);
}
function assertNpcVisited(metrics, npcId, locationId) {
    const npc = metrics.npcs[npcId];
    const history = locationHistoryOf(npc);
    return result(`state.${npcId}.visited.${locationId}`, `NPC ${npcId} visits ${locationId}`,
        history.includes(locationId), `locations=${JSON.stringify([...new Set(history)])}`);
}
function assertNpcVisitedInOrder(metrics, npcId, [first, second]) {
    const npc = metrics.npcs[npcId];
    const history = locationHistoryOf(npc);
    const firstIndex = history.indexOf(first), secondIndex = history.indexOf(second);
    return result(`state.${npcId}.route.${first}-before-${second}`,
        `NPC ${npcId} reaches ${second} via ${first}`,
        firstIndex >= 0 && secondIndex >= 0 && firstIndex < secondIndex,
        `first${first}Index=${firstIndex}, first${second}Index=${secondIndex}`);
}
function assertNpcNeverVisited(metrics, npcId, locationId) {
    const npc = metrics.npcs[npcId];
    const history = locationHistoryOf(npc);
    return result(`state.${npcId}.never.${locationId}`, `NPC ${npcId} never enters ${locationId}`,
        !history.includes(locationId), `locations=${JSON.stringify([...new Set(history)])}`);
}
function assertNeedCauseAtMost(metrics, npcId, need, cause, max) {
    const npc = metrics.npcs[npcId];
    const value = npc.needState?.causes?.[need]?.[cause];
    return result(`state.${npcId}.need.${cause}`,
        `NPC ${npcId} ${cause} is below ${max} at the end`,
        Number.isFinite(value) && value < max, `final${cause}=${value}`);
}
function assertNeedThresholdRises(metrics, npcId, need, cause, threshold, minRises) {
    const npc = metrics.npcs[npcId];
    const values = hungerCauseValues(npc);
    const rises = countThresholdRises(values, threshold);
    const triggeredCycles = Object.values(npc.activityRegister || {}).filter(entry =>
        entry.goalType === 'situational' && entry.trigger?.need === need
        && entry.trigger?.cause === cause && entry.trigger?.atLeast === threshold
        && entry.startedAt != null).length;
    return result(`state.${npcId}.need.${cause}.recurrence`,
        `NPC ${npcId} ${cause} crosses ${threshold} at least ${minRises} times`,
        Math.max(rises, triggeredCycles) >= minRises,
        `thresholdRises=${rises} from ${values.length} post-tick samples, `
        + `triggeredCycles=${triggeredCycles}`);
}
function assertInventoryContains(metrics, npcId, itemId) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.inventory.${itemId}`, `NPC ${npcId} ends with ${itemId} in inventory`,
        inventoryHas(npc.inventory, itemId), `finalInventory=${JSON.stringify(npc.inventory)}`);
}
function assertInventoryEverContains(metrics, npcId, itemId) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.inventory.ever.${itemId}`, `NPC ${npcId} carried ${itemId} at some point`,
        (npc.inventoryHistory || []).some(entry => inventoryHas(entry.inventory, itemId)),
        `finalInventory=${JSON.stringify(npc.inventory)}`);
}
function assertGoalCompleted(metrics, npcId, goalId) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.goal.${goalId}`, `Goal ${goalId} completes with a proof`,
        goalCompletedById(npc, goalId),
        `goalStates.${goalId}=${JSON.stringify(npc.goalStates?.[goalId] || null)}`);
}
function assertGoalCompletedByText(metrics, npcId, text) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.goal.text.${text}`, `Goal "${text}" completes with a proof`,
        goalCompletedByText(npc, text),
        `completed=${goalCompletedByText(npc, text)}`);
}
function assertGoalNotCompleted(metrics, npcId, text) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.goal.not-completed.${text}`, `Goal "${text}" does not complete`,
        !goalCompletedByText(npc, text), `completed=${goalCompletedByText(npc, text)}`);
}
function assertGoalDependencySatisfied(metrics, npcId, goalId) {
    const npc = metrics.npcs[npcId];
    const goal = npc.goalStates?.[goalId];
    const dependencies = goal?.goalDependencies || [];
    const satisfied = goal && dependencies.every(depId => goalCompletedById(npc, depId));
    return result(`state.${npcId}.goal.${goalId}.dependencies`,
        `Goal ${goalId} has all dependencies completed with proofs`,
        !!satisfied, `goalDependencies=${JSON.stringify(dependencies)}`);
}
function assertConfirmedActions(metrics, npcId, minCount) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.actions`, `NPC ${npcId} produces at least ${minCount} confirmed action(s)`,
        npc.confirmedActions >= minCount, `confirmedActions=${npc.confirmedActions}`);
}
function assertSituationalCreated(metrics, npcId, minCount) {
    const npc = metrics.npcs[npcId];
    const instances = Object.values(npc.activityRegister || {}).filter(entry =>
        entry.goalType === 'situational');
    return result(`state.${npcId}.situational.created`, `At least ${minCount} situational goal(s) created for ${npcId}`,
        instances.length >= minCount,
        `instances=${JSON.stringify(instances.map(entry => entry.id))}`);
}
function assertSituationalCompleted(metrics, npcId, minCount) {
    const npc = metrics.npcs[npcId];
    const completed = Object.values(npc.activityRegister || {}).filter(entry =>
        entry.goalType === 'situational' && entry.status === 'completed'
        && entry.completionProof?.eventId);
    return result(`state.${npcId}.situational.completed`, `At least ${minCount} situational goal(s) completed for ${npcId}`,
        completed.length >= minCount,
        `completed=${JSON.stringify(completed.map(entry => entry.id))}`);
}
function assertBlockedObserved(metrics, npcId, minSteps) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.blocked`, `Blockage observed for ${npcId} (${minSteps}+ blocked action step(s))`,
        npc.blockedActionSteps >= minSteps,
        `blockedActionSteps=${npc.blockedActionSteps}, reasons=${JSON.stringify(npc.blockedReasons)}`);
}
function assertResumed(metrics, npcId, minCount) {
    const npc = metrics.npcs[npcId];
    return result(`state.${npcId}.resumed`, `Goal resumed at least ${minCount} time(s) for ${npcId}`,
        npc.resumedGoals >= minCount, `suspended=${npc.suspendedGoals}, resumed=${npc.resumedGoals}`);
}
function assertParallelTicks(report) {
    const parallel = report.metrics?.parallelTicks || [];
    const ledger = report.metrics?.actionLedger || [];
    const distinct = new Set(ledger.map(entry => entry.actorId));
    return result('state.parallel.sameTick', 'At least two distinct NPCs act in the same tick',
        parallel.length > 0 && distinct.size >= 2,
        `parallelTicks=${parallel.length} (first=${JSON.stringify(parallel[0] || null)}), `
        + `distinctActors=${JSON.stringify([...distinct])}`);
}
function assertStateChanged(initialState, finalState, npcId) {
    const before = initialState?.npcs?.[npcId], after = finalState?.npcs?.[npcId];
    const changed = before && after && (before.location !== after.location
        || JSON.stringify(before.inventory) !== JSON.stringify(after.inventory)
        || JSON.stringify(before.needs) !== JSON.stringify(after.needs)
        || before.goalStatus !== after.goalStatus);
    return result(`state.${npcId}.changed`, `NPC ${npcId} state changed between initialization and end of run`,
        !!changed, `before=${JSON.stringify(before || null)}, after=${JSON.stringify(after || null)}`);
}

/*
 * World-specific assertions, re-evaluated from a finished report.
 * IDs here match the adapter's world-specific assertion IDs so stored and
 * re-evaluated results can be compared one-to-one.
 */
function evaluateWorldAssertions(report) {
    const metrics = report.metrics;
    const assertions = [];
    const add = fn => assertions.push(fn);
    switch (report.world) {
        case 'npc-activity-multistep.json':
            add(() => assertGoalCompleted(metrics, 'npc1', 'gather-wood'));
            add(() => assertGoalCompleted(metrics, 'npc1', 'build-table'));
            add(() => assertGoalCompleted(metrics, 'npc1', 'goal1'));
            add(() => assertInventoryEverContains(metrics, 'npc1', 'wood'));
            break;
        case 'npc-activity-time-dependent.json':
            add(() => assertSituationalCreated(metrics, 'npc2', 1));
            add(() => assertNpcVisited(metrics, 'npc2', 'kitchen'));
            add(() => assertNeedCauseAtMost(metrics, 'npc2', 'sustenance', 'hunger', 60));
            break;
        case 'npc-activity-interruption-world.json':
            add(() => assertSituationalCreated(metrics, 'npc3', 1));
            add(() => assertSituationalCompleted(metrics, 'npc3', 1));
            add(() => assertResumed(metrics, 'npc3', 1));
            break;
        case 'npc-activity-blocked-world.json':
            add(() => assertNpcNeverVisited(metrics, 'npc4', 'room'));
            add(() => assertNpcLocation(metrics, 'npc4', 'hall'));
            add(() => assertBlockedObserved(metrics, 'npc4', 1));
            add(() => assertGoalNotCompleted(metrics, 'npc4', 'Go to Room'));
            break;
        case 'npc-activity-alternative-world.json':
            add(() => assertNpcVisited(metrics, 'npc5', 'study'));
            add(() => assertNpcVisitedInOrder(metrics, 'npc5', ['yard', 'study']));
            add(() => assertGoalCompleted(metrics, 'npc5', 'goal5'));
            break;
        case 'npc-activity-multiple-npcs.json':
            add(() => assertConfirmedActions(metrics, 'npc6', 1));
            add(() => assertConfirmedActions(metrics, 'npc7', 1));
            add(() => assertSituationalCompleted(metrics, 'npc6', 1));
            add(() => assertInventoryContains(metrics, 'npc7', 'wood'));
            add(() => assertParallelTicks(report));
            break;
        case 'npc-activity-recurring-needs.json':
            add(() => assertSituationalCreated(metrics, 'npc8', 2));
            add(() => assertSituationalCompleted(metrics, 'npc8', 2));
            add(() => assertNeedThresholdRises(metrics, 'npc8', 'sustenance', 'hunger', 60, 2));
            break;
        default:
            break;
    }
    return assertions.map(fn => fn());
}

function main() {
    const reportPath = process.argv[2];
    if (!reportPath) {
        console.error('Usage: node verifyActivityState.js <simulation-report.json>');
        process.exitCode = 1;
        return;
    }
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    if (!report.metrics || !Array.isArray(report.assertions)) {
        console.error(`TEST ERROR: ${reportPath} is not a Phase-3 simulation report`);
        process.exitCode = 1;
        return;
    }
    const reevaluated = evaluateWorldAssertions(report);
    const stored = new Map(report.assertions.map(a => [a.id, a]));
    let mismatches = 0;
    for (const assertion of reevaluated) {
        const previous = stored.get(assertion.id);
        const match = previous && previous.status === assertion.status;
        if (!match) mismatches++;
        console.log(`${match ? 'OK  ' : 'BAD '} ${assertion.id}: stored=${previous?.status || 'missing'} `
            + `re-evaluated=${assertion.status} (${assertion.evidence})`);
    }
    console.log(`${reevaluated.length - mismatches}/${reevaluated.length} re-evaluated assertions match the stored report.`);
    if (mismatches) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = {
    result, unverified, inventoryHas, countThresholdRises, goalCompletedById,
    goalCompletedByText, assertNpcLocation, assertNpcVisited, assertNpcVisitedInOrder,
    assertNpcNeverVisited, assertNeedCauseAtMost, assertNeedThresholdRises, assertInventoryContains,
    assertInventoryEverContains, assertGoalCompleted, assertGoalCompletedByText,
    assertGoalNotCompleted, assertGoalDependencySatisfied, assertConfirmedActions,
    assertSituationalCreated, assertSituationalCompleted, assertBlockedObserved,
    assertResumed, assertParallelTicks, assertStateChanged, evaluateWorldAssertions
};
