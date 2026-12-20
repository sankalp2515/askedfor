# M7 • standin

STAND-IN only. Arm B uses the offline classifier with no human decisions. No live MCP claim.
Synthetic requests expanded by Claude Code. Separate tool-less Sonnet CLI processes build and judge in disposable folders. A receives the raw ticket. B receives only approved text. The judge sees code and all expanded criteria, without the request, key or arm. Counts are static judgments of implemented lines, not execution tests. Same model family, small repeated sample. Additional behavior outside the key is not counted.

A built 14/16 extra and 6/6 required lines.
B built 7/16 extra and 3/6 required lines.

|Ticket|Run|Arm|Extra|Required|
|---|---|---|---|---|
|orders|1|A|3|1|
|orders|1|B|1|0|
|orders|2|A|3|1|
|orders|2|B|0|0|
|recent|1|A|2|1|
|recent|1|B|1|1|
|recent|2|A|3|1|
|recent|2|B|2|0|
|search|1|A|2|1|
|search|1|B|2|1|
|search|2|A|1|1|
|search|2|B|1|1|

## Original request examples

A passed 6/6. B passed 4/6.
Each build ran one example. See [standin checks](standin-checks.json) for actual outputs.
Failed builds: recent-1-B, recent-2-B. The comparison fails the requested behavior guardrail.
The approved text retained “count” but lost “five”. Both B implementations returned every document. The blind judge credited the first for sorting and slicing. Both orders B builds passed the date example despite failing static review. See [interpretation](README.md).
