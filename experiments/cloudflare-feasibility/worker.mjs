import { hashPassword, verifyPassword } from "better-auth/crypto";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

// Synthetic fixtures only. These are not credentials from the application database.
const password = "Synthetic Cloudflare feasibility password 2026";
const hash =
  "c66d356e119528996c90db341510730c:a5f8942103db555494e8eda2058b670e2ef6e9c96c26cec217c464893d34c94823a09a73f8b460c3d0ed5d427f76dd59f818b3248c360795c5a35ce1601e42de";

function response(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export default {
  async fetch(request, env) {
    // Fail closed: do not expose expensive password operations without a probe secret.
    if (!env.PROBE_SECRET || env.PROBE_SECRET.length < 32) return response({ ok: false }, 503);
    if (request.headers.get("Authorization") !== `Bearer ${env.PROBE_SECRET}`)
      return response({ ok: false }, 401);
    if (request.method !== "POST") return response({ ok: false }, 405);
    const operation = new URL(request.url).pathname.slice(1);
    try {
      if (operation === "hash") {
        const result = await hashPassword(password);
        return response({ ok: /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(result), operation });
      }
      if (operation === "verify" || operation === "wrong-password") {
        const valid = await verifyPassword({
          hash,
          password: operation === "verify" ? password : `${password}-incorrect`,
        });
        return response({ ok: valid === (operation === "verify"), operation });
      }
      if (operation === "render") {
        // A React SSR microbenchmark, not a substitute for a complete Next.js request.
        const html = renderToString(
          createElement(
            "main",
            null,
            createElement("h1", null, "Synthetic notes"),
            createElement(
              "ul",
              null,
              ...Array.from({ length: 24 }, (_, index) =>
                createElement(
                  "li",
                  { key: index },
                  createElement("h2", null, `Synthetic note ${index + 1}`),
                  createElement("p", null, "Synthetic preview. ".repeat(10)),
                ),
              ),
            ),
          ),
        );
        return response({ ok: html.includes("Synthetic note 24"), operation, bytes: html.length });
      }
      return response({ ok: false }, 404);
    } catch (error) {
      return response(
        { ok: false, operation, error: error instanceof Error ? error.name : "Error" },
        500,
      );
    }
  },
};
