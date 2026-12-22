# AskedFor: shared contracts (frozen 20 Dec 2026)

Claude and Codex build in parallel against these. Change one only by writing the change in `hack/STATE.md`
and getting the other agent's OK; never change it silently.

## Code rules for every file

- Plain JavaScript ES modules (`.js`, `export`/`import`), Node 22. No TypeScript build step.
- `src/classify/` has **no runtime dependencies** and no Forge imports. The LLM is injected, so it can be
  tested offline. Tests use the built-in `node:test` runner: `node --test test/`.
- Claude owns `package.json`. If Codex needs a package, ask in `hack/STATE.md`.

## 1. Input: ticket text → requirement lines (`src/classify/split.js`, Codex)

Claude converts the Jira description (ADF) to plain text first, keeping one list item or paragraph per line,
and passes that text in.

```js
export function splitRequirements(text) // => Line[]
// Line = { id: string, index: number, text: string, hash: string }
```

- Each requirement is one bullet, one numbered item or one sentence of a paragraph. Headings and blank lines are
  not requirements.
- `hash` = first 16 hex characters of the SHA-256 of the normalised text (trimmed, whitespace collapsed,
  lower-cased, leading bullet or number removed). Use `node:crypto`.
- `id` = `"r-" + hash`, plus `"-2"`, `"-3"` … for repeats of the same text. The id stays the same across runs
  as long as the line's text is unchanged.

## 2. Classification (`src/classify/classify.js`, Codex)

```js
export async function classify({ request, lines }, { llm, deadlineMs = 20000 }) // => Result
// llm: async (messages: {role:'system'|'user'|'assistant', content:string}[]) => string
//      Claude passes a wrapper around @forge/llm chat(); tests pass a stub.
// Result = {
//   status: 'ok' | 'not_checked',
//   results: { id, label: 'ASKED' | 'REWORDED' | 'ADDED', reason: string,
//              valueChange?: { request: string, ticket: string } }[],
//   model?: string, error?: string
// }
```

- ASKED: the request states it. REWORDED: the request states it in other words or other units of the same
  value. ADDED: a behaviour, rule, limit, feature or constraint the request does not state.
- **Value changes are found in code, not by the model.** Extract numbers with units (time, size, count, money,
  percent) from the request and from each line, then convert them to base units. If a line names a quantity the
  request also names but with a different value, the label is ADDED and `valueChange` is filled in (48 h vs
  "one and a half days" is a change; 20 min vs 1,200 s is not).
- One LLM call for all lines (at most 60 lines). Strict JSON parse: take the last complete `{...}` object, and
  every input id must appear exactly once. On a bad reply, retry once if there is time before `deadlineMs`.
  Otherwise return `status: 'not_checked'` and no results. **Never guess a label.**
- `reason` is one short sentence a PM can read.

## 3. Storage and approval rules (`src/storage/`, Claude)

Each issue has one record in Forge storage under the key `askedfor:<issueId>`:

```js
{ request: string, requestHash: string,
  classifiedAt: string, descriptionHash: string,        // at the time of classification
  lines: { id, hash, text, label, reason, valueChange? }[],
  decisions: { [lineHash]: { decision: 'approved' | 'dropped', by: accountId, at: iso } } }
```

- Approved scope = the ASKED and REWORDED lines, plus the ADDED lines with an `approved` decision for the line's
  current hash.
- A changed line has a new hash, so it has no decision: it is withheld until someone approves it again.
- A changed request (a new `requestHash`) clears the classification: status becomes `not_checked`.

## 4. MCP tool (`src/mcp/`, Claude)

`get_approved_scope({ issueKey })` runs as the calling user, re-reads the live description, re-splits it and
returns:

```js
{ issueKey, status: 'approved' | 'pending' | 'stale' | 'not_checked',
  approved: { id, text }[],        // the only lines an agent may build
  withheld: { id, text, why: 'added_not_approved' | 'dropped' | 'changed_since_check' | 'not_checked' }[],
  request: string, checkedAt: string | null,
  instruction: string,             // what the agent must do for this status
  error?: string }
```

- `approved`: every line has been checked and no added line is waiting for a decision.
- `pending`: one or more added lines have no decision yet.
- `stale`: the live description has lines that were not in the last check.
- `not_checked`: no request was captured, the request has changed, or the check failed.
- A missing request or a failed check never counts as approval.
- If a constraint in `request` is missing from `approved` or contradicted by it, the agent stops and asks. Withheld
  lines are never promoted automatically (22 Dec).

## 5. A/B evidence (`eval/ab/`, Codex)

- Requests: at least 3 short requests. Ticket text comes from real Rovo or Claude expansions saved under
  `eval/ab/tickets/`, with their source and date recorded.
- Arm A gives the coding agent the raw ticket. Arm B gives it AskedFor's approved scope: the output of the live
  MCP tool once M6 works, and before that a stored stand-in file that is clearly marked as one.
- At least 2 runs per arm per request, in throwaway folders.
- Unrequested features are counted against an answer key written **before** the runs. The counting is done by
  a script plus a blind judge. Raw outputs are kept.
- `eval/ab/RESULT.md` gives the counts, the runs, and what the test cannot show.
