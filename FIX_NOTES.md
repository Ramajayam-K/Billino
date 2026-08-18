# Billnivo POS / Action Menu / Inventory Runtime Fix

Applied fixes:
- POS product stock refreshes immediately after a successful sale by re-running the current product search.
- Product, Purchase, Supplier, Shop, Shop Users, Users, Inventory, Payment, Expense and Branch action menus use the shared portal-based FloatingActionMenu so menus render outside scrollable tables.
- Inventory View button remains available and the three-dot menu now exposes stock detail and stock ledger links.
- Inventory product detail server page now uses server-safe formatMoney/formatNumber from src/lib/format, fixing the client-function-from-server runtime error.
- Payment three-dot menu now opens and provides View receipt / View invoice.
- Expense three-dot menu now provides View / Edit / Delete instead of directly opening Edit.
- Branch actions now provide View / Edit / Manage Users / Set Main / Activate-Deactivate / Delete according to permissions; main branches cannot be deleted.
- Latest Shop Admin / granular permission type fixes from the prior build iterations are included.

Validation performed in the sandbox:
- TypeScript transpile/syntax pass for all changed TS/TSX files: passed.
- scripts/audit-ui-overlays.mjs: passed.
- Full npm/Next build could not be executed here because the sandbox copy does not contain a complete node_modules/@types installation. Run npm run build in your local project after replacing the files.
