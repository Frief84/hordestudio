// Enumerate free identifiers in the extracted slice (v2: whole-token scan).
const fs = require('fs');
const src = fs.readFileSync('scratch/editor_ui_4_5b_extracted.txt', 'utf8');
const lines = src.split('\n');

const keywords = new Set(('break case catch class const continue debugger default delete do else enum export extends finally for function if implements import in instanceof interface let new package private protected public return static super switch this throw typeof try var void while with yield async ' +
  'true false null undefined NaN Infinity ' +
  'arguments eval ' +
  // browser / node builtins we treat as ambient
  'document window navigator console location history top self parent frames ' +
  'URL URLSearchParams Blob File FileList FileReader FormData XMLHttpRequest fetch AbortController AbortSignal ' +
  'Image HTMLElement HTMLInputElement HTMLCanvasElement HTMLElement ' +
  'setTimeout clearTimeout setInterval clearInterval requestAnimationFrame ' +
  'JSON Math Date RegExp Error TypeError RangeError Object Array String Number Boolean Symbol Map Set WeakMap Promise ' +
  'parseInt parseFloat isNaN isFinite encodeURI encodeURIComponent decodeURI decodeURIComponent atob btoa ' +
  'localStorage sessionStorage sessionStorage indexedDB crypto ' +
  'alert confirm prompt ' +
  'module exports require process ' +
  'root create ports ' +
  'structuredClone queueMicrotask ' +
  'customElements CSSStyleSheet ' +
  'MutationObserver ResizeObserver IntersectionObserver ' +
  'FormData ' +
  'TextEncoder TextDecoder ' +
  'WeakRef FinalizationRegistry ' +
  'performance ' +
  'getComputedStyle ' // on document/window; keep ambient? verify below
).split(/\s+/));

// Strip strings, template content, and comments to avoid noise.
function strip(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '/') {
      while (i < n && code[i] !== '\n') i++;
      out += ' ';
    } else if (c === '/' && code[i + 1] === '*') {
      const e = code.indexOf('*/', i + 2);
      i = e === -1 ? n : e + 2;
      out += ' ';
    } else if (c === "'" || c === '"' || c === '`') {
      const q = c;
      i++;
      while (i < n && code[i] !== q) {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      out += ' ';
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const stripped = strip(src);

// Collect defined names:
//  - function/async function declarations
const defined = new Set();
for (const m of stripped.matchAll(/(?:^|[^\w$])(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) defined.add(m[1]);
//  - let/const/var declarations (incl. destructuring)
for (const m of stripped.matchAll(/(?:^|[^\w$])(?:let|const|var)\s+([A-Za-z_$][\w$]*)/g)) defined.add(m[1]);
for (const m of stripped.matchAll(/(?:^|[^\w$])(?:let|const|var)\s*\{([^}]*)\}/g)) {
  for (const part of m[1].split(',')) {
    const nm = part.split('=')[0].split(':')[1] ? part.split(':')[1].trim() : part.split('=')[0].trim();
    if (/^[A-Za-z_$][\w$]*$/.test(nm)) defined.add(nm);
  }
}
//  - function parameters
for (const m of stripped.matchAll(/(?:^|[^\w$])(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(([^)]*)\)/g)) {
  for (const part of m[1].split(',')) {
    const t = part.trim();
    if (!t) continue;
    const nm = (t.match(/^[A-Za-z_$][\w$]*/) || [null])[0];
    if (nm) defined.add(nm);
  }
}
for (const m of stripped.matchAll(/=>\s*\{?/g)) { /* arrow fn: params already captured by function-like scan or are bare */ }
// arrow params:  ) =>  scan preceding paren group (approx: capture ( a, b, c ) =>)
for (const m of stripped.matchAll(/\(([A-Za-z_$][\w$]*)(\s*,\s*[A-Za-z_$][\w$]*)*\)\s*=>/g)) {
  for (const part of m[1].split(',')) {
    const nm = (part.trim().match(/^[A-Za-z_$][\w$]*/) || [null])[0];
    if (nm) defined.add(nm);
  }
}
//  - catch (e)
for (const m of stripped.matchAll(/catch\s*\(([^)]*)\)/g)) {
  for (const part of m[1].split(',')) {
    const nm = (part.trim().match(/^[A-Za-z_$][\w$]*/) || [null])[0];
    if (nm) defined.add(nm);
  }
}
//  - class names
for (const m of stripped.matchAll(/(?:^|[^\w$])class\s+([A-Za-z_$][\w$]*)/g)) defined.add(m[1]);

// Now find all identifier tokens in stripped source not defined & not keyword.
// First line is looked up in the ORIGINAL source (stripped keeps line count equal).
const counts = new Map();
function firstLineOf(id) {
  const re = new RegExp(`(?:^|[\\s\\W])${id.replace(/\$/g, '\\$')}\\b`);
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) return i + 1;
  }
  return -1;
}
for (const m of stripped.matchAll(/[A-Za-z_$][\w$]*/g)) {
  const id = m[0];
  if (keywords.has(id) || defined.has(id)) continue;
  // skip property-access names (preceded by '.')
  const idx = m.index;
  if (idx > 0 && stripped[idx - 1] === '.') continue;
  if (!counts.has(id)) counts.set(id, { n: 0, line: firstLineOf(id) });
  counts.get(id).n++;
}

const arr = [...counts.entries()].sort((a, b) => b[1].n - a[1].n);
for (const [id, v] of arr) console.log(`${id.padEnd(36)} ${String(v.n).padStart(4)}  first@${v.line}`);
console.log(`\nTOTAL free identifiers: ${arr.length}`);
