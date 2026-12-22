# AskedFor privacy policy

Last updated: 22 December 2026

AskedFor is a Jira app built on Atlassian Forge.

## What AskedFor stores

For each work item where you use it, AskedFor keeps one record in Atlassian's Forge storage for your site:

- the original request you paste into the panel;
- the ticket lines that were checked, their labels and the short reasons;
- each approve or drop decision, its time and the text of the line.

AskedFor does not store names, email addresses or Atlassian account IDs. It does not record who made a decision.
The request and ticket text can contain personal data if someone types it there, so avoid pasting any.

## How the data is used

- To check a ticket, AskedFor sends the original request and the ticket lines to the Claude model that Atlassian hosts for
  Forge apps.
- If a site admin turns on the app's agent tool, an AI client that a user connects can ask for a ticket's scope.
  Rovo agents on your site can use the same tool.
  The app then returns the original request, the approved and withheld lines with reasons, and instructions for the agent, using
  that user's own Jira permissions.
  What the client does with the answer is covered by that client's own policy.

AskedFor has no servers of its own, sends no data to other external services, and has no advertising or tracking.
AskedFor's own code writes no log messages. Forge keeps standard technical logs, such as errors, which help us fix problems.
Site admins control Atlassian's own analytics and log sharing for the app in Atlassian Administration.

## Permissions

- `read:jira-work`: read the work item and check the user's permission to edit it.
- `storage:app`: keep the record described above.

AskedFor cannot change your Jira work items.

## Deleting data

Uninstalling the app removes its access to your site. Atlassian then handles its Forge storage under Forge's data
retention rules. To ask about deletion or anything else, open an issue at
https://github.com/sankalp2515/askedfor/issues. Issues are public, so do not include ticket content or personal data.
