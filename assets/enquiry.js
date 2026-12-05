import { LIMITS, SERVICES, validateFields } from "./enquiry-contract.js";

const form = document.querySelector("#project-enquiry");
const submit = form.querySelector("[type=submit]");
const status = document.querySelector("#form-status");
const widgetContainer = document.querySelector("#turnstile-widget");
let ready = false;
let pending = false;
let widgetId;
let token = "";
let configPromise;
let attempt;
form.noValidate = true;

function announce(message, state = "") {
  status.textContent = message;
  status.dataset.state = state;
}
function preselect() {
  const value = new URLSearchParams(location.search).get("service");
  form.elements.service.value =
    value && Object.hasOwn(SERVICES, value) ? value : "";
}
preselect();
addEventListener("popstate", preselect);
document.querySelectorAll("[data-enquire]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    event.preventDefault();
    const url = new URL(link.href);
    history.pushState(null, "", url.pathname + url.search + url.hash);
    form.elements.service.value = link.dataset.enquire;
    document
      .querySelector("#enquiry")
      .scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    form.elements.name.focus({ preventScroll: true });
    void configure();
  });
});

async function configure() {
  if (configPromise) return configPromise;
  configPromise = (async () => {
    try {
      const response = await fetch("/api/enquiry-config", {
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("unavailable");
      const config = await response.json();
      if (!config.available || !config.siteKey) throw new Error("unavailable");
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src =
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
      widgetId = window.turnstile.render(widgetContainer, {
        sitekey: config.siteKey,
        action: "portfolio-enquiry",
        theme: "dark",
        size: "flexible",
        callback: (value) => {
          token = value;
          ready = true;
          submit.disabled = pending;
          if (!pending && !status.dataset.state)
            announce("Ready when you are.");
        },
        "expired-callback": () => {
          token = "";
          submit.disabled = true;
          announce("Please complete the verification again.");
        },
        "error-callback": () => {
          token = "";
          ready = false;
          submit.disabled = true;
          announce(
            "Verification is unavailable. Please refresh or email contact@sounakpoddar.com.",
            "error",
          );
        },
      });
      document.querySelector("#verification-note").hidden = true;
    } catch {
      ready = false;
      submit.disabled = true;
      announce(
        "The enquiry form is unavailable at the moment. Please email contact@sounakpoddar.com.",
        "error",
      );
    }
  })();
  return configPromise;
}
// Load verification only near the form; it does no work on the portfolio page.
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void configure();
      }
    },
    { rootMargin: "300px" },
  );
  observer.observe(form);
} else void configure();
form.addEventListener(
  "focusin",
  () => {
    void configure();
  },
  { once: true },
);

function showErrors(errors) {
  for (const key of Object.keys(LIMITS)) {
    const field = form.elements[key];
    const error = document.getElementById(`${key}-error`);
    error.textContent = errors[key] || "";
    if (errors[key]) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }
}
form.addEventListener("input", (event) => {
  const field = event.target;
  if (field.name && LIMITS[field.name] && field.hasAttribute("aria-invalid")) {
    field.removeAttribute("aria-invalid");
    document.getElementById(`${field.name}-error`).textContent = "";
  }
});

async function requestId(data) {
  const digest = [
    ...new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(data)),
      ),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (!attempt) {
    try {
      attempt = JSON.parse(sessionStorage.getItem("portfolio-enquiry-attempt"));
    } catch {
      /* Session storage is optional. */
    }
  }
  if (
    !attempt ||
    attempt.digest !== digest ||
    Date.now() - attempt.created > 23 * 60 * 60 * 1000
  )
    attempt = { id: crypto.randomUUID(), digest, created: Date.now() };
  try {
    sessionStorage.setItem(
      "portfolio-enquiry-attempt",
      JSON.stringify(attempt),
    );
  } catch {
    /* Retry still works within this page. */
  }
  return attempt.id;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (pending) return;
  const input = Object.fromEntries(
    Object.keys(LIMITS).map((key) => [key, form.elements[key].value]),
  );
  const validation = validateFields(input);
  showErrors(validation.errors);
  if (!validation.ok) {
    announce("Please check the highlighted fields.", "error");
    form.elements[Object.keys(validation.errors)[0]].focus();
    return;
  }
  if (!ready || !token) {
    announce(
      "Please complete the verification, or email contact@sounakpoddar.com.",
      "error",
    );
    return;
  }
  pending = true;
  submit.disabled = true;
  submit.textContent = "Sending…";
  form.setAttribute("aria-busy", "true");
  // Keep a stable payload and ID through a timeout; retries cannot send a second email.
  const fields = form.querySelector("fieldset");
  const website = form.elements.website.value;
  fields.disabled = true;
  announce("Sending your enquiry…");
  let delivered = false;
  try {
    const submissionId = await requestId(validation.data);
    const response = await fetch("/api/enquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validation.data,
        website,
        turnstileToken: token,
        submissionId,
      }),
      signal: AbortSignal.timeout(25000),
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(
        "The server could not confirm your enquiry. Your details are still here. Please try again or email contact@sounakpoddar.com.",
      );
    }
    if (!response.ok || result.ok !== true || result.accepted !== true) {
      if (result.fields) showErrors(result.fields);
      throw new Error(
        result.error ||
          "Your enquiry could not be confirmed. Please try again or email contact@sounakpoddar.com.",
      );
    }
    delivered = true;
    form.reset();
    attempt = null;
    try {
      sessionStorage.removeItem("portfolio-enquiry-attempt");
    } catch {
      /* Optional. */
    }
    announce(
      "Thank you. Your enquiry has been accepted for email delivery. I’ll respond using the address you provided.",
      "success",
    );
  } catch (error) {
    const message =
      error.name === "TimeoutError" ||
      error.name === "AbortError" ||
      error instanceof TypeError
        ? "The connection ended before your enquiry could be confirmed. Your details are still here. Please retry; the same enquiry will not be sent twice."
        : error.message;
    announce(message, "error");
  } finally {
    pending = false;
    fields.disabled = false;
    form.removeAttribute("aria-busy");
    submit.textContent = "Send enquiry";
    token = "";
    ready = false;
    submit.disabled = true;
    if (widgetId !== undefined && window.turnstile)
      window.turnstile.reset(widgetId);
    if (delivered) status.focus();
  }
});
