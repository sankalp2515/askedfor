# M4 • synthetic evaluation

10 interrupted attempts kept in interrupted/ (CLI failures, not_checked). Only interrupted processes are rescheduled. No scores for incomplete batches.
Frozen classifier, one ticket per tool-less Sonnet CLI process, no keys in input. Extended CLI deadline (500 s) for process startup, not Forge latency evidence. Raw replies under runs/. Run node eval/classify/run.js --score to reproduce.
The held set is the headline. Generated and keyed by a separate Sonnet process after detector development. Same model family as detector, no independent human ground truth. Runs repeat tickets. Grey lines excluded. Unchecked tickets fail the run.

|Set|Run|Added caught|False flags|Unchecked tickets|Unit overrides|Gate|
|---|---|---|---|---|---|---|
|clean|1|20/20|1/20|0|—|PASS|
|clean|2|20/20|1/20|0|—|PASS|
|clean|3|—|—|—|—|INCOMPLETE (1 missing)|
|hard|1|—|—|—|—|INCOMPLETE (10 missing)|
|hard|2|—|—|—|—|INCOMPLETE (10 missing)|
|hard|3|—|—|—|—|INCOMPLETE (10 missing)|
|held|1|—|—|—|—|INCOMPLETE (10 missing)|
|held|2|—|—|—|—|INCOMPLETE (10 missing)|
|held|3|—|—|—|—|INCOMPLETE (10 missing)|
