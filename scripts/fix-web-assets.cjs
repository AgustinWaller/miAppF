// Sites omite directorios llamados node_modules incluso dentro de dist.
// Reubicar los recursos compilados evita enlaces rotos de fuentes e íconos.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const dist = path.resolve("dist");
const source = path.join(dist, "assets", "node_modules");
if (!fs.existsSync(source)) throw new Error("No se encontraron los recursos web de Expo.");
fs.cpSync(source, path.join(dist, "vendor-assets"), { recursive: true });
const bundleDir = path.join(dist, "_expo", "static", "js", "web");
let html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
let changed = 0;
for (const filename of fs.readdirSync(bundleDir).filter(name => name.endsWith(".js"))) {
  if (!html.includes(filename)) continue;
  const sourcePath = path.join(bundleDir, filename);
  const original = fs.readFileSync(sourcePath, "utf8");
  const updated = original.replaceAll("/assets/node_modules/", "/vendor-assets/");
  if (updated === original) continue;
  const hash = crypto.createHash("sha256").update(updated).digest("hex").slice(0, 32);
  const target = filename.replace(/-[a-f0-9]{32}\.js$/, `-${hash}.js`);
  if (target === filename) throw new Error(`Nombre de bundle inesperado: ${filename}`);
  fs.writeFileSync(path.join(bundleDir, target), updated);
  html = html.replaceAll(filename, target);
  changed++;
}
if (!changed) throw new Error("No se encontraron enlaces de recursos para corregir.");
fs.writeFileSync(path.join(dist, "index.html"), html);
console.log(`Recursos de Expo reubicados; ${changed} bundle(s) actualizado(s).`);
