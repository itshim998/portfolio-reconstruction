import { configuration, json } from "../lib/enquiry.js";
export function onRequest({ request, env }) {
  if (request.method !== "GET")
    return json({ available: false }, 405, { Allow: "GET" });
  if (!configuration(env)) return json({ available: false }, 503);
  return json({ available: true, siteKey: env.TURNSTILE_SITE_KEY });
}
