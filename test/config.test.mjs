// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as config from '../lib/config.js';

const home = await mkdtemp(join(tmpdir(), 'dsh-exchange-mail-'));
process.env.EXCHANGE_MAIL_HOME = home;

after(async () => {
  delete process.env.EXCHANGE_MAIL_HOME;
  delete process.env.EXCHANGE_MAIL_PASSWORD;
  await rm(home, { recursive: true, force: true });
});

test('normalizeAccount splits DOMAIN\\user and user@domain forms', () => {
  assert.deepEqual(
    (({ username, domain }) => ({ username, domain }))(config.normalizeAccount({ username: 'CORP\\alice' })),
    { username: 'alice', domain: 'CORP' },
  );
  assert.deepEqual(
    (({ username, domain }) => ({ username, domain }))(config.normalizeAccount({ username: 'bob@example.com' })),
    { username: 'bob', domain: 'example.com' },
  );
  assert.equal(
    config.normalizeAccount({ endpoint: ' https://mail.example.com/EWS/Exchange.asmx/ ' }).endpoint,
    'https://mail.example.com/EWS/Exchange.asmx',
  );
  assert.equal(config.normalizeAccount({ insecureTls: 'yes' }).insecureTls, true);
});

test('configPath follows EXCHANGE_MAIL_HOME lazily', () => {
  const previous = process.env.EXCHANGE_MAIL_HOME;
  process.env.EXCHANGE_MAIL_HOME = join(home, 'nested');
  assert.equal(config.configPath(), join(home, 'nested', 'config.json'));
  process.env.EXCHANGE_MAIL_HOME = previous;
  assert.equal(config.configPath(), join(home, 'config.json'));
});

test('unconfigured install reports why instead of throwing', async () => {
  const account = await config.loadAccount();
  assert.equal(account.configured, false);
  assert.ok(account.problems.length > 0);
  assert.equal(account.source, 'none');
});

test('saveAccount writes 0600 config and masks the password in public data', async () => {
  const saved = await config.saveAccount({
    endpoint: 'https://mail.example.com/EWS/Exchange.asmx',
    username: 'alice',
    password: 'secret-password',
    domain: 'EXAMPLE',
    email: 'alice@example.com',
  });
  assert.equal(saved.configured, true);
  assert.equal(saved.email, 'alice@example.com');
  assert.equal(saved.source, 'file');

  const file = join(home, 'config.json');
  // Windows does not model POSIX permission bits; the mode option is a no-op there.
  if (process.platform !== 'win32') {
    const mode = (await stat(file)).mode & 0o777;
    assert.equal(mode, 0o600);
  }
  const raw = await readFile(file, 'utf8');
  assert.match(raw, /alice@example.com/);
  assert.match(raw, /"configVersion": 1/);

  const info = config.publicAccount(saved);
  assert.equal(info.maskedEmail, 'al***@example.com');
  assert.equal(info.hasPassword, true);
  assert.equal(JSON.stringify(info).includes('secret-password'), false);
});

test('plain HTTP endpoints are rejected', async () => {
  await assert.rejects(
    () =>
      config.saveAccount({
        endpoint: 'http://mail.example.com/EWS/Exchange.asmx',
        username: 'alice',
        password: 'secret-password',
        domain: 'EXAMPLE',
      }),
    (error) => error.code === 'INVALID_CONFIG',
  );
});

test('environment variables override the stored file for headless use', async () => {
  process.env.EXCHANGE_MAIL_PASSWORD = 'from-env';
  const account = await config.loadAccount();
  assert.equal(account.password, 'from-env');
  assert.equal(account.source, 'environment');
  delete process.env.EXCHANGE_MAIL_PASSWORD;
});

test('a malformed configuration file reports INVALID_CONFIG', async () => {
  const file = join(home, 'config.json');
  await writeFile(file, '{not json', 'utf8');
  await assert.rejects(() => config.loadAccount(), (error) => error.code === 'INVALID_CONFIG');
});

test('clearAccount removes the stored configuration', async () => {
  await config.clearAccount();
  const account = await config.loadAccount();
  assert.equal(account.configured, false);
  assert.equal(account.source, 'none');
});
