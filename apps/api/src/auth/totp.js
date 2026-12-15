"use strict";
// TOTP (RFC 6238) me HMAC-SHA1, 6 shifra, hap 30s, i përputhshëm me Google Authenticator.
const { createHmac, randomBytes, timingSafeEqual } = require("node:crypto");

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(text) {
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Base32 i pavlefshëm");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateSecret() {
  return base32Encode(randomBytes(20));
}

function codeAt(secret, counter) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secret))
    .update(message)
    .digest();
  const offset = hmac[hmac.length - 1] & 15;
  const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

// Pranon ±1 hap (30s) për mospërputhje të orës.
function verifyTotp(secret, code, now = Date.now()) {
  if (!secret || !/^\d{6}$/.test(code ?? "")) return false;
  const counter = Math.floor(now / 30000);
  let valid = false;
  for (const step of [-1, 0, 1]) {
    const expected = Buffer.from(codeAt(secret, counter + step));
    if (timingSafeEqual(expected, Buffer.from(code))) valid = true;
  }
  return valid;
}

function otpauthUri(secret, email, issuer = "Shkolla Digjitale ERP") {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

module.exports = {
  base32Encode,
  base32Decode,
  generateSecret,
  codeAt,
  verifyTotp,
  otpauthUri,
};
