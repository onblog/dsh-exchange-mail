// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { md4 } from '../lib/md4.js';
import { buildNegotiateMessage, parseChallengeMessage, buildAuthenticateMessage } from '../lib/ntlm.js';

// Build a synthetic Type2 message so the tests never carry a real challenge
// captured from a production server.
function buildChallenge({ server = 'MAIL01', domain = 'EXAMPLE', serverChallenge = '1122334455667788' } = {}) {
  const av = (id, bytes) => {
    const pair = Buffer.alloc(4 + bytes.length);
    pair.writeUInt16LE(id, 0);
    pair.writeUInt16LE(bytes.length, 2);
    bytes.copy(pair, 4);
    return pair;
  };
  const targetInfo = Buffer.concat([
    av(1, Buffer.from(server, 'utf16le')),
    av(2, Buffer.from(domain, 'utf16le')),
    av(4, Buffer.from('example.com', 'utf16le')),
    av(7, Buffer.from('5e3b137db387dd01', 'hex')),
    Buffer.alloc(4),
  ]);
  const targetName = Buffer.from(domain, 'utf16le');
  const header = Buffer.alloc(48);
  Buffer.from('NTLMSSP\0', 'latin1').copy(header, 0);
  header.writeUInt32LE(2, 8);
  header.writeUInt16LE(targetName.length, 12);
  header.writeUInt16LE(targetName.length, 14);
  header.writeUInt32LE(48, 16);
  header.writeUInt32LE(0x02898205, 20);
  Buffer.from(serverChallenge, 'hex').copy(header, 24);
  header.writeUInt16LE(targetInfo.length, 40);
  header.writeUInt16LE(targetInfo.length, 42);
  header.writeUInt32LE(48 + targetName.length, 44);
  return Buffer.concat([header, targetName, targetInfo]);
}

test('MD4 matches the RFC 1320 test vectors', () => {
  assert.equal(md4(Buffer.from('')).toString('hex'), '31d6cfe0d16ae931b73c59d7e0c089c0');
  assert.equal(md4(Buffer.from('abc')).toString('hex'), 'a448017aaf21d8525fc10ae87aa6729d');
  assert.equal(
    md4(Buffer.from('12345678901234567890123456789012345678901234567890123456789012345678901234567890')).toString('hex'),
    'e33b4ddc9c38f2199c3e7b164fcc0536',
  );
});

test('NTOWFv2 matches an independent implementation', () => {
  const ntHash = md4(Buffer.from('secret', 'utf16le'));
  assert.equal(ntHash.toString('hex'), '878d8014606cda29677a44efa1353fc7');
  const key = createHmac('md5', ntHash).update(Buffer.from('ALICEEXAMPLE', 'utf16le')).digest();
  assert.equal(key.toString('hex'), '512c91b5c22f94bf5d813adaf60cd7ad');
});

test('Type1 advertises UNICODE, NTLM and extended session security', () => {
  const message = buildNegotiateMessage();
  assert.equal(message.length, 40);
  assert.equal(message.subarray(0, 8).toString('latin1'), 'NTLMSSP\0');
  assert.equal(message.readUInt32LE(8), 1);
  assert.ok(message.readUInt32LE(12) & 0x200);
  assert.ok(message.readUInt32LE(12) & 0x00080000);
});

test('Type2 parsing exposes the challenge and target info', () => {
  const challenge = parseChallengeMessage(buildChallenge());
  assert.equal(challenge.serverChallenge.toString('hex'), '1122334455667788');
  assert.equal(challenge.flags, 0x02898205);
  assert.ok(challenge.targetInfo.includes(Buffer.from('EXAMPLE', 'utf16le')));
});

test('Type3 security buffers point at real data', () => {
  const challenge = parseChallengeMessage(buildChallenge());
  const type3 = buildAuthenticateMessage(challenge, {
    username: 'alice',
    password: 'secret',
    domain: 'EXAMPLE',
    clientChallenge: Buffer.alloc(8, 0xaa),
    timestamp: 17652672851234567n,
  });

  assert.equal(type3.subarray(0, 8).toString('latin1'), 'NTLMSSP\0');
  assert.equal(type3.readUInt32LE(8), 3);

  const section = (offset) => {
    const length = type3.readUInt16LE(offset);
    const start = type3.readUInt32LE(offset + 4);
    return type3.subarray(start, start + length);
  };
  assert.equal(section(28).toString('utf16le'), 'EXAMPLE');
  assert.equal(section(36).toString('utf16le'), 'alice');
  assert.equal(section(12).length, 24);

  const nt = section(20);
  assert.ok(nt.length > 16 + challenge.targetInfo.length);
  assert.equal(nt.readUInt32LE(16), 0x00000101);
  assert.equal(nt.subarray(32, 40).toString('hex'), 'aaaaaaaaaaaaaaaa');
  assert.equal(nt.readBigUInt64LE(24), 17652672851234567n);
});

test('missing credentials and malformed challenges are rejected', () => {
  assert.throws(() => parseChallengeMessage(Buffer.alloc(4)), /长度不足/);
  const challenge = parseChallengeMessage(buildChallenge());
  assert.throws(() => buildAuthenticateMessage(challenge, { username: '', password: 'x' }), /缺少 NTLM 用户名/);
  assert.throws(() => buildAuthenticateMessage(challenge, { username: 'u', password: '' }), /缺少 NTLM 密码/);
});
