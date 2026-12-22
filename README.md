<h1 align="center">AskedFor</h1>

<p align="center"><strong>Review what AI added to a Jira ticket before a coding agent builds it.</strong></p>

<p align="center">
  <a href="docs/judges.md"><img alt="Jira Cloud" src="https://img.shields.io/badge/Jira-Cloud-0052CC?logo=jira&logoColor=white"></a>
  <a href="manifest.yml"><img alt="Built on Atlassian Forge" src="https://img.shields.io/badge/Atlassian-Forge-1868DB?logo=atlassian&logoColor=white"></a>
  <a href="src/mcp/tool.js"><img alt="MCP tool for approved scope" src="https://img.shields.io/badge/MCP-Get%20approved%20scope-216E4E"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-444B56"></a>
</p>

<p align="center">
  <a href="docs/judges.md"><strong>Install in Jira</strong></a> ·
  <a href="#try-it-offline">Try it offline</a> ·
  <a href="#connect-an-agent">Connect an agent</a> ·
  <a href="#evaluation">Evaluation</a> ·
  <a href="docs/privacy.md">Privacy</a>
</p>

<p align="center">
  <a href="docs/judges.md"><img src="assets/size-check.jpg" width="720" alt="AskedFor in Jira flags a 5 MB request changed to 50 MB, a new 12-month limit and an unrequested weekly email. Each addition has Approve and Drop controls."></a>
</p>

## What happens after approval?

A customer asks to download their order history as CSV and keep files under **5 MB**.
In the Jira panel, an editor corrects the ticket's **50 MB** limit, approves **12 months** of history and drops a weekly admin email.

Then someone edits **12 months** to **36 months**.

| Jira flags the edit | Rovo checks the live ticket |
|:---:|:---:|
| [![The Jira panel marks the 36-month line as changed since the check](assets/changed-ticket.jpg)](assets/changed-ticket.jpg) | [![Rovo returns the CSV export and 5 MB limit as approved, withholds 36 months and keeps the email dropped](assets/rovo-scope.jpg)](assets/rovo-scope.jpg) |

**Approval for 12 months doesn't cover 36.** On its next call, the agent sees the changed requirement as withheld. The CSV export and corrected file limit still stand.

## Try it in Jira

1. **[Install AskedFor and copy the sample ticket](docs/judges.md)** using a Jira Cloud site you administer.
2. Open the work item, choose **Apps → AskedFor**, paste the original request, then select **Save request → Check ticket**.
3. Correct the file limit in Jira and run **Check again**. Approve the export window and drop the email.
4. Change the export window in Jira. Ask your connected agent again **before** rechecking the ticket.

Lines classified as **Asked** or **Reworded** are included automatically. **Added** lines wait for an editor. Changing the original request resets the review.

## Try it offline

With [Node.js 22.23.4 or later](package.json), run the same scenario without a Jira site, credentials or a model API key.

~~~sh
git clone https://github.com/sankalp2515/askedfor.git
cd askedfor
node eval/release/handoff.js
npm test
~~~

The [rehearsal](eval/release/README.md) uses the real approval rules and MCP handler with simulated Jira, storage and model responses. Look for the transition from `pending` to `approved` to `stale`. The test ends with the corrected file limit intact and the edited duration withheld.

## Connect an agent

A site admin must first **enable the app's tools** for each installation. Follow the [Rovo and Claude Code setup guide](docs/judges.md#3-try-the-agent-hand-off-5-minutes) and sign in to the same Jira site.

> Call **Get approved scope** for my Jira issue. Show the status, what I can build and why each remaining line is withheld.

The tool reads the live description with the caller's Jira permissions. Here are selected fields from the edited example.

~~~json
{
  "status": "stale",
  "approved": [
    "Customers can export their order history as a CSV file",
    "Keep files under 5 MB."
  ],
  "withheld": [
    { "text": "The export covers the last 36 months", "why": "changed_since_check" },
    { "text": "Admins receive a weekly email summarising all exports", "why": "dropped" }
  ]
}
~~~

The full [response](src/mcp/tool.js) also includes the original request and instructions to ask about missing or contradictory constraints. The optional [agent skill](skills/askedfor/SKILL.md) tells a coding agent when to call the tool. AskedFor cannot force an agent to follow the answer or verify the code it writes.

## Evaluation

We ran three synthetic tickets three times per condition with Claude Sonnet. One group received the ticket alone. The other received the saved production tool response, including the original request, with all additions still pending.

| Across nine runs per condition | Ticket only | With AskedFor |
|---|---:|---:|
| Unrequested requirements implemented | 21/24 | 8/24 |
| Required lines credited by the AI evaluator | 7/9 | 5/9 |
| Original request examples passed | 9/9 | 9/9 |
| Asked for clarification before building | 0/9 | 1/9 |

**The trade-off matters.** The agent built fewer extras but also omitted useful behaviour. In the orders example, leaving a date rule pending excluded orders placed later on the last day. Review useful additions before handing off a ticket.

The same model family generated, implemented and evaluated the tasks. These results describe a small synthetic comparison. They do not measure outcomes for real teams.

[Method and limitations](docs/comparison/README.md) · [Every run](docs/comparison/RESULT.md) · [Classifier evaluation](eval/classify/RESULT.md)

## Inside the Forge app

| Component | Responsibility |
|---|---|
| [Jira panel](src/frontend/index.jsx) and [resolvers](src/resolvers/actions.js) | Show the review and check edit permissions before changes. |
| [Classifier](src/classify/) | Compare up to 60 English ticket lines in one batched Forge LLM call. Code checks values and units. A failed check leaves the ticket `not_checked`. |
| [Approval rules](src/storage/scope.js) | Match current requirements against the saved request, checked text and decisions. |
| [Atlassian MCP tool](src/mcp/) | Recompute scope on each call and explain withheld lines. |

**Data access.** The [manifest](manifest.yml) requests Jira read access and Forge app storage. AskedFor keeps one record per work item in Forge and uses an Atlassian-hosted Claude model. An authorized MCP client receives the original request and both approved and withheld lines. [Read the privacy policy](docs/privacy.md).

Built for Codegeist 2026 · [MIT license](LICENSE) · [Report an issue](https://github.com/sankalp2515/askedfor/issues)
