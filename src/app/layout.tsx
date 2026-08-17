import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { AuthProvider } from "@/components/auth/auth-provider";
import { BillnivoProvider } from "@/providers/billnivo-provider";
import { ConfirmProvider } from "@/components/ui/confirm-provider";
import { getOptionalAuthIdentity } from "@/services/auth/user-context";

export const metadata: Metadata = {
  title: "Billnivo — Billing & Shop Management",
  description: "Billing, POS, inventory and business management with Billnivo.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await getOptionalAuthIdentity();

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <BillnivoProvider>
          <AuthProvider identity={identity}>
            <ConfirmProvider>
              <AppShell>{children}</AppShell>
            </ConfirmProvider>
          </AuthProvider>
        </BillnivoProvider>
      </body>
    </html>
  );
}
