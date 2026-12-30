'use strict';
/*
 * Phase 3.2 scenario benchmark.
 *
 * Runs the six Phase 3.2 worlds through the deterministic
 * phase32-simulation-adapter (production runLivingWorldTick only, no model
 * calls) at the prescribed durations and derives benchmark metrics ONLY
 * from recorded state: the activity register, committed action ledger,
 * needHistory samples, schedule evidence and runtime measurements.
 * Anything the engine does not record is reported as null with a reason
 * (skills progression, social agreement), never estimated.
 *
 * Output goes to scratch/phase32-benchmark/ (separate from every existing
 * baseline under worlds/tests/). Existing baselines are never written.
 *
 * CLI:
 *   node worlds/tests/phase32-benchmark.js [--out-dir <path>] [--only <world-file>] [--hours <n>]
 * Exit: 1 on TEST ERROR in any run; short-duration assertion FAILs are
 * reported because some acceptance conditions require more simulated time.
 */
const fs = require('node:fs');
const path = require('node:path');
const { WORLD_SPECS, runWorld, buildSimulationContext32 } = require('./phase32-simulation-adapter');

const BENCHMARK_SPECS = [
    { file: 'npc-activity-phase32-household.json', hours: [1, 6, 24] },
    { file: 'npc-activity-phase32-school.json', hours: [1, 6, 24] },
    { file: 'npc-activity-phase32-workshop.json', hours: [1, 6, 24] },
    { file: 'npc-activity-phase32-inn.json', hours: [1, 6, 24] },
    { file: 'npc-activity-phase32-village.json', hours: [1, 6, 24] },
    { file: 'npc-activity-phase32-longterm.json', hours: [1, 6, 24, 72, 168] }
];

const METRIC_DEFINITIONS = {
    activities: 'Register instances, started (startedAt set), completed (status completed + completionProof.eventId), blocked/failed/abandoned (final status), interrupted (transitions to suspended), resumed (suspended -> active), switches (entityStates.activitySwitches).',
    recurrence: 'Completed situational register entries grouped by goal text, with distinct recurrence values and whether distinct instance ids were used. Historical completed entries are counted as recorded at end of run.',
    schedule: 'scheduleObservations: distinct (npc, activity, location) first seen with currentActivitySource schedule. dueTicks: ticks where a due block (production day filter) was selected while the NPC was at the block location; followed/deviated/travelling split by currentActivitySource. Fallback to the previous day last block is counted as due (existing syncNPCSchedules behaviour).',
    autonomy: 'Schedule deviation ticks (due block, NPC at block location, source not schedule/journey) and activity switches. Deviation alone does not prove a deliberate choice; goalSelection candidates are not retained per tick by the adapter.',
    needs: 'Final needState.causes per NPC and threshold-rise counts from needHistory, which the adapter samples every 12 ticks (1 hour) plus turn 1. Rises between samples are not observable.',
    motivation: 'Register transition reasons (transitionReasons) only. Goal-selection factor scores are not retained per tick by the adapter, so motivation ranking is UNVERIFIED from reports.',
    leisure: 'Completed personal (non situational) register entries per NPC. Whether a choice was free versus schedule-driven is not distinguished by the register.',
    interruption: 'Transitions to suspended (interrupted) and suspended -> active (resumed); blocked action steps per NPC from goalActionProgress changes.',
    skills: null,
    skillsReason: 'The engine stores requiredSkills as a gate only; no skill level or progression state exists in entity state. Skill change is therefore UNVERIFIED by design.',
    resources: 'Authored item stock from final entity state, confirmed consume events and final NPC inventory. Split item instances keep finite source stock.',
    social: 'Committed action-ledger events of type dialogue/interaction/relationship or with >= 2 participants. Participants are recorded from committed events; absence proves no such committed event, not absence of contact.',
    inactivity: 'Idle ticks (no committed own event) per NPC and end-of-tick active/blocked snapshots. Justified waiting is not distinguished from stall: there is no waiting state in the register (goalStatus waiting is transiently converted to active in npc-simulation).',
    performance: 'Wall-clock runtimeMs and averageTickMs of the simulation loop (Node, this machine). Not deterministic across machines.'
};

function thresholdRises(values, threshold) {
    let rises = 0, below = true;
    for (const value of values) {
        if (Number.isFinite(value) && value >= threshold && below) rises++;
        below = !(Number.isFinite(value) && value >= threshold);
    }
    return rises;
}

