import test from "node:test";
import assert from "node:assert/strict";
import { handleEnquiry, MAX_BODY_BYTES } from "../functions/lib/enquiry.js";
import { onRequest as configEndpoint } from "../functions/api/enquiry-config.js";
import { EnquiryGuard } from "../worker/enquiry-guard.js";

class Storage {
  values = new Map();
  queue = Promise.resolve();
  async get(key) {
    return structuredClone(this.values.get(key));
  }
  async put(key, value) {
    this.values.set(key, structuredClone(value));
  }
  async setAlarm(value) {
    this.alarm = value;
  }
  async deleteAll() {
    this.values.clear();
  }
  transaction(fn) {
    const result = this.queue.then(() => fn(this));
    this.queue = result.catch(() => {});
    return result;
  }
}
function setup(options = {}) {
  const stores = [];
  const objects = new Map();
  const env = {
    SITE_ORIGIN: "https://sounakpoddar.com",
    RESEND_API_KEY: "test-not-a-real-key",
    ENQUIRY_FROM_EMAIL: "enquiries@sounakpoddar.com",
    ENQUIRY_TO_EMAIL: "contact@sounakpoddar.com",
    ENQUIRY_HASH_SECRET: "non-secret-unit-test-value-32-characters",
    TURNSTILE_SECRET_KEY: "test-only",
    TURNSTILE_SITE_KEY: "test-only",
    ENQUIRY_GUARD: {
      idFromName: (id) => id,
      get(id) {
        if (!objects.has(id)) {
          const storage = new Storage();
          stores.push(storage);
          const guard = new EnquiryGuard({ storage });
          objects.set(id, {
            fetch: (url, init) => guard.fetch(new Request(url, init)),
          });
        }
        return objects.get(id);
      },
    },
  };
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    if (options.throwNetwork) throw new TypeError("network unavailable");
    if (url.includes("siteverify"))
      return Response.json(
        options.bot || {
          success: true,
          hostname: "sounakpoddar.com",
          action: "portfolio-enquiry",
        },
        { status: options.botStatus || 200 },
      );
    if (options.providerDelay)
      await new Promise((r) => setTimeout(r, options.providerDelay));
    return Response.json(options.receipt || { id: "test-email-accepted" }, {
      status: options.providerStatus || 200,
    });
  };
  return { env, fetcher, calls, stores };
}
const valid = (extra = {}) => ({
  name: "Demo founder",
  email: "prospect@example.org",
  company: "Example studio",
  service: "website-development",
  budget: "To discuss privately",
  timeline: "Next month",
  requirements: "A responsive website with a protected enquiry form.",
  website: "",
  turnstileToken: "unit-test-token",
  submissionId: crypto.randomUUID(),
  ...extra,
});
function request(payload, overrides = {}) {
  return new Request("https://sounakpoddar.com/api/enquiry", {
    method: "POST",
    headers: {
      Origin: "https://sounakpoddar.com",
      "Content-Type": "application/json",
      "CF-Connecting-IP": "192.0.2.10",
      ...overrides.headers,
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
    ...Object.fromEntries(
      Object.entries(overrides).filter(([key]) => key !== "headers"),
    ),
  });
}
async function send(ctx, payload = valid(), override = {}) {
  const response = await handleEnquiry(
    { request: request(payload, override), env: ctx.env },
    ctx.fetcher,
  );
  return { response, body: await response.json() };
}

test("valid enquiry receives provider acceptance, uses Reply-To and includes every field", async () => {
  const ctx = setup();
  const { response, body } = await send(ctx);
  assert.equal(response.status, 200);
  assert.deepEqual(body, { ok: true, accepted: true });
  assert.equal(ctx.calls.length, 2);
  const email = JSON.parse(ctx.calls[1].init.body);
  assert.equal(email.reply_to, "prospect@example.org");
  assert.deepEqual(email.to, ["contact@sounakpoddar.com"]);
  assert.match(email.text, /Preferred timeline: Next month/);
  assert.match(email.text, /To discuss privately/);
  assert.ok(ctx.calls[1].init.headers["Idempotency-Key"]);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});
const invalids = [
  ["missing name", { name: "" }],
  ["missing email", { email: "" }],
  ["invalid email", { email: "broken@" }],
  ["leading dot email", { email: ".name@example.org" }],
  ["trailing dot email", { email: "name.@example.org" }],
  ["email local-part too long", { email: "a".repeat(65) + "@example.org" }],
  ["doubled dot email", { email: "a..b@example.org" }],
  ["unknown service", { service: "unsupported" }],
  ["missing requirements", { requirements: "" }],
  ["requirements too short", { requirements: "short" }],
  ["oversized requirements", { requirements: "x".repeat(4001) }],
  ["oversized company", { company: "x".repeat(161) }],
  ["oversized name", { name: "x".repeat(101) }],
  ["oversized budget", { budget: "x".repeat(121) }],
  ["oversized timeline", { timeline: "x".repeat(161) }],
  ["non-text fields", { name: 42 }],
  ["unexpected fields", { unexpected: true }],
  [
    "header injection in email",
    { email: "valid@example.org\r\nBcc:evil@example.org" },
  ],
  ["header injection in name", { name: "Name\r\nBcc:evil@example.org" }],
  [
    "control character requirements",
    { requirements: "Requirements\u0000payload" },
  ],
  ["honeypot", { website: "bot.example" }],
  ["missing honeypot", { website: undefined }],
  ["missing token", { turnstileToken: "" }],
  ["invalid token type", { turnstileToken: 42 }],
  ["oversized token", { turnstileToken: "x".repeat(2049) }],
  ["missing submission ID", { submissionId: undefined }],
  ["invalid UUID", { submissionId: "not-a-uuid" }],
];
for (const [name, fields] of invalids)
  test(`rejects ${name} before external calls`, async () => {
    const ctx = setup();
    const { response, body } = await send(ctx, valid(fields));
    assert.equal(response.status, 400);
    assert.equal(body.ok, false);
    assert.equal(ctx.calls.length, 0);
  });
for (const payload of [null, [], true, 0, "{broken"])
  test(`rejects malformed/non-object JSON ${JSON.stringify(payload)}`, async () => {
    const ctx = setup();
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
    assert.equal((await send(ctx, raw)).response.status, 400);
  });
test("rejects oversized UTF-8 request bodies without trusting Content-Length", async () => {
  const ctx = setup();
  assert.equal(
    (
      await send(
        ctx,
        JSON.stringify(valid({ requirements: "🙂".repeat(MAX_BODY_BYTES) })),
      )
    ).response.status,
    413,
  );
  assert.equal(ctx.calls.length, 0);
});
test("bounds chunked streams and cancels an oversized body", async () => {
  const ctx = setup();
  let cancelled = false;
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(MAX_BODY_BYTES));
      c.enqueue(new Uint8Array(1));
    },
    cancel() {
      cancelled = true;
    },
  });
  const r = request(undefined, { body: stream, duplex: "half" });
  const result = await handleEnquiry({ request: r, env: ctx.env }, ctx.fetcher);
  assert.equal(result.status, 413);
  assert.equal(cancelled, true);
});
test("rejects oversized declared content length", async () => {
  const ctx = setup();
  const r = await send(ctx, valid(), {
    headers: { "Content-Length": String(MAX_BODY_BYTES + 1) },
  });
  assert.equal(r.response.status, 413);
});
for (const headers of [
  { Origin: "https://evil.example" },
  { Origin: "" },
  { "Sec-Fetch-Site": "cross-site" },
])
  test(`rejects cross-origin requests ${JSON.stringify(headers)}`, async () => {
    const ctx = setup();
    assert.equal((await send(ctx, valid(), { headers })).response.status, 403);
    assert.equal(ctx.calls.length, 0);
  });
