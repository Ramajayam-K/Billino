# Billnivo

<div align="center">
  <strong>Modern Billing, POS, Inventory & Business Management Platform</strong>
  <br />
  <sub>Built for multi-shop and multi-branch retail operations with Supabase, Next.js, TypeScript and Tailwind CSS.</sub>
</div>

<br />

<div align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.3-black?logo=next.js" />
  <img alt="React" src="https://img.shields.io/badge/React-19.2-149ECA?logo=react" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Database%20%26%20Auth-3FCF8E?logo=supabase&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" />
</div>

---

## Overview

**Billnivo** is a full-stack business management application for retail billing and day-to-day shop operations. It combines POS billing, products, purchases, inventory, suppliers, customers, payments, expenses, invoices, profit analysis, reports, shops, branches, users, permissions, notifications and profile management in one responsive application.

The project uses the **Next.js App Router** with server/client component separation, **Supabase** for authentication and data access, **TypeScript** for application contracts, and **Tailwind CSS** for the responsive UI.

> **UI reference:** the root-level `Module UI/` folder contains the module screenshots used as the visual reference for the application. Keep this folder in the repository root so the screenshot links in this README continue to work.

---

## Application Preview

<div align="center">
  <img src="Module%20UI/Dashboard%20%26%20Basic%20Reports.png" alt="Billnivo Dashboard" width="900" />
</div>

<p align="center"><sub>Dashboard and business reporting overview</sub></p>

---

## What Billnivo Includes

| Area | Capabilities | Main route |
|---|---|---|
| Authentication | Login, auth callback, password reset | `/login` |
| Dashboard | Business KPIs, charts, summaries and reporting tables | `/dashboard` |
| Sales / POS | Product search, cart, customer selection, billing, hold/recent bills and payment flow | `/sales/pos` |
| Products | Products, categories, brands, units, barcodes, import/export | `/products` |
| Purchases | Supplier purchases, purchase entry, payment recording and purchase history | `/purchases` |
| Inventory | Stock overview, stock adjustment, stock ledger and product-level stock detail | `/inventory` |
| Customers | Customer records, profile/history, payment collection and export | `/customers` |
| Suppliers | Supplier records, purchase relationship and supplier ledger | `/suppliers` |
| Invoices | Invoice list/detail, print, PDF and sharing workflows | `/invoices` |
| Payments | Payment records, customer/supplier dues, receipts and exports | `/payments` |
| Expenses | Expense tracking, categories, filtering, reporting and export | `/expenses` |
| Profit & Loss | Revenue/cost/expense analysis, profit metrics and product profitability | `/profit-loss` |
| Reports | Operational and financial report views with print support | `/reports` |
| Shops | Shop profile and multi-shop administration | `/shops` |
| Branches | Branch creation, status, main-branch management and branch access | `/branches` |
| Users & Permissions | Staff users, roles and granular View/Create/Update/Delete permissions | `/users` |
| Notifications | Notification center, detail actions and preferences | `/notifications` |
| Profile | Personal profile, password and preferences | `/profile` |

---

## Module UI Gallery

The screenshots below are loaded directly from the root `Module UI/` directory.

### Authentication & Profile

<table>
  <tr>
    <td width="50%"><img src="Module%20UI/login.png" alt="Login UI" /></td>
    <td width="50%"><img src="Module%20UI/profile.png" alt="Profile UI" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Login</strong></td>
    <td align="center"><strong>Profile</strong></td>
  </tr>
</table>

### Shop, Branch & User Administration

<table>
  <tr>
    <td width="33%"><img src="Module%20UI/shop.png" alt="Shop Management" /></td>
    <td width="33%"><img src="Module%20UI/Branch.png" alt="Branch Management" /></td>
    <td width="33%"><img src="Module%20UI/user_mangemtn.png" alt="User Management" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Shop Management</strong></td>
    <td align="center"><strong>Branch Management</strong></td>
    <td align="center"><strong>User Management</strong></td>
  </tr>
</table>

### Product Master Data

<table>
  <tr>
    <td width="33%"><img src="Module%20UI/Product%2C%20Category%20%26%20Barcode.png" alt="Products Categories and Barcode" /></td>
    <td width="33%"><img src="Module%20UI/brand.png" alt="Brand Management" /></td>
    <td width="33%"><img src="Module%20UI/unit.png" alt="Unit Management" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Products, Categories & Barcode</strong></td>
    <td align="center"><strong>Brands</strong></td>
    <td align="center"><strong>Units</strong></td>
  </tr>
