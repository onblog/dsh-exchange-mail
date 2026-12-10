// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

// MD4 (RFC 1320) in plain JavaScript: NTLMv2 needs it for the NT hash.
// Node's OpenSSL 3 build no longer ships MD4, and the plugin should stay dependency-free.
const SHIFTS1 = [3, 7, 11, 19];
const SHIFTS2 = [3, 5, 9, 13];
const SHIFTS3 = [3, 9, 11, 15];

function rotl(value, bits) {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

function add(...values) {
  let sum = 0;
  for (const value of values) sum = (sum + (value >>> 0)) >>> 0;
  return sum;
}

function md4(input) {
  const data = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const bitLength = data.length * 8;
  const paddedLength = (((data.length + 8) >> 6) + 1) * 64;
  const padded = Buffer.alloc(paddedLength);
  data.copy(padded);
  padded[data.length] = 0x80;
  padded.writeUInt32LE(bitLength >>> 0, paddedLength - 8);
  padded.writeUInt32LE(Math.floor(bitLength / 0x100000000), paddedLength - 4);

  let a = 0x67452301;
  let b = 0xefcdab89;
  let c = 0x98badcfe;
  let d = 0x10325476;
  const x = new Uint32Array(16);

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) x[i] = padded.readUInt32LE(offset + i * 4);
    const aa = a;
    const bb = b;
    const cc = c;
    const dd = d;

    // Round 1: F(x,y,z) = (x & y) | (~x & z)
    for (let i = 0; i < 16; i += 1) {
      const k = i;
      const shift = SHIFTS1[i % 4];
      const f = (b & c) | (~b & d);
      const temp = rotl(add(a, f, x[k]), shift);
      a = d;
      d = c;
      c = b;
      b = temp;
    }

    // Round 2: G(x,y,z) = (x & y) | (x & z) | (y & z)
    for (let i = 0; i < 16; i += 1) {
      const k = (i % 4) * 4 + Math.floor(i / 4);
      const shift = SHIFTS2[i % 4];
      const g = (b & c) | (b & d) | (c & d);
      const temp = rotl(add(a, g, x[k], 0x5a827999), shift);
      a = d;
      d = c;
      c = b;
      b = temp;
    }

    // Round 3: H(x,y,z) = x ^ y ^ z
    for (let i = 0; i < 16; i += 1) {
      const k = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15][i];
      const shift = SHIFTS3[i % 4];
      const h = b ^ c ^ d;
      const temp = rotl(add(a, h, x[k], 0x6ed9eba1), shift);
      a = d;
      d = c;
      c = b;
      b = temp;
    }

    a = add(a, aa);
    b = add(b, bb);
    c = add(c, cc);
    d = add(d, dd);
  }

  const digest = Buffer.alloc(16);
  digest.writeUInt32LE(a, 0);
  digest.writeUInt32LE(b, 4);
  digest.writeUInt32LE(c, 8);
  digest.writeUInt32LE(d, 12);
  return digest;
}

export { md4 };
