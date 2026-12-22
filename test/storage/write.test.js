import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSaveRecord } from '../../src/storage/write.js';
import { storageKey, withRequest } from '../../src/storage/scope.js';

function fakeKvs() {
  const data = new Map();
  return {
    data,
    get: async key => structuredClone(data.get(key)),
    set: async (key, value, options) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS') {
        assert.ok(options.ttl);
        if (data.has(key)) throw new Error('Key exists');
      }
      data.set(key, structuredClone(value));
    },
    delete: async key => data.delete(key)
  };
}

test('simultaneous resolvers cannot overwrite each other or release another writer’s lock', async () => {
  const store = fakeKvs();
  const first = makeSaveRecord(store);
  const other = makeSaveRecord(store);
  const original = withRequest(null, 'Original');
  await first('1', original);
  const next = withRequest(original, 'New request');
  const stale = withRequest(original, 'Old panel');
  const read = store.get;
  let resume;
  const paused = new Promise(resolve => { resume = resolve; });
  store.get = async key => {
    if (key === storageKey('1')) await paused;
    return read(key);
  };
  const pending = first('1', next);
  await assert.rejects(other('1', stale), /reserve/);
  await assert.rejects(other('1', stale), /reserve/);
  await other('2', original);
  resume();
  await pending;
  await assert.rejects(other('1', stale), {code:'CONFLICT'});
  assert.deepEqual(await read(storageKey('1')), next);
  assert.equal(store.data.size, 2);
});

test('failed persistence releases the reservation and preserves the old record', async () => {
  const store = fakeKvs();
  const save = makeSaveRecord(store);
  const original = withRequest(null, 'Original');
  await save('1', original);
  const next = withRequest(original, 'Replacement');
  const set = store.set;
  store.set = async (...args) => {
    if (args[0] === storageKey('1')) throw new Error('Write failed');
    return set(...args);
  };
  await assert.rejects(save('1', next), /Write failed/);
  assert.deepEqual(await store.get(storageKey('1')), original);
  store.set = set;
  await save('1', next);
  assert.deepEqual(await store.get(storageKey('1')), next);
});

// Forge keeps expired keys readable for up to 48 hours.
function storeWithReservation(expireTime) {
  const store = fakeKvs();
  const lock = storageKey('1') + ':writing';
  store.data.set(lock, { rev: 1 });
  const get = store.get;
  store.get = async (key, options) => options?.metadataFields
    ? { key, value: await get(key), expireTime } : get(key);
  return { store, lock };
}

test('a reservation left by a crashed save stops blocking once it expires', async () => {
  const { store, lock } = storeWithReservation('2026-12-22T06:00:00.000Z');
  const record = withRequest(null, 'Original');
  const at = time => () => Date.parse(time);
  await assert.rejects(makeSaveRecord(store, at('2026-12-22T05:59:59.000Z'))('1', record), /reserve/);
  assert.equal(await store.get(storageKey('1')), undefined);
  await makeSaveRecord(store, at('2026-12-22T06:00:01.000Z'))('1', record);
  assert.deepEqual(await store.get(storageKey('1')), record);
  assert.equal(store.data.has(lock), false);
});

test('a failed release does not report a completed save as failed', async () => {
  const store = fakeKvs();
  store.delete = async () => { throw new Error('Delete failed'); };
  const record = withRequest(null, 'Original');
  await makeSaveRecord(store)('1', record);
  assert.deepEqual(await store.get(storageKey('1')), record);
});