</table>

### Sales, Invoices & Payments

<table>
  <tr>
    <td width="33%"><img src="Module%20UI/POS%20%26%20Invoice.png" alt="POS and Invoice" /></td>
    <td width="33%"><img src="Module%20UI/invoice.png" alt="Invoice Management" /></td>
    <td width="33%"><img src="Module%20UI/Payments.png" alt="Payment Management" /></td>
  </tr>
  <tr>
    <td align="center"><strong>POS & Billing</strong></td>
    <td align="center"><strong>Invoices</strong></td>
    <td align="center"><strong>Payments</strong></td>
  </tr>
</table>

### Customers, Suppliers & Purchasing

<table>
  <tr>
    <td width="33%"><img src="Module%20UI/Customer%20Management.png" alt="Customer Management" /></td>
    <td width="33%"><img src="Module%20UI/Supplier%20%26%20Purchase.png" alt="Supplier and Purchase" /></td>
    <td width="33%"><img src="Module%20UI/Customer%20%20Supplier%20Due%20Management.png" alt="Customer Supplier Due Management" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Customers</strong></td>
    <td align="center"><strong>Suppliers & Purchases</strong></td>
    <td align="center"><strong>Receivables & Payables</strong></td>
  </tr>
</table>

### Inventory, Expenses & Profitability

<table>
  <tr>
    <td width="33%"><img src="Module%20UI/Stock%20%2B%20Investment%20%2B%20Stock%20Ledger.png" alt="Inventory and Stock Ledger" /></td>
    <td width="33%"><img src="Module%20UI/Expenses.png" alt="Expense Management" /></td>
    <td width="33%"><img src="Module%20UI/Profit%20%26%20Loss.png" alt="Profit and Loss" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Inventory & Stock Ledger</strong></td>
    <td align="center"><strong>Expenses</strong></td>
    <td align="center"><strong>Profit & Loss</strong></td>
  </tr>
</table>

### Reporting, Sharing & Notifications

<table>
  <tr>
    <td width="33%"><img src="Module%20UI/Dashboard%20%26%20Basic%20Reports.png" alt="Dashboard and Reports" /></td>
    <td width="33%"><img src="Module%20UI/PDF%20%2B%20Print%20%2B%20WhatsApp%20Invoice.png" alt="PDF Print WhatsApp Invoice" /></td>
    <td width="33%"><img src="Module%20UI/notification.png" alt="Notification Center" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Dashboard & Reports</strong></td>
    <td align="center"><strong>PDF / Print / WhatsApp</strong></td>
    <td align="center"><strong>Notifications</strong></td>
  </tr>
</table>

---

## Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16.3 App Router |
| UI | React 19 + Tailwind CSS 4 |
| Language | TypeScript 5 |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth + SSR helpers |
| Server communication | Server Components, Server Actions and route handlers |
| Icons | Lucide React |
| PDF generation | `pdf-lib` |
| Barcode rendering | `react-barcode` |
| Numeric calculations | `decimal.js` |
| Email integration | Resend-compatible API configuration |
| WhatsApp integration | WhatsApp Graph API configuration |

---

## Project Architecture

```text
billnivo/
├── Module UI/                  # Visual UI references used by this README
├── CodeMD/                     # Module-by-module implementation/reference documents
├── public/                     # Static public assets
├── scripts/                    # UI/theme/form audit utilities
├── supabase/
│   └── migrations/             # Database schema/RPC/permission migrations
├── src/
│   ├── app/                    # Next.js pages and route handlers
│   ├── components/             # Module and shared UI components
│   │   ├── layout/             # App shell, sidebar, header, mobile navigation
│   │   └── ui/                 # Shared primitives, dialogs, toast, floating menus
│   ├── lib/                    # Formatting, Supabase, PDF/report helpers
│   ├── providers/              # Application context/providers
│   ├── services/               # Server-side queries, mutations and authorization
│   ├── types/                  # Shared TypeScript contracts
│   └── validations/            # Input and form validation
├── next.config.ts
├── package.json
├── tsconfig.json
└── README.md
```

### Module pattern

Most business modules follow a predictable structure:

