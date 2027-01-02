#!/usr/bin/env node
'use strict';
// Read-only source-plan checks. Dynamic imports, namespace calls and aliases
// remain review findings; this is not a substitute for Browser regression gates.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const relative = file => path.relative(root, file).replaceAll('\\', '/');
const exists = file => fs.existsSync(path.join(root, file));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : null; };
const baselinePath = option('--baseline');
const writeBaselinePath = option('--write-baseline');
const jsonPath = option('--json');
const strict = args.includes('--strict');
const findings = [];
const add = (rule, severity, file, detail) => findings.push({ rule, severity, file, detail,
    key: `${rule}|${file}|${detail}` });

function csvRows(source) {
    const records = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < source.length; i++) {
        const char = source[i];
        if (char === '"') {
            if (quoted && source[i + 1] === '"') { field += '"'; i++; }
            else quoted = !quoted;
        } else if (char === ',' && !quoted) { row.push(field); field = ''; }
        else if ((char === '\n' || char === '\r') && !quoted) {
            if (char === '\r' && source[i + 1] === '\n') i++;
            row.push(field); records.push(row); row = []; field = '';
        } else field += char;
    }
    if (field || row.length) { row.push(field); records.push(row); }
    const headers = records.shift() || [];
    return records.map(fields => Object.fromEntries(headers.map((header, i) => [header, fields[i] || ''])));
}

function productionFiles() {
    const result = [];
    const skip = new Set(['node_modules', '.git', 'scratch', 'docs', 'deploy', 'scripts',
        'world-packs', 'multiplayer-relay', '.venv', 'venv', 'integration-temp']);
    function walk(directory) {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const full = path.join(directory, entry.name);
            if (entry.isDirectory()) { if (!skip.has(entry.name)) walk(full); }
            else if (entry.isFile() && entry.name.endsWith('.js')) result.push(relative(full));
        }
    }
    walk(root);
    return result.sort();
}

const files = productionFiles();
const html = read('index.html');
const bridge = read('horde_mcp_bridge.py');
const packageSource = read('scripts/portable-package.py');
const packageTrees = new Set((packageSource.match(/TREES\s*=\s*\(([\s\S]*?)\)/)?.[1] || '')
    .match(/['"][^'"]+['"]/g)?.map(value => value.slice(1, -1)) || []);
const scripts = [...html.matchAll(/<script\s+[^>]*src=["']([^"']+)["'][^>]*>/g)]
    .map(match => match[1].split('?')[0]);
