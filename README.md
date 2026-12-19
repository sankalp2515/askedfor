# AskedFor

**What did the AI add that nobody approved?**

AskedFor is an Atlassian Forge app for Jira, built for Codegeist 2026.

When an AI expands a short request into a full ticket, AskedFor keeps the original request beside it and marks
every requirement as *asked for*, *reworded* or *added*. The author approves or drops each addition in one pass.
Coding agents then read only the approved version through the app's MCP server (`rovo:mcp`), so they build what
was asked for and nothing else. If the ticket changes later, the changed lines need approval again.

Status: in development (December 2026).

## License

MIT
