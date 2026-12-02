import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const script = readFileSync(new URL('../dist/storage.js', import.meta.url), 'utf8');
const keys = [
  'analyses', 'saved-library', 'servicing-events', 'timeline-followup',
  'resolve-case', 'resolve-evidence', 'resolve-contacts', 'resolve-deadlines',
];
const records = new Map(keys.map(key => ['bps-' + key, JSON.stringify({ testRecord: key })]));
records.set('tripdox:trips', 'TRIP');
records.set('bps-other-app', 'FOREIGN');
records.set('debtshark:resolve-case', 'NEWER DEBTSHARK RECORD');
let quotaExceeded = true;
let warnings = 0;
const context = {
  console: { warn: () => warnings++ },
  localStorage: {
    getItem: key => records.get(key) ?? null,
    setItem(key, value) {
      if (quotaExceeded && key === 'debtshark:saved-library') throw Error('Quota exceeded');
      records.set(key, value);
    },
    removeItem: key => records.delete(key),
  },
};

vm.runInNewContext(script, context);
assert.equal(warnings, 1);
assert(records.has('bps-saved-library'), 'A failed write must preserve the old record');
assert(!records.has('debtshark:storage-migrated-v1'));
quotaExceeded = false;
vm.runInNewContext(script, context);
for (const key of keys) {
  assert(!records.has('bps-' + key));
  const expected = key === 'resolve-case' ? 'NEWER DEBTSHARK RECORD' : JSON.stringify({ testRecord: key });
  assert.equal(records.get('debtshark:' + key), expected);
}
assert.equal(records.get('tripdox:trips'), 'TRIP');
assert.equal(records.get('bps-other-app'), 'FOREIGN');

records.delete('debtshark:analyses');
records.set('bps-analyses', 'REUSED BY ANOTHER APP');
vm.runInNewContext(script, context);
assert.equal(records.get('bps-analyses'), 'REUSED BY ANOTHER APP');
assert(!records.has('debtshark:analyses'), 'A deleted record must stay deleted');
console.log('DebtShark storage migration, retry, and sibling data isolation passed.');
