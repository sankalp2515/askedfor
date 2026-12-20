# AskedFor: setup and test guide for judges

About 10 minutes. You need a Jira Cloud site where you are a site admin (a free developer site works).

## 1. Install

1. Open the install link on the Devpost page: `INSTALL_LINK_TBD` (filled in at submission).
2. Pick your site and **Jira**, then approve. AskedFor asks for two permissions: read Jira work items
   (`read:jira-work`) and app storage (`storage:app`). Its AI check runs on Atlassian's built-in Forge
   AI; ticket text is not sent anywhere else.

## 2. Try the panel (2 minutes)

1. Create a work item in any project. Summary: `Order history export`.
2. Description, as a bullet list (this is what an AI expansion typically looks like):
   - Customers can export their order history as a CSV file
   - The export covers the last 12 months
   - Files are limited to 50 MB
   - Admins receive a weekly email summarising all exports
3. Open the work item, then open **AskedFor** from the apps buttons under the summary (Forge issue panels appear there; click it once to add the panel).
4. In **What was actually asked for**, paste:
   `Customers asked to download their order history as CSV. Keep files under 5 MB.`
   Click **Save request**, then **Check ticket**.
5. Expected:
   - The CSV line is **Asked** or **Reworded** (either way approved automatically).
   - **12 months**, **weekly admin email** are **Added** and wait for you.
   - **50 MB** is **Added** with *Value changed: request says 5 MB, ticket says 50 MB* (computed in code,
     not guessed by the AI).
   - Status: *Added lines need a decision*.
6. Click **Approve** on the 12-month line and **Drop** on the admin email. Status turns to
   *Approved scope ready for agents* once nothing is waiting.

## 3. Try the agent hand-off (5 minutes)

1. Turn on the tools: admin.atlassian.com → Apps → Sites → your site → Connected apps → **AskedFor** →
   turn on **Get approved scope**.
2. Either:
   - **Rovo:** Rovo → Create agent → Skip to manual → Tools → Add tools → Connected apps → AskedFor →
     *Get approved scope*. Publish, then ask the agent: `What may I build for <your issue key>?`
   - **Claude Code / any MCP client:** add `https://mcp.atlassian.com/forge/c3f40bc5-af61-41b3-98d7-ec42b332efa4`
     as a remote MCP server and ask `Implement <your issue key>`. The optional
     [skills/askedfor/SKILL.md](../skills/askedfor/SKILL.md) tells the agent to call the tool first.
3. Expected: `approved` holds the CSV and 12-month lines; `withheld` holds the admin email (`dropped`) and
   the 50 MB line (`added_not_approved`, unless you approved it).
4. **The key moment:** edit the 12-month line in Jira to `The export covers the last 36 months` and ask
   the agent again **without** opening AskedFor. That line is now withheld as `changed_since_check`, and the
   status is `stale`. Approval does not survive an edit nobody reviewed.

## Things you can throw at it

| Try | What happens |
|---|---|
| Empty description | "Nothing to check"; agents get nothing approved |
| More than 60 lines | Refused with a clear message; any earlier result is cleared |
| A viewer without edit rights | Can see the panel; cannot save, check or decide (server-side check) |
| Ask about an issue you cannot see | The tool answers *not found* and returns no ticket text |
| Change the original request | Check and decisions reset; agents get nothing until re-checked |
| AI unavailable or garbled reply | *Not checked*; nothing is ever approved by default |

## Known limits

- English tickets; one AI call checks up to 60 lines.
- Two people deciding on the same ticket in the same second: the later write wins (the panel re-reads
  before every save, and shows the current state after any conflict).
- AskedFor tells agents what is approved. It cannot force an agent to obey; the SKILL.md and the tool's
  `instruction` field ask it to.