test("rejects unsupported media type", async () => {
  const ctx = setup();
  assert.equal(
    (await send(ctx, valid(), { headers: { "Content-Type": "text/plain" } }))
      .response.status,
    415,
  );
});
for (const method of ["GET", "PUT", "DELETE", "OPTIONS"])
  test(`rejects ${method}`, async () => {
    const ctx = setup();
    const r = await handleEnquiry(
      {
        request: new Request("https://sounakpoddar.com/api/enquiry", {
          method,
        }),
        env: ctx.env,
      },
      ctx.fetcher,
    );
    assert.equal(r.status, 405);
    assert.equal(r.headers.get("Allow"), "POST");
  });
for (const key of [
  "SITE_ORIGIN",
  "RESEND_API_KEY",
  "ENQUIRY_FROM_EMAIL",
  "ENQUIRY_TO_EMAIL",
  "ENQUIRY_HASH_SECRET",
  "TURNSTILE_SECRET_KEY",
  "TURNSTILE_SITE_KEY",
  "ENQUIRY_GUARD",
])
  test(`fails closed without ${key}`, async () => {
    const ctx = setup();
    delete ctx.env[key];
    const result = await send(ctx);
    assert.equal(result.response.status, 503);
    assert.equal(result.body.ok, false);
    assert.equal(ctx.calls.length, 0);
  });
for (const bot of [
  { success: false },
  { success: true, hostname: "other.example", action: "portfolio-enquiry" },
  { success: true, hostname: "sounakpoddar.com", action: "other" },
])
  test(`rejects failed/mismatched bot verification ${JSON.stringify(bot)}`, async () => {
    const ctx = setup({ bot });
    assert.equal((await send(ctx)).response.status, 400);
    assert.equal(ctx.calls.length, 1);
  });
