// Check where app-level mutable bindings are declared and reassigned in app.js.
const fs = require('fs');
const lines = fs.readFileSync('app.js', 'utf8').split(/\r?\n/);
const names = ['state', 'chatTurnInProgress', 'generationController', 'openRouterModels', 'HordeVectorMemory'];
for (const name of names) {
  const decls = [], assigns = [], refs = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    const isDecl = new RegExp('^(let|var|const)\\s+' + name + '\\b').test(t);
    const isAssign = new RegExp('\\b' + name + '\\s*=\\s*').test(t) && !isDecl &&
      !new RegExp('\\b' + name + '[\\w.]*\\s*===?').test(t) &&
      !new RegExp('return\\s+' + name).test(t) &&
      !new RegExp('\\bif\\s*\\(\\s*' + name).test(t) &&
      !new RegExp('\\b(?:function|class)\\s+' + name).test(t) &&
      !new RegExp('\\b' + name + '\\s*\\(.*\\)\\s*\\{?\\s*$').test(t.replace(/\/\/.*/, '')) &&
      !new RegExp('\\bconst\\s+\\w+\\s*=\\s*[^;]*\\b' + name + '\\b').test(t.replace(name, '')) && false;
    // simpler: collect raw "name =" occurrences; filter visually
    if (isDecl) decls.push((i + 1) + ': ' + t.slice(0, 100));
    if (new RegExp('\\b' + name + '\\s*=[^=]').test(t)) assigns.push((i + 1) + ': ' + t.slice(0, 100));
  }
  console.log('=== ' + name + ' ===');
  console.log('  decls :', decls.join(' | ') || '(none found at line start)');
  console.log('  "name =" hits:', assigns.length);
  for (const a of assigns.slice(0, 30)) console.log('   ', a);
}
