/**
 * Read-only digest of the 9 live matrix output files.
 * Prints the fields needed to label each case PASS/FAIL/UNVERIFIED and to
 * capture failure details (model wording, audit trail, receipts, state diff).
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const files = [
    'door_npc_live_open_en.json',
    'door_npc_live_close_en.json',
    'door_npc_live_close_de.json',
    'door_npc_live_open_de_fresh.json',
    'door_npc_live_escort_de.json',
    'door_npc_live_transport_de.json',
    'door_npc_live_push_de.json',
    'door_npc_live_multi_escort_de.json',
    'door_npc_live_lifecycle_open_de.json'
];

const cap = (value, max) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    if (text === undefined) return '';
    return text.length > max ? text.slice(0, max) + ` …[${text.length} chars]` : text;
};

for (const file of files) {
    const p = path.join(__dirname, file);
    let data;
    try { data = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { console.log(`== ${file}: UNREADABLE: ${e.message}`); continue; }
    const items = Array.isArray(data) ? data : [data];
    for (const item of items) {
        const failing = item.pass === false;
        const big = failing ? 3000 : 1200;
        console.log(`\n########## ${file} :: ${item.id} :: pass=${item.pass}`);
        console.log(`model=${item.model} calls=${(item.calls || []).length} pageErrors=${JSON.stringify(item.pageErrors)}`);
        console.log(`input=${cap(item.input, 400)}`);
        if (item.narrative !== undefined) console.log(`narrative=${cap(item.narrative, failing ? 2500 : 900)}`);
        if (item.audit !== undefined && item.audit !== null) console.log(`audit=${cap(item.audit, big)}`);
        if (item.bindingResponses) console.log(`bindingResponses=${cap(item.bindingResponses, failing ? 2500 : 800)}`);
        for (const turn of (item.turns || [])) {
            console.log(`-- turn[${turn.index}] durationMs=${turn.durationMs} playerLocation=${turn.playerLocation} error=${JSON.stringify(turn.error)}`);
            console.log(`   turn.audit=${cap(turn.audit, big)}`);
            if (turn.receipt) {
                const r = turn.receipt.receipt || turn.receipt;
                console.log(`   turn.receipt.summary=${cap(r.summary, failing ? 900 : 400)}`);
                console.log(`   turn.receipt.action_results=${cap(r.action_results, 500)} confirmed_effects=${cap(r.confirmed_effects, 500)}`);
                if (r.speech_attributions) console.log(`   turn.receipt.speech_attributions=${cap(r.speech_attributions, 500)}`);
            }
            if (turn.npcObservations) console.log(`   npcObservations=${cap(turn.npcObservations, failing ? 900 : 400)}`);
            if (turn.inventory) console.log(`   inventory=${cap(turn.inventory, 200)}`);
        }
        for (const side of ['saved', 'live']) {
            const s = item[side];
            if (!s) continue;
            console.log(`${side}: player=${s.playerLocation} unlockedExits=${cap(s.unlockedExits, 300)} entityStates=${cap(s.entityStates, failing ? 1500 : 700)} historyLength=${s.historyLength}`);
            if (side === 'saved') {
                console.log(`saved.turnEvents=${cap(s.turnEvents, failing ? 900 : 300)} worldTurnReceipts=${cap(s.worldTurnReceipts, failing ? 900 : 300)}`);
            }
        }
        if (item.lifecycle) console.log(`lifecycle=${cap(item.lifecycle, 1500)}`);
        if (item.error) console.log(`item.error=${cap(item.error, 1000)}`);
    }
}
