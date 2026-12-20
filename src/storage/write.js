import { storageKey } from './scope.js';

// Forge KVS defaults to last-write-wins. Serialize the final revision check and
// write across resolver instances. Jira and model calls never hold this key.
export function makeSaveRecord(store) {
  return async (issueId, next) => {
    const key = storageKey(issueId);
    const lock = key + ':writing';
    // Longer than a panel invocation. Expiry is only a crash fallback.
    try {
      await store.set(lock, { rev:next.rev }, {
        keyPolicy:'FAIL_IF_EXISTS', ttl:{unit:'MINUTES', value:2}
      });
    } catch (cause) {
      throw new Error('Cannot reserve this scope for editing. Refresh and retry.', {cause});
    }
    try {
      const current = await store.get(key);
      if (next.rev !== (current?.rev ?? 0) + 1) {
        throw Object.assign(new Error('Scope changed before saving. Refresh and retry.'), {code:'CONFLICT'});
      }
      await store.set(key, next);
    } finally {
      await store.delete(lock);
    }
  };
}
