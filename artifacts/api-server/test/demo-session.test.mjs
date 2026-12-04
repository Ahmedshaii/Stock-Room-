import test from "node:test";
import assert from "node:assert/strict";
import {
  createDemoSessionToken,
  hashDemoSessionToken,
  demoSessionCookieOptions,
  DEMO_SESSION_COOKIE,
  DEMO_SESSION_MAX_AGE,
} from "../src/lib/demo-session.ts";

test("guest session tokens are cryptographically random and URL-safe", () => {
  const first = createDemoSessionToken();
  const second = createDemoSessionToken();

  assert.match(first.token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first.token, second.token);
  assert.notEqual(first.token, first.tokenHash);
});

test("guest session stores a SHA-256 hash, not the raw token", () => {
  const { token, tokenHash } = createDemoSessionToken();

  assert.equal(tokenHash, hashDemoSessionToken(token));
  assert.match(tokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(tokenHash, token);
});

test("guest session cookie uses secure production settings", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  try {
    const options = demoSessionCookieOptions();
    assert.equal(options.httpOnly, true);
    assert.equal(options.secure, true);
    assert.equal(options.sameSite, "lax");
    assert.equal(options.path, "/api/demo");
    assert.equal(options.maxAge, DEMO_SESSION_MAX_AGE);
    assert.equal(DEMO_SESSION_COOKIE, "wsa_demo_session");
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test("guest session cookie is not marked Secure in development", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";

  try {
    assert.equal(demoSessionCookieOptions().secure, false);
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});
