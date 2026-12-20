# Scope handoff experiment

Run from the project root using Node 22 and an already authenticated Claude CLI.

- node eval/ab/expand.js generates only missing synthetic ticket expansions.
- Freeze key.json before building. Cover every bullet by one-based position. Count extra requirements only where a distinct unrequested behavior is testable. Exclude ambiguous mechanics. Preserve required behavior as a guardrail.
- node eval/ab/standin.js creates the explicitly marked temporary substitute. Inspect failures before proceeding.
- node eval/ab/run.js runs both arms. Add --score to reproduce counts without CLI calls.
- When M6 is live, capture actual get_approved_scope responses for these same tickets as live/{search,orders,recent}.json with {"source":"get_approved_scope","scope":...}. Review for private data before committing. Run node eval/ab/run.js --live to build fresh arms, then --live --score. Keep stand-in observations separate.
- Do not credit a reduction if the agent also loses the requested functionality. Inspect raw judgments for partial implementation or accidental behavior. No claim of a universal effect or enforcing agent compliance.

After reviewing the saved code for safety, run node eval/ab/check.js (or add --live) on Node with permission support. This supplemental check executes saved functions on ordinary examples of the original requests. It reports missing runs explicitly. Do not treat partial results as a final comparison. The precommitted key and blind judgment remain separate.

### Interpretation note before the recent-documents runs

Both orders B judges used the unrequested UTC policy from bullet 3 when grading the requested inclusive range in bullet 1. Both built functions pass the simple date-only example, which does not exercise time-zone boundaries. The second B review also disagrees with its own explanation for excluded bullet 6. Retain the original judgments and key. Show both static counts and executed examples, and avoid claiming preservation of every requested behavior. Generated implementations are compared, not production deployments.

### Completed stand-in comparison

The recent-documents request explicitly asks for five. The offline classifier withheld the mixed bullet containing the default of five along with new input options. The remaining approved bullet refers to an undefined count. Although the scope object retains the request, the builder sees only approved lines. Both B functions returned all six input documents. The first B judge credited the required sorting and slicing bullet while correctly rejecting the separate default. The frozen key therefore misses a real failure. See [executed examples](standin-checks.json) and [scope](standin/recent.json).

Do not claim a win from fewer extras. A reviewer should check that approved lines preserve explicit limits before handoff. Keep the live comparison protocol unchanged. After check.js, rerun run.js --score with the same mode to include the example results in RESULT.md.
