// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createImapClient, decodeMessageId, encodeMessageId, hasAttachments, listMessages, mapMailError, resolveCustomFolders, resolveFolders } from '../lib/imap.js';
import { MailError } from '../lib/errors.js';

test('message ids round-trip and reject unknown shapes', () => {
  const id = encodeMessageId({ accountId: 'a1', folder: 'inbox', uid: 42, uidValidity: '170' });
  assert.deepEqual(decodeMessageId(id), { accountId: 'a1', folder: 'inbox', uid: 42, uidValidity: '170' });
  assert.throws(() => decodeMessageId('not-a-message'), (error) => error instanceof MailError && error.code === 'MAIL_INVALID');
  const badFolder = Buffer.from(JSON.stringify({ a: 'a1', f: 'outbox', u: 1, v: '1' })).toString('base64url');
  assert.throws(() => decodeMessageId(badFolder), (error) => error.code === 'MAIL_INVALID');
});

test('attachment detection walks nested MIME trees', () => {
  assert.equal(hasAttachments(null), false);
  assert.equal(hasAttachments({ type: 'text/plain' }), false);
  assert.equal(hasAttachments({ type: 'multipart/alternative', childNodes: [{ type: 'text/plain' }, { type: 'text/html' }] }), false);
  assert.equal(
    hasAttachments({
      type: 'multipart/mixed',
      childNodes: [
        { type: 'multipart/alternative', childNodes: [{ type: 'text/plain' }] },
        { type: 'application/pdf', disposition: 'attachment', dispositionParameters: { filename: 'a.pdf' } },
      ],
    }),
    true,
  );
  assert.equal(
    hasAttachments({
      type: 'multipart/related',
      childNodes: [{ type: 'image/png', disposition: 'inline', dispositionParameters: { filename: 'logo.png' } }],
    }),
    false,
  );
  assert.equal(hasAttachments({ type: 'application/zip', dispositionParameters: { filename: 'a.zip' } }), true);
});

test('special-use flags and provider folder names both resolve', () => {
  const gmail = resolveFolders([
    { path: '[Gmail]/Sent Mail', name: 'Sent Mail', specialUse: '\\Sent' },
    { path: '[Gmail]/Drafts', name: 'Drafts', specialUse: '\\Drafts' },
    { path: '[Gmail]/Trash', name: 'Trash', specialUse: '\\Trash' },
  ]);
  assert.deepEqual(gmail, {
    inbox: 'INBOX',
    sentitems: '[Gmail]/Sent Mail',
    drafts: '[Gmail]/Drafts',
    deleteditems: '[Gmail]/Trash',
  });

  const netease = resolveFolders([
    { path: '已发送', name: '已发送' },
    { path: '草稿箱', name: '草稿箱' },
    { path: '已删除', name: '已删除' },
  ]);
  assert.equal(netease.sentitems, '已发送');
  assert.equal(netease.drafts, '草稿箱');
  assert.equal(netease.deleteditems, '已删除');
});

test('custom inbox child folders become stable message-id folders, while special or non-selectable folders stay out', async () => {
  const folders = resolveCustomFolders([
    { path: 'INBOX', name: 'INBOX', parentPath: '', delimiter: '/', flags: new Set(), specialUse: '\\Inbox' },
    { path: 'INBOX/客户', name: '客户', parentPath: 'INBOX', delimiter: '/', flags: new Set(['\\HasNoChildren']) },
    { path: 'INBOX/回款/2026', name: '2026', parentPath: 'INBOX/回款', delimiter: '/' },
    { path: 'INBOX/Archive', name: 'Archive', parentPath: 'INBOX', delimiter: '/', flags: new Set(['\\Archive']) },
    { path: 'INBOX/Locked', name: 'Locked', parentPath: 'INBOX', delimiter: '/', flags: new Set(['\\Noselect']) },
    { path: 'Sent', name: 'Sent', parentPath: '', delimiter: '/', flags: new Set(), specialUse: '\\Sent' },
  ]);
  assert.deepEqual(folders.map((folder) => folder.name), ['客户']);
  assert.equal(folders[0].path, 'INBOX/客户');
  assert.match(folders[0].key, /^imapfolder:/);

  const id = encodeMessageId({ accountId: 'a1', folder: folders[0].key, uid: 42, uidValidity: '170' });
  assert.deepEqual(decodeMessageId(id), {
    accountId: 'a1',
    folder: folders[0].key,
    uid: 42,
    uidValidity: '170',
  });

  await assert.rejects(
    () => listMessages({ id: 'a1' }, { folder: 'outbox' }),
    (error) => error instanceof MailError && error.code === 'FOLDER_NOT_FOUND',
  );
});

test('mail errors keep their protocol code and classify common network failures', () => {
  const auth = mapMailError({ authenticationFailed: true, message: 'bad login' });
  assert.equal(auth.code, 'AUTH_FAILED');
  assert.equal(auth.status, 401);
  assert.equal(mapMailError({ code: 'ENOTFOUND', message: 'dns' }).code, 'MAIL_UNREACHABLE');
  assert.equal(mapMailError({ code: 'ETIMEDOUT', message: 'slow' }).code, 'MAIL_TIMEOUT');
  assert.equal(mapMailError({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT', message: 'cert' }).code, 'MAIL_TLS');
  assert.equal(mapMailError({ message: 'imap said no' }, 'IMAP').code, 'IMAP_ERROR');
  assert.equal(mapMailError({ message: 'smtp said no' }, 'SMTP').code, 'SMTP_ERROR');
  const known = new MailError('FOLDER_NOT_FOUND', 'missing');
  assert.equal(mapMailError(known), known);
});


test('an asynchronous socket timeout on an IMAP client is handled', () => {
  const client = createImapClient({
    imapHost: 'imap.example.com',
    imapPort: 993,
    imapSecure: true,
    email: 'alice@example.com',
    password: 'secret',
    insecureTls: false,
  });
  assert.doesNotThrow(() => {
    client.emit('error', Object.assign(new Error('Socket timeout'), { code: 'ETIMEOUT' }));
  });
  client.close();
});
