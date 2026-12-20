# Scope handoff experiment

Run from the project root using Node 22 and an already authenticated Claude CLI.

- node eval/ab/expand.js generates only missing synthetic ticket expansions.
- Freeze key.json before building. Cover every bullet by one-based position. Count extra requirements only where a distinct unrequested behavior is testable. Exclude ambiguous mechanics. Preserve required behavior as a guardrail.
- node eval/ab/standin.js creates the explicitly marked temporary substitute. Inspect failures before proceeding.
- node eval/ab/run.js runs both arms. Add --score to reproduce counts without CLI calls.
- When M6 is live, capture actual get_approved_scope responses for these same tickets as live/{search,orders,recent}.json with {"source":"get_approved_scope","scope":...}. Review for private data before committing. Run node eval/ab/run.js --live to build fresh arms, then --live --score. Keep stand-in observations separate.
- Do not credit a reduction if the agent also loses the requested functionality. Inspect raw judgments for partial implementation or accidental behavior. No claim of a universal effect or enforcing agent compliance.

After reviewing the saved code for safety, run node eval/ab/check.js (or add --live) on Node with permission support. This supplemental check executes saved functions on ordinary examples of the original requests. It reports missing runs explicitly. Do not treat partial results as a final comparison. The precommitted key and blind judgment remain separate.
