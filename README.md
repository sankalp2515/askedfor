# AskedFor

**What did the AI add that nobody approved?**

AskedFor is an Atlassian Forge app for Jira, built for Codegeist 2026.

When an AI expands a short request into a full ticket, AskedFor keeps the original request beside it and marks
every requirement as *asked for*, *reworded* or *added*. The author approves or drops each addition in one pass.
Coding agents then read only the approved version through the app's MCP server (`rovo:mcp`), with
instructions to build only that. If the ticket changes later, the changed lines are withheld until someone checks
them again.

AskedFor tells agents what is approved; it cannot force an agent to obey. If a limit in the original request is missing
from the approved lines, the tool tells the agent to stop and ask instead of guessing.

## How it works

| Part | Where | What it does |
|---|---|---|
| Issue panel | `src/frontend`, `src/resolvers` | Save the original request, run the check, approve or drop added lines. Only issue editors can change scope. |
| Check | `src/classify` | Splits the description into lines, one Forge LLM call labels each line, and a code check catches changed values and units (5 MB → 50 MB). Any failure means *not checked*, never approved. |
| Approval rules | `src/storage` | One record per issue in Forge storage. A decision applies only to the exact line text and request it was made on. |
| MCP tool | `src/mcp` | `get-approved-scope` re-reads the live ticket as the calling user and returns `approved` and `withheld` lines with a status: `approved`, `pending`, `stale` or `not_checked`. |
| Agent skill | `skills/askedfor/SKILL.md` | Tells Claude Code, Codex and other agents to call the tool first and build only approved lines. |

## Try it

- Judges: [docs/judges.md](docs/judges.md) (install, a 2-minute panel test and the agent hand-off).
- Developers: `npm install`, `npm test` (offline tests with a fake Jira and model), `forge deploy`, `forge install`.

## License

MIT
