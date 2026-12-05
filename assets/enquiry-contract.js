export const SERVICES = Object.freeze({
  "interface-design": "UI & Interface Design",
  "website-development": "Website Development",
  "custom-software": "Custom Software Development",
  "api-integration": "API & Database Integration",
  "business-automation": "Business Automation",
  "ai-applications": "AI Application Development",
  "deployment-maintenance": "Deployment & Maintenance",
  other: "Other / Not sure",
});
export const LIMITS = Object.freeze({
  name: 100,
  email: 254,
  company: 160,
  service: 40,
  budget: 120,
  timeline: 160,
  requirements: 4000,
});
export const EMAIL_RE =
  /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
export function validateFields(input) {
  const errors = {};
  const data = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    if (input[key] !== undefined && typeof input[key] !== "string") {
      errors[key] = "Please enter text in this field.";
      continue;
    }
    const value = (input[key] || "").trim();
    const controls =
      key === "requirements"
        ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
        : /[\u0000-\u001f\u007f]/;
    if (controls.test(value))
      errors[key] = "Please remove unsupported control characters.";
    else if (value.length > max)
      errors[key] =
        `Please use ${max.toLocaleString("en-GB")} characters or fewer.`;
    data[key] = value;
  }
  if (!data.name) errors.name = "Please enter your name.";
  if (
    !data.email ||
    !EMAIL_RE.test(data.email) ||
    data.email.split("@")[0].length > 64 ||
    data.email.includes("..") ||
    /^[.]|[.]$/.test(data.email.split("@")[0])
  )
    errors.email = "Please enter a valid email address.";
  if (!Object.hasOwn(SERVICES, data.service || ""))
    errors.service = "Please choose a service, or select Other / Not sure.";
  if (!data.requirements || data.requirements.length < 10)
    errors.requirements =
      "Please share at least 10 characters about your project.";
  return { ok: Object.keys(errors).length === 0, data, errors };
}
