import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const out = path.resolve(process.env.REVIEW_DIR || "../review-evidence");
await mkdir(out, { recursive: true });
const root = path.resolve("dist");
const headers = await readFile("dist/_headers", "utf8");
const policy = headers.match(/Content-Security-Policy: (.+)/)[1];
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      res.writeHead(503, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          available: false,
          ok: false,
          error: "Form unavailable",
        }),
      );
      return;
    }
    let file = path.resolve(root, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep) && file !== root)
      throw new Error("invalid path");
    const info = await stat(file);
    if (info.isDirectory()) file = path.join(file, "index.html");
    const content = await readFile(file);
    const mime =
      {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css",
        ".js": "application/javascript",
        ".webp": "image/webp",
        ".png": "image/png",
        ".woff2": "font/woff2",
        ".xml": "application/xml",
        ".txt": "text/plain",
      }[path.extname(file)] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Security-Policy": policy,
      "X-Content-Type-Options": "nosniff",
    });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end(await readFile("dist/404.html"));
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const launch = { headless: true };
if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;
launch.args = ["--no-sandbox", "--disable-dev-shm-usage"];
const browser = await chromium.launch(launch);
const report = {
  browser: browser.version(),
  checks: [],
  responsive: [],
  accessibility: [],
  consoleErrors: [],
  stability: {},
  limitations: [
    "Izar screenshot pending authenticated access",
    "UI delivery tests use isolated verification and provider stubs; no real email sent",
  ],
};
async function check(name, fn) {
  try {
    await fn();
    report.checks.push({ name, status: "passed" });
    console.log("PASS", name);
  } catch (e) {
    report.checks.push({ name, status: "failed", error: e.stack });
    console.log("FAIL", name, e.message);
  }
}
async function newPage(options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("close", () => {
    void context.close().catch(() => {});
  });
  page.on("pageerror", (e) => report.consoleErrors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("503"))
      report.consoleErrors.push(m.text());
  });
  return page;
}
async function loadImages(page) {
  for (const image of await page.locator("img[loading=lazy]").all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((img) => img.decode().catch(() => {}));
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
}
async function mockForm(page, mode = { value: "success" }) {
  let count = 0;
  await page.route("**/api/enquiry-config", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ available: true, siteKey: "isolated-test-key" }),
    }),
  );
  await page.route(
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
    (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `window.turnstile={render:function(el,options){window.testVerification=options;setTimeout(()=>options.callback('test-token'),0);return 'test-widget';},reset:function(){setTimeout(()=>window.testVerification.callback('fresh-test-token'),0)}};`,
      }),
  );
  await page.route("**/api/enquiry", async (route) => {
    count++;
    if (mode.value === "network") {
      await route.abort();
      return;
    }
    if (mode.value === "slow") await new Promise((r) => setTimeout(r, 250));
    const success = ["success", "slow"].includes(mode.value);
    await route.fulfill({
      status: success ? 200 : 502,
      contentType: "application/json",
      body: JSON.stringify(
        success
          ? { ok: true, accepted: true }
          : { ok: false, error: "Email could not be confirmed. Please retry." },
      ),
    });
  });
  return () => count;
}
async function fillForm(page) {
  await page.locator("#name").fill("Demo founder");
  await page.locator("#email").fill("prospect@example.org");
  await page.locator("#service").selectOption("website-development");
  await page
    .locator("#requirements")
    .fill("Please build a responsive website for a small studio.");
}

