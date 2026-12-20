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
