const WINDOW = 15 * 60 * 1000;
const RETENTION = 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
// The Worker has no public endpoint. Only the site's Durable Object binding calls it.
export default { fetch: () => new Response("Not found", { status: 404 }) };

export class EnquiryGuard {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(request) {
    const input = await request.json();
    if (
      !["reserve", "accept", "release"].includes(input.op) ||
      !/^[0-9a-f-]{36}$/.test(input.id || "") ||
      !/^[0-9a-f]{64}$/.test(input.fingerprint || "") ||
      !/^[0-9a-f-]{36}$/.test(input.lease || "")
    )
      return new Response("Invalid request", { status: 400 });
    const now = Date.now();
    const result = await this.ctx.storage.transaction(async (tx) => {
      const record = (await tx.get("gate")) || {
        attempts: [],
        submissions: {},
      };
      record.attempts = record.attempts.filter((at) => at > now - WINDOW);
      for (const [id, value] of Object.entries(record.submissions))
        if (value.expires <= now) delete record.submissions[id];
      const existing = record.submissions[input.id];
      if (input.op === "reserve") {
        if (existing && existing.fingerprint !== input.fingerprint)
          return { state: "conflict" };
        if (existing?.state === "accepted") return { state: "accepted" };
        if (existing?.state === "pending" && existing.until > now)
          return { state: "pending" };
        if (record.attempts.length >= MAX_ATTEMPTS)
          return {
            state: "limited",
            retryAfter: Math.ceil((record.attempts[0] + WINDOW - now) / 1000),
          };
        record.attempts.push(now);
        record.submissions[input.id] = {
          fingerprint: input.fingerprint,
          lease: input.lease,
          state: "pending",
          until: now + 60000,
          expires: now + RETENTION,
        };
        await tx.put("gate", record);
        await tx.setAlarm(
          Math.min(
            ...Object.values(record.submissions).map((value) => value.expires),
            ...record.attempts.map((at) => at + WINDOW),
          ),
        );
        return { state: "reserved" };
      }
      if (
        existing?.lease === input.lease &&
        existing.fingerprint === input.fingerprint
      ) {
        if (input.op === "accept") {
          existing.state = "accepted";
          existing.until = 0;
        } else {
          existing.state = "retryable";
          existing.until = 0;
        }
        await tx.put("gate", record);
      }
      return { state: "updated" };
    });
    return Response.json(result);
  }
  async alarm() {
    const now = Date.now();
    const record = await this.ctx.storage.get("gate");
    if (!record) return;
    record.attempts = record.attempts.filter((at) => at > now - WINDOW);
    for (const [id, value] of Object.entries(record.submissions))
      if (value.expires <= now) delete record.submissions[id];
    const expiries = Object.values(record.submissions).map((x) => x.expires);
    if (!expiries.length && !record.attempts.length)
      await this.ctx.storage.deleteAll();
    else {
      await this.ctx.storage.put("gate", record);
      await this.ctx.storage.setAlarm(
        Math.max(
          now + 1000,
          Math.min(...expiries, ...record.attempts.map((at) => at + WINDOW)),
        ),
      );
    }
  }
}
