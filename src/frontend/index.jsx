import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Strong, Text, TextArea
} from '@forge/react';
import { events, invoke } from '@forge/bridge';

// units.js normalises to lower case for comparison; show storage units the usual way (5 MB).
const unitCase = v => String(v ?? '').replace(/\b([kmgtp]b)\b/gi, u => u.toUpperCase());

const LABEL = { ASKED: ['success', 'Asked'], REWORDED: ['success', 'Reworded'], ADDED: ['moved', 'Added'] };
const STATUS = {
  approved: ['success', 'Approved scope ready for agents'],
  pending: ['moved', 'Added lines need a decision'],
  stale: ['removed', 'Ticket changed since the check'],
  not_checked: ['default', 'Not checked: agents get nothing']
};
const when = iso => (iso ? iso.slice(0, 16).replace('T', ' ') + ' UTC' : '');

function Row({ row, canDecide, busy, checked, onDecide }) {
  const [appearance, text] = row.label ? LABEL[row.label]
    : checked ? ['removed', 'Changed since check'] : ['default', 'Not checked'];
  const needs = row.label === 'ADDED' && !row.decision;
  return (
    <Box padding="space.100" backgroundColor={needs ? 'color.background.warning' : undefined}>
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={appearance}>{text}</Lozenge>
          {row.decision === 'approved' && <Lozenge appearance="success" isBold>Approved</Lozenge>}
          {row.decision === 'dropped' && <Lozenge appearance="removed" isBold>Dropped</Lozenge>}
        </Inline>
        <Text>{row.text}</Text>
        {row.valueChange && (
          <Text size="small">Value changed: request says <Strong>{unitCase(row.valueChange.request)}</Strong>, ticket says <Strong>{unitCase(row.valueChange.ticket)}</Strong></Text>
        )}
        {row.reason && !row.valueChange && <Text size="small" color="color.text.subtlest">{row.reason}</Text>}
        {row.decidedAt && <Text size="small" color="color.text.subtlest">Decided {when(row.decidedAt)}</Text>}
        {canDecide && row.label && (
          <ButtonGroup>
            {row.label === 'ADDED' && (
              <Button spacing="compact" appearance="primary" isDisabled={busy || row.decision === 'approved'}
                onClick={() => onDecide(row.hash, 'approved')}>Approve</Button>
            )}
            <Button spacing="compact" isDisabled={busy || row.decision === 'dropped'} onClick={() => onDecide(row.hash, 'dropped')}>Drop</Button>
            {row.decision && <Button spacing="compact" appearance="subtle" isDisabled={busy} onClick={() => onDecide(row.hash, 'clear')}>Undo</Button>}
          </ButtonGroup>
        )}
      </Stack>
    </Box>
  );
}

const App = () => {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const turn = useRef(0); // changes when an action starts or ends, so a slower background refresh is discarded

  const run = async (name, payload) => {
    turn.current += 1;
    setBusy(true); setError(null);
    try {
      const next = await invoke(name, payload);
      setData(next);
      if (name !== 'saveRequest' && name !== 'getState' && next.checkError) {
        setError(`Not checked: ${next.checkError} Nothing is approved; try again.`);
      }
      return next;
    } catch (e) {
      // Forge prefixes resolver errors; show only our message.
      setError(String(e?.message || '').replace(/^There was an error invoking the function - /, '') || 'Something went wrong.');
      // Show the current truth after any failure, e.g. a conflict with another reviewer.
      try { setData(await invoke('getState')); } catch { /* keep the old view */ }
    } finally { turn.current += 1; setBusy(false); }
  };

  useEffect(() => { run('getState').then(d => d && setDraft(d.request || '')); }, []);

  // Jira tells the panel when the issue is edited: show the new status without a click. The draft is left alone.
  useEffect(() => {
    const subscription = events.on('JIRA_ISSUE_CHANGED', async () => {
      const started = turn.current;
      try {
        const next = await invoke('getState');
        if (turn.current === started) setData(next);
      } catch { /* keep the old view; Refresh still works */ }
    });
    return () => { subscription.then(s => s.unsubscribe()).catch(() => {}); };
  }, []);

  if (!data && !error) return <Spinner label="Loading AskedFor" />;
  if (!data) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;

  const [sAppearance, sText] = STATUS[data.status || 'not_checked'];
  const changed = draft.trim() !== (data.request || '');
  const canDecide = data.canEdit && !changed && !!data.checkedAt;
  const decide = (hash, decision) => run('decide', { hash, decision, requestHash: data.requestHash, checkedAt: data.checkedAt });

  return (
    <Stack space="space.200">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Inline space="space.100" alignBlock="center" spread="space-between">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={sAppearance} isBold>{sText}</Lozenge>
          <Text size="small">{data.approvedCount} approved · {data.withheldCount} withheld</Text>
        </Inline>
        <Button spacing="compact" appearance="subtle" isDisabled={busy} onClick={() => run('getState')}>Refresh</Button>
      </Inline>

      <Stack space="space.100">
        <Heading size="xsmall">1. What was actually asked for</Heading>
        <Text size="small" color="color.text.subtlest">Paste the original request: the message, call notes or one-liner the person gave, before anyone expanded it. Anyone who can see this issue can see it.</Text>
        <TextArea value={draft} isDisabled={!data.canEdit || busy} placeholder="e.g. Customers want to download their order history as a CSV."
          onChange={e => setDraft(e.target.value)} />
        {data.canEdit ? (
          <ButtonGroup>
            <Button isDisabled={busy || !changed || !draft.trim()} onClick={() => run('saveRequest', { request: draft })}>Save request</Button>
            <Button appearance="primary" isDisabled={busy || changed || !data.request || data.lineCount === 0 || data.tooMany}
              onClick={() => run('check')}>{data.checkedAt ? '2. Check again' : '2. Check ticket'}</Button>
          </ButtonGroup>
        ) : <Text size="small">You can view this scope. Changing it needs permission to edit the issue.</Text>}
        {changed && data.checkedAt && <Text size="small">Save the request to check again. Decisions are paused until then.</Text>}
        {data.lineCount === 0 && <Text size="small">The description is empty, so there is nothing to check yet. Just added one? Click Refresh.</Text>}
        {data.tooMany && <Text size="small">This description has {data.lineCount} lines; AskedFor checks up to 60. Split the ticket.</Text>}
      </Stack>

      {busy && <Spinner size="small" label="Working" />}

      {data.rows.length > 0 && (
        <Stack space="space.050">
          <Heading size="xsmall">3. Ticket lines</Heading>
          {data.checkedAt && data.status === 'pending' && <Text size="small">Approve or drop each added line. Agents only get approved lines.</Text>}
          {data.rows.map(row => (
            <Row key={row.id} row={row} canDecide={canDecide} busy={busy} checked={!!data.checkedAt} onDecide={decide} />
          ))}
        </Stack>
      )}

      {data.checkedAt && (
        <Text size="small" color="color.text.subtlest">Checked {when(data.checkedAt)}{data.model ? ` with ${data.model}` : ''}. Coding agents read this through the AskedFor MCP tool <Strong>Get approved scope</Strong> for {data.issueKey}; any later edit to a line withholds it automatically.</Text>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
