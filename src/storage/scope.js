// Approval rules (docs/contracts.md §3 and §4). Pure functions, no Forge imports.
// Missing, failed or out-of-date checks never count as approval.

import { createHash } from 'node:crypto';

export const sha = text => createHash('sha256').update(String(text)).digest('hex').slice(0, 16);

export const STORAGE_PREFIX = 'askedfor:';
export const storageKey = issueId => STORAGE_PREFIX + issueId;

// Exact text, whitespace collapsed, case kept: "/Admin" and "/admin" are different lines.
const exact = text => String(text || '').replace(/\s+/gu, ' ').trim();
const bump = record => (record?.rev || 0) + 1;

// A new or changed request starts over: no classification, no decisions.
export function withRequest(record, request) {
  const text = String(request || '').trim();
  const requestHash = sha(text);
  if (record && record.requestHash === requestHash) return record;
  return { request: text, requestHash, classifiedAt: null, descriptionHash: null,
    lines: [], decisions: {}, rev: bump(record) };
}

// Clears the classification (a failed or impossible check). Decisions stay but count for nothing
// until a successful check covers their line again.
export function withoutClassification(record) {
  if (!record) return record;
  return { ...record, classifiedAt: null, descriptionHash: null, lines: [], model: null, rev: bump(record) };
}

// Store a classify() result against the lines it was run on.
export function withClassification(record, { lines, descriptionText, result, now }) {
  if (!record || result?.status !== 'ok') return withoutClassification(record);
  const byId = new Map(result.results.map(r => [r.id, r]));
  return { ...record, rev: bump(record),
    classifiedAt: now, descriptionHash: sha(descriptionText),
    lines: lines.map(l => {
      const r = byId.get(l.id);
      const row = { id: l.id, hash: l.hash, text: l.text, label: r.label, reason: r.reason };
      if (r.valueChange) row.valueChange = r.valueChange;
      return row;
    }) };
}

// Who decided is not stored: AskedFor keeps no account IDs.
// Approve needs a checked ADDED line. Drop and undo work on any checked line.
export function withDecision(record, { hash, decision, now }) {
  const line = record?.classifiedAt ? record.lines?.find(l => l.hash === hash) : null;
  if (!line) throw new Error('That line is not part of the current check. Refresh and try again.');
  if (decision === 'approved' && line.label !== 'ADDED') throw new Error('Only an added line needs approval.');
  if (decision !== 'approved' && decision !== 'dropped' && decision !== 'clear') throw new Error('Unknown decision.');
  const decisions = { ...record.decisions };
  if (decision === 'clear') delete decisions[hash];
  else decisions[hash] = { decision, at: now, text: line.text };
  return { ...record, decisions, rev: bump(record) };
}

// A decision applies only to the exact text it was made on.
export const decisionFor = (record, line) => {
  const d = record?.decisions?.[line.hash];
  return d && exact(d.text ?? line.text) === exact(line.text) ? d : null;
};

const RANK = { approved: 0, pending: 1, stale: 2, not_checked: 3 };
const worse = (a, b) => (RANK[b] > RANK[a] ? b : a);

// The checked line for a live line: same occurrence id, same hash and the same exact text.
export function checkedLineFor(record, live) {
  if (!record?.classifiedAt) return null;
  const line = record.lines?.find(l => l.id === live.id);
  return line && line.hash === live.hash && exact(line.text) === exact(live.text) ? line : null;
}

// liveLines: splitRequirements() of the live description. Returns the §4 shape minus issueKey.
export function computeScope(record, liveLines) {
  const base = { request: record?.request || '', checkedAt: record?.classifiedAt || null };
  const unchecked = () => ({ ...base, status: 'not_checked', approved: [],
    withheld: liveLines.map(l => ({ id: l.id, text: l.text, why: 'not_checked' })) });
  if (!record || !record.request || !record.classifiedAt || !record.lines?.length) return unchecked();
  if (record.requestHash !== sha(record.request)) return unchecked();
  if (!liveLines.length) return unchecked();

  const approved = [], withheld = [];
  let status = 'approved';
  for (const live of liveLines) {
    const line = checkedLineFor(record, live);
    if (!line) {
      withheld.push({ id: live.id, text: live.text, why: 'changed_since_check' });
      status = worse(status, 'stale');
      continue;
    }
    const d = decisionFor(record, live)?.decision;
    if (d === 'dropped') withheld.push({ id: live.id, text: live.text, why: 'dropped' });
    else if (line.label === 'ASKED' || line.label === 'REWORDED') approved.push({ id: live.id, text: live.text });
    else if (line.label === 'ADDED' && d === 'approved') approved.push({ id: live.id, text: live.text });
    else {
      withheld.push({ id: live.id, text: live.text, why: 'added_not_approved' });
      status = worse(status, 'pending');
    }
  }
  return { ...base, status, approved, withheld };
}
