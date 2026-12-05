const menu = document.querySelector(".menu-button");
const navigation = document.querySelector("#nav-links");
if (menu && navigation) {
  const close = (restoreFocus = false) => {
    if (menu.getAttribute("aria-expanded") === "false") return;
    menu.setAttribute("aria-expanded", "false");
    menu.setAttribute("aria-label", "Open navigation");
    navigation.classList.remove("is-open");
    if (restoreFocus) menu.focus();
  };
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") !== "true";
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute(
      "aria-label",
      open ? "Close navigation" : "Open navigation",
    );
    navigation.classList.toggle("is-open", open);
  });
  navigation.addEventListener("click", (event) => {
    if (event.target.closest("a")) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close(true);
  });
  matchMedia("(min-width:1041px)").addEventListener("change", () => close());
}

const capabilities = [...document.querySelectorAll(".capability-item")];
function selectCapability(item) {
  if (!item || item.getAttribute("aria-pressed") === "true") return;
  capabilities.forEach((button) => {
    const pressed = String(button === item);
    if (button.getAttribute("aria-pressed") !== pressed)
      button.setAttribute("aria-pressed", pressed);
  });
  document.querySelector("#evidence-title").textContent = item.dataset.title;
  document.querySelector("#evidence-copy").textContent = item.dataset.copy;
  const links = document.querySelector("#evidence-links");
  links.replaceChildren(
    ...item.dataset.projects.split(",").map((id) => {
      const project = document.getElementById(id);
      const a = document.createElement("a");
      a.href = `#${id}`;
      a.textContent = `${project.querySelector("h3").textContent} ↗`;
      return a;
    }),
  );
}
capabilities.forEach((item, index) => {
  item.addEventListener("click", () => selectCapability(item));
  item.addEventListener("keydown", (event) => {
    let next;
    if (event.key === "ArrowDown") next = (index + 1) % capabilities.length;
    if (event.key === "ArrowUp")
      next = (index + capabilities.length - 1) % capabilities.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = capabilities.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    capabilities[next].focus();
    selectCapability(capabilities[next]);
  });
});

document.querySelectorAll("[data-copy-email]").forEach((button) => {
  button.addEventListener("click", async () => {
    const feedback = document.getElementById(
      button.getAttribute("aria-describedby"),
    );
    try {
      await navigator.clipboard.writeText(button.dataset.copyEmail);
      feedback.textContent = "Email address copied.";
    } catch {
      feedback.textContent = "Please select and copy the email address above.";
    }
  });
});

document.querySelectorAll(".project-image").forEach((image) => {
  image.addEventListener("error", () =>
    image.closest(".project").setAttribute("data-image-unavailable", ""),
  );
});
const year = document.querySelector("#current-year");
if (year) year.textContent = String(new Date().getFullYear());