test("verification provider failure does not send email", async () => {
  const ctx = setup({ botStatus: 500 });
  assert.equal((await send(ctx)).response.status, 503);
  assert.equal(ctx.calls.length, 1);
});
test("escapes HTML input and keeps subject independent of user input", async () => {
  const ctx = setup();
  const { response } = await send(
    ctx,
    valid({
      name: "<img src=x onerror=alert(1)>",
      requirements: "<script>alert(1)</script>\nPlease build a website.",
    }),
  );
  assert.equal(response.status, 200);
  const message = JSON.parse(ctx.calls[1].init.body);
  assert.ok(!message.html.includes("<script>"));
  assert.match(message.html, /&lt;script&gt;/);
  assert.match(message.text, /<script>/);
  assert.equal(message.subject, "Project enquiry: Website Development");
});
for (const options of [
  { providerStatus: 500 },
  { receipt: { error: "not accepted" } },
  { throwNetwork: true },
])
  test(`does not claim success on delivery failure ${JSON.stringify(options)}`, async () => {
    const ctx = setup(options);
    const { response, body } = await send(ctx);
    assert.ok(response.status >= 500);
    assert.equal(body.ok, false);
    assert.equal(body.accepted, undefined);
  });
test("replay after acceptance returns acknowledgement without another external call", async () => {
  const ctx = setup();
  const payload = valid();
  await send(ctx, payload);
  assert.equal((await send(ctx, payload)).response.status, 200);
  assert.equal(ctx.calls.length, 2);
});
test("changed payload with the same ID is rejected", async () => {
  const ctx = setup();
  const payload = valid();
  await send(ctx, payload);
  assert.equal(
    (await send(ctx, { ...payload, name: "Changed name" })).response.status,
    409,
  );
  assert.equal(ctx.calls.length, 2);
});
test("concurrent double submission has one email request", async () => {
  const ctx = setup({ providerDelay: 30 });
  const payload = valid();
  const results = await Promise.all([send(ctx, payload), send(ctx, payload)]);
  assert.deepEqual(results.map((r) => r.response.status).sort(), [200, 409]);
  assert.equal(ctx.calls.filter((c) => c.url.includes("resend")).length, 1);
});
test("retries after provider failure reuse the provider key", async () => {
  const ctx = setup({ providerStatus: 502 });
  const payload = valid();
  await send(ctx, payload);
  await send(ctx, payload);
  const calls = ctx.calls.filter((c) => c.url.includes("resend"));
  assert.equal(calls.length, 2);
  assert.equal(
    calls[0].init.headers["Idempotency-Key"],
    calls[1].init.headers["Idempotency-Key"],
  );
});
test("limits each address to five attempts per 15 minutes including failed verification", async () => {
  const ctx = setup({ bot: { success: false } });
  for (let i = 0; i < 5; i++)
    assert.equal((await send(ctx)).response.status, 400);
  const result = await send(ctx);
  assert.equal(result.response.status, 429);
  assert.ok(Number(result.response.headers.get("Retry-After")) > 0);
  assert.equal(ctx.calls.length, 5);
});
test("missing platform IP fails closed", async () => {
  const ctx = setup();
  assert.equal(
    (await send(ctx, valid(), { headers: { "CF-Connecting-IP": "" } })).response
      .status,
    503,
  );
});
test("guard failure fails closed before verification or email", async () => {
  const ctx = setup();
  ctx.env.ENQUIRY_GUARD.get = () => ({
    fetch: async () => {
      throw new Error("unavailable");
    },
  });
  assert.equal((await send(ctx)).response.status, 503);
  assert.equal(ctx.calls.length, 0);
});
test("stored abuse records contain no raw enquiry, email or IP", async () => {
  const ctx = setup();
  await send(ctx);
  const raw = JSON.stringify([...ctx.stores[0].values]);
  for (const term of [
    "192.0.2.10",
    "prospect@example.org",
    "Demo founder",
    "responsive website",
  ])
    assert.ok(!raw.includes(term));
});
test("expired records are removed by the alarm", async () => {
  const storage = new Storage();
  await storage.put("gate", {
    attempts: [],
    submissions: { old: { expires: Date.now() - 1 } },
  });
  await new EnquiryGuard({ storage }).alarm();
  assert.equal(storage.values.size, 0);
});
test("configuration exposes only the public site key", async () => {
  const ctx = setup();
  const r = await configEndpoint({
    request: new Request("https://sounakpoddar.com/api/enquiry-config"),
    env: ctx.env,
  });
  assert.deepEqual(await r.json(), { available: true, siteKey: "test-only" });
  assert.equal(r.headers.get("Cache-Control"), "no-store");
});
