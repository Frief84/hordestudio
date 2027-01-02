/* Phase 4.5b analysis: identify external symbols referenced by the two
   app.js ranges (6341-7270, 13299-13458) that will be moved into
   chat/characters/editor-ui.js.

   A symbol needs a port when it is a free variable of the range text
   (used but not declared inside the range, not a JS keyword/builtin)
   and is declared anywhere in app.js outside the two ranges. */
'use strict';
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const lines = src.split(/\r?\n/);

const ranges = [[6341, 7270], [13299, 13458]];
const rangeText = ranges.map(([a, b]) => lines.slice(a - 1, b).join('\n')).join('\n\n');

// --- Tokenizer: collect bare identifier occurrences, skipping comments and
// --- string literals, scanning template-literal ${ } expressions, and
// --- ignoring property names (identifier preceded by '.' or '?').
function collectIdentifiers(code) {
    const ids = new Set();
    const n = code.length;
    let i = 0;
    let lastSig = ''; // last significant character (not whitespace)
    const stack = []; // template contexts
    while (i < n) {
        const c = code[i], d = code[i + 1];
        if (c === '/' && d === '/') {
            while (i < n && code[i] !== '\n') i++;
            lastSig = '\n';
            continue;
        }
        if (c === '/' && d === '*') {
            i += 2;
            while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (c === "'" || c === '"') {
            const q = c;
            i++;
            while (i < n && code[i] !== q) {
                if (code[i] === '\\') i++;
                i++;
            }
            i++;
            lastSig = q;
            continue;
        }
        if (c === '`') {
            if (stack.length) stack.pop();
            else stack.push('tpl');
            i++;
            continue;
        }
        if (c === '$' && d === '{' && stack.length) {
            stack.push('expr');
            i += 2;
            lastSig = '{';
            continue;
        }
        if (c === '}' && stack.length && stack[stack.length - 1] === 'expr') {
            stack.pop();
            i++;
            lastSig = '}';
            continue;
        }
        if (/[A-Za-z_$]/.test(c)) {
            let j = i;
            while (j < n && /[A-Za-z0-9_$]/.test(code[j])) j++;
            const isProp = lastSig === '.' || lastSig === '?';
            if (!isProp && (stack.length === 0 || stack[stack.length - 1] === 'expr')) {
                ids.add(code.slice(i, j));
            }
            i = j;
            lastSig = code[i - 1];
            continue;
        }
        if (!/\s/.test(c)) lastSig = c;
        i++;
    }
    return ids;
}

const keywords = new Set((
    'var,let,const,function,return,if,else,for,while,do,switch,case,default,break,continue,' +
    'new,delete,in,of,instanceof,typeof,void,yield,await,async,try,catch,finally,throw,' +
    'class,extends,super,this,import,export,from,debugger,with,static,get,set,of,' +
    'true,false,null,undefined,NaN,Infinity'
).split(',').filter(Boolean));

const used = collectIdentifiers(rangeText);

// --- Declarations inside the extracted range (functions, consts, params).
const declared = new Set();
for (const m of rangeText.matchAll(/(?:^|\s)(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
for (const m of rangeText.matchAll(/(?:^|\s)(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
for (const m of rangeText.matchAll(/(?:^|\s)(?:async\s+)?function\s*\(([^)]*)\)/g)) {
    for (const p of m[1].split(',')) {
        const name = p.trim().split(/\s*=\s*/)[0].replace(/^[{]+/, '').trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) declared.add(name);
    }
}
for (const m of rangeText.matchAll(/\(([^()]*?)\)\s*=>/g)) {
    for (const p of m[1].split(',')) {
        const name = p.trim().split(/\s*=\s*/)[0];
        if (/^[A-Za-z_$][\w$]*$/.test(name)) declared.add(name);
    }
}
for (const m of rangeText.matchAll(/catch\s*\(\s*([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
for (const m of rangeText.matchAll(/(?:^|\s)class\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);

// --- app.js declarations OUTSIDE the two ranges, at any nesting level.
const inRange = i => ranges.some(([a, b]) => i >= a - 1 && i <= b - 1);
const appDeclared = new Set();
const outsideLines = lines.filter((_, i) => !inRange(i));
const outsideText = outsideLines.join('\n');
for (const m of outsideText.matchAll(/(?:^|\s)(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm)) appDeclared.add(m[1]);
for (const m of outsideText.matchAll(/(?:^|\s)(?:const|let|var)\s+([A-Za-z_$][\w$]*)/gm)) appDeclared.add(m[1]);
for (const m of outsideText.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=/g)) appDeclared.add(m[1]);

// --- Builtins / host globals that need no port.
const builtins = new Set((
    'Object,Function,Array,Number,Boolean,String,Symbol,Date,Math,JSON,Promise,RegExp,Map,Set,WeakMap,WeakSet,' +
    'Error,TypeError,RangeError,SyntaxError,AggregateError,URL,URLSearchParams,Blob,File,FileReader,FormData,' +
    'Image,HTMLElement,HTMLInputElement,HTMLTextAreaElement,HTMLSelectElement,CustomEvent,Event,EventTarget,' +
    'MutationObserver,IntersectionObserver,ResizeObserver,AbortController,AbortSignal,' +
    'console,window,document,navigator,location,history,alert,confirm,prompt,localStorage,sessionStorage,screen,' +
    'fetch,Headers,Request,Response,' +
    'setTimeout,setInterval,clearTimeout,clearInterval,setImmediate,queueMicrotask,requestAnimationFrame,cancelAnimationFrame,' +
    'structuredClone,atob,btoa,parseInt,parseFloat,isNaN,isFinite,encodeURI,encodeURIComponent,decodeURI,decodeURIComponent,escape,unescape,' +
    'globalThis,self,eval,' +
    'crypto,performance,TextEncoder,TextDecoder,' +
    'HTMLDialogElement,HTMLIFrameElement,HTMLVideoElement,HTMLCanvasElement,CanvasRenderingContext2D,Audio,AudioContext,' +
    'WebSocket,EventSource,MessageChannel,MessagePort,Worker,SharedWorker,CacheStorage,Notification,Geolocation,' +
    'DataTransfer,DragEvent,KeyboardEvent,MouseEvent,PointerEvent,TouchEvent,InputEvent,CompositionEvent,FocusEvent,' +
    'Range,Node,Text,Comment,DocumentFragment,NodeList,DOMParser,XMLHttpRequest,DOMRect,DOMMatrix,' +
    'CSS,CustomElementRegistry,ShadowRoot,Animation,KeyframeEffect,VisualViewport,' +
    'HTMLDocument,DocumentType,HTMLBodyElement,HTMLDivElement,HTMLSpanElement,HTMLImageElement,HTMLAnchorElement,' +
    'HTMLButtonElement,HTMLLabelElement,HTMLOptionElement,HTMLFormElement,HTMLTableElement,' +
    'HTMLSelectElement,HTMLAudioElement,HTMLTemplateElement,HTMLSlotElement,' +
    'MutationRecord,NodeIterator,TreeWalker,Storage,StorageEvent,StorageEstimate,StyleSheet,StyleSheetList,' +
    'BroadcastChannel,CloseEvent,Clipboard,ClipboardItem,' +
    'FormData,GeolocationPosition,GeolocationPositionError,' +
    'GPU,GPUCanvasContext,GPUCommandBuffer,GPUCommandEncoder,GPUDevice,' +
    'IDBKeyRange,Index'
).split(',').map(s => s.trim()).filter(Boolean));

const externals = [...used]
    .filter(id => !declared.has(id))
    .filter(id => !keywords.has(id))
    .filter(id => !builtins.has(id))
    .sort((a, b) => a.localeCompare(b));

const ports = externals.filter(id => appDeclared.has(id));
const other = externals.filter(id => !appDeclared.has(id));

console.log('== PORTS (free variable of range, declared in app.js outside range) ==');
console.log(ports.sort((a, b) => a.localeCompare(b)).join('\n'));
console.log('\n== OTHER (free variable, not declared in app.js: browser global or foreign module?) ==');
console.log(other.join('\n') || '(none)');

// Save the extracted range text for the extraction script to reuse.
fs.writeFileSync(path.join(__dirname, 'editor_ui_4_5b_extracted.txt'), rangeText + '\n');
console.log('\nWrote scratch/editor_ui_4_5b_extracted.txt (' + rangeText.length + ' chars)');