const scriptIndex = new Map(scripts.map((name, index) => [name, index]));
for (const script of scripts) {
    if (/^https?:\/\//.test(script)) continue;
    if (!exists(script)) add('A05', 'error', 'index.html', `Missing script ${script}`);
}
const appIndex = scriptIndex.get('app.js');
if (appIndex == null) add('A05', 'error', 'index.html', 'Missing app.js script');

const knownModules = files.filter(file => file.startsWith('ui/') || file.startsWith('chat/') ||
    file.startsWith('infrastructure/transfer/') || file.startsWith('infrastructure/utilities/')).map(file => {
    const source = read(file);
    return [file, source.match(/root\.(Horde\w+)\s*=\s*api/)?.[1] || null];
});
const interfaceDocs = read('docs/architecture/app-modularization/MODULE_INTERFACES.md');
const namespaceOwners = new Map();
for (const [file, namespace] of knownModules) {
    if (!exists(file)) { add('A05', 'error', file, 'Missing implemented module'); continue; }
    if (!scriptIndex.has(file) || scriptIndex.get(file) > appIndex)
        add('A05', 'error', 'index.html', `${file} must load before app.js`);
    if (!bridge.includes(`"/${file}"`) && !bridge.includes(`'/${file}'`))
        add('A06', 'error', 'horde_mcp_bridge.py', `Missing static route for ${file}`);
    if (!packageTrees.has(file.split('/')[0]))
        add('A07', 'error', 'scripts/portable-package.py', `Missing portable tree for ${file}`);
    const source = read(file);
    if (!namespace || !source.includes(`root.${namespace} = api`))
        add('A08', 'error', file, `Missing public namespace ${namespace}`);
    if (namespace && namespaceOwners.has(namespace))
        add('A08', 'error', file, `Duplicate shared namespace ${namespace} already owned by ${namespaceOwners.get(namespace)}`);
    else if (namespace) namespaceOwners.set(namespace, file);
    if (!/module\.exports\s*=\s*api/.test(source))
        add('A08', 'error', file, 'Missing Node audit export');
    if (!interfaceDocs.includes(file))
        add('A08', 'error', file, 'Module interface is undocumented');
}
for (const [before, after] of [
    ['infrastructure/utilities/value-shapes.js', 'virtual_humans/engine/vh-simulation-core.js'],
    ['infrastructure/utilities/value-shapes.js', 'app.js'],
    ['infrastructure/transfer/shape-validation.js', 'chat/transfer/validation.js'],
    ['ui/formatting.js', 'chat/presentation/markdown.js'],
    ['ui/context-controls.js', 'app.js']
]) {
    if (scriptIndex.has(before) && scriptIndex.has(after) && scriptIndex.get(before) >= scriptIndex.get(after))
        add('A05', 'error', 'index.html', `${before} must load before ${after}`);
}

const inventory = csvRows(read('docs/architecture/app-modularization/FUNCTION_INVENTORY.csv'));
const adapterNames = new Set(inventory.filter(row => row['Migration status'] === 'compatibility adapter'
    && row.Position.startsWith('app.js:')).map(row => row.Name));
const appSource = read('app.js');
const actualAdapters = [...appSource.matchAll(/^(?:async\s+)?function\s+(\w+)\s*\([^\n]*\)\s*\{\s*(?:return\s+)?(?:Horde\w+\.|window\.Horde\w+\.)/gm)]
    .map(match => match[1]);
for (const name of actualAdapters) if (!adapterNames.has(name))
    add('A08', 'error', 'app.js', `Undocumented compatibility adapter ${name}`);
for (const name of adapterNames) if (!actualAdapters.includes(name))
    add('A08', 'review', 'FUNCTION_INVENTORY.csv', `Adapter ${name} is not a direct namespace delegate`);
const globalNames = [...new Set([...appSource.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)]
    .map(match => match[1]))].sort();

const product = file => file.startsWith('worlds/') ? 'worlds'
    : file.startsWith('virtual_humans/') ? 'virtual_humans'
    : file.startsWith('chat/') ? 'chat'
    : file.startsWith('video-worlds/') ? 'video-worlds'
    : file.startsWith('multiplayer/') ? 'multiplayer'
    : file.startsWith('labs/') ? 'labs' : null;
const edges = [];
const fileSet = new Set(files);
const sourceLines = {};
for (const file of files) {
    const source = read(file);
    const lines = source.split(/\r?\n/).length - Number(source.endsWith('\n'));
    sourceLines[file] = lines;
    const literals = [...source.matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\bfrom\s+['"]([^'"]+)['"]/g)];
    for (const match of literals) {
        const spec = match[1] || match[2] || match[3];
        if (!spec.startsWith('.')) continue;
        const base = path.resolve(root, path.dirname(file), spec);
        if (spec.endsWith('.json') && fs.existsSync(base)) continue;
        const target = relative(spec.endsWith('.js') ? base : fs.existsSync(base) ? base : `${base}.js`);
        if (!fileSet.has(target)) { add('A03', 'review', file, `Unresolved static module path ${spec}`); continue; }
        edges.push([file, target]);
        if (product(file) && product(target) && product(file) !== product(target))
            add('A11', 'error', file, `Direct product import ${target}`);
        if (file.startsWith('infrastructure/') && product(target))
            add('A11', 'error', file, `Infrastructure imports product internal ${target}`);
    }
    if (/\b(?:require|import)\s*\(\s*[^'"\s]/.test(source))
        add('A03', 'review', file, 'Dynamic module reference needs manual review');
    if (product(file) == null && (file.startsWith('ui/') || file.startsWith('infrastructure/')) &&
        /\b(?:state\.worlds|state\.companions|executeWorldTurn|commitWorldTurn)\b/.test(source))
        add('A09', 'review', file, 'Shared module references product runtime state');
    if ((file.startsWith('ui/') || file.startsWith('infrastructure/')) &&
        /\bstate\.[A-Za-z_$][\w$]*\s*(?:=(?!=)|\+\+|--|\+=|-=)/.test(source))
        add('A10', 'error', file, 'Shared module directly writes application state');
}

const adjacency = new Map(files.map(file => [file, []]));
for (const [from, to] of edges) adjacency.get(from).push(to);
let sequence = 0;
const index = new Map(), low = new Map(), stack = [], onStack = new Set(), cycles = [];
function visit(file) {
    index.set(file, sequence); low.set(file, sequence++); stack.push(file); onStack.add(file);
    for (const target of adjacency.get(file)) {
        if (!index.has(target)) { visit(target); low.set(file, Math.min(low.get(file), low.get(target))); }
        else if (onStack.has(target)) low.set(file, Math.min(low.get(file), index.get(target)));
    }
    if (low.get(file) === index.get(file)) {
        const group = [];
        let next;
        do { next = stack.pop(); onStack.delete(next); group.push(next); } while (next !== file);
        if (group.length > 1 || adjacency.get(file).includes(file)) cycles.push(group.sort());
    }
}
for (const file of files) if (!index.has(file)) visit(file);
for (const cycle of cycles) add('A03', 'review', cycle[0], `Static cycle ${cycle.join(' <-> ')}`);

const baseline = baselinePath && fs.existsSync(baselinePath)
    ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : null;
const previous = new Set(baseline?.findingKeys || []);
const previousGlobals = new Set(baseline?.globalNames || []);
for (const name of globalNames) if (baseline && !previousGlobals.has(name))
    add('A04', 'review', 'app.js', `New top-level binding ${name}`);
for (const finding of findings) {
    finding.baseline = previous.has(finding.key);
}
const result = {
    scope: 'source plan only; no release ZIP or dynamic call graph',
    files: files.length, scripts: scripts.length, inventoryRows: inventory.length,
    globals: globalNames.length, staticEdges: edges.length, staticCycles: cycles.length,
    sourceLines,
    findings: findings.sort((a, b) => a.key.localeCompare(b.key)),
    newErrors: findings.filter(finding => finding.severity === 'error' && !finding.baseline).length,
    newReviews: findings.filter(finding => finding.severity === 'review' && !finding.baseline).length
};
if (writeBaselinePath) fs.writeFileSync(writeBaselinePath, JSON.stringify({
    source: 'Phase 1 working tree before Phase 2 extraction',
    findingKeys: findings.map(finding => finding.key).sort(), globalNames
}, null, 2) + '\n');
if (jsonPath) fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2) + '\n');
console.log(`Architecture: ${files.length} JS files, ${scripts.length} scripts, ${edges.length} static edges, ${cycles.length} cycles, ${result.newErrors} new errors, ${result.newReviews} new reviews`);
for (const finding of result.findings.filter(item => !item.baseline).slice(0, 20))
    console.log(`${finding.severity.toUpperCase()} ${finding.rule} ${finding.file}: ${finding.detail}`);
if (strict && result.newErrors) process.exitCode = 1;
