import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("src");
const EXTENSIONS = new Set([".ts", ".tsx"]);
const findings = [];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return EXTENSIONS.has(path.extname(entry.name)) ? [full] : [];
  });
}

for (const file of walk(ROOT)) {
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split(/\r?\n/);

  lines.forEach((line, index) => {
    const normalized = line.replace(/\s+/g, " ").trim();

    if (
      normalized.includes("bg-white") &&
      !normalized.includes("dark:bg-") &&
      !file.includes("/print/") &&
      !file.includes("invoice-share") &&
      !normalized.includes("bg-white shadow transition")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "LIGHT_SURFACE_WITHOUT_DARK",
        text: normalized,
      });
    }

    if (
      normalized.includes("hover:bg-slate-") &&
      !normalized.includes("dark:hover:bg-") &&
      !normalized.includes("dark:")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "HOVER_WITHOUT_DARK",
        text: normalized,
      });
    }

    if (
      normalized.includes("<select") &&
      normalized.includes("bg-transparent")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "TRANSPARENT_NATIVE_SELECT",
        text: normalized,
      });
    }

    if (
      normalized.includes('type="checkbox"') &&
      normalized.includes("is_active")
    ) {
      findings.push({
        file,
        line: index + 1,
        type: "RAW_STATUS_CHECKBOX",
        text: normalized,
      });
    }
  });
}

if (!findings.length) {
  console.log("Theme audit: no obvious light/dark consistency issues found.");
  process.exit(0);
}

console.log(`Theme audit: ${findings.length} item(s) need review.\n`);

for (const item of findings) {
  console.log(`${item.type}  ${path.relative(process.cwd(), item.file)}:${item.line}`);
  console.log(`  ${item.text.slice(0, 220)}\n`);
}

process.exitCode = 1;
