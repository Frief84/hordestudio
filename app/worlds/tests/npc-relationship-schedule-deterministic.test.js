const { test, describe } = require('node:test');
const assert = require('assert');
const fs = require('node:fs');
const path = require('node:path');
const { buildContext } = require('../../scratch/app_source');
const vm = require('vm');
const { worldAgent } = require('./fixtures/world-agent');

const fixtures = {
    world: JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'npc-activity-multineed-world-v3.json'), 'utf8')),
    npc: { id: 'ada', type: 'npc' },
    session: { turnCount: 0, entityStates: {} },
};

// Additional test code would go here