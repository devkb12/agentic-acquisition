// Tests for the sign-in gate (lib/session.ts). Run with `npm test` (Node 22+, no extra packages).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSessionToken,
  gateConfigured,
  passcodeMatches,
  readSessionToken,
  sessionCookie,
  sessionFromRequest,
} from "../lib/session.ts";

function withEnv(env: Record<string, string | undefined>, fn: () => void) {
  const saved = { DASHBOARD_PASSCODE: process.env.DASHBOARD_PASSCODE, SESSION_SECRET: process.env.SESSION_SECRET };
  Object.assign(process.env, env);
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k];
  try {
    fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const OK = { DASHBOARD_PASSCODE: "test-passcode", SESSION_SECRET: "x".repeat(40) };

test("fails closed when the passcode or secret is missing", () => {
  withEnv({ DASHBOARD_PASSCODE: undefined, SESSION_SECRET: undefined }, () => {
    assert.equal(gateConfigured(), false);
    assert.equal(passcodeMatches("anything"), false);
    assert.equal(readSessionToken("a.b"), null);
  });
  withEnv({ DASHBOARD_PASSCODE: "p", SESSION_SECRET: "too-short" }, () => {
    assert.equal(gateConfigured(), false);
    assert.equal(passcodeMatches("p"), false);
  });
});

test("accepts only the exact passcode", () => {
  withEnv(OK, () => {
    assert.equal(passcodeMatches("test-passcode"), true);
    assert.equal(passcodeMatches("test-passcod"), false);
    assert.equal(passcodeMatches(""), false);
  });
});

test("a signed token round-trips and carries the reviewer name", () => {
  withEnv(OK, () => {
    const s = readSessionToken(createSessionToken("Dev"));
    assert.ok(s);
    assert.equal(s.name, "Dev");
  });
});

test("a tampered or foreign token is rejected", () => {
  withEnv(OK, () => {
    const t = createSessionToken("Dev");
    const [body, mac] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ name: "Mallory", exp: 9999999999 })).toString("base64url");
    assert.equal(readSessionToken(`${forged}.${mac}`), null);
    assert.equal(readSessionToken(`${body}.${mac.slice(1)}x`), null);
    assert.equal(readSessionToken("garbage"), null);
  });
  let token = "";
  withEnv(OK, () => (token = createSessionToken("Dev")));
  withEnv({ ...OK, SESSION_SECRET: "y".repeat(40) }, () => assert.equal(readSessionToken(token), null));
});

test("an expired token is rejected", () => {
  withEnv(OK, () => {
    const real = Date.now;
    Date.now = () => real() - 13 * 60 * 60 * 1000;
    const old = createSessionToken("Dev");
    Date.now = real;
    assert.equal(readSessionToken(old), null);
  });
});

test("the cookie is httpOnly, Secure and SameSite=Lax, and is read back from a request", () => {
  withEnv(OK, () => {
    const cookie = sessionCookie(createSessionToken("Dev"));
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=Lax/);
    const req = new Request("https://example.test/api/feed", { headers: { cookie: cookie.split(";")[0] + "; other=1" } });
    assert.equal(sessionFromRequest(req)?.name, "Dev");
    assert.equal(sessionFromRequest(new Request("https://example.test/api/feed")), null);
  });
});
