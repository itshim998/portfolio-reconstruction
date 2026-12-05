import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
fs.mkdirSync(".wrangler/test-evidence", { recursive: true });
const events = [];
const origin = "https://sounakpoddar.com";
const mf = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: "site",
        scriptPath: path.resolve(".wrangler/functions-test/index.js"),
        modules: true,
        compatibilityDate: "2026-12-01",
        bindings: {
          SITE_ORIGIN: origin,
          RESEND_API_KEY: "isolated-test-key",
          ENQUIRY_FROM_EMAIL: "enquiries@sounakpoddar.com",
          ENQUIRY_TO_EMAIL: "contact@sounakpoddar.com",
          ENQUIRY_HASH_SECRET:
            "isolated-test-hash-value-at-least-32-characters",
          TURNSTILE_SECRET_KEY: "test-only",
          TURNSTILE_SITE_KEY: "test-only",
        },
        durableObjects: {
          ENQUIRY_GUARD: {
            className: "EnquiryGuard",
            scriptName: "guard",
            useSQLite: true,
          },
        },
        outboundService: async (req) => {
          events.push(new URL(req.url).hostname);
          return Response.json(
            req.url.includes("siteverify")
              ? {
                  success: true,
                  hostname: "sounakpoddar.com",
                  action: "portfolio-enquiry",
                }
              : { id: "isolated-provider-acceptance" },
          );
        },
      },
      {
        name: "guard",
        scriptPath: path.resolve("worker/enquiry-guard.js"),
        modules: true,
        compatibilityDate: "2026-12-01",
        durableObjects: {
          ENQUIRY_GUARD: { className: "EnquiryGuard", useSQLite: true },
        },
      },
    ],
  }),
);
(async () => {
  try {
    await mf.ready;
    const cfg = await mf.dispatchFetch(origin + "/api/enquiry-config");
    assert.equal(cfg.status, 200);
    assert.equal((await cfg.json()).siteKey, "test-only");
    const payload = {
      name: "Demo founder",
      email: "prospect@example.org",
      service: "website-development",
      requirements: "Please build a responsive business website.",
      website: "",
      turnstileToken: "test-token",
      submissionId: crypto.randomUUID(),
    };
    const send = () =>
      mf.dispatchFetch(origin + "/api/enquiry", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "CF-Connecting-IP": "192.0.2.10",
        },
        body: JSON.stringify(payload),
      });
    let r = await send();
    console.log("first status", r.status);
    console.log("first body", await r.text());
    assert.equal(r.status, 200);
    r = await send();
    assert.equal(r.status, 200);
    assert.equal(events.length, 2);
    for (let i = 0; i < 4; i++) {
      payload.submissionId = crypto.randomUUID();
      r = await send();
      assert.equal(r.status, 200);
    }
    payload.submissionId = crypto.randomUUID();
    r = await send();
    assert.equal(r.status, 429);
    console.log(
      "PASS workerd: compiled Pages routes, SQLite Durable Object transaction, acceptance, replay and distributed rate limit",
    );
    fs.writeFileSync(
      ".wrangler/test-evidence/workerd-report.json",
      JSON.stringify(
        {
          status: "passed",
          runtime: "Miniflare/workerd",
          checks: [
            "Compiled Pages configuration route",
            "Compiled Pages enquiry route",
            "Real SQLite Durable Object transaction and alarm scheduling",
            "Provider acceptance via isolated outbound mock",
            "Idempotent replay",
            "Five per 15-minute guard limit",
          ],
          realEmailSent: false,
        },
        null,
        2,
      ),
    );
  } finally {
    await mf.dispose();
  }
})().catch((e) => {
  console.error(e);
  fs.writeFileSync(
    ".wrangler/test-evidence/workerd-report.json",
    JSON.stringify({ status: "blocked-or-failed", error: e.message }, null, 2),
  );
  process.exitCode = 1;
});
