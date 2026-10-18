import assert from "node:assert/strict";

const base = new URL(process.argv[2] ?? "http://localhost:8789");
assert(
  ["localhost", "127.0.0.1"].includes(base.hostname) ||
    (base.protocol === "https:" && base.hostname.endsWith(".workers.dev")),
);
assert(!base.username && !base.password && base.pathname === "/" && !base.search && !base.hash);
const url = new URL("/s/probe", base);
const expectedHeaders = {
  "cache-control": "private, no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "x-robots-tag": "noindex, nofollow",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

async function render() {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200);
  for (const [name, value] of Object.entries(expectedHeaders)) {
    assert.equal(response.headers.get(name), value, `Incorrect ${name}`);
  }
  const policy = response.headers.get("content-security-policy");
  assert(policy);
  const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
  assert(nonce, "Missing CSP nonce");
  assert(!policy.includes("'unsafe-eval'"));
  assert(
    !policy
      .split(";")
      .find((part) => part.trim().startsWith("script-src"))
      ?.includes("'unsafe-inline'"),
  );
  const html = await response.text();
  assert(html.includes("Nonce received"));
  assert(html.includes("Synthetic note 24"));
  const scripts = [...html.matchAll(/<script\b([^>]*)>/g)];
  assert(scripts.length > 0);
  for (const [, attributes] of scripts)
    assert(attributes.includes(`nonce="${nonce}"`), "Script missing nonce");
  return { html, nonce };
}

const first = await render();
assert.notEqual(first.nonce, (await render()).nonce, "Nonce must change on every request");

// Discover the action from the actual rendered form, never from a hardcoded ID.
const action = first.html.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
assert(action, "Missing progressive-enhancement Server Action form");
const form = new FormData();
form.set(action, "");
form.set("fixture", "synthetic");
const response = await fetch(url, {
  method: "POST",
  headers: { Origin: base.origin },
  body: form,
  redirect: "manual",
  signal: AbortSignal.timeout(30_000),
});
assert.equal(response.status, 303, "Server Action did not redirect");
assert.equal(new URL(response.headers.get("location"), base).pathname, "/s/probe");
const result = await fetch(new URL(response.headers.get("location"), base));
assert((await result.text()).includes("Action completed"));
console.log(
  "PASS: dynamic Next.js SSR, per-request CSP nonces, security headers, and Server Action submission.",
);
