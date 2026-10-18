import assert from "node:assert/strict";

// Only the fixture's secret is sent; no application configuration or data is read.
const base = new URL(process.argv[2] ?? "http://localhost:8788");
const local = ["localhost", "127.0.0.1"].includes(base.hostname);
assert(
  local || (base.protocol === "https:" && base.hostname.endsWith(".workers.dev")),
  "Use localhost or the isolated Worker's HTTPS workers.dev address",
);
assert(
  !base.username && !base.password && base.pathname === "/" && !base.search && !base.hash,
  "Provide only the Worker's origin",
);
let secret = process.env.PROBE_SECRET;
if (!secret) {
  const file = await Bun.file(new URL(".dev.vars", import.meta.url)).text();
  secret = file
    .split(/\r?\n/)
    .find((line) => line.startsWith("PROBE_SECRET="))
    ?.slice(13);
}
assert(secret && secret.length >= 32, "Set the isolated PROBE_SECRET before checking");
const authorization = `Bearer ${secret}`;

async function request(path, options = {}) {
  // Do not follow redirects with the probe credential.
  return fetch(new URL(path, base), {
    method: "POST",
    headers: { authorization },
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    ...options,
  });
}

assert.equal((await request("/hash", { headers: {} })).status, 401);
assert.equal((await request("/hash", { method: "GET" })).status, 405);
assert.equal((await request("/missing")).status, 404);

const results = [];
for (const operation of ["hash", "verify", "wrong-password", "render"]) {
  const wallTimes = [];
  for (let index = 0; index < 10; index++) {
    const started = performance.now();
    const response = await request(`/${operation}`);
    assert.equal(response.status, 200, `${operation} returned HTTP ${response.status}`);
    const body = await response.json();
    assert.equal(body.ok, true, `${operation} failed`);
    assert.equal(body.operation, operation);
    assert.equal(response.headers.get("cache-control"), "no-store");
    wallTimes.push(Math.round((performance.now() - started) * 100) / 100);
  }
  results.push({ operation, clientWallMs: wallTimes });
}

console.log(
  JSON.stringify(
    {
      target: local ? "local workerd" : "deployed probe",
      warning: "Client wall times are NOT Workers CPU measurements or a free-tier pass.",
      results,
    },
    null,
    2,
  ),
);
