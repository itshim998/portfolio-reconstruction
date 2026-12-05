import { handleEnquiry, json } from "../lib/enquiry.js";
export async function onRequest(context) {
  try {
    return await handleEnquiry(context);
  } catch {
    return json(
      {
        ok: false,
        error:
          "The enquiry could not be processed. Please retry or email contact@sounakpoddar.com.",
      },
      503,
    );
  }
}
