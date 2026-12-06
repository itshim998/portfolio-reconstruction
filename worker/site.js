import { onRequest as enquiry } from "../functions/api/enquiry.js";
import { onRequest as enquiryConfig } from "../functions/api/enquiry-config.js";
import { json } from "../functions/lib/enquiry.js";

// Keep the validated handlers shared with the existing Pages adapter.
export default {
  async fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    const context = { request, env };
    if (pathname === "/api/enquiry-config") return enquiryConfig(context);
    if (pathname === "/api/enquiry") return enquiry(context);
    if (pathname === "/api" || pathname.startsWith("/api/"))
      return json({ ok: false, error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
