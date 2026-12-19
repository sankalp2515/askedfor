// Approval rules (docs/contracts.md §3 and §4). Pure functions, no Forge imports.
// Missing or failed checks never count as approval.

import { createHash } from 'node:crypto';

export const sha = text => createHash('sha256').update(String(text)).digest('hex').slice(0, 16);

export const STORAGE_PREFIX = 'askedfor:';
export const storageKey = issueId => STORAGE_PREFIX + issueId;

// A fresh record for a new or changed request. Decisions are kept: they are keyed by
// line hash, and a line only counts as approved when its classification is current.
export function withRequest(record, request) {
  const text = String(request || '').trim();
  const requestHash = sha(text);
  if (record && record.requestHash === requestHash) return record;
  return { request: text, requestHash, classifiedAt: null, descriptionHash: null,
    lines: [], decisions: {}, rev: (record?.rev || 0) + 1 };
}

// Store a classify() result against the lines it was run on.
export function withClassification(record, { lines, descriptionText, result, now }) {
  if (!record || result?.status !== 'ok') {
    return { ...record, classifiedAt: null, descriptionHash: null, lines: [] };
  }
  const byId = new Map(result.results.map(r => [r.id, r]));
  return { ...record,
    classifiedAt: now, descriptionHash: sha(descriptionText),
    lines: lines.map(l => {
      const r = byId.get(l.id);
      const row = { id: l.id, hash: l.hash, text: l.text, label: r.label, reason: r.reason };
      if (r.valueChange) row.valueChange = r.valueChange;
      return row;
    }) };
}

export function withDecision(record, { hash, decision, by, now }) {
  if (!record?.lines?.some(l => l.hash === hash && l.label === 'ADDED')) {
    throw new Error('Only a checked ADDED line can be approved or dropped.');
  }
  if (decision !== 'approved' && decision !== 'dropped' && decision !== 'clear') {
    throw new Error('Unknown decision.');
  }
  const decisions = { ...record.decisions };
  if (decision === 'clear') delete decisions[hash];
  else decisions[hash] = { decision, by, at: now };
  return { ...record, decisions };
}

const RANK = { approved: 0, pending: 1, stale: 2, not_checked: 3 };
const worse = (a, b) => (RANK[b] > RANK[a] ? b : a);

// liveLines: splitRequirements() of the live description. Returns the §4 shape minus issueKey.
export function computeScope(record, liveLines) {
  const base = { request: record?.request || '', checkedAt: record?.classifiedAt || null };
  if (!record || !record.request || !record.classifiedAt || !record.lines?.length) {
    return { ...base, status: 'not_checked', approved: [],
      withheld: liveLines.map(l => ({ id: l.id, text: l.text, why: 'not_checked' })) };
  }
  if (record.requestHash !== sha(record.request)) {
    return { ...base, status: 'not_checked', approved: [],
      withheld: liveLines.map(l => ({ id: l.id, text: l.text, why: 'not_checked' })) };
  }
  const checked = new Map(record.lines.map(l => [l.id, l]));
  const approved = [], withheld = [];
  let status = 'approved';
  for (const live of liveLines) {
    const line = checked.get(live.id);
    if (!line || line.hash !== live.hash) {
      withheld.push({ id: live.id, text: live.text, why: 'changed_since_check' });
      status = worse(status, 'stale');
      continue;
    }
    const d = record.decisions?.[live.hash]?.decision;
    if (d === 'dropped') { withheld.push({ id: live.id, text: live.text, why: 'dropped' }); continue; }
    if (line.label === 'ASKED' || line.label === 'REWORDED') {
      approved.push({ id: live.id, text: live.text });
      continue;
    }
    if (line.label === 'ADDED' && d === 'approved') approved.push({ id: live.id, text: live.text });
    else if (line.label === 'ADDED' && d === 'dropped') withheld.push({ id: live.id, text: live.text, why: 'dropped' });
    else {
      withheld.push({ id: live.id, text: live.text, why: 'added_not_approved' });
      status = worse(status, 'pending');
    }
  }
  if (!liveLines.length) status = 'not_checked';
  return { ...base, status, approved, withheld };
}
