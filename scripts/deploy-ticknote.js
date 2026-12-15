const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "dist-out");
const deployDir = "E:\\SoftWare\\TickNote";
const product = "TickNote";

function findPortable() {
  const preferred = path.join(outDir, `${product}.exe`);
  if (fs.existsSync(preferred)) return preferred;
  if (!fs.existsSync(outDir)) return null;
  const match = fs
    .readdirSync(outDir)
    .filter((name) => /^TickNote(\.exe)?$/i.test(name) || /^TickNote\.exe$/i.test(name))
    .map((name) => path.join(outDir, name))
    .filter((p) => fs.statSync(p).isFile())
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  return match || null;
}

const src = findPortable();
if (!src) {
  console.error(`No TickNote.exe found under ${outDir}`);
  process.exit(1);
}

fs.mkdirSync(deployDir, { recursive: true });
const latest = path.join(deployDir, `${product}.exe`);
fs.copyFileSync(src, latest);
console.log(`Deployed:\n  ${latest}`);
