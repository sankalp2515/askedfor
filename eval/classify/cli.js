import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function sonnet(prompt) {
  const cwd = await mkdtemp(join(tmpdir(), 'askedfor-'));
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn('claude', ['-p','--model','sonnet','--tools','','--no-session-persistence'],
        {cwd, windowsHide:true, timeout:240000});
      let raw = '';
      child.stdout.setEncoding('utf8').on('data', s => { raw += s; });
      child.stderr.resume();
      child.on('error', reject);
      child.stdin.on('error', reject);
      child.on('close', code => code === 0 ? resolve(raw.trim()) : reject(new Error('CLI exit '+code+' '+raw.slice(0,180))));
      child.stdin.end(prompt);
    });
  } finally { await rm(cwd, {recursive:true, force:true}); }
}

export async function pool(jobs, concurrency = 4) {
  const pending = jobs.values();
  await Promise.all(Array.from({length:concurrency}, async () => {
    for (const job of pending) await job();
  }));
}
