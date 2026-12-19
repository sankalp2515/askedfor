import { kvs } from '@forge/kvs';
import { storageKey } from './scope.js';

export const loadRecord = issueId => kvs.get(storageKey(issueId)).then(r => r || null);
export const saveRecord = (issueId, record) => kvs.set(storageKey(issueId), record);
