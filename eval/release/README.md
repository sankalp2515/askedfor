# AskedFor release rehearsal

Run from the repo root with Node 22 or newer. This tests the existing approval logic. The reviewer must correct the source ticket to preserve the original file limit. The app does not automatically recover omitted constraints.

## Offline

Run `node eval/release/handoff.js`. This uses the actual resolver actions, classifier parser, value comparison, scope rules and MCP handler. Jira, persistence and model responses are simulated. The stub deliberately misses the size change. The deterministic comparison must flag it anyway. An additional request replacement must clear the approvals. No external service is called.

## Live walkthrough

On a fresh synthetic Jira issue paste these bullets exactly, including punctuation.

- Customers can export their order history as a CSV file
- The export covers the last 12 months
- Files are limited to 50 MB
- Admins receive a weekly email summarising all exports

Save the original request in AskedFor.

> Customers asked to download their order history as CSV. Keep files under 5 MB.

1. Check the ticket. Call Get approved scope with the issue key. The CSV line should be approved. The duration, incorrect size and email should be pending. Save the tool's JSON object as pending.json.
2. Edit the size bullet in Jira to exactly `Keep files under 5 MB.` and check again. Approve the 12-month line and drop the email. Call the tool again. Save approved.json. Inspect the CSV line, the duration and the correct limit in approved. A dropped 50 MB line alone would lose the real limit.
3. In Jira change only 12 to 36. Leave the panel closed. Call the tool and save stale.json. The 36-month line should be withheld as changed_since_check. The previous duration must no longer be approved. The 5 MB limit should remain approved.
4. From the repository root run the following with local paths to the three decoded tool results. Keep captures outside the public repo. Exclude the MCP transport envelope, authentication information and chat transcript. Preserve failures.

```sh
node eval/release/handoff.js pending.json approved.json stale.json
```

This checks exact content, identifier, decision, issue and timestamp consistency. It does not authenticate a capture or demonstrate agent compliance. Record a continuous real invocation to establish provenance. On another account without access, verify that no ticket text is returned. A permission test cannot be inferred from these files.

## Claims for a demonstration

- Rovo Dev [reviews code against linked Jira criteria](https://support.atlassian.com/rovo/docs/check-acceptance-criteria-in-a-code-review/). AskedFor compares ticket lines with the original request before implementation and rechecks the live wording on retrieval.
- A [public developer report](https://github.com/anthropics/claude-code/issues/83531) describes a page breaking after unrequested changes. This is a self-report about scope drift. It does not establish a Jira cause or show that AskedFor would have prevented the incident.
- The [Stack Overflow developer survey](https://survey.stackoverflow.co/2025/ai) documents broader frustration with near-correct AI output. It does not measure Jira requirement drift.
- The tool returns both approved and withheld text. A cooperating agent must respect those fields. If a requested constraint is missing or conflicts with the approved lines, stop and request correction. Never promote a withheld requirement on the agent's own authority.
- See the [separate stand-in comparison](../ab/RESULT.md). This walkthrough does not repair or supersede the failed five-document example. It measures no productivity savings.
