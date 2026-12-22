// UI scan: fails on literal colours, Tailwind palette classes and px/rem arbitrary values in the cleaned views.
// Zero dependencies on purpose. Usage: node scripts/ui-scan.mjs [files...]
// With no arguments it scans the whole scope; with file arguments (e.g. from lint-staged) only those in scope.
// Tokens themselves live in src/styles/global.css, which is never in scope.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

// Paths are repo-relative, whatever directory the script is started from.
const ROOT = path.resolve(import.meta.dirname, "..");
process.chdir(ROOT);
const SCOPE_FILES = [
  "src/pages/index.astro",
  "src/pages/dev/ui.astro",
  "src/pages/profil/index.astro",
  "src/pages/profil/[id].astro",
  "src/components/Logo.astro",
];
const SCOPE_DIRS = ["src/components/map", "src/components/profile", "src/components/form"];
const SCOPE_EXT = /\.(ts|tsx|astro)$/;

// The /10x-ui hardcoded-value regex.
const PATTERN =
  /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(|-\[[0-9.]+(px|rem)\]|\b(bg|text|border|ring|outline|from|via|to|fill|stroke|shadow|divide)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/;

/** Repo-relative path with forward slashes, so Windows and absolute paths match the scope. */
function normalise(file) {
  return path.relative(ROOT, path.resolve(ROOT, file)).split(path.sep).join("/");
}

function inScope(rel) {
  return SCOPE_FILES.includes(rel) || (SCOPE_DIRS.some((dir) => rel.startsWith(`${dir}/`)) && SCOPE_EXT.test(rel));
}

function defaultScope() {
  const dirFiles = SCOPE_DIRS.flatMap((dir) =>
    readdirSync(dir, { recursive: true }).map((entry) => `${dir}/${String(entry).split(path.sep).join("/")}`),
  ).filter((rel) => SCOPE_EXT.test(rel));
  return [...SCOPE_FILES, ...dirFiles];
}

const args = process.argv.slice(2);
const files = args.length > 0 ? args.map(normalise).filter(inScope) : defaultScope();

let hits = 0;
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue; // A scope file that does not exist (or a deleted staged file) has nothing to scan.
  }
  text.split(/\r?\n/).forEach((line, index) => {
    if (PATTERN.test(line)) {
      hits++;
      console.log(`${file}:${index + 1}: ${line.trim()}`);
    }
  });
}

if (hits > 0) {
  console.error(`ui-scan: ${hits} hardcoded value(s). Use role tokens from src/styles/global.css instead.`);
  process.exit(1);
}
