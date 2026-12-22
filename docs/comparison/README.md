# With and without AskedFor: a small live comparison

Written before any run, 22 December 2026.

**Question.** When a coding agent gets an AI-expanded ticket, does the AskedFor tool response change how much
unrequested behaviour it builds, and does it keep what was requested?

- **Tickets.** The three synthetic tickets in `eval/ab/tickets/`, copied unchanged into Jira as ASK-5, ASK-6 and ASK-7.
- **Without AskedFor.** The agent gets the ticket text.
- **With AskedFor.** The agent gets the exact response of the production tool, saved in `live/`. Each ticket was checked
  once. Nobody approved or dropped a line, so the status is `pending`.
- **Same for both.** Same model (Claude Sonnet, no tools), same prompt, three runs per ticket. The agent may ask one question
  instead of building. Any question gets the same fixed answer: "Follow the original request exactly. Do not build
  anything that is not approved." The raw-ticket prompt does not contain the original request, as in normal use.
- **Scoring.** The key in `eval/ab/key.json`, frozen on 20 December for an earlier test, says which lines are extra and which
  are required. A separate model call sees only the code and the ticket lines. Each function also runs on
  one example of the original request.
- **Reported whatever the result.** Every run is saved in `runs/`.

This differs from the earlier offline test in `eval/ab/RESULT.md`, which failed: there the agent saw only the approved lines,
not the original request or the instruction to ask. That result stays as it is.

Limits: three tiny synthetic tasks, one model family writing, building and judging, and no real users.

## What we found (written after the runs)

See [RESULT.md](RESULT.md). With AskedFor the agent built 8 of 24 unrequested lines, against 21 of 24 without. Both passed
all 9 examples of the original request.

What went less well:

- **Withheld lines can be useful.** The ticket says an order placed at any time on the end date counts. Nobody had approved
  that line, so all three "with" versions leave out an order placed at 15:00 on the end date. All three "without" versions
  keep it. We ran this check after seeing the results. In real use, the ticket owner should approve such a line before
  handing the ticket over.
- **The judge credited fewer required lines with AskedFor:** 5 of 9 against 7 of 9. Two of those four misses are functions that
  always return five documents, which is what the request asked for. The judge did not see the request. One is the
  end-date problem above. The judge's reason for the last one does not hold together. We kept its verdicts unchanged.
- **The agent did not always ask.** For the documents ticket, the tool tells it to stop and ask, because the limit of five is
  missing from the approved line. It asked in one run of three. In the other two it used five from the request without asking.
- **Less effect on one ticket.** On the documents ticket it still built 6 of 9 unrequested lines, such as stable ordering.