```text
src/app/<module>/                 # Route/page layer
src/components/<module>/          # Presentation + client interaction
src/services/<module>/auth.ts     # Authorization checks
src/services/<module>/queries.ts  # Read operations
src/services/<module>/mutations.ts# Server mutations/actions
src/types/...                     # TypeScript data contracts
src/validations/...               # Validation rules
```

This separation keeps UI, authorization and database operations easier to review and maintain.

---

## Authentication & Authorization

Billnivo uses Supabase authentication with shop/branch-aware authorization.

Supported staff roles currently include:

- `owner`
- `admin`
- `manager`
- `cashier`
- `inventory`
- `accountant`

Permissions can be controlled at module level and support granular actions:

```text
View | Create | Update | Delete
```

Permission-aware modules include dashboard, counters, purchases, stock, POS, customers, expenses, profit, reports, settings, shops, users and branches.

> UI visibility is not the only security layer. Sensitive operations should continue to be checked in server-side service/auth code and by appropriate Supabase database policies/RPC rules.

---

## Getting Started

### 1. Prerequisites

Install or prepare:

- Node.js 20+ recommended
- npm
- A Supabase project
- The database migrations from `supabase/migrations/`

Optional integrations require credentials for email and WhatsApp delivery.

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create `.env.local` in the project root.

```env
# Supabase - required
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=

# Required only by server-side operations that use elevated Supabase access
SUPABASE_SERVICE_ROLE_KEY=

# Application URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Invoice email integration - optional
RESEND_API_KEY=
INVOICE_EMAIL_FROM=

# WhatsApp invoice integration - optional
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_GRAPH_API_VERSION=
```

> Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser/client-side code and never commit real secrets to source control.

### 4. Apply the database migrations

The repository contains ordered SQL migrations under:

```text
supabase/migrations/
```

Apply them to the target Supabase project before testing all business modules. Use your normal Supabase CLI workflow or run the migrations through an appropriate database deployment process.

### 5. Start the development server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

---

## Production Build

Always run the production build before deployment:

```bash
npm run build
```

Then start the production server with:

```bash
npm run start
```

The build is especially important because it validates Next.js compilation and TypeScript contracts across the entire application.

---

## Available Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the local development server |
| `npm run build` | Create and type-check the production build |
| `npm run start` | Run the built production application |
| `npm run lint` | Run ESLint checks |

The repository also contains focused audit scripts:

```bash
node scripts/audit-ui-overlays.mjs
node scripts/audit-theme-consistency.mjs
node scripts/audit-form-validation.mjs
```

These are useful when changing tables, action menus, modals, filters, inputs or responsive layouts.

---

## Important Business Flows

### Sales / POS

```text
Select branch
   ↓
Search / scan product
   ↓
Add item to cart
   ↓
Select or quick-add customer
   ↓
Review totals
   ↓
Collect payment
   ↓
Create invoice + update stock
   ↓
Print / PDF / share invoice
```

### Purchasing & Inventory

```text
Supplier
   ↓
Create purchase
   ↓
Record purchase payment
   ↓
Increase / reconcile stock
   ↓
Stock ledger
   ↓
Inventory valuation & availability
```

### Customer / Supplier Dues

```text
Invoice or purchase balance
   ↓
Due record
   ↓
Receive / make payment
   ↓
Ledger update
   ↓
Updated outstanding balance
```

### Multi-Shop Administration

```text
Shop
   ↓
Branch
   ↓
User / Staff
   ↓
Role
   ↓
Module permissions
   ↓
View / Create / Update / Delete access
```

---

## UI & Responsive Design Guidelines

The application is designed for desktop, tablet and mobile use.

When adding or modifying UI:

1. Use components and visual patterns already present in `src/components/ui/` and `src/components/layout/`.
2. Treat `Module UI/` screenshots as a visual reference for spacing, hierarchy and module behavior.
3. Do not place action dropdowns inside clipped `overflow-x-auto` table containers; use the shared floating/portal action menu pattern.
4. Ensure dialogs and drawers fit within the viewport and remain scrollable on smaller devices.
5. Match input, select, date, search and filter controls with the existing Billnivo design instead of browser-default styling.
6. Test dark/light appearance where the component supports both themes.
7. Re-run the UI audit scripts after changing tables, dropdowns, modals or form controls.

---

