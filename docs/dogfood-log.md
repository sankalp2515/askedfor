# Dogfood log (M9)

We use AskedFor on our own build tickets in the ASK project on askedfor-dev.atlassian.net. One row per real
use. Record what happened, including failures; nothing here is edited after the fact.

| Date (IST) | Ticket | Original request (short) | Lines | Added found | Approved / dropped | Agent built from scope? | What went wrong / learned |
|---|---|---|---|---|---|---|---|
| 20 Dec 17:45 | ASK-1 (judges' example) | "Customers asked to download their order history as CSV. Keep files under 5 MB." | 4 | 3 (12 months, 50 MB with value change 5 → 50 MB, weekly admin email) | 12 months approved, admin email dropped, 50 MB left pending | Not yet (MCP tool not tested) | First live run crashed: `out_namespaceObject is not a constructor` (ESM default import of @forge/resolver). Fixed in 140f4bd. Forge built-in AI (claude-sonnet-5-5) classified all 4 lines as expected. Units displayed lower case ("5 mb"); fixed in the panel. The site has only Jira Service Management, so ASK is a service space. |
