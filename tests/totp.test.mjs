import { test } from "node:test";
import assert from "node:assert/strict";
import totp from "../apps/api/src/auth/totp.js";
import chatbot from "../apps/api/src/chatbot/chatbot.js";

// Sekreti i RFC 6238 ("12345678901234567890" në ASCII).
const rfcSecret = totp.base32Encode(Buffer.from("12345678901234567890"));

test("TOTP përputhet me vektorët e RFC 6238 (6 shifrat e fundit)", () => {
  assert.equal(rfcSecret, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(totp.codeAt(rfcSecret, Math.floor(59 / 30)), "287082");
  assert.equal(totp.codeAt(rfcSecret, Math.floor(1111111109 / 30)), "081804");
  assert.equal(totp.codeAt(rfcSecret, Math.floor(2000000000 / 30)), "279037");
});

test("verifyTotp pranon ±30s dhe refuzon kode të gabuara", () => {
  const now = 1_800_000_000_000;
  const secret = totp.generateSecret();
  const code = totp.codeAt(secret, Math.floor(now / 30000));
  assert.ok(totp.verifyTotp(secret, code, now));
  assert.ok(totp.verifyTotp(secret, code, now + 30000));
  assert.ok(!totp.verifyTotp(secret, code, now + 120000));
  assert.ok(!totp.verifyTotp(secret, "12345", now));
  assert.ok(!totp.verifyTotp(null, code, now));
  assert.deepEqual(
    totp.base32Decode(totp.base32Encode(Buffer.from("abc"))),
    Buffer.from("abc"),
  );
});

test("chatbot-i fsheh telefonat dhe email-at para dërgimit te Groq", () => {
  assert.equal(
    chatbot.redact("Telefoni +383 44 123 456, email prind@shembull.com"),
    "Telefoni [telefon], email [email]",
  );
  assert.equal(chatbot.redact("Pagesat për 2026-11"), "Pagesat për 2026-11");
  assert.equal(
    chatbot.redact("Faturat më 2026-11-05 dhe 049 123 456"),
    "Faturat më 2026-11-05 dhe [telefon]",
  );
});

test("sekreti i 2FA enkriptohet me çelësin e serverit dhe hapet sërish", () => {
  const previous = process.env.TOTP_KEY;
  process.env.TOTP_KEY = "a".repeat(64);
  try {
    const secret = totp.generateSecret();
    const sealed = totp.sealSecret(secret);
    assert.match(sealed, /^enc1:/);
    assert.ok(!sealed.includes(secret));
    assert.equal(totp.openSecret(sealed), secret);
    // Sekretet e vjetra (pa enkriptim) lexohen ende.
    assert.equal(totp.openSecret(secret), secret);
    process.env.TOTP_KEY = "b".repeat(64);
    assert.throws(() => totp.openSecret(sealed));
  } finally {
    if (previous === undefined) delete process.env.TOTP_KEY;
    else process.env.TOTP_KEY = previous;
  }
});

test("matchTotp kthen hapin që përputhet", () => {
  const secret = totp.generateSecret();
  const now = 1_800_000_000_000;
  const step = Math.floor(now / 30000);
  assert.equal(totp.matchTotp(secret, totp.codeAt(secret, step), now), step);
  assert.equal(
    totp.matchTotp(secret, totp.codeAt(secret, step + 1), now),
    step + 1,
  );
  assert.equal(totp.matchTotp(secret, "000000x", now), null);
});
