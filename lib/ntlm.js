// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

// NTLM (NTLMv2) client messages: pure Node, no native dependencies.
// Implements only what HTTP authentication needs: Type1, Type2 parsing and Type3 (see MS-NLMP).
import { createHmac, randomBytes } from 'node:crypto';
import { md4 } from './md4.js';

const SIGNATURE = Buffer.from('NTLMSSP\0', 'latin1');

const FLAGS = {
  UNICODE: 0x00000001,
  OEM: 0x00000002,
  REQUEST_TARGET: 0x00000004,
  NTLM: 0x00000200,
  ALWAYS_SIGN: 0x00008000,
  EXTENDED_SESSIONSECURITY: 0x00080000,
  TARGET_INFO: 0x00800000,
};

const TYPE1_FLAGS =
  FLAGS.UNICODE | FLAGS.OEM | FLAGS.REQUEST_TARGET | FLAGS.NTLM | FLAGS.ALWAYS_SIGN | FLAGS.EXTENDED_SESSIONSECURITY | FLAGS.TARGET_INFO;

const TYPE3_FLAGS = FLAGS.UNICODE | FLAGS.OEM | FLAGS.NTLM | FLAGS.ALWAYS_SIGN | FLAGS.EXTENDED_SESSIONSECURITY;

// 100ns ticks since 1601-01-01, the timestamp format NTLMv2 expects.
function ntlmTimestamp(date = new Date()) {
  return BigInt(date.getTime()) * 10000n + 11644473600000000n;
}

function utf16(value) {
  return Buffer.from(String(value), 'utf16le');
}

function securityBuffer(length, offset) {
  const buffer = Buffer.alloc(8);
  buffer.writeUInt16LE(length, 0);
  buffer.writeUInt16LE(length, 2);
  buffer.writeUInt32LE(offset, 4);
  return buffer;
}

function buildNegotiateMessage() {
  const message = Buffer.alloc(40);
  SIGNATURE.copy(message, 0);
  message.writeUInt32LE(1, 8);
  message.writeUInt32LE(TYPE1_FLAGS >>> 0, 12);
  // Empty domain/workstation security buffers; the payload starts at byte 40.
  message.writeUInt32LE(40, 16);
  message.writeUInt32LE(40, 24);
  // Version 10.0 build 19041; some servers expect it when TARGET_INFO is negotiated.
  message.writeUInt8(10, 32);
  message.writeUInt8(0, 33);
  message.writeUInt16LE(19041, 34);
  message.writeUInt8(0, 36);
  message.writeUInt8(0, 37);
  message.writeUInt8(0, 38);
  message.writeUInt8(15, 39);
  return message;
}

function readSecurityBuffer(buffer, offset) {
  if (buffer.length < offset + 8) return { length: 0, offset: 0 };
  return { length: buffer.readUInt16LE(offset), offset: buffer.readUInt32LE(offset + 4) };
}

function parseChallengeMessage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 32) throw new Error('NTLM 挑战消息长度不足');
  if (!buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('NTLM 挑战消息签名不正确');
  if (buffer.readUInt32LE(8) !== 2) throw new Error('NTLM 消息类型不是挑战（2）');
  const targetName = readSecurityBuffer(buffer, 12);
  const targetInfo = readSecurityBuffer(buffer, 40);
  const targetInfoBytes =
    targetInfo.length > 0 && targetInfo.offset + targetInfo.length <= buffer.length
      ? buffer.subarray(targetInfo.offset, targetInfo.offset + targetInfo.length)
      : Buffer.alloc(0);
  return {
    flags: buffer.readUInt32LE(20),
    serverChallenge: Buffer.from(buffer.subarray(24, 32)),
    targetName: targetName.length > 0 ? buffer.subarray(targetName.offset, targetName.offset + targetName.length) : Buffer.alloc(0),
    targetInfo: Buffer.from(targetInfoBytes),
  };
}

function ntowfv2(username, password, domain) {
  const ntHash = md4(utf16(password));
  const identity = utf16(String(username).toUpperCase() + domain);
  return createHmac('md5', ntHash).update(identity).digest();
}

function buildAuthenticateMessage(challenge, options) {
  const { username, password, domain = '', workstation = '' } = options;
  if (!username) throw new Error('缺少 NTLM 用户名');
  if (!password) throw new Error('缺少 NTLM 密码');

  const clientChallenge = options.clientChallenge ? Buffer.from(options.clientChallenge) : randomBytes(8);
  if (clientChallenge.length !== 8) throw new Error('客户端挑战必须是 8 字节');
  const timestamp = options.timestamp !== undefined ? BigInt(options.timestamp) : ntlmTimestamp();

  const responseKey = ntowfv2(username, password, domain);

  // NTLMv2 challenge block: Ver/Reserved, timestamp, client challenge, reserved, target info, terminator.
  const blob = Buffer.alloc(32 + challenge.targetInfo.length);
  blob.writeUInt32LE(0x00000101, 0);
  blob.writeUInt32LE(0, 4);
  blob.writeBigUInt64LE(timestamp, 8);
  clientChallenge.copy(blob, 16);
  blob.writeUInt32LE(0, 24);
  challenge.targetInfo.copy(blob, 28);
  blob.writeUInt32LE(0, 28 + challenge.targetInfo.length);

  const ntProof = createHmac('md5', responseKey)
    .update(Buffer.concat([challenge.serverChallenge, blob]))
    .digest();
  const ntResponse = Buffer.concat([ntProof, blob]);

  const lmResponse = Buffer.concat([
    createHmac('md5', responseKey).update(Buffer.concat([challenge.serverChallenge, clientChallenge])).digest(),
    clientChallenge,
  ]);

  const domainBytes = utf16(domain);
  const userBytes = utf16(username);
  const workstationBytes = utf16(workstation);

  const payloadOffset = 72; // 64 字节固定头 + 8 字节版本号
  const lmOffset = payloadOffset;
  const ntOffset = lmOffset + lmResponse.length;
  const domainOffset = ntOffset + ntResponse.length;
  const userOffset = domainOffset + domainBytes.length;
  const workstationOffset = userOffset + userBytes.length;
  const sessionKeyOffset = workstationOffset + workstationBytes.length;

  const message = Buffer.alloc(72);
  SIGNATURE.copy(message, 0);
  message.writeUInt32LE(3, 8);
  securityBuffer(lmResponse.length, lmOffset).copy(message, 12);
  securityBuffer(ntResponse.length, ntOffset).copy(message, 20);
  securityBuffer(domainBytes.length, domainOffset).copy(message, 28);
  securityBuffer(userBytes.length, userOffset).copy(message, 36);
  securityBuffer(workstationBytes.length, workstationOffset).copy(message, 44);
  securityBuffer(0, sessionKeyOffset).copy(message, 52);
  message.writeUInt32LE(TYPE3_FLAGS >>> 0, 60);
  // Version block (8 bytes), matching Type1.
  message.writeUInt8(10, 64);
  message.writeUInt8(0, 65);
  message.writeUInt16LE(19041, 66);
  message.writeUInt8(0, 68);
  message.writeUInt8(0, 69);
  message.writeUInt8(0, 70);
  message.writeUInt8(15, 71);
  return Buffer.concat([message, lmResponse, ntResponse, domainBytes, userBytes, workstationBytes]);
}

function toAuthorization(message, kind) {
  return `${kind} ${message.toString('base64')}`;
}

export { buildNegotiateMessage, parseChallengeMessage, buildAuthenticateMessage, toAuthorization, ntlmTimestamp, FLAGS };
