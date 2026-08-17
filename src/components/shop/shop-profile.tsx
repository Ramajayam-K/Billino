"use client";

import {
  ChangeEvent,
  FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ImagePlus,
  Save,
  Upload,
} from "lucide-react";
import {
  businessTypes,
  currencies,
  financialYears,
} from "@/lib/mock-data";
import {
  Button,
  Field,
  Input,
  Select,
} from "@/components/ui/primitives";
import { useBillnivo } from "@/providers/billnivo-provider";
import { ShopProfile as ShopProfileType } from "@/types";

export function ShopProfile() {
  const { shop, updateShop, addToast } = useBillnivo();
  const [form, setForm] =
    useState<ShopProfileType>(shop);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<
    Record<string, string>
  >({});
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(shop);
  }, [shop]);

  const setValue = (
    key: keyof ShopProfileType,
    value: string
  ) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: "",
    }));
  };

  const validate = () => {
    const next: Record<string, string> = {};

    if (!form.shopName.trim()) {
      next.shopName = "Shop name is required.";
    }

    if (!form.ownerName.trim()) {
      next.ownerName = "Owner name is required.";
    }

    if (!form.mobile.trim()) {
      next.mobile = "Mobile number is required.";
    }

    if (!form.email.trim()) {
      next.email = "Email address is required.";
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)
    ) {
      next.email = "Enter a valid email address.";
    }

    if (!form.address.trim()) {
      next.address = "Address is required.";
    }

    if (!form.city.trim()) {
      next.city = "City is required.";
    }

    if (!form.state.trim()) {
      next.state = "State is required.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    if (!validate()) {
      addToast(
        "Please correct the highlighted fields.",
        "error"
      );
      return;
    }

    try {
      setSaving(true);
      await updateShop(form);
    } catch (error) {
      addToast(
        error instanceof Error
          ? error.message
          : "Unable to save shop details.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const onLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      addToast(
        "Logo must be smaller than 2 MB.",
        "error"
      );
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setForm((current) => ({
        ...current,
        logoUrl: String(reader.result),
      }));
    };

    reader.readAsDataURL(file);
  };

  return (
    <section className="min-w-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-[#081722] xl:border-b-0 xl:border-r">
      <form onSubmit={submit} className="p-4 md:p-5">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] text-slate-400">
              <span>Settings</span>
              <span>›</span>
              <span>Shop &amp; Users</span>
              <span>›</span>
              <span className="text-slate-600 dark:text-slate-300">
                Shop Profile
              </span>
            </div>

            <h1 className="text-xl font-semibold tracking-tight">
              Shop Profile
            </h1>

            <p className="mt-1 text-[11px] text-slate-400">
              Manage your shop details and business
              information.
            </p>
          </div>

          <Button
            type="submit"
            size="sm"
            loading={saving}
          >
            <Save className="size-3.5" />
            Save Changes
          </Button>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="grid gap-4 lg:grid-cols-[120px_1fr]">
            <div>
              <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Shop Logo
              </p>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-[142px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-center dark:border-slate-700 dark:bg-slate-950/40"
              >
                {form.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.logoUrl}
                    alt="Shop logo"
                    className="size-16 rounded-xl object-cover"
                  />
                ) : (
                  <div className="grid size-16 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg">
                    <ImagePlus className="size-8" />
                  </div>
                )}

                <span className="mt-3 flex items-center gap-1 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                  <Upload className="size-3" />
                  Click to upload
                </span>
                <span className="mt-1 text-[8px] text-slate-400">
                  PNG, JPG or SVG. Max 2MB
                </span>
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                onChange={onLogo}
                className="hidden"
              />
            </div>

            <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field
                label="Shop Name"
                required
                error={errors.shopName}
              >
                <Input
                  value={form.shopName}
                  onChange={(e) =>
                    setValue("shopName", e.target.value)
                  }
                />
              </Field>

              <Field
                label="Owner Name"
                required
                error={errors.ownerName}
              >
                <Input
                  value={form.ownerName}
                  onChange={(e) =>
                    setValue("ownerName", e.target.value)
                  }
                />
              </Field>

              <Field label="Business Type" required>
                <Select
                  value={form.businessType}
                  onChange={(e) =>
                    setValue(
                      "businessType",
                      e.target.value
                    )
                  }
                >
                  {businessTypes.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </Select>
              </Field>

              <Field
                label="Mobile"
                required
                error={errors.mobile}
              >
                <Input
                  value={form.mobile}
                  onChange={(e) =>
                    setValue("mobile", e.target.value)
                  }
                />
              </Field>

              <Field
                label="Email"
                required
                error={errors.email}
              >
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setValue("email", e.target.value)
                  }
                />
              </Field>

              <Field label="GST / Tax Number">
                <Input
                  value={form.gstNumber}
                  onChange={(e) =>
                    setValue("gstNumber", e.target.value)
                  }
                />
              </Field>

              <Field
                label="Address"
                required
                error={errors.address}
                className="sm:col-span-2"
              >
                <Input
                  value={form.address}
                  onChange={(e) =>
                    setValue("address", e.target.value)
                  }
                />
              </Field>

              <Field
                label="City"
                required
                error={errors.city}
              >
                <Input
                  value={form.city}
                  onChange={(e) =>
                    setValue("city", e.target.value)
                  }
                />
              </Field>

              <Field
                label="State"
                required
                error={errors.state}
              >
                <Input
                  value={form.state}
                  onChange={(e) =>
                    setValue("state", e.target.value)
                  }
                />
              </Field>

              <Field label="Country" required>
                <Select
                  value={form.country}
                  onChange={(e) =>
                    setValue("country", e.target.value)
                  }
                >
                  <option>India</option>
                  <option>United States</option>
                  <option>United Kingdom</option>
                  <option>Singapore</option>
                </Select>
              </Field>

              <Field label="PIN / Postal Code" required>
                <Input
                  value={form.postalCode}
                  onChange={(e) =>
                    setValue("postalCode", e.target.value)
                  }
                />
              </Field>

              <Field label="Currency" required>
                <Select
                  value={form.currency}
                  onChange={(e) =>
                    setValue("currency", e.target.value)
                  }
                >
                  {currencies.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Financial Year" required>
                <Select
                  value={form.financialYear}
                  onChange={(e) =>
                    setValue(
                      "financialYear",
                      e.target.value
                    )
                  }
                >
                  {financialYears.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </Select>
              </Field>

              <Field label="Invoice Prefix" required>
                <Input
                  value={form.invoicePrefix}
                  onChange={(e) =>
                    setValue(
                      "invoicePrefix",
                      e.target.value
                    )
                  }
                />
              </Field>

              <Field
                label="Timezone"
                required
                className="sm:col-span-2 xl:col-span-3"
              >
                <Select
                  value={form.timezone}
                  onChange={(e) =>
                    setValue("timezone", e.target.value)
                  }
                >
                  <option>
                    (GMT+05:30) India Standard Time
                    (Asia/Kolkata)
                  </option>
                  <option>
                    (GMT+00:00) Greenwich Mean Time
                  </option>
                  <option>
                    (GMT-05:00) Eastern Time
                  </option>
                </Select>
              </Field>
            </div>
          </div>
        </div>
      </form>
    </section>
  );
}