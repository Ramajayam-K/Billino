import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const mutationDir = path.join(root, "src", "services");
const componentDir = path.join(root, "src", "components");
const failures = [];
const notes = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

for (const file of walk(mutationDir).filter((f) => /mutations\.ts$/.test(f))) {
  const source = fs.readFileSync(file, "utf8");
  const hasCreateOrUpdate = /export\s+async\s+function\s+(create|update|save)|export\s+const\s+(create|update|save)/i.test(source);
  if (!hasCreateOrUpdate) continue;
  const validates = /@\/validations\//.test(source) || /validate[A-Z]\w*\s*\(/.test(source);
  if (!validates) failures.push(`${path.relative(root, file)}: create/update mutation has no reusable validator`);
}

for (const file of walk(componentDir).filter((f) => /\.(tsx|ts)$/.test(f))) {
  const source = fs.readFileSync(file, "utf8");
  if (!/<form|onSubmit=/.test(source)) continue;
  const businessForm = /(form|drawer|dialog|panel)/i.test(path.basename(file));
  if (!businessForm) continue;
  const handlesErrors = /fieldErrors|setErrors|errors\.|role="alert"/.test(source);
  if (!handlesErrors) notes.push(`${path.relative(root, file)}: form has no explicit field-error rendering; verify this is a navigation/filter/auth form rather than a create/update form`);
}

console.log(`Validated mutation services: ${walk(mutationDir).filter((f) => /mutations\.ts$/.test(f)).length}`);
if (notes.length) {
  console.log("\nReview notes:");
  notes.forEach((note) => console.log(`- ${note}`));
}
if (failures.length) {
  console.error("\nValidation audit FAILED:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}
console.log("\nBillnivo create/update validation audit passed.");