function deriveMetrics(report) {
    const metrics = report.metrics;
    const perNpc = {};
    for (const [npcId, npc] of Object.entries(metrics.npcs || {})) {
        const hunger = (npc.needHistory || []).map(e => e.causes?.sustenance?.hunger);
        const fatigue = (npc.needHistory || []).map(e => e.causes?.rest?.fatigue);
        const situationalCompleted = Object.values(npc.activityRegister || {})
            .filter(entry => entry.goalType === 'situational' && entry.status === 'completed'
                && entry.completionProof?.eventId);
        perNpc[npcId] = {
            confirmedActions: npc.confirmedActions,
            idleTicks: npc.idleTicks,
            blockedActionSteps: npc.blockedActionSteps,
            suspendedGoals: npc.suspendedGoals,
            resumedGoals: npc.resumedGoals,
            location: npc.location,
            finalNeeds: npc.needs,
            finalCauses: npc.needState?.causes || {},
            hungerThresholdRises60: thresholdRises(hunger, 60),
            fatigueThresholdRises60: thresholdRises(fatigue, 60),
            finalInventory: npc.inventory,
            recurrence: Object.entries(situationalCompleted.reduce((all, entry) => {
                all[entry.goal] = all[entry.goal] || { completed: 0, recurrences: new Set(), instanceIds: new Set() };
                all[entry.goal].completed++;
                all[entry.goal].recurrences.add(entry.recurrence);
                all[entry.goal].instanceIds.add(entry.id);
                return all;
            }, {})).map(([goal, data]) => ({ goal, completed: data.completed,
                recurrences: [...data.recurrences].sort((a, b) => a - b),
                distinctInstances: data.instanceIds.size })),
            personalCompleted: Object.values(npc.activityRegister || {}).filter(entry =>
                entry.goalType !== 'situational' && entry.status === 'completed'
                && entry.completionProof?.eventId).length
        };
    }
    const socialEvents = (metrics.actionLedger || []).filter(entry =>
        ['dialogue', 'interaction', 'relationship'].includes(entry.type)
        || (entry.participants || []).length >= 2);
    return {
        world: report.world, hours: report.hours, ticks: report.ticks,
        status: report.status, assertionCounts: report.assertions.reduce((acc, a) => {
            acc[a.status] = (acc[a.status] || 0) + 1; return acc;
        }, {}),
        performance: { runtimeMs: Math.round(metrics.runtimeMs),
            averageTickMs: Number(metrics.averageTickMs.toFixed(4)) },
        activities: metrics.activities,
        schedule: { observations: metrics.scheduleObservations,
            evidence: metrics.scheduleEvidence, parallelTicks: metrics.parallelTicks.length,
            maxDistinctActorsPerTick: metrics.maxDistinctActorsPerTick },
        social: { confirmedSocialEvents: socialEvents.length, events: socialEvents.slice(0, 10) },
        resources: metrics.resourceStocks || [],
        skills: null,
        npcs: perNpc
    };
}

function main() {
    const args = process.argv.slice(2);
    const outDirIndex = args.indexOf('--out-dir');
    const outDir = outDirIndex >= 0 && args[outDirIndex + 1] ? args[outDirIndex + 1]
        : path.join(path.resolve(__dirname, '../..'), 'scratch', 'phase32-benchmark');
    const onlyIndex = args.indexOf('--only');
    const hoursIndex = args.indexOf('--hours');
    const specs = BENCHMARK_SPECS
        .filter(spec => onlyIndex < 0 || !args[onlyIndex + 1] || spec.file === args[onlyIndex + 1])
        .flatMap(spec => spec.hours
            .filter(hours => hoursIndex < 0 || !args[hoursIndex + 1] || Number(args[hoursIndex + 1]) === hours)
            .map(hours => ({ file: spec.file, hours })));
    if (!specs.length) {
        console.error('No benchmark specs match the given filters.');
        process.exitCode = 1;
        return;
    }
    const context = buildSimulationContext32();
    const runs = [];
    let testErrors = 0;
    for (const spec of specs) {
        const report = runWorld(spec, context);
        if (report.status === 'TEST ERROR') testErrors++;
        const derived = deriveMetrics(report);
        runs.push(derived);
        fs.mkdirSync(outDir, { recursive: true });
        const reportPath = path.join(outDir, `phase32-benchmark-${report.world.replace(/\.json$/, '')}-${report.hours}h.json`);
        fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
        console.log(`${spec.file} (${spec.hours}h): ${report.status} `
            + `acts=${derived.activities.instances} completed=${derived.activities.completed} `
            + `runtimeMs=${derived.performance.runtimeMs} -> ${reportPath}`);
    }
    const output = { generated: 'phase32-benchmark', definitions: METRIC_DEFINITIONS, runs };
    fs.writeFileSync(path.join(outDir, 'phase32-benchmark-summary.json'),
        `${JSON.stringify(output, null, 2)}\n`);
    console.log(`Summary -> ${path.join(outDir, 'phase32-benchmark-summary.json')}`);
    if (testErrors) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = { BENCHMARK_SPECS, METRIC_DEFINITIONS, deriveMetrics, thresholdRises };
