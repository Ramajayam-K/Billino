import fs from "node:fs";
import path from "node:path";

const root = path.resolve("src");
const issues = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) inspect(full);
  }
}

function inspect(file) {
  const text = fs.readFileSync(file, "utf8");
  const relative = path.relative(process.cwd(), file);

  if (/\bwindow\.confirm\s*\(/.test(text) || /\bwindow\.alert\s*\(/.test(text)) {
    issues.push(`${relative}: native alert/confirm found`);
  }

  if (/overflow-x-auto[\s\S]{0,12000}absolute right-[^\"]+top-[^\"]+z-\d+/m.test(text)) {
    issues.push(`${relative}: table dropdown may be clipped; use FloatingActionMenu`);
  }
}

walk(root);

if (issues.length) {
  console.error("\nBillnivo UI overlay audit failed:\n");
  for (const issue of issues) console.error(`- ${issue}`);
  process.exitCode = 1;
} else {
  console.log("Billnivo UI overlay audit passed.");
}
