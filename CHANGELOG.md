# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.0] - 2026-11-30

### Breaking Changes
- **Per-Organization Receipt Configuration:** Replaced global `appSettings.togglePublicLedgerReceipts` with per-organization `organizationReceiptConfig` (`publicReceiptsEnabled`, `defaultPaperSize`, and WhatsApp escalation settings).
- **One Device = One Key Signing Model:** Updated key/device registration & expiry APIs (`requestDeviceRegistration`, `approveKey` with `expiryDays`, `extendKeyExpiry`, `getMyDeviceStatus`) and rejected expired signing keys during ledger commits.
- **IndexedDB v2 Singleton Device Key Store:** Migrated browser key storage to the `device-keys` store scoped by `organizationId:userId`. Existing treasurers re-authorize their browser in 1 tap via the inline `AuthorizeDeviceCard` or Profile → Trusted Devices.

### Added
- **Unified Digital + Physical Receipts (`/r/:code`):** Pre-numbered physical receipt slip generation (`KSL-XXXXXX` using unambiguous Crockford Base32 alphabet), WhatsApp escalation, and mobile-first `ReceiptsPane`.
- **Local SVG QR & Browser Print Engine:** Crisp black-on-white receipt printing supporting A4 (4-up, 6-up, single) and Thermal (80mm, 58mm) layouts.
- **One-Device-One-Key with Expiry:** Automatic approval for owners/admins (90-day default expiry), `30d`/`90d`/`1y`/`Never` expiry presets, `Extend` / `Revoke` controls, and Trusted Devices management in User Profile.
- **4-Tab Treasury Admin UI:** Consolidated Treasury Admin into `Funds & Dues`, `Devices`, `Payments & Receipts`, and `Roster & Members`.
- **Streamlined Dues & Checkout Flows:** Direct member self-pay checkout to `/invoice/:invoiceNumber`, direct multi-cycle dues recording in `MemberDuesSheet`, and prominent `Bulk Record` entry point.
- **Database Migration (`migrations/v2ToV3:run`):** Idempotent, paginated, dry-run-capable Convex migration from v2.1.1 to v3.0.0.

### Upgrade Commands
1. **Dry run** (preview counts without mutating data):
   ```bash
   npx convex run migrations/v2ToV3:run '{"dryRun": true}'
   ```
2. **Apply migration** (seed `organizationReceiptConfig`, backfill `pendingKeys` & `treasurerKeys`):
   ```bash
   npx convex run migrations/v2ToV3:run '{"dryRun": false}'
   ```
3. **Optional legacy key expiry & cleanup** (set 90-day expiry on legacy active keys and remove deprecated `enablePublicLedgerReceipts` from `appSettings`):
   ```bash
   npx convex run migrations/v2ToV3:run '{"dryRun": false, "setLegacyKeyExpiryDays": 90, "removeLegacyAppSetting": true}'
   ```
