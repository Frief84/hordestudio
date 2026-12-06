'use strict';
const assert = require('node:assert/strict');
const turnContext = require('../../worlds/turn-context');

const input = 'Ich frage Jonas, wem die Axt gehört und wo sie jetzt liegt.';
const sizes = [20, 50, 100, 200];
const measurements = [];
for (const turns of sizes) {
    const history = [];
    for (let index = 0; index < turns; index++) {
        history.push({ id: `u_${index}`, role: 'user',
            text: `Spielzug ${index}: Ich bespreche den Apfelbaum und die Axt mit Jonas.` });
        history.push({ id: `d_${index}`, role: 'dm',
            text: `Jonas erinnert sich an die Vereinbarung über die Axt in Spielzug ${index}.`.repeat(8) });
    }
    history.push({ id: 'current', role: 'user', text: input });
    const selected = turnContext.history({ history, start: history.length - 1,
        budget: 5000, maxTurns: 5, location: 'loc_kueche', locations: [],
        text: message => message.text });
    assert.deepEqual(selected.at(-1), { role: 'user', content: input });
    assert(selected.length <= 11, 'five earlier turns plus current input');
    const characters = JSON.stringify(selected).length;
    assert(characters < 16000, 'history projection is bounded');
    measurements.push({ turns, messages: selected.length, characters });
}
assert(measurements.every(entry => entry.messages === measurements[0].messages)
    && Math.max(...measurements.map(entry => entry.characters))
        - Math.min(...measurements.map(entry => entry.characters)) < 200,
    'history remains bounded from 20 through 200 turns');
assert.throws(() => turnContext.history({ history: [{ role: 'user', text: input }],
    start: 0, budget: 1, maxTurns: 5, location: 'loc_kueche', locations: [],
    text: message => message.text }), /current player action exceeds/);
console.log('PASS bounded 20/50/100/200-turn history selection and small-window failure',
    JSON.stringify(measurements));
