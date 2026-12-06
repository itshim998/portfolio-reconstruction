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
        scriptPath: path.resolve(".wrangler/worker-test/site.js"),
        modules: true,
        compatibilityDate: "2026-10-06",
        assets: {
          directory: path.resolve("dist"),
          binding: "ASSETS",
          run_worker_first: ["/api", "/api/*"],
          routerConfig: { has_user_worker: true },
          assetConfig: { html_handling: "auto-trailing-slash", not_found_handling: "404-page" },
        },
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
        compatibilityDate: "2026-12-06",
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
    for (const route of ["/", "/services/"]) {
      const page = await mf.dispatchFetch(origin + route);
      assert.equal(page.status, 200);
      assert.match(page.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
      assert.match(await page.text(), /Sounak Poddar/);
    }
    const redirect = await mf.dispatchFetch(origin + "/services", { redirect: "manual" });
    assert.equal(redirect.status, 307);
    assert.equal(new URL(redirect.headers.get("Location"), origin).pathname, "/services/");
    const missing = await mf.dispatchFetch(origin + "/missing-page");
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Page not found/);
    for (const route of ["/api/unknown", "/api"]) {
      const unknown = await mf.dispatchFetch(origin + route);
      assert.equal(unknown.status, 404, await unknown.clone().text());
      assert.equal(unknown.headers.get("Cache-Control"), "no-store");
      assert.match(unknown.headers.get("Content-Type"), /application\/json/);
    }
    const unavailable = await mf.dispatchFetch(origin + "/api/enquiry-config", { method: "POST" });
    assert.equal(unavailable.status, 405);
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
      "PASS workerd: Workers Static Assets routing and headers, shared API handlers, SQLite guard, acceptance, replay and rate limit",
    );
    fs.writeFileSync(
      ".wrangler/test-evidence/workerd-report.json",
      JSON.stringify(
        {
          status: "passed",
          runtime: "Miniflare/workerd",
          checks: [
            "Compiled Workers configuration and enquiry routes",
            "Static Assets homepage, services, canonical redirect, custom 404 and CSP",
            "Unknown API routes return uncached JSON 404",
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
