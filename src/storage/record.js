import { kvs } from '@forge/kvs';
import { storageKey } from './scope.js';
import { makeSaveRecord } from './write.js';

export const loadRecord = issueId => kvs.get(storageKey(issueId)).then(r => r || null);
export const saveRecord = makeSaveRecord(kvs);
