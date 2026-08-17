import type { UnitFormValues } from "@/types/unit";

function normalizeShortName(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function unitFormDataToValues(formData: FormData): UnitFormValues {
  return {
    name: String(formData.get("name") ?? "").trim(),
    shortName: normalizeShortName(String(formData.get("short_name") ?? "")),
    description: String(formData.get("description") ?? "").trim(),
    isActive: String(formData.get("is_active") ?? "") === "on",
  };
}

export function validateUnit(values: UnitFormValues) {
  const errors: Record<string, string> = {};

  if (!values.name) {
    errors.name = "Unit name is required.";
  } else if (values.name.length > 100) {
    errors.name = "Unit name must be 100 characters or fewer.";
  }

  if (!values.shortName) {
    errors.short_name = "Unit symbol / short name is required.";
  } else if (values.shortName.length > 20) {
    errors.short_name = "Unit symbol must be 20 characters or fewer.";
  } else if (!/^[A-Z0-9._/-]+$/.test(values.shortName)) {
    errors.short_name = "Use letters, numbers, dot, slash, underscore or hyphen only.";
  }

  if (values.description.length > 500) {
    errors.description = "Description must be 500 characters or fewer.";
  }

  return Object.keys(errors).length
    ? { errors }
    : { data: values, errors };
}
