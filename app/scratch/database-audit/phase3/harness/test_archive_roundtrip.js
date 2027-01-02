'use strict';
// Phase-3 acceptance probe against the REAL transfer modules (no app change):
//   virtual_humans/human-package.js  -> storageEncode/Decode, pack/unpack, zip/unzip
//   infrastructure/transfer/large-archive.js -> pack/unpack (full-backup kind)
// Node 24 provides Blob / DecompressionStream / crypto.randomUUID.
// Writes results/test_archive_roundtrip.json only.
// Run: node scratch/database-audit/phase3/harness/test_archive_roundtrip.js
const fs = require('fs');
const path = require('path');
const APP = path.resolve(__dirname, '..', '..', '..', '..'); // harness -> phase3 -> database-audit -> scratch -> app
const OUT = path.join(__dirname, '..', 'results', 'test_archive_roundtrip.json');
const TEXT = 'The market bell rings and Mara buys bread while rain falls on the cobbles. ';

globalThis.HordeHumanPackage = require(path.join(APP, 'virtual_humans/human-package.js'));
const LargeArchive = require(path.join(APP, 'infrastructure/transfer/large-archive.js'));
const HumanPackage = globalThis.HordeHumanPackage;

// Harness-only browser shim: human-package.dataUrl() uses FileReader, which
// Node 24 lacks. Implements only readAsDataURL via Blob.arrayBuffer().
globalThis.FileReader = class {
  readAsDataURL(blob) {
    blob.arrayBuffer().then(buf => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,` + Buffer.from(buf).toString('base64');
      this.onload?.();
    }).catch(err => { this.error = err; this.onerror?.(); });
  }
};

const checks = [];
function check(id, condition, detail = '') {
  checks.push({ id, status: condition ? 'PASS' : 'FAIL', detail: String(detail) });
  if (!condition) console.log('  FAIL', id, detail);
}
function expectThrow(id, fn) {
  try { fn(); check(id, false, 'call succeeded unexpectedly'); }
  catch (e) { check(id, true, `${e.constructor.name}: ${String(e.message).slice(0, 120)}`); }
}
async function expectThrowAsync(id, fn) {
  try { await fn(); check(id, false, 'call succeeded unexpectedly'); }
  catch (e) { check(id, true, `${e.constructor.name}: ${String(e.message).slice(0, 120)}`); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const largeDataUrl = 'data:image/png;base64,' + Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * 31 + 7) % 256)).toString('base64');
const smallDataUrl = 'data:image/png;base64,' + Buffer.from('phase3-synthetic-png-bytes').toString('base64');

async function main() {
  // --- storageEncode / storageDecode (IndexedDB media dedup, >=64 KiB) ---
  const value = { photo: largeDataUrl, again: largeDataUrl, small: smallDataUrl, nested: { list: [largeDataUrl, 'plain'] } };
  const encoded = HumanPackage.storageEncode(value);
  check('ARC-01-storageEncode-wraps-large', encoded.$hordeStorage === 'media-strings-v1', JSON.stringify(Object.keys(encoded)));
  check('ARC-02-storageEncode-dedups', Array.isArray(encoded.strings) && encoded.strings.length === 1,
    `distinct large strings stored: ${encoded.strings.length}`);
  const decoded = await HumanPackage.storageDecode(encoded);
  check('ARC-03-storageDecode-roundtrip', eq(decoded, value), 'deep-equal after encode/decode');
  check('ARC-04-storageEncode-passthrough-small', eq(HumanPackage.storageEncode({ small: smallDataUrl }), { small: smallDataUrl }));

  // --- Human package pack/unpack (single-human ZIP, character.json manifest) ---
  const human = { id: 'comp_phase3', name: 'Alex', avatar: smallDataUrl, note: TEXT };
  const packed = await HumanPackage.pack(human);
  const unpacked = await HumanPackage.unpack(packed);
  check('ARC-05-human-pack-unpack', eq(unpacked, human), 'deep-equal; media extracted to media/ entries');

  // --- Large archive pack/unpack: chunked arrays + oversized text + media dedup ---
  const messages = Array.from({ length: 1200 }, (_, i) => ({ role: i % 2 ? 'dm' : 'user', text: TEXT.repeat(20) + i }));
  const bigText = 'x'.repeat(4 * 1024 * 1024 + 16); // > PART_BYTES/2 -> separate text entry
  const payload = { _format: 'horde-studio-backup', _version: 1, messages, bigText,
                    media: [largeDataUrl, largeDataUrl, smallDataUrl] };
  const archive = await LargeArchive.pack(payload, 'full-backup');
  const restored = await LargeArchive.unpack(archive, 'full-backup');
  check('ARC-06-large-archive-roundtrip', eq(restored, payload), 'messages + >4MiB text + media deep-equal');
  const entries = await HumanPackage.unzip(archive);
  const mediaEntries = [...entries.keys()].filter(k => k.startsWith('media/'));
  // Only strings > 65536 chars are extracted (large-archive.js:47); the small
  // data-URL stays inline, so exactly one media entry (large, referenced twice).
  check('ARC-07-large-archive-media-dedup', mediaEntries.length === 1,
    `media entries=${mediaEntries.length} (expected 1: large only, deduped; small stays inline)`);
  await expectThrowAsync('ARC-08-large-archive-kind-mismatch', () => LargeArchive.unpack(archive, 'world-campaign'));

  // --- ZIP CRC tampering must be caught before restore begins ---
  const bytes = new Uint8Array(await packed.arrayBuffer());
  // Flip a byte well inside the first media entry's data region.
  const mediaOffset = bytes.findIndex((b, i) => i > 40 && bytes[i - 4] === 0x50 && bytes[i - 3] === 0x4b);
  bytes[Math.min(bytes.length - 30, 120)] ^= 0xff;
  const tampered = new Blob([bytes], { type: 'application/zip' });
  await expectThrowAsync('ARC-09-tampered-zip-rejected', () => HumanPackage.unpack(tampered));

  const failed = checks.some(c => c.status === 'FAIL');
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({
    harness: 'test_archive_roundtrip', phase: 3, node: process.version,
    status: failed ? 'FAIL' : 'PASS', checks,
  }, null, 2));
  console.log(`[${failed ? 'FAIL' : 'PASS'}] test_archive_roundtrip: ${checks.filter(c => c.status === 'PASS').length}/${checks.length} pass -> test_archive_roundtrip.json`);
  process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error('FAILED:', e.stack || e); process.exit(1); });