try {
  await check(
    "Both pages render at every required width without overflow or clipped project text",
    async () => {
      const page = await newPage();
      for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920])
        for (const route of ["/", "/services/"]) {
          await page.setViewportSize({
            width,
            height: width < 680 ? 844 : 1000,
          });
          await page.goto(base + route, { waitUntil: "networkidle" });
          await loadImages(page);
          const measurements = await page.evaluate(() => ({
            viewport: innerWidth,
            width: Math.max(
              document.documentElement.scrollWidth,
              document.body.scrollWidth,
            ),
            projects: [...document.querySelectorAll(".project")].map((p) => {
              const rect = p.getBoundingClientRect(),
                copy = p.querySelector(".project-copy").getBoundingClientRect();
              return {
                id: p.id,
                height: rect.height,
                width: rect.width,
                copyTop: copy.top - rect.top,
                copyBottom: rect.bottom - copy.bottom,
                clipped: copy.top < rect.top || copy.bottom > rect.bottom + 1,
              };
            }),
          }));
          report.responsive.push({ width, route, ...measurements });
          assert.ok(
            measurements.width <= width + 1,
            `Overflow at ${width} ${route}: ${measurements.width}`,
          );
          assert.ok(
            measurements.projects.every((p) => !p.clipped && p.copyBottom <= 2),
          );
          if ([390, 1440].includes(width)) {
            const label =
              (route === "/" ? "home" : "services") +
              (width === 390 ? "-mobile" : "-desktop");
            await page.screenshot({
              path: path.join(out, label + "-full.png"),
              fullPage: true,
            });
            await page.screenshot({
              path: path.join(out, label + "-hero.png"),
            });
            const sections =
              route === "/"
                ? [
                    "izar",
                    "hirehr",
                    "studentos",
                    "fieldline",
                    "sentiq-labs",
                    "capabilities",
                    "about",
                    "beyond",
                    "contact",
                  ]
                : [
                    "services",
                    "relevant-work",
                    "process",
                    "questions",
                    "enquiry",
                  ];
            for (const id of sections) {
              const loc = page.locator("#" + id);
              await loc.scrollIntoViewIfNeeded();
              await loc.screenshot({
                path: path.join(out, label + "-" + id + ".png"),
                style: ".site-header,.skip-link{visibility:hidden!important}",
              });
            }
          }
        }
      await page.close();
    },
  );
  await check(
    "Desktop navigation, anchors, static Services routing, refresh and history",
    async () => {
      const page = await newPage({ viewport: { width: 1440, height: 1000 } });
      await page.goto(base + "/");
      const links = await page
        .locator(".nav-links a")
        .evaluateAll((es) =>
          es.map((e) => ({
            label: e.textContent,
            href: e.getAttribute("href"),
          })),
        );
      assert.deepEqual(
        links.map((x) => x.label),
        ["Work", "Capabilities", "Experience", "Beyond", "Contact", "Services"],
      );
      for (const link of links.filter((x) => x.href.startsWith("#")))
        assert.equal(await page.locator(link.href).count(), 1);
      await page.getByRole("link", { name: "Services", exact: true }).click();
      assert.equal(new URL(page.url()).pathname, "/services/");
      await page.reload();
      assert.equal(
        await page.locator("h1").textContent(),
        "Have something you need built?",
      );
      await page.goBack();
      await page.goForward();
      assert.equal(new URL(page.url()).pathname, "/services/");
      const external = await page
        .locator("a[target=_blank]")
        .evaluateAll((es) => es.map((e) => ({ href: e.href, rel: e.rel })));
      assert.ok(external.every((x) => x.rel.includes("noopener")));
      await page.close();
    },
  );
  await check(
    "Mobile navigation, Escape, focus restoration and landscape layout",
    async () => {
      const page = await newPage({ viewport: { width: 390, height: 844 } });
      await page.goto(base + "/");
      const menu = page.locator(".menu-button");
      await menu.click();
      assert.equal(await menu.getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator(".nav-links a").count(), 6);
      await page.screenshot({ path: path.join(out, "mobile-navigation.png") });
      await page.keyboard.press("Escape");
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
      assert.equal(
        await menu.evaluate((el) => document.activeElement === el),
        true,
      );
      await menu.click();
      await page.locator('.nav-links a[href="#work"]').click();
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
      await page.setViewportSize({ width: 844, height: 390 });
      await page.goto(base + "/services/");
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.close();
    },
  );
  await check(
    "Capability evidence, arrow keys, FAQ and copy email behaviour",
    async () => {
      const page = await newPage();
      await page.goto(base + "/");
      await page.locator(".capability-item").nth(1).click();
      assert.match(
        await page.locator("#evidence-copy").textContent(),
        /FieldLine/,
      );
      await page.locator(".capability-item").nth(1).press("End");
      assert.match(
        await page.locator("#evidence-title").textContent(),
        /People/,
      );
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.locator("[data-copy-email]").click();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        "contact@sounakpoddar.com",
      );
      await page.goto(base + "/services/");
      await page.locator("summary").first().click();
      assert.equal(
        await page.locator("details").first().getAttribute("open"),
        "",
      );
      await page.close();
    },
  );
  await check(
    "Service enquiry preselection survives refresh, deep links and history",
    async () => {
      const page = await newPage();
      await mockForm(page);
      await page.goto(base + "/services/");
      await page.locator('[data-enquire="api-integration"]').click();
      assert.equal(
        await page.locator("#service").inputValue(),
        "api-integration",
      );
      await page.reload();
      assert.equal(
        await page.locator("#service").inputValue(),
        "api-integration",
      );
      await page.locator('[data-enquire="ai-applications"]').click();
      await page.goBack();
      assert.equal(
        await page.locator("#service").inputValue(),
        "api-integration",
      );
      await page.close();
    },
  );
  await check(
    "Accessible form validation and honest provider-accepted success state",
    async () => {
      const page = await newPage();
      const count = await mockForm(page);
      await page.goto(base + "/services/#enquiry");
      await page.locator("button[type=submit]").waitFor({ state: "visible" });
      await page.waitForFunction(
        () => !document.querySelector("[type=submit]").disabled,
      );
      await page.locator("[type=submit]").click();
      assert.equal(
        await page.locator("#name").getAttribute("aria-invalid"),
        "true",
      );
      assert.equal(count(), 0);
      assert.equal(
        await page
          .locator("#name")
          .evaluate((el) => document.activeElement === el),
        true,
      );
      await fillForm(page);
      await page.locator("[type=submit]").click();
      await page.waitForFunction(
        () =>
          document.querySelector("#form-status").dataset.state === "success",
      );
      assert.match(
        await page.locator("#form-status").textContent(),
        /accepted for email delivery/,
      );
      assert.equal(await page.locator("#name").inputValue(), "");
      assert.equal(count(), 1);
      await page.close();
    },
  );
  await check(
    "Loading state and concurrent client submissions send once",
    async () => {
      const page = await newPage();
      const count = await mockForm(page, { value: "slow" });
      await page.goto(base + "/services/#enquiry");
      await fillForm(page);
      await page.waitForFunction(
        () => !document.querySelector("[type=submit]").disabled,
      );
      await page.locator("[type=submit]").click();
      assert.equal(
        await page.locator("#project-enquiry").getAttribute("aria-busy"),
        "true",
      );
      await page.locator("#project-enquiry").evaluate((form) => {
        form.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
      });
      await page.waitForFunction(
        () =>
          document.querySelector("#form-status").dataset.state === "success",
      );
      assert.equal(count(), 1);
      await page.close();
    },
  );
  await check(
    "Provider and network failures retain input and allow a safe retry",
    async () => {
      for (const failure of ["provider", "network"]) {
        const page = await newPage();
        const mode = { value: failure };
        const count = await mockForm(page, mode);
        await page.goto(base + "/services/#enquiry");
        await fillForm(page);
        await page.waitForFunction(
          () => !document.querySelector("[type=submit]").disabled,
        );
        await page.locator("[type=submit]").click();
        await page.waitForFunction(
          () =>
            document.querySelector("#form-status").dataset.state === "error",
        );
        assert.equal(await page.locator("#name").inputValue(), "Demo founder");
        mode.value = "success";
        await page.waitForFunction(
          () => !document.querySelector("[type=submit]").disabled,
        );
        await page.locator("[type=submit]").click();
        await page.waitForFunction(
          () =>
            document.querySelector("#form-status").dataset.state === "success",
        );
        assert.equal(count(), 2);
        await page.close();
      }
    },
  );
  await check(
    "Unconfigured form fails closed and provides a direct email alternative",
    async () => {
      const page = await newPage();
      await page.goto(base + "/services/#enquiry");
      await page.waitForFunction(
        () => document.querySelector("#form-status").dataset.state === "error",
      );
      assert.equal(await page.locator("[type=submit]").isDisabled(), true);
      assert.match(
        await page.locator("#form-status").textContent(),
        /unavailable/,
      );
      assert.ok(
        await page.locator('a[href="mailto:contact@sounakpoddar.com"]').count(),
      );
      await page.close();
    },
  );
  await check(
    "Core content and navigation work without JavaScript",
    async () => {
      const page = await newPage({
        javaScriptEnabled: false,
        viewport: { width: 390, height: 844 },
      });
      await page.goto(base + "/");
      assert.equal(
        await page.locator("h1").innerText(),
        "Independent software developer.",
      );
      assert.equal(
        await page
          .getByRole("link", { name: "Services", exact: true })
          .isVisible(),
        true,
      );
      assert.equal(await page.locator("#beyond h3").count(), 4);
      await page.goto(base + "/services/");
      assert.match(await page.locator("noscript").innerText(), /Please email/);
      await page.close();
    },
  );
  await check(
    "Reduced motion, image failures and keyboard focus stay usable",
    async () => {
      const page = await newPage({ reducedMotion: "reduce" });
      await page.route("**/assets/projects/hirehr-*", (route) => route.abort());
      await page.goto(base + "/");
      assert.equal(
        await page.evaluate(
          () => getComputedStyle(document.documentElement).scrollBehavior,
        ),
        "auto",
      );
      await page.locator("#hirehr").scrollIntoViewIfNeeded();
      await page.waitForFunction(() =>
        document
          .querySelector("#hirehr")
          .hasAttribute("data-image-unavailable"),
      );
      assert.match(
        await page.locator("#hirehr .project-summary").innerText(),
        /commissioned/,
      );
      await page.keyboard.press("Tab");
      const focus = await page.evaluate(
        () => getComputedStyle(document.activeElement).outlineStyle,
      );
      assert.notEqual(focus, "none");
      await page.close();
    },
  );
  await check(
    "Automated WCAG 2.2 AA checks on both pages, desktop and mobile",
    async () => {
      const page = await newPage();
      for (const width of [390, 1440])
        for (const route of ["/", "/services/"]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.goto(base + route);
          await loadImages(page);
          const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze();
          report.accessibility.push({
            width,
            route,
            violations: results.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              description: v.description,
              nodes: v.nodes.map((n) => ({
                target: n.target,
                summary: n.failureSummary,
              })),
            })),
            incomplete: results.incomplete.map((v) => v.id),
          });
        }
      assert.equal(
        report.accessibility.reduce((n, x) => n + x.violations.length, 0),
        0,
      );
      await page.close();
    },
  );
  await check(
    "Idle activity and repeated scrolling do not produce a mutation loop",
    async () => {
      const page = await newPage();
      await page.goto(base + "/");
      await loadImages(page);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Performance.enable");
      await page.evaluate(() => {
        window.qaMutations = 0;
        window.qaObserver = new MutationObserver(
          (records) => (window.qaMutations += records.length),
        );
        window.qaObserver.observe(document.body, {
          attributes: true,
          childList: true,
          subtree: true,
        });
      });
      for (let n = 0; n < 6; n++) {
        await page.locator("#contact").scrollIntoViewIfNeeded();
        await page.locator("#work").scrollIntoViewIfNeeded();
        await page.setViewportSize({ width: n % 2 ? 1440 : 390, height: 1000 });
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.waitForTimeout(500);
      const a = await cdp.send("Performance.getMetrics");
      await page.evaluate(() => {
        window.qaMutations = 0;
      });
      await page.waitForTimeout(2000);
      const z = await cdp.send("Performance.getMetrics");
      const map = (x) =>
        Object.fromEntries(x.metrics.map((m) => [m.name, m.value]));
      report.stability = {
        idleSeconds: 2,
        idleMutations: await page.evaluate(() => window.qaMutations),
        idleTaskDurationMs: (map(z).TaskDuration - map(a).TaskDuration) * 1000,
        idleLayoutCount: map(z).LayoutCount - map(a).LayoutCount,
        heapUsedBytes: map(z).JSHeapUsedSize,
      };
      assert.equal(report.stability.idleMutations, 0);
      assert.equal(report.stability.idleLayoutCount, 0);
      await page.close();
    },
  );
} finally {
  await browser.close();
  server.close();
  // Expected failures are kept separate from unexpected runtime exceptions.
  report.expectedNetworkErrors = [
    ...new Set(
      report.consoleErrors.filter(
        (x) => x.includes("502") || x.includes("ERR_FAILED"),
      ),
    ),
  ];
  report.consoleErrors = [
    ...new Set(
      report.consoleErrors.filter(
        (x) => !x.includes("502") && !x.includes("ERR_FAILED"),
      ),
    ),
  ];
  await writeFile(
    path.join(out, "browser-report.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify({
      checks: report.checks.length,
      failed: report.checks
        .filter((c) => c.status === "failed")
        .map((c) => c.name),
      consoleErrors: report.consoleErrors,
      stability: report.stability,
    }),
  );
}
if (report.checks.some((c) => c.status === "failed")) process.exitCode = 1;
