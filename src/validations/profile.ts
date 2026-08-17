export interface ProfileFormValues {
  fullName: string;
  mobile: string;
}

export function profileFormDataToValues(formData: FormData): ProfileFormValues {
  return {
    fullName: String(formData.get("full_name") ?? "").trim(),
    mobile: String(formData.get("mobile") ?? "").trim(),
  };
}

export function validateProfile(values: ProfileFormValues) {
  const errors: Record<string, string> = {};

  if (!values.fullName) {
    errors.full_name = "Full name is required.";
  } else if (values.fullName.length > 120) {
    errors.full_name = "Full name must be 120 characters or fewer.";
  }

  if (values.mobile) {
    const digits = values.mobile.replace(/\D/g, "");

    if (digits.length < 8 || digits.length > 15) {
      errors.mobile = "Enter a valid mobile number.";
    }
  }

  return Object.keys(errors).length
    ? { errors }
    : {
        data: {
          fullName: values.fullName,
          mobile: values.mobile,
        },
        errors,
      };
}

export function validateNewPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
) {
  const errors: Record<string, string> = {};

  if (!currentPassword) {
    errors.currentPassword = "Current password is required.";
  }

  if (!newPassword) {
    errors.newPassword = "New password is required.";
  } else if (newPassword.length < 8) {
    errors.newPassword = "Password must be at least 8 characters.";
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Confirm your new password.";
  } else if (newPassword !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (currentPassword && newPassword && currentPassword === newPassword) {
    errors.newPassword = "Choose a password different from your current password.";
  }

  return errors;
}
