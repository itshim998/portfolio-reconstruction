import { rm, mkdir, cp, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
for (const path of [
  "index.html",
  "404.html",
  "services",
  "assets",
  "robots.txt",
  "sitemap.xml",
  "_routes.json",
])
  await cp(path, `dist/${path}`, { recursive: true });
// Explicit allowlist: never publish source, tests, environment files or reference material.
const hashes = [];
for (const file of ["index.html", "services/index.html"]) {
  const html = await readFile(file, "utf8");
  for (const [, body] of html.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  ))
    hashes.push(
      `'sha256-${createHash("sha256").update(body).digest("base64")}'`,
    );
}
const headers = await readFile("_headers", "utf8");
await writeFile(
  "dist/_headers",
  headers.replace("SCRIPT_HASHES", hashes.join(" ")),
);
console.log(
  "Built allowlisted static pages and local assets in dist/. Workers API entrypoint remains outside public assets.",
);