## Database & Supabase Notes

The `supabase/migrations/` folder contains the application database evolution for modules such as:

- Customers
- Expenses
- Inventory and stock ledger
- Invoice delivery/sharing
- Payments
- POS billing
- Products
- Receivables/payables
- Shop users and permissions
- Suppliers and purchases
- Branches
- Shops
- Users and permission management
- Brands
- Units
- Notifications
- Profile management

Some modules rely on database functions/RPCs and permission migrations, so copying only frontend files without applying the matching migration can produce runtime errors even when `npm run build` succeeds.

---

## Module Documentation

Detailed implementation notes are stored in the `CodeMD/` folder. Examples include:

```text
CodeMD/Billnivo_POS_Billing_Invoice_Full_Code.md
CodeMD/Billnivo_Product_Management_Full_Code.md
CodeMD/Billnivo_Inventory_Full_Code.md
CodeMD/Billnivo_Supplier_Purchase_Management_Full_Code.md
CodeMD/Billnivo_Payment_Management_Full_Code.md
CodeMD/Billnivo_Expense_Management_Full_Code.md
CodeMD/Billnivo_Branch_Management_Full_Code.md
CodeMD/Billnivo_Users_Permissions_Full_Code.md
```

Use these documents when you need module-specific implementation history or file-by-file reference code.

---

## Before Creating a Pull Request / Release

Use this checklist:

- [ ] `npm run lint` passes
- [ ] `npm run build` passes without TypeScript errors
- [ ] UI overlay audit passes
- [ ] Theme consistency audit passes
- [ ] Form validation audit passes
- [ ] Desktop layout checked
- [ ] Mobile layout checked
- [ ] Three-dot menus open outside scrollable tables
- [ ] Dialogs/drawers do not overflow the device viewport
- [ ] Role/permission restrictions tested
- [ ] POS sale updates inventory correctly
- [ ] Purchase flow updates stock correctly
- [ ] Payment/due balances update correctly
- [ ] Invoice print/PDF/share flow tested
- [ ] Required Supabase migrations applied
- [ ] No secrets are committed

---

## Troubleshooting

### `npm run build` reports TypeScript errors

Fix the type contract rather than hiding the issue with `any`. Shared types under `src/types/` are used by multiple modules, so a change to permissions, users, shops or branches may require corresponding updates in service and UI files.

### A three-dot menu is clipped inside a table

Use the shared floating action menu/portal approach instead of rendering an absolutely positioned menu inside the table's scrolling container.

### Data changes only appear after leaving and reopening a module

After a successful mutation, refresh/revalidate the affected data source and route. POS stock, payment totals and dashboard counters should be re-fetched or revalidated after the underlying transaction completes.

### UI works but Supabase returns a runtime error

Check that all required migrations/RPCs were applied and that the current authenticated user has the necessary shop/branch/module permission.

### Invoice email or WhatsApp delivery does not work

Confirm the optional integration environment variables are configured and that the external provider credentials are valid.

---

## Security Guidelines

- Keep `.env.local` out of version control.
- Never expose Supabase service-role credentials to client components.
- Keep authentication/authorization validation on the server for sensitive mutations.
- Maintain shop and branch isolation in queries and mutations.
- Apply database-side policies and RPC permission checks where required.
- Validate all user input before database writes.

---

## Repository Design Source

The root `Module UI/` directory is the visual design reference for Billnivo modules:

```text
Module UI/
├── Dashboard & Basic Reports.png
├── POS & Invoice.png
├── Product, Category & Barcode.png
├── Stock + Investment + Stock Ledger.png
├── Supplier & Purchase.png
├── Customer Management.png
├── Customer  Supplier Due Management.png
├── Payments.png
├── Expenses.png
├── Profit & Loss.png
├── PDF + Print + WhatsApp Invoice.png
├── Shop & User Management.png
├── shop.png
├── Branch.png
├── user_mangemtn.png
├── brand.png
├── unit.png
├── notification.png
├── profile.png
├── invoice.png
└── login.png
```

When the implementation and a screenshot differ, review the latest project requirements and keep the UI consistent across modules rather than copying isolated styles.

---

<div align="center">
  <strong>Billnivo</strong><br />
  <sub>Billing · POS · Inventory · Purchases · Payments · Reports · Multi-Shop Management</sub>
</div>
