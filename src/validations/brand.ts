import type {
  BrandFormValues,
} from "@/types/brand";

function normalizeCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-");
}

export function brandFormDataToValues(
  formData: FormData,
): BrandFormValues {
  return {
    name: String(
      formData.get("name") ?? "",
    ).trim(),
    code: normalizeCode(
      String(formData.get("code") ?? ""),
    ),
    description: String(
      formData.get("description") ?? "",
    ).trim(),
    isActive:
      String(
        formData.get("is_active") ?? "",
      ) === "on",
  };
}

export function validateBrand(
  values: BrandFormValues,
): {
  data?: BrandFormValues;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!values.name) {
    errors.name = "Brand name is required.";
  } else if (values.name.length > 120) {
    errors.name =
      "Brand name must be 120 characters or fewer.";
  }

  if (values.code.length > 80) {
    errors.code =
      "Brand code must be 80 characters or fewer.";
  }

  if (
    values.code &&
    !/^[A-Z0-9][A-Z0-9_-]*$/.test(
      values.code,
    )
  ) {
    errors.code =
      "Brand code can contain letters, numbers, hyphens and underscores.";
  }

  if (values.description.length > 500) {
    errors.description =
      "Description must be 500 characters or fewer.";
  }

  return Object.keys(errors).length
    ? { errors }
    : { data: values, errors };
}
