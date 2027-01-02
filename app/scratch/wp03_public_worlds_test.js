const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, '..', 'worlds', 'bundled');
const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
const files = [...manifest.starter, ...manifest.included];
assert.equal(new Set(files).size, files.length, 'duplicate manifest filename');
const ids = new Set();
for (const filename of files) {
    assert.match(filename, /^[^/\\]+\.horde_world$/);
    const world = JSON.parse(fs.readFileSync(path.join(directory, filename), 'utf8'));
    assert.equal(world._format, 'horde-world');
    assert.equal(world._version, 2);
    assert(world.id && !ids.has(world.id), `duplicate World ID: ${world.id}`);
    ids.add(world.id);
    assert(Array.isArray(world.locations) && world.locations.length > 0);
    assert(Array.isArray(world.entities));
    const places = new Set(world.locations.map(location => location.id));
    assert(places.has(world.startLocationId), `${filename} lacks its starting place`);
    for (const location of world.locations) {
        assert(location.id && location.name);
        for (const exit of location.exits || []) {
            if (typeof exit === 'string') continue;
            if (exit.targetLocationId) assert(places.has(exit.targetLocationId),
                `${filename}: exit from ${location.id} to ${exit.targetLocationId}`);
        }
    }
    console.log(`PASS ${filename}: ${world.locations.length} places`);
}
for (const filename of ['Cedar Station.horde_world', 'Linnet Reach.horde_world',
    'Heron Lake.horde_world', 'Stillwater.horde_world']) {
    assert(files.includes(filename), `${filename} is not listed`);
}
