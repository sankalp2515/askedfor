import { storageKey } from './scope.js';

// Forge KVS defaults to last-write-wins. Serialize the final revision check and
// write across resolver instances. Jira and model calls never hold this key.
const RESERVE = { keyPolicy: 'FAIL_IF_EXISTS', ttl: { unit: 'MINUTES', value: 2 } };

// Forge deletes expired keys asynchronously (up to 48 hours later), so an invocation that died
// while holding the reservation would block the ticket long after the TTL. Its expiry is checked here.
async function clearExpired(store, lock, now) {
  const held = await store.get(lock, { metadataFields: ['EXPIRE_TIME'] });
  const expires = Date.parse(held?.expireTime);
  if (!Number.isFinite(expires) || expires > now()) return false;
  await store.delete(lock);
  return true;
}

export function makeSaveRecord(store, now = Date.now) {
  return async (issueId, next) => {
    const key = storageKey(issueId);
    const lock = key + ':writing';
    const reserve = () => store.set(lock, { rev: next.rev }, RESERVE);
    try {
      await reserve().catch(async cause => {
        if (!(await clearExpired(store, lock, now))) throw cause;
        await reserve();
      });
    } catch (cause) {
      throw new Error('Cannot reserve this scope for editing. Refresh and retry.', { cause });
    }
    try {
      const current = await store.get(key);
      if (next.rev !== (current?.rev ?? 0) + 1) {
        throw Object.assign(new Error('Scope changed before saving. Refresh and retry.'), { code: 'CONFLICT' });
      }
      await store.set(key, next);
    } finally {
      // The outcome above is already decided. A reservation that cannot be released expires instead.
      await store.delete(lock).catch(() => {});
    }
  };
}
