import {
  EMAIL_RE,
  LIMITS,
  SERVICES,
  validateFields,
} from "../../assets/enquiry-contract.js";

export const MAX_BODY_BYTES = 24 * 1024;
const KEYS = new Set([
  ...Object.keys(LIMITS),
  "website",
  "turnstileToken",
  "submissionId",
]);
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UNAVAILABLE =
  "The enquiry form is unavailable at the moment. Please email contact@sounakpoddar.com.";
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      ...headers,
    },
  });
}
export function configuration(env = {}) {
  try {
    const origin = new URL(env.SITE_ORIGIN);
    if (
      !["https:", "http:"].includes(origin.protocol) ||
      origin.origin !== env.SITE_ORIGIN ||
      (origin.protocol !== "https:" &&
        !["localhost", "127.0.0.1"].includes(origin.hostname))
    )
      return null;
    if (
      !EMAIL_RE.test(env.ENQUIRY_FROM_EMAIL || "") ||
      !EMAIL_RE.test(env.ENQUIRY_TO_EMAIL || "")
    )
      return null;
    if (
      typeof env.RESEND_API_KEY !== "string" ||
      env.RESEND_API_KEY.length < 10 ||
      /[\r\n]/.test(env.RESEND_API_KEY)
    )
      return null;
    if (
      typeof env.ENQUIRY_HASH_SECRET !== "string" ||
      env.ENQUIRY_HASH_SECRET.length < 32
    )
      return null;
    if (
      !env.TURNSTILE_SECRET_KEY ||
      !env.TURNSTILE_SITE_KEY ||
      typeof env.ENQUIRY_GUARD?.get !== "function"
    )
      return null;
    return {
      origin: origin.origin,
      hostname: origin.hostname,
      from: env.ENQUIRY_FROM_EMAIL,
      to: env.ENQUIRY_TO_EMAIL,
    };
  } catch {
    return null;
  }
}
export async function boundedJson(request) {
  const length = request.headers.get("Content-Length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES))
    throw Object.assign(new Error("The request is too large."), {
      status: 413,
    });
  if (!request.body)
    throw Object.assign(new Error("Please provide your enquiry details."), {
      status: 400,
    });
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw Object.assign(new Error("The request is too large."), {
          status: 413,
        });
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw Object.assign(new Error("Please send a valid JSON enquiry."), {
      status: 400,
    });
  }
}
export function validatePayload(input) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => !KEYS.has(key))
  )
    return { ok: false, error: "Invalid enquiry fields." };
  if (typeof input.website !== "string" || input.website !== "")
    return { ok: false, error: "Unable to process this enquiry." };
  if (typeof input.submissionId !== "string" || !UUID.test(input.submissionId))
    return { ok: false, error: "Please refresh the page and try again." };
  if (
    typeof input.turnstileToken !== "string" ||
    input.turnstileToken.length < 1 ||
    input.turnstileToken.length > 2048 ||
    /[^\x21-\x7e]/.test(input.turnstileToken)
  )
    return { ok: false, error: "Please complete the verification again." };
  const result = validateFields(input);
  return result.ok
    ? {
        ...result,
        id: input.submissionId.toLowerCase(),
        token: input.turnstileToken,
      }
    : {
        ...result,
        error: "Please check the highlighted fields.",
        fields: result.errors,
      };
}
export async function hmac(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)),
  );
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function escapeHtml(value) {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
export function emailDocument(data, cfg) {
  const rows = [
    ["Name", data.name],
    ["Email", data.email],
    ["Company or organisation", data.company || "Not provided"],
    ["Service", SERVICES[data.service]],
    ["Approximate budget", data.budget || "Not provided"],
    ["Preferred timeline", data.timeline || "Not provided"],
    ["Project requirements", data.requirements],
  ];
  return {
    from: `Sounak Poddar enquiries <${cfg.from}>`,
    to: [cfg.to],
    reply_to: data.email,
    subject: `Project enquiry: ${SERVICES[data.service]}`,
    text:
      "New portfolio enquiry\n\n" +
      rows.map(([label, value]) => `${label}: ${value}`).join("\n\n"),
    html:
      '<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;line-height:1.6;color:#171917"><h1 style="font-size:22px">New portfolio enquiry</h1>' +
      rows
        .map(
          ([label, value]) =>
            `<p><strong>${label}</strong><br><span style="white-space:pre-wrap">${escapeHtml(value)}</span></p>`,
        )
        .join("") +
      "</body></html>",
  };
}
export async function handleEnquiry({ request, env }, fetcher = fetch) {
  if (request.method !== "POST")
    return json({ ok: false, error: "Use POST to send an enquiry." }, 405, {
      Allow: "POST",
    });
  const cfg = configuration(env);
  // Check the origin before reading or forwarding personal information.
  if (!cfg) return json({ ok: false, error: UNAVAILABLE }, 503);
  if (
    request.headers.get("Origin") !== cfg.origin ||
    new URL(request.url).origin !== cfg.origin ||
    (request.headers.has("Sec-Fetch-Site") &&
      request.headers.get("Sec-Fetch-Site") !== "same-origin")
  )
    return json({ ok: false, error: "This request is not permitted." }, 403);
  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get("Content-Type") || "",
    )
  )
    return json(
      { ok: false, error: "Please use the enquiry form to send your message." },
      415,
    );
  let input;
  try {
    input = await boundedJson(request);
  } catch (error) {
    return json(
      {
        ok: false,
        error: error.status ? error.message : "Unable to read this enquiry.",
      },
      error.status || 400,
    );
  }
  const validated = validatePayload(input);
  if (!validated.ok)
    return json(
      {
        ok: false,
        error: validated.error,
        ...(validated.fields ? { fields: validated.fields } : {}),
      },
      400,
    );
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || ip.length > 64)
    return json({ ok: false, error: UNAVAILABLE }, 503);
  const ipHash = await hmac(env.ENQUIRY_HASH_SECRET, "ip:" + ip);
  const fingerprint = await hmac(
    env.ENQUIRY_HASH_SECRET,
    "payload:" + JSON.stringify(validated.data),
  );
  const guard = env.ENQUIRY_GUARD.get(env.ENQUIRY_GUARD.idFromName(ipHash));
  const lease = crypto.randomUUID();
  async function gate(op, extra = {}) {
    const response = await guard.fetch("https://enquiry-guard.internal/", {
      method: "POST",
      body: JSON.stringify({
        op,
        id: validated.id,
        fingerprint,
        lease,
        ...extra,
      }),
    });
    if (!response.ok) throw new Error("Guard unavailable");
    return response.json();
  }
  let reservation;
  try {
    reservation = await gate("reserve");
  } catch {
    return json({ ok: false, error: UNAVAILABLE }, 503);
  }
  if (reservation.state === "accepted")
    return json({ ok: true, accepted: true });
  if (reservation.state === "conflict")
    return json(
      {
        ok: false,
        error:
          "This enquiry changed during submission. Please refresh and try again.",
      },
      409,
    );
  if (reservation.state === "pending")
    return json(
      {
        ok: false,
        error:
          "This enquiry is still being processed. Please wait a moment and retry.",
      },
      409,
      { "Retry-After": "30" },
    );
  if (reservation.state === "limited")
    return json(
      {
        ok: false,
        error:
          "Too many attempts. Please wait 15 minutes before trying again, or email contact@sounakpoddar.com.",
      },
      429,
      { "Retry-After": String(reservation.retryAfter || 900) },
    );
  if (reservation.state !== "reserved")
    return json({ ok: false, error: UNAVAILABLE }, 503);
  let accepted = false;
  try {
    let bot;
    try {
      const verification = await fetcher(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secret: env.TURNSTILE_SECRET_KEY,
            response: validated.token,
            remoteip: ip,
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!verification.ok) throw new Error("verification unavailable");
      bot = await verification.json();
    } catch {
      return json(
        {
          ok: false,
          error:
            "Verification is unavailable. Please retry or email contact@sounakpoddar.com.",
        },
        503,
      );
    }
    if (
      bot.success !== true ||
      bot.hostname !== cfg.hostname ||
      bot.action !== "portfolio-enquiry"
    )
      return json(
        {
          ok: false,
          error:
            "Verification expired or was unsuccessful. Please complete it again and retry.",
        },
        400,
      );
    // A provider-level key also protects a retry after a Worker restart or network timeout.
    const deliveryKey = await hmac(
      env.ENQUIRY_HASH_SECRET,
      "delivery:" + validated.id + ":" + fingerprint,
    );
    let response;
    try {
      response = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `portfolio-enquiry/${deliveryKey}`,
        },
        body: JSON.stringify(emailDocument(validated.data, cfg)),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("delivery unavailable");
      const receipt = await response.json();
      if (typeof receipt.id !== "string" || !receipt.id)
        throw new Error("missing acceptance receipt");
    } catch {
      return json(
        {
          ok: false,
          error:
            "Your enquiry could not be confirmed for delivery. Your details are still here. Please retry or email contact@sounakpoddar.com.",
        },
        502,
      );
    }
    accepted = true;
    // Only provider acceptance permits success. This is not a claim of mailbox receipt.
    return json({ ok: true, accepted: true });
  } finally {
    try {
      await gate(accepted ? "accept" : "release");
    } catch {
      /* The same provider key still prevents a duplicate. */
    }
  }
}
