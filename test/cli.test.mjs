// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/mail.mjs', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const home = await mkdtemp(join(tmpdir(), 'dsh-exchange-mail-cli-'));

after(async () => {
  await rm(home, { recursive: true, force: true });
});

function run(args, extraEnv = {}, options = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    timeout: 10000,
    input: '',
    ...options,
    env: {
      ...process.env,
      EXCHANGE_MAIL_HOME: home,
      LANG: 'en_US.UTF-8',
      LC_ALL: '',
      DSH_LANGUAGE: '',
      EXCHANGE_MAIL_PASSWORD: '',
      ...extraEnv,
    },
  });
}

test('--version prints the manifest version', () => {
  const result = run(['--version']);
  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), `dsh-exchange-mail ${manifest.version}`);
});

test('--help follows --lang', () => {
  const english = run(['--help', '--lang', 'en']);
  assert.equal(english.status, 0);
  assert.match(english.stdout, /Usage: node mail\.mjs/);

  const chinese = run(['--help', '--lang', 'zh']);
  assert.equal(chinese.status, 0);
  assert.match(chinese.stdout, /用法：node mail\.mjs/);
});

test('config works without an account and never emits a password', () => {
  const result = run(['config', '--json']);
  assert.equal(result.status, 0);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.configured, false);
  assert.equal(payload.source, 'none');
  assert.equal('password' in payload, false);
});

test('setup rejects plain HTTP before verifying', () => {
  const result = run(['setup', '--endpoint', 'http://mail.example.com/EWS/Exchange.asmx', '--username', 'alice', '--domain', 'EXAMPLE', '--password-stdin'], {}, { input: 'secret' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /INVALID_CONFIG/);
});

test('a missing password fails with a readable error', () => {
  const result = run(['setup', '--endpoint', 'https://mail.example.com/EWS/Exchange.asmx', '--username', 'alice']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /password/i);
});

test('--json errors stay machine-readable', () => {
  const result = run(['setup', '--json']);
  assert.equal(result.status, 1);
  const payload = JSON.parse(result.stderr.trim());
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'MISSING_PASSWORD');
});
