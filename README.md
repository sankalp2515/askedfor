# AskedFor

**What did the AI add that nobody approved?**

AskedFor is an Atlassian Forge app for Jira, built for Codegeist 2026.

When an AI expands a short request into a full ticket, AskedFor keeps the original request beside it and marks
every requirement as *asked for*, *reworded* or *added*. Someone who can edit the ticket approves or drops each addition.
Coding agents then ask the app's MCP server (`rovo:mcp`) for the scope. The reply contains the approved lines, the
withheld lines with a reason for each, the original request, and an instruction to build only approved work. If the
ticket changes later, the changed lines are marked withheld until someone checks them again.

AskedFor tells agents what is approved; it cannot force an agent to obey. If a limit in the original request is missing
from the approved lines, the tool tells the agent to stop and ask instead of guessing.

## How it works

| Part | Where | What it does |
|---|---|---|
| Issue panel | `src/frontend`, `src/resolvers` | Save the original request, run the check, approve or drop added lines. Only issue editors can change scope. |
| Check | `src/classify` | Splits the description into lines, one batched Forge LLM call labels them all (retried at most once if the call fails or the output is invalid), and a code check catches changed values and units (5 MB → 50 MB). Any failure means *not checked*, never approved. |
| Approval rules | `src/storage` | One record per issue in Forge storage. A decision applies only to the exact line text and request it was made on. |
| MCP tool | `src/mcp` | `get-approved-scope` re-reads the live ticket as the calling user and returns `approved` lines, `withheld` lines with reasons, the original `request`, an `instruction` for the agent and a status: `approved`, `pending`, `stale` or `not_checked`. |
| Agent skill | `skills/askedfor/SKILL.md` | Tells Claude Code, Codex and other agents to call the tool first and build only approved lines. |

## Where the data goes

AskedFor has no servers of its own. Requests, checked lines and decisions are kept in Forge storage, and the check uses a Claude
model that Atlassian hosts. If a site admin turns on the agent tool, an external MCP client that a user has authorized receives
the scope reply described above, including the original request and withheld lines. See [docs/privacy.md](docs/privacy.md).

## Does it help?

A small synthetic test: three tickets, three runs each, with and without AskedFor.

| | Unrequested lines built | Required lines built (blind judge) | Examples of the original request passed |
|---|---|---|---|
| Ticket only | 21 of 24 | 7 of 9 | 9 of 9 |
| With AskedFor | 8 of 24 | 5 of 9 | 9 of 9 |

The agent built fewer unrequested lines, but also fewer lines our key counts as required. The method, every run and the
reasons are in [docs/comparison](docs/comparison/README.md).

## Try it

- Judges: [docs/judges.md](docs/judges.md) (install, a 2-minute panel test and the agent hand-off).
- Developers: `npm install`, `npm test` (offline tests with a fake Jira and model), `forge deploy`, `forge install`.

## License

MIT
