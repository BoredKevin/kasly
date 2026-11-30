import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

export default defineSchema({
  ...authTables,

  // Custom User Profile Extension (includes hashed NISN)
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    nisn: v.optional(v.string()), // Salted cryptographic hash of 10-character NISN
    isClaimed: v.optional(v.boolean()), // False for pre-registered placeholder accounts, true/undefined for claimed
    birthYearHash: v.optional(v.string()), // Salted cryptographic hash of 4-digit birth year
    phoneHash: v.optional(v.string()), // Salted cryptographic hash of normalized phone number
  })
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_nisn", ["nisn"])
    .index("by_nisn_and_isClaimed", ["nisn", "isClaimed"]),

  // Single-use claim tokens bridging identity verification and account creation
  claimTokens: defineTable({
    token: v.string(),
    userId: v.id("users"),
    expiresAt: v.number(),
    isUsed: v.boolean(),
  }).index("by_token", ["token"]),

  // Distributed registration links tied to specific pre-registered placeholder students
  registrationLinks: defineTable({
    token: v.string(),
    userId: v.id("users"),
    organizationId: v.id("organizations"),
    createdAt: v.number(),
    expiresAt: v.optional(v.number()),
    isClaimed: v.boolean(),
    claimedAt: v.optional(v.number()),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"])
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_isClaimed", ["organizationId", "isClaimed"]),

  // Organizations (Servers in Discord terminology)
  organizations: defineTable({
    name: v.string(),
    slug: v.optional(v.string()),
    description: v.optional(v.string()),
    iconStorageId: v.optional(v.id("_storage")),
    iconUrl: v.optional(v.string()),
    ownerId: v.id("users"),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_slug", ["slug"]),

  // Roles scoped to an organization
  roles: defineTable({
    organizationId: v.id("organizations"),
    name: v.string(),
    description: v.optional(v.string()),
    color: v.optional(v.string()),
    position: v.number(), // Hierarchy position: 0 is lowest (@everyone), higher = higher authority
    permissions: v.array(v.string()),
    isDefault: v.boolean(), // True for @everyone role which applies to all members
    isSystem: v.optional(v.boolean()), // Protected roles that cannot be deleted
  })
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_position", ["organizationId", "position"])
    .index("by_organizationId_and_isDefault", ["organizationId", "isDefault"]),

  // Members belonging to an organization
  members: defineTable({
    organizationId: v.id("organizations"),
    userId: v.id("users"),
    roleIds: v.array(v.id("roles")),
    nickname: v.optional(v.string()),
    joinedAt: v.number(),
  })
    .index("by_organizationId_and_userId", ["organizationId", "userId"])
    .index("by_userId", ["userId"])
    .index("by_organizationId", ["organizationId"]),

  // Invites to join an organization
  invites: defineTable({
    organizationId: v.id("organizations"),
    code: v.string(),
    inviterId: v.id("users"),
    maxUses: v.optional(v.number()), // null/omitted = unlimited
    uses: v.number(),
    expiresAt: v.optional(v.number()), // null/omitted = never
    roleIds: v.optional(v.array(v.id("roles"))), // Optional roles automatically granted on join
  })
    .index("by_code", ["code"])
    .index("by_organizationId", ["organizationId"]),

  // Bans list for an organization
  bans: defineTable({
    organizationId: v.id("organizations"),
    userId: v.id("users"),
    reason: v.optional(v.string()),
    bannedBy: v.id("users"),
    bannedAt: v.number(),
  })
    .index("by_organizationId_and_userId", ["organizationId", "userId"])
    .index("by_organizationId", ["organizationId"]),

  // Global application settings (database-managed)
  appSettings: defineTable({
    key: v.string(), // Configuration key, e.g. "allowOrganizationCreation"
    value: v.boolean(),
    description: v.optional(v.string()),
  }).index("by_key", ["key"]),

  // Treasury Funds
  funds: defineTable({
    organizationId: v.id("organizations"),
    name: v.string(),
    description: v.optional(v.string()),
    currency: v.string(), // e.g. "IDR", "USD" - locked at creation
    createdBy: v.id("users"),
    isArchived: v.boolean(),
  })
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_isArchived", ["organizationId", "isArchived"]),

  // Zero-trust pending public key registrations
  pendingKeys: defineTable({
    organizationId: v.id("organizations"),
    userId: v.id("users"),
    publicKeyJwk: v.string(),
    keyId: v.string(), // SHA-256 fingerprint (first 16 hex chars)
    label: v.optional(v.string()),
    deviceName: v.optional(v.string()),
    userAgentSummary: v.optional(v.string()),
    requestedAt: v.number(),
    status: v.string(), // "pending" | "approved" | "rejected"
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
  })
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_status", ["organizationId", "status"])
    .index("by_organizationId_and_keyId", ["organizationId", "keyId"])
    .index("by_keyId", ["keyId"]),

  // Approved treasurer public keys for cryptographic verification
  treasurerKeys: defineTable({
    organizationId: v.id("organizations"),
    userId: v.id("users"),
    publicKeyJwk: v.string(),
    keyId: v.string(), // SHA-256 fingerprint (first 16 hex chars)
    label: v.optional(v.string()),
    deviceName: v.optional(v.string()),
    userAgentSummary: v.optional(v.string()),
    registeredAt: v.number(),
    registeredBy: v.id("users"),
    expiresAt: v.optional(v.number()),
    lastUsedAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
  })
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_userId", ["organizationId", "userId"])
    .index("by_organizationId_and_keyId", ["organizationId", "keyId"])
    .index("by_keyId", ["keyId"]),

  // Append-only cryptographically chained ledger entries
  ledgerEntries: defineTable({
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    sequenceNumber: v.number(), // Monotonically increasing per-fund (1, 2, 3...)
    previousHash: v.string(), // SHA-256 hash of previous entry (or "GENESIS")
    entryHash: v.string(), // SHA-256 hash of canonical entry data (including timestamp)
    timestamp: v.number(), // Server-authoritative timestamp
    direction: v.string(), // "credit" | "debit"
    amount: v.number(), // Integer smallest-unit, always positive (or 0 for waiver)
    memo: v.string(),
    keyId: v.string(), // Fingerprint of the signing key
    signerId: v.id("users"),
    signature: v.string(), // Base64url raw ECDSA signature (64 bytes)
    transferId: v.optional(v.string()), // Paired debit/credit transfer tracking
    entryType: v.optional(v.string()), // "waiver" for zero-amount waiver entries
    duesEventId: v.optional(v.id("duesEvents")), // Links payment to a dues cycle
  })
    .index("by_fundId", ["fundId"])
    .index("by_fundId_and_sequenceNumber", ["fundId", "sequenceNumber"])
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_timestamp", ["organizationId", "timestamp"])
    .index("by_entryHash", ["entryHash"]),

  // Tamper-evident balance checkpoints for fast balance derivation & auditing
  ledgerCheckpoints: defineTable({
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    sequenceNumber: v.number(),
    entryHash: v.string(),
    balanceAtCheckpoint: v.number(), // Balance in smallest units up to sequenceNumber
    createdAt: v.number(),
    createdBy: v.id("users"),
  })
    .index("by_fundId", ["fundId"])
    .index("by_fundId_and_sequenceNumber", ["fundId", "sequenceNumber"]),

  // Dues schedule configuration (scoped per fund)
  duesConfig: defineTable({
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    isEnabled: v.boolean(),
    intervalType: v.union(
      v.literal("weekly"),
      v.literal("monthly"),
      v.literal("custom_days")
    ),
    intervalValue: v.number(), // day-of-week (0-6) | day-of-month (1-28) | N days
    amount: v.number(), // Amount in smallest currency units
    nextScheduledAt: v.optional(v.number()),
    scheduledJobId: v.optional(v.id("_scheduled_functions")),
    createdBy: v.id("users"),
    updatedBy: v.optional(v.id("users")),
  })
    .index("by_fundId", ["fundId"])
    .index("by_organizationId", ["organizationId"]),

  // One record per dues cycle (created by scheduled job, scoped per fund)
  duesEvents: defineTable({
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    periodLabel: v.string(), // e.g. "August 2026", "Week 35 2026", "Cycle #12"
    dueDate: v.number(), // Trigger timestamp
    amount: v.number(), // Dues amount snapshotted at creation
    totalMembers: v.number(), // Snapshot of member count at creation
    paidCount: v.number(), // Denormalized count of paid members
    isArchived: v.optional(v.boolean()),
  })
    .index("by_fundId", ["fundId"])
    .index("by_fundId_and_dueDate", ["fundId", "dueDate"])
    .index("by_fundId_and_isArchived", ["fundId", "isArchived"])
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_dueDate", ["organizationId", "dueDate"]),

  // Per-member payment status within a dues event (scoped per fund)
  duesMemberships: defineTable({
    duesEventId: v.id("duesEvents"),
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    memberId: v.id("members"),
    userId: v.id("users"),
    hasPaid: v.boolean(),
    isWaived: v.optional(v.boolean()),
    paidAt: v.optional(v.number()),
    ledgerEntryId: v.optional(v.id("ledgerEntries")), // Payment or waiver ledger entry
    recordedBy: v.optional(v.id("users")),
    invoiceId: v.optional(v.id("invoices")),
    paymentMethod: v.optional(v.string()), // e.g. "gateway_borderpay" | "manual_cle"
  })
    .index("by_fundId", ["fundId"])
    .index("by_duesEventId", ["duesEventId"])
    .index("by_duesEventId_and_memberId", ["duesEventId", "memberId"])
    .index("by_fundId_and_userId", ["fundId", "userId"])
    .index("by_fundId_and_hasPaid", ["fundId", "hasPaid"])
    .index("by_organizationId_and_userId", ["organizationId", "userId"])
    .index("by_organizationId_and_hasPaid", ["organizationId", "hasPaid"])
    .index("by_ledgerEntryId", ["ledgerEntryId"])
    .index("by_invoiceId", ["invoiceId"]),

  // Modular organization payment gateway configuration
  organizationPaymentConfig: defineTable({
    organizationId: v.id("organizations"),
    provider: v.string(), // e.g. "borderpay", "midtrans", "xendit"
    apiKey: v.string(), // Server-side secret (bp_test_... or bp_live_...)
    webhookToken: v.optional(v.string()), // Verification token
    gatewayKeyId: v.optional(v.string()), // SHA-256 fingerprint of registered CLE gateway signing key
    gatewayPrivateKeyJwk: v.optional(v.string()), // Encrypted/server-held private key for automated CLE commits
    isEnabled: v.boolean(),
    isTestMode: v.boolean(),
    qrisName: v.optional(v.string()), // Custom merchant/business name printed on the QRIS header
    rawFetchedMethods: v.optional(v.any()), // Cached payment methods response
    methodOverrides: v.optional(
      v.object({
        qrisEnabled: v.boolean(),
        vaEnabled: v.optional(v.boolean()),
        ewalletEnabled: v.optional(v.boolean()),
        enabledBanks: v.array(v.string()),
        enabledWallets: v.array(v.string()),
        customQrisFee: v.optional(
          v.object({
            type: v.union(v.literal("flat"), v.literal("percent")),
            value: v.number(),
          })
        ),
      })
    ),
    channelRouting: v.optional(
      v.object({
        qrisGateway: v.optional(v.string()),
        vaGateway: v.optional(v.string()),
        ewalletGateway: v.optional(v.string()),
      })
    ),
    providerConfigs: v.optional(
      v.record(
        v.string(),
        v.object({
          apiKey: v.string(),
          webhookToken: v.optional(v.string()),
          isTestMode: v.optional(v.boolean()),
        })
      )
    ),
    lastFetchedAt: v.optional(v.number()),
    updatedBy: v.id("users"),
    updatedAt: v.number(),
  }).index("by_organizationId", ["organizationId"]),

  // Invoicing system for dues and custom charges
  invoices: defineTable({
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    invoiceNumber: v.string(), // Unique reference_id (e.g. "INV-20260924-XXXX")
    type: v.union(v.literal("dues"), v.literal("custom")),
    title: v.string(),
    description: v.optional(v.string()),

    // Payer / Member identity
    userId: v.optional(v.id("users")),
    memberId: v.optional(v.id("members")),
    payerName: v.string(),
    payerEmail: v.optional(v.string()),

    // Dues-specific links (for dues invoices)
    duesMembershipIds: v.optional(v.array(v.id("duesMemberships"))),
    periodLabels: v.optional(v.array(v.string())),

    // Monetary amounts in IDR
    subtotal: v.number(),
    gatewayFee: v.number(),
    totalAmount: v.number(), // subtotal + gatewayFee
    currency: v.string(), // "IDR"

    // Status lifecycle
    status: v.union(
      v.literal("draft"),
      v.literal("pending"),
      v.literal("paid"),
      v.literal("expired"),
      v.literal("cancelled")
    ),

    // Payment details
    selectedMethod: v.optional(
      v.union(v.literal("qris"), v.literal("va"), v.literal("ewallet"))
    ),
    selectedBankCode: v.optional(v.string()),
    gatewayProvider: v.optional(v.string()), // e.g. "borderpay"
    gatewayReferenceId: v.optional(v.string()), // Provider transaction/order reference
    borderpayReferenceId: v.optional(v.string()), // Backward-compatibility alias
    payUrl: v.optional(v.string()),
    qrString: v.optional(v.string()),
    vaNumber: v.optional(v.string()),
    vaBank: v.optional(v.string()),
    checkoutUrl: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),

    // Customer confirmation tracking (e.g. TemanQRIS 'Sudah Bayar')
    isAwaitingConfirmation: v.optional(v.boolean()),
    awaitingConfirmationAt: v.optional(v.number()),

    // CLE Settlement link (populated upon webhook payment for dues invoices)
    ledgerEntryId: v.optional(v.id("ledgerEntries")),

    createdBy: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_invoiceNumber", ["invoiceNumber"])
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_fundId", ["organizationId", "fundId"])
    .index("by_organizationId_and_userId", ["organizationId", "userId"])
    .index("by_organizationId_and_status", ["organizationId", "status"])
    .index("by_fundId", ["fundId"])
    .index("by_status", ["status"])
    .index("by_gatewayReferenceId", ["gatewayReferenceId"])
    .index("by_borderpayReferenceId", ["borderpayReferenceId"]),

  // Per-organization receipt & public verification configuration
  organizationReceiptConfig: defineTable({
    organizationId: v.id("organizations"),
    publicReceiptsEnabled: v.boolean(),
    adminWhatsappNumber: v.optional(v.string()),
    whatsappMessageTemplate: v.optional(v.string()),
    receiptFooterNote: v.optional(v.string()),
    defaultPaperSize: v.optional(
      v.union(
        v.literal("a4_4up"),
        v.literal("a4_6up"),
        v.literal("a4_single"),
        v.literal("thermal_80mm"),
        v.literal("thermal_58mm")
      )
    ),
    updatedBy: v.id("users"),
    updatedAt: v.number(),
  }).index("by_organizationId", ["organizationId"]),

  // Unified physical & digital receipts
  receipts: defineTable({
    code: v.string(), // Crockford Base32 short code, e.g. "KSL-XXXXXX"
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    type: v.union(v.literal("physical"), v.literal("digital")),
    status: v.union(
      v.literal("unrecorded"),
      v.literal("recorded"),
      v.literal("voided")
    ),
    ledgerEntryId: v.optional(v.id("ledgerEntries")),
    invoiceId: v.optional(v.id("invoices")),
    batchId: v.optional(v.string()),
    label: v.optional(v.string()),
    issuedBy: v.id("users"),
    issuedAt: v.number(),
    recordedBy: v.optional(v.id("users")),
    recordedAt: v.optional(v.number()),
    voidedBy: v.optional(v.id("users")),
    voidedAt: v.optional(v.number()),
    voidReason: v.optional(v.string()),
  })
    .index("by_code", ["code"])
    .index("by_organizationId", ["organizationId"])
    .index("by_organizationId_and_status", ["organizationId", "status"])
    .index("by_fundId", ["fundId"])
    .index("by_fundId_and_status", ["fundId", "status"])
    .index("by_ledgerEntryId", ["ledgerEntryId"])
    .index("by_invoiceId", ["invoiceId"])
    .index("by_batchId", ["batchId"]),
});



