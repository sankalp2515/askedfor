import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Strong, Text, TextArea
} from '@forge/react';
import { invoke } from '@forge/bridge';

const LABEL = { ASKED: ['success', 'Asked'], REWORDED: ['success', 'Reworded'], ADDED: ['moved', 'Added'] };
const STATUS = {
  approved: ['success', 'Approved scope ready for agents'],
  pending: ['moved', 'Waiting for decisions on added lines'],
  stale: ['removed', 'Ticket changed since the check'],
  not_checked: ['default', 'Not checked']
};

function Row({ row, canEdit, busy, onDecide, checked }) {
  const [appearance, text] = row.label ? LABEL[row.label] : checked ? ['removed', 'Changed since check'] : ['default', 'Not checked'];
  const decided = row.decision === 'approved' ? 'Approved' : row.decision === 'dropped' ? 'Dropped' : null;
  return (
    <Box padding="space.100" backgroundColor={row.label === 'ADDED' && !row.decision ? 'color.background.warning' : undefined}>
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={appearance}>{text}</Lozenge>
          {decided && <Lozenge appearance={row.decision === 'approved' ? 'success' : 'default'}>{decided}</Lozenge>}
        </Inline>
        <Text>{row.text}</Text>
        {row.reason && <Text size="small" color="color.text.subtlest">{row.reason}</Text>}
        {row.label === 'ADDED' && canEdit && (
          <ButtonGroup>
            <Button spacing="compact" isDisabled={busy || row.decision === 'approved'} onClick={() => onDecide(row.hash, 'approved')}>Approve</Button>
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

  const run = async (name, payload) => {
    setBusy(true); setError(null);
    try {
      const next = await invoke(name, payload);
      setData(next);
      if (next.checkError) setError(`Not checked: ${next.checkError} Nothing was approved.`);
      return next;
    } catch (e) {
      setError(e?.message || 'Something went wrong.');
    } finally { setBusy(false); }
  };

  useEffect(() => { run('getState').then(d => d && setDraft(d.request || '')); }, []);

  if (!data && !error) return <Spinner label="Loading AskedFor" />;
  const [sAppearance, sText] = STATUS[data?.status || 'not_checked'];
  const changed = data && draft.trim() !== (data.request || '');

  return (
    <Stack space="space.200">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {data && (
        <>
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={sAppearance} isBold>{sText}</Lozenge>
            <Text size="small">{data.approvedCount} approved · {data.withheldCount} withheld</Text>
          </Inline>
          <Stack space="space.100">
            <Heading size="xsmall">Original request</Heading>
            <TextArea value={draft} isDisabled={!data.canEdit || busy} placeholder="Paste what the person actually asked for"
              onChange={e => setDraft(e.target.value)} />
            {data.canEdit && (
              <ButtonGroup>
                <Button isDisabled={busy || !changed || !draft.trim()} onClick={() => run('saveRequest', { request: draft })}>Save request</Button>
                <Button appearance="primary" isDisabled={busy || changed || !data.request} onClick={() => run('check')}>
                  {data.checkedAt ? 'Check again' : 'Check ticket'}
                </Button>
              </ButtonGroup>
            )}
            {!data.canEdit && <Text size="small">You can view this scope. Editing it needs permission to edit the issue.</Text>}
          </Stack>
          {busy && <Spinner size="small" label="Working" />}
          {data.rows.length > 0 && (
            <Stack space="space.050">
              <Heading size="xsmall">Ticket lines</Heading>
              {data.rows.map(row => (
                <Row key={row.id} row={row} canEdit={data.canEdit} busy={busy} checked={!!data.checkedAt}
                  onDecide={(hash, decision) => run('decide', { hash, decision })} />
              ))}
            </Stack>
          )}
          {data.checkedAt && <Text size="small" color="color.text.subtlest">Checked {data.checkedAt.slice(0, 16).replace('T', ' ')} UTC{data.model ? ` · ${data.model}` : ''}. Agents get this scope from the AskedFor tool <Strong>get_approved_scope</Strong>.</Text>}
        </>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
