/**
 * Sequential driver for the bilingual door/NPC-movement live matrix.
 *
 * The live harness (world_linked_ollama_live_audit.js) resets its output
 * array per process and overwrites HORDE_LIVE_OUTPUT after each case, so
 * every case needs its own launch with a distinct output file. The driver
 * runs all launches one after another (shared Ollama model and headless
 * Chrome; never concurrently) and collects a per-case summary in
 * door_npc_live_matrix_summary.json plus a timestamped log.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const harness = path.join(__dirname, 'world_linked_ollama_live_audit.js');
const summaryPath = path.join(__dirname, 'door_npc_live_matrix_summary.json');
const logPath = path.join(__dirname, 'door_npc_live_matrix_driver.log');
const model = process.env.HORDE_LIVE_MODEL || 'gemma4:31b-it-q4_K_M';

const log = (message) => {
    const line = `[${new Date().toISOString()}] ${message}`;
    console.log(line);
    fs.appendFileSync(logPath, line + '\n');
};

const runs = [
    {
        name: 'DOOR_OPEN_EN',
        env: { HORDE_LIVE_CASE: 'DOOR_OPEN_EN' },
        output: 'door_npc_live_open_en.json'
    },
    {
        name: 'DOOR_CLOSE_EN',
        env: { HORDE_LIVE_CASE: 'DOOR_CLOSE_EN' },
        output: 'door_npc_live_close_en.json'
    },
    {
        name: 'DOOR_CLOSE_DE',
        env: { HORDE_LIVE_CASE: 'DOOR_CLOSE_DE' },
        output: 'door_npc_live_close_de.json'
    },
    {
        name: 'DOOR_OPEN_DE_FRESH',
        env: { HORDE_LIVE_CASE: 'DOOR_OPEN_DE' },
        output: 'door_npc_live_open_de_fresh.json'
    },
    {
        name: 'ESCORT_DE',
        env: {
            HORDE_LIVE_CASE: 'P43G_SEQUENCE',
            HORDE_LIVE_SEQUENCE: JSON.stringify([
                'Ich frage Linda, ob sie mitkommt, nehme den Bronzeschlüssel vom Tisch und gehe, wenn sie zusagt, mit ihr durch die Tür in den Round Room.'
            ])
        },
        output: 'door_npc_live_escort_de.json'
    },
    {
        name: 'TRANSPORT_DE',
        env: {
            HORDE_LIVE_CASE: 'P43G_SEQUENCE',
            HORDE_LIVE_SEQUENCE: JSON.stringify(['Ich nehme Linda mit in den Round Room.'])
        },
        output: 'door_npc_live_transport_de.json'
    },
    {
        name: 'PUSH_DE',
        env: {
            HORDE_LIVE_CASE: 'P43G_SEQUENCE',
            HORDE_LIVE_SEQUENCE: JSON.stringify(['Ich versuche, Linda durch die Tür in den Round Room zu schieben.'])
        },
        output: 'door_npc_live_push_de.json'
    },
    {
        name: 'MULTI_TURN_ESCORT_DE',
        env: {
            HORDE_LIVE_CASE: 'P43G_SEQUENCE',
            HORDE_LIVE_SEQUENCE: JSON.stringify([
                'Linda, kommst du mit mir in den Round Room?',
                'Ich nehme den Bronzeschlüssel vom Tisch und wir gehen zusammen durch die Tür in den Round Room.'
            ])
        },
        output: 'door_npc_live_multi_escort_de.json'
    },
    {
        name: 'LIFECYCLE_OPEN_DE',
        env: { HORDE_LIVE_CASE: 'DOOR_OPEN_DE', HORDE_LIVE_LIFECYCLE: '1' },
        output: 'door_npc_live_lifecycle_open_de.json'
    }
];

const summarizeEntry = (item) => ({
    id: item.id,
    pass: item.pass,
    error: item.error,
    turns: (item.turns || []).map(turn => ({
        index: turn.index, input: turn.input, error: turn.error,
        playerLocation: turn.playerLocation
    })),
    live: {
        playerLocation: item.live?.playerLocation,
        door: item.live?.unlockedExits?.door,
        linda: item.live?.entityStates?.linda?.location
    },
    saved: {
        playerLocation: item.saved?.playerLocation,
        door: item.saved?.unlockedExits?.door,
        linda: item.saved?.entityStates?.linda?.location
    },
    outcomes: item.receipt?.receipt?.action_results || [],
    lifecycle: item.lifecycle
});

log(`starting live matrix: ${runs.length} sequential launches, model ${model}`);
const summary = { model, startedAt: new Date().toISOString(), runs: [] };
for (const run of runs) {
    const started = Date.now();
    const outputPath = path.join(__dirname, run.output);
    try { fs.unlinkSync(outputPath); } catch { /* fresh output per launch */ }
    log(`[${run.name}] launching harness (output ${run.output})`);
    const result = spawnSync(process.execPath, [harness], {
        cwd: root,
        encoding: 'utf8',
        env: {
            ...process.env,
            HORDE_LIVE_MODEL: model,
            HORDE_LIVE_OUTPUT: outputPath,
            ...run.env
        }
    });
    let entries = [];
    try { entries = JSON.parse(fs.readFileSync(outputPath, 'utf8')); } catch { /* no readable output */ }
    const entry = {
        name: run.name,
        harnessCase: run.env.HORDE_LIVE_CASE,
        output: run.output,
        exitCode: result.status,
        durationMs: Date.now() - started,
        cases: (Array.isArray(entries) ? entries : []).map(summarizeEntry),
        stderrTail: String(result.stderr || '').slice(-2000)
    };
    summary.runs.push(entry);
    log(`[${run.name}] exit=${result.status} durationMs=${entry.durationMs} `
        + `cases=${JSON.stringify(entry.cases.map(item => ({ id: item.id, pass: item.pass, live: item.live, saved: item.saved, outcomes: item.outcomes, lifecycle: item.lifecycle })))}`);
}
summary.finishedAt = new Date().toISOString();
fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
log(`matrix complete: ${JSON.stringify(summary.runs.map(run => ({ name: run.name, exitCode: run.exitCode, pass: run.cases.map(item => item.pass) })))}`);
