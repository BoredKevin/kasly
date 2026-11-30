import { v } from "convex/values";
import { query, mutation, QueryCtx, MutationCtx } from "../_generated/server";
import { Doc, Id } from "../_generated/dataModel";
import {
  getCurrentUser,
  getMember,
  requirePermission,
  resolveMemberPermissions,
} from "../authz";
import { PERMISSIONS } from "../permissions";

const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const paperSizeValidator = v.union(
  v.literal("a4_4up"),
  v.literal("a4_6up"),
  v.literal("a4_single"),
  v.literal("thermal_80mm"),
  v.literal("thermal_58mm")
);

/**
 * Normalizes a receipt code (e.g., "ksl-ab12cd" -> "KSL-AB12CD", Crockford confusables I/L->1, O->0).
 */
export function normalizeReceiptCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return "";
  if (trimmed.startsWith("KSL-")) {
    const suffix = trimmed
      .slice(4)
      .replace(/[IL]/g, "1")
      .replace(/O/g, "0");
    return `KSL-${suffix}`;
  }
  return trimmed.replace(/[IL]/g, "1").replace(/O/g, "0");
}

/**
 * Generates a collision-checked Crockford Base32 receipt code: KSL-XXXXXX.
 */
export async function generateUniqueReceiptCode(
  ctx: MutationCtx
): Promise<string> {
  const bytes = new Uint8Array(6);
  for (let attempt = 0; attempt < 25; attempt++) {
    crypto.getRandomValues(bytes);
    let suffix = "";
    for (let i = 0; i < 6; i++) {
      suffix += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
    }
    const candidate = `KSL-${suffix}`;
    const existing = await ctx.db
      .query("receipts")
      .withIndex("by_code", (q) => q.eq("code", candidate))
      .first();
    if (!existing) {
      return candidate;
    }
  }
  throw new Error("Failed to generate a unique receipt code. Please try again.");
}

/**
 * Normalizes a WhatsApp phone number:
 * - Strips all non-digits
 * - Converts leading `0` (e.g. `0812...`) to `62` (`62812...`)
 * - Validates 10–15 digits length
 */
export function normalizeWhatsappNumber(
  raw: string | undefined
): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return undefined;

  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  }

  if (digits.length < 10 || digits.length > 15) {
    throw new Error(
      "Invalid WhatsApp number: must contain 10 to 15 digits after normalization (e.g., 081234567890 or 6281234567890)."
    );
  }

  return digits;
}

/**
 * Checks whether a ledger entry has been reverted by a subsequent compensating entry.
 */
async function isLedgerEntryReverted(
  ctx: QueryCtx,
  entry: Doc<"ledgerEntries">
): Promise<boolean> {
  const subsequentEntries = await ctx.db
    .query("ledgerEntries")
    .withIndex("by_fundId_and_sequenceNumber", (q) =>
      q
        .eq("fundId", entry.fundId)
        .gt("sequenceNumber", entry.sequenceNumber)
    )
    .take(200);

  return subsequentEntries.some(
    (e) =>
      e.memo.startsWith(`Revert #${entry.sequenceNumber}:`) ||
      e.memo.startsWith(`Revert #${entry.sequenceNumber} `) ||
      e.memo === `Revert #${entry.sequenceNumber}`
  );
}

/**
 * Atomically transitions an `unrecorded` physical receipt to `recorded` and links it to a ledger entry.
 */
export async function attachReceiptToEntry(
  ctx: MutationCtx,
  params: {
    organizationId: Id<"organizations">;
    fundId: Id<"funds">;
    receiptCode: string;
    ledgerEntryId: Id<"ledgerEntries">;
    recordedBy: Id<"users">;
  }
): Promise<Id<"receipts">> {
  const normalizedCode = normalizeReceiptCode(params.receiptCode);
  if (!normalizedCode) {
    throw new Error("Receipt code cannot be empty.");
  }

  const receipt = await ctx.db
    .query("receipts")
    .withIndex("by_code", (q) => q.eq("code", normalizedCode))
    .first();

  if (!receipt) {
    throw new Error(`Receipt '${normalizedCode}' not found.`);
  }

  if (receipt.organizationId !== params.organizationId) {
    throw new Error(
      `Receipt '${normalizedCode}' does not belong to this organization.`
    );
  }

  if (receipt.fundId !== params.fundId) {
    throw new Error(
      `Receipt '${normalizedCode}' was issued for a different fund.`
    );
  }

  if (receipt.status === "voided") {
    throw new Error(`Receipt '${normalizedCode}' has been voided and cannot be recorded.`);
  }

  if (receipt.status === "recorded") {
    throw new Error(
      `Receipt '${normalizedCode}' is already linked to a ledger entry.`
    );
  }

  const existingForEntry = await ctx.db
    .query("receipts")
    .withIndex("by_ledgerEntryId", (q) =>
      q.eq("ledgerEntryId", params.ledgerEntryId)
    )
    .first();

  if (existingForEntry) {
    throw new Error("This ledger entry already has a linked receipt.");
  }

  await ctx.db.patch("receipts", receipt._id, {
    status: "recorded",
    ledgerEntryId: params.ledgerEntryId,
    recordedBy: params.recordedBy,
    recordedAt: Date.now(),
  });

  return receipt._id;
}

/**
 * Retrieves per-organization receipt configuration (or safe defaults).
 */
export const getReceiptConfig = query({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.object({
    organizationId: v.id("organizations"),
    publicReceiptsEnabled: v.boolean(),
    adminWhatsappNumber: v.optional(v.string()),
    whatsappMessageTemplate: v.optional(v.string()),
    receiptFooterNote: v.optional(v.string()),
    defaultPaperSize: paperSizeValidator,
    updatedAt: v.optional(v.number()),
  }),
  handler: async (ctx, args) => {
    await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.VIEW_TREASURY
    );

    const config = await ctx.db
      .query("organizationReceiptConfig")
      .withIndex("by_organizationId", (q) =>
        q.eq("organizationId", args.organizationId)
      )
      .unique();

    return {
      organizationId: args.organizationId,
      publicReceiptsEnabled: config?.publicReceiptsEnabled ?? true,
      adminWhatsappNumber: config?.adminWhatsappNumber,
      whatsappMessageTemplate: config?.whatsappMessageTemplate,
      receiptFooterNote: config?.receiptFooterNote,
      defaultPaperSize: config?.defaultPaperSize ?? "a4_4up",
      updatedAt: config?.updatedAt,
    };
  },
});

/**
 * Updates per-organization receipt configuration. Requires MANAGE_TREASURY.
 */
export const updateReceiptConfig = mutation({
  args: {
    organizationId: v.id("organizations"),
    publicReceiptsEnabled: v.boolean(),
    adminWhatsappNumber: v.optional(v.string()),
    whatsappMessageTemplate: v.optional(v.string()),
    receiptFooterNote: v.optional(v.string()),
    defaultPaperSize: v.optional(paperSizeValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    const normalizedWhatsapp = normalizeWhatsappNumber(args.adminWhatsappNumber);
    const trimmedTemplate = args.whatsappMessageTemplate?.trim() || undefined;
    const trimmedFooter = args.receiptFooterNote?.trim() || undefined;
    const now = Date.now();

    const existing = await ctx.db
      .query("organizationReceiptConfig")
      .withIndex("by_organizationId", (q) =>
        q.eq("organizationId", args.organizationId)
      )
      .unique();

    if (existing) {
      await ctx.db.patch("organizationReceiptConfig", existing._id, {
        publicReceiptsEnabled: args.publicReceiptsEnabled,
        adminWhatsappNumber: normalizedWhatsapp,
        whatsappMessageTemplate: trimmedTemplate,
        receiptFooterNote: trimmedFooter,
        defaultPaperSize: args.defaultPaperSize ?? existing.defaultPaperSize,
        updatedBy: user._id,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("organizationReceiptConfig", {
        organizationId: args.organizationId,
        publicReceiptsEnabled: args.publicReceiptsEnabled,
        adminWhatsappNumber: normalizedWhatsapp,
        whatsappMessageTemplate: trimmedTemplate,
        receiptFooterNote: trimmedFooter,
        defaultPaperSize: args.defaultPaperSize ?? "a4_4up",
        updatedBy: user._id,
        updatedAt: now,
      });
    }

    return null;
  },
});

/**
 * Generates a batch of 1–50 pre-numbered physical receipt slips (`unrecorded`).
 * Requires SIGN_TREASURY or MANAGE_TREASURY.
 */
export const createPhysicalBatch = mutation({
  args: {
    organizationId: v.id("organizations"),
    fundId: v.id("funds"),
    count: v.number(),
    label: v.optional(v.string()),
  },
  returns: v.object({
    batchId: v.string(),
    receipts: v.array(
      v.object({
        _id: v.id("receipts"),
        code: v.string(),
        fundId: v.id("funds"),
        issuedAt: v.number(),
      })
    ),
  }),
  handler: async (ctx, args) => {
    const { user, permissions } = await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.VIEW_TREASURY
    );

    if (
      !permissions.has(PERMISSIONS.SIGN_TREASURY) &&
      !permissions.has(PERMISSIONS.MANAGE_TREASURY)
    ) {
      throw new Error(
        "Forbidden: Requires SIGN_TREASURY or MANAGE_TREASURY permission."
      );
    }

    if (!Number.isInteger(args.count) || args.count < 1 || args.count > 50) {
      throw new Error("Batch count must be an integer between 1 and 50.");
    }

    const fund = await ctx.db.get("funds", args.fundId);
    if (!fund || fund.organizationId !== args.organizationId) {
      throw new Error("Fund not found in this organization.");
    }
    if (fund.isArchived) {
      throw new Error("Cannot issue physical receipts for an archived fund.");
    }

    const now = Date.now();
    const randomBytes = new Uint8Array(2);
    crypto.getRandomValues(randomBytes);
    const batchSuffix = Array.from(randomBytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const batchId = `BATCH-${now}-${batchSuffix}`;
    const trimmedLabel = args.label?.trim() || undefined;

    const created: Array<{
      _id: Id<"receipts">;
      code: string;
      fundId: Id<"funds">;
      issuedAt: number;
    }> = [];

    for (let i = 0; i < args.count; i++) {
      const code = await generateUniqueReceiptCode(ctx);
      const receiptId = await ctx.db.insert("receipts", {
        code,
        organizationId: args.organizationId,
        fundId: args.fundId,
        type: "physical",
        status: "unrecorded",
        batchId,
        label: trimmedLabel,
        issuedBy: user._id,
        issuedAt: now,
      });
      created.push({
        _id: receiptId,
        code,
        fundId: args.fundId,
        issuedAt: now,
      });
    }

    return {
      batchId,
      receipts: created,
    };
  },
});

/**
 * Gets an existing receipt for a ledger entry, or creates a `digital` `recorded` receipt on demand.
 */
export const getOrCreateForLedgerEntry = mutation({
  args: {
    ledgerEntryId: v.id("ledgerEntries"),
  },
  returns: v.object({
    _id: v.id("receipts"),
    code: v.string(),
    status: v.union(
      v.literal("unrecorded"),
      v.literal("recorded"),
      v.literal("voided")
    ),
    type: v.union(v.literal("physical"), v.literal("digital")),
  }),
  handler: async (ctx, args) => {
    const entry = await ctx.db.get("ledgerEntries", args.ledgerEntryId);
    if (!entry) {
      throw new Error("Ledger entry not found.");
    }

    await requirePermission(
      ctx,
      entry.organizationId,
      PERMISSIONS.VIEW_TREASURY
    );

    const existing = await ctx.db
      .query("receipts")
      .withIndex("by_ledgerEntryId", (q) =>
        q.eq("ledgerEntryId", args.ledgerEntryId)
      )
      .first();

    if (existing) {
      return {
        _id: existing._id,
        code: existing.code,
        status: existing.status,
        type: existing.type,
      };
    }

    const code = await generateUniqueReceiptCode(ctx);
    const receiptId = await ctx.db.insert("receipts", {
      code,
      organizationId: entry.organizationId,
      fundId: entry.fundId,
      type: "digital",
      status: "recorded",
      ledgerEntryId: entry._id,
      issuedBy: entry.signerId,
      issuedAt: entry.timestamp,
      recordedBy: entry.signerId,
      recordedAt: entry.timestamp,
    });

    return {
      _id: receiptId,
      code,
      status: "recorded" as const,
      type: "digital" as const,
    };
  },
});

/**
 * Links an existing `unrecorded` physical receipt to an already-committed ledger entry.
 * Requires SIGN_TREASURY.
 */
export const linkReceiptToEntry = mutation({
  args: {
    organizationId: v.id("organizations"),
    receiptCode: v.string(),
    ledgerEntryId: v.id("ledgerEntries"),
  },
  returns: v.id("receipts"),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.SIGN_TREASURY
    );

    const entry = await ctx.db.get("ledgerEntries", args.ledgerEntryId);
    if (!entry || entry.organizationId !== args.organizationId) {
      throw new Error("Ledger entry not found in this organization.");
    }

    return await attachReceiptToEntry(ctx, {
      organizationId: args.organizationId,
      fundId: entry.fundId,
      receiptCode: args.receiptCode,
      ledgerEntryId: entry._id,
      recordedBy: user._id,
    });
  },
});

/**
 * Voids an `unrecorded` physical receipt so it can no longer be used.
 * Requires MANAGE_TREASURY.
 */
export const voidReceipt = mutation({
  args: {
    receiptId: v.id("receipts"),
    reason: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const receipt = await ctx.db.get("receipts", args.receiptId);
    if (!receipt) {
      throw new Error("Receipt not found.");
    }

    const { user } = await requirePermission(
      ctx,
      receipt.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    if (receipt.status === "voided") {
      throw new Error("Receipt is already voided.");
    }

    if (receipt.status === "recorded") {
      throw new Error(
        "Cannot void a recorded receipt. Revert the linked ledger entry instead."
      );
    }

    const trimmedReason = args.reason.trim();
    if (!trimmedReason) {
      throw new Error("Void reason cannot be empty.");
    }

    await ctx.db.patch("receipts", receipt._id, {
      status: "voided",
      voidedBy: user._id,
      voidedAt: Date.now(),
      voidReason: trimmedReason,
    });

    return null;
  },
});

/**
 * Lists receipts for an organization, optionally filtered by fundId and/or status.
 * Requires VIEW_TREASURY.
 */
export const listReceipts = query({
  args: {
    organizationId: v.id("organizations"),
    fundId: v.optional(v.id("funds")),
    status: v.optional(
      v.union(
        v.literal("unrecorded"),
        v.literal("recorded"),
        v.literal("voided")
      )
    ),
    limit: v.optional(v.number()),
  },
  returns: v.array(
    v.object({
      _id: v.id("receipts"),
      code: v.string(),
      organizationId: v.id("organizations"),
      fundId: v.id("funds"),
      fundName: v.string(),
      currency: v.string(),
      type: v.union(v.literal("physical"), v.literal("digital")),
      status: v.union(
        v.literal("unrecorded"),
        v.literal("recorded"),
        v.literal("voided")
      ),
      batchId: v.optional(v.string()),
      label: v.optional(v.string()),
      issuedBy: v.id("users"),
      issuedByName: v.optional(v.string()),
      issuedAt: v.number(),
      recordedBy: v.optional(v.id("users")),
      recordedByName: v.optional(v.string()),
      recordedAt: v.optional(v.number()),
      voidedBy: v.optional(v.id("users")),
      voidedAt: v.optional(v.number()),
      voidReason: v.optional(v.string()),
      ledgerEntryId: v.optional(v.id("ledgerEntries")),
      entrySequenceNumber: v.optional(v.number()),
      entryAmount: v.optional(v.number()),
      entryDirection: v.optional(v.string()),
      entryMemo: v.optional(v.string()),
      entryHash: v.optional(v.string()),
      entryTimestamp: v.optional(v.number()),
    })
  ),
  handler: async (ctx, args) => {
    await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.VIEW_TREASURY
    );

    const limit = Math.min(Math.max(args.limit ?? 100, 1), 200);

    let rows: Doc<"receipts">[];
    if (args.fundId && args.status) {
      rows = await ctx.db
        .query("receipts")
        .withIndex("by_fundId_and_status", (q) =>
          q.eq("fundId", args.fundId!).eq("status", args.status!)
        )
        .order("desc")
        .take(limit);
    } else if (args.fundId) {
      rows = await ctx.db
        .query("receipts")
        .withIndex("by_fundId", (q) => q.eq("fundId", args.fundId!))
        .order("desc")
        .take(limit);
    } else if (args.status) {
      rows = await ctx.db
        .query("receipts")
        .withIndex("by_organizationId_and_status", (q) =>
          q
            .eq("organizationId", args.organizationId)
            .eq("status", args.status!)
        )
        .order("desc")
        .take(limit);
    } else {
      rows = await ctx.db
        .query("receipts")
        .withIndex("by_organizationId", (q) =>
          q.eq("organizationId", args.organizationId)
        )
        .order("desc")
        .take(limit);
    }

    return await Promise.all(
      rows.map(async (r) => {
        const [fund, issuer, recorder, entry] = await Promise.all([
          ctx.db.get("funds", r.fundId),
          ctx.db.get("users", r.issuedBy),
          r.recordedBy ? ctx.db.get("users", r.recordedBy) : null,
          r.ledgerEntryId ? ctx.db.get("ledgerEntries", r.ledgerEntryId) : null,
        ]);

        return {
          _id: r._id,
          code: r.code,
          organizationId: r.organizationId,
          fundId: r.fundId,
          fundName: fund?.name ?? "Fund",
          currency: fund?.currency ?? "IDR",
          type: r.type,
          status: r.status,
          batchId: r.batchId,
          label: r.label,
          issuedBy: r.issuedBy,
          issuedByName: issuer?.name,
          issuedAt: r.issuedAt,
          recordedBy: r.recordedBy,
          recordedByName: recorder?.name,
          recordedAt: r.recordedAt,
          voidedBy: r.voidedBy,
          voidedAt: r.voidedAt,
          voidReason: r.voidReason,
          ledgerEntryId: r.ledgerEntryId,
          entrySequenceNumber: entry?.sequenceNumber,
          entryAmount: entry?.amount,
          entryDirection: entry?.direction,
          entryMemo: entry?.memo,
          entryHash: entry?.entryHash,
          entryTimestamp: entry?.timestamp,
        };
      })
    );
  },
});

/**
 * Public verification query for `/r/:code`.
 * Enforces per-org `organizationReceiptConfig.publicReceiptsEnabled`.
 */
export const getPublicReceipt = query({
  args: {
    code: v.string(),
  },
  returns: v.union(
    v.object({
      status: v.literal("not_found"),
    }),
    v.object({
      status: v.literal("restricted"),
      requiresAuth: v.boolean(),
      code: v.string(),
      organizationName: v.string(),
      fundName: v.string(),
    }),
    v.object({
      status: v.literal("voided"),
      code: v.string(),
      organizationName: v.string(),
      fundName: v.string(),
      issuedAt: v.number(),
      voidedAt: v.optional(v.number()),
      voidReason: v.optional(v.string()),
    }),
    v.object({
      status: v.literal("unrecorded"),
      code: v.string(),
      organizationId: v.id("organizations"),
      organizationName: v.string(),
      fundId: v.id("funds"),
      fundName: v.string(),
      currency: v.string(),
      label: v.optional(v.string()),
      issuedAt: v.number(),
      adminWhatsappNumber: v.optional(v.string()),
      whatsappMessageTemplate: v.optional(v.string()),
      receiptFooterNote: v.optional(v.string()),
      canRecordAsTreasurer: v.boolean(),
    }),
    v.object({
      status: v.literal("recorded"),
      code: v.string(),
      type: v.union(v.literal("physical"), v.literal("digital")),
      organizationId: v.id("organizations"),
      organizationName: v.string(),
      fundId: v.id("funds"),
      fundName: v.string(),
      currency: v.string(),
      issuedAt: v.number(),
      recordedAt: v.optional(v.number()),
      receiptFooterNote: v.optional(v.string()),
      entry: v.object({
        _id: v.id("ledgerEntries"),
        sequenceNumber: v.number(),
        previousHash: v.string(),
        entryHash: v.string(),
        timestamp: v.number(),
        direction: v.string(),
        amount: v.number(),
        memo: v.string(),
        keyId: v.string(),
        signerId: v.id("users"),
        signerName: v.optional(v.string()),
        signature: v.string(),
        transferId: v.optional(v.string()),
        entryType: v.optional(v.string()),
        duesEventId: v.optional(v.id("duesEvents")),
        duesPeriodLabel: v.optional(v.string()),
      }),
    }),
    v.object({
      status: v.literal("reversed"),
      code: v.string(),
      type: v.union(v.literal("physical"), v.literal("digital")),
      organizationId: v.id("organizations"),
      organizationName: v.string(),
      fundId: v.id("funds"),
      fundName: v.string(),
      currency: v.string(),
      issuedAt: v.number(),
      recordedAt: v.optional(v.number()),
      receiptFooterNote: v.optional(v.string()),
      entry: v.object({
        _id: v.id("ledgerEntries"),
        sequenceNumber: v.number(),
        previousHash: v.string(),
        entryHash: v.string(),
        timestamp: v.number(),
        direction: v.string(),
        amount: v.number(),
        memo: v.string(),
        keyId: v.string(),
        signerId: v.id("users"),
        signerName: v.optional(v.string()),
        signature: v.string(),
        transferId: v.optional(v.string()),
        entryType: v.optional(v.string()),
        duesEventId: v.optional(v.id("duesEvents")),
        duesPeriodLabel: v.optional(v.string()),
      }),
    })
  ),
  handler: async (ctx, args) => {
    const normalized = normalizeReceiptCode(args.code);
    if (!normalized) {
      return { status: "not_found" as const };
    }

    const receipt = await ctx.db
      .query("receipts")
      .withIndex("by_code", (q) => q.eq("code", normalized))
      .first();

    if (!receipt) {
      return { status: "not_found" as const };
    }

    const [organization, fund, orgConfig] = await Promise.all([
      ctx.db.get("organizations", receipt.organizationId),
      ctx.db.get("funds", receipt.fundId),
      ctx.db
        .query("organizationReceiptConfig")
        .withIndex("by_organizationId", (q) =>
          q.eq("organizationId", receipt.organizationId)
        )
        .unique(),
    ]);

    const organizationName = organization?.name ?? "Organization";
    const fundName = fund?.name ?? "Fund";
    const currency = fund?.currency ?? "IDR";
    const isPublicEnabled = orgConfig ? orgConfig.publicReceiptsEnabled : true;

    const currentUser = await getCurrentUser(ctx);

    if (!isPublicEnabled) {
      if (!currentUser) {
        return {
          status: "restricted" as const,
          requiresAuth: true,
          code: receipt.code,
          organizationName,
          fundName,
        };
      }

      try {
        await requirePermission(
          ctx,
          receipt.organizationId,
          PERMISSIONS.VIEW_TREASURY
        );
      } catch {
        return {
          status: "restricted" as const,
          requiresAuth: false,
          code: receipt.code,
          organizationName,
          fundName,
        };
      }
    }

    if (receipt.status === "voided") {
      return {
        status: "voided" as const,
        code: receipt.code,
        organizationName,
        fundName,
        issuedAt: receipt.issuedAt,
        voidedAt: receipt.voidedAt,
        voidReason: receipt.voidReason,
      };
    }

    if (receipt.status === "unrecorded") {
      let canRecordAsTreasurer = false;
      if (currentUser && organization) {
        const member = await getMember(ctx, organization._id, currentUser._id);
        if (member) {
          const perms = await resolveMemberPermissions(ctx, organization, member);
          canRecordAsTreasurer = perms.has(PERMISSIONS.SIGN_TREASURY);
        }
      }

      return {
        status: "unrecorded" as const,
        code: receipt.code,
        organizationId: receipt.organizationId,
        organizationName,
        fundId: receipt.fundId,
        fundName,
        currency,
        label: receipt.label,
        issuedAt: receipt.issuedAt,
        adminWhatsappNumber: orgConfig?.adminWhatsappNumber,
        whatsappMessageTemplate: orgConfig?.whatsappMessageTemplate,
        receiptFooterNote: orgConfig?.receiptFooterNote,
        canRecordAsTreasurer,
      };
    }

    // Recorded receipt
    if (!receipt.ledgerEntryId) {
      return { status: "not_found" as const };
    }

    const entry = await ctx.db.get("ledgerEntries", receipt.ledgerEntryId);
    if (!entry) {
      return { status: "not_found" as const };
    }

    const [signer, duesEvent, reverted] = await Promise.all([
      ctx.db.get("users", entry.signerId),
      entry.duesEventId ? ctx.db.get("duesEvents", entry.duesEventId) : null,
      isLedgerEntryReverted(ctx, entry),
    ]);

    const entryData = {
      _id: entry._id,
      sequenceNumber: entry.sequenceNumber,
      previousHash: entry.previousHash,
      entryHash: entry.entryHash,
      timestamp: entry.timestamp,
      direction: entry.direction,
      amount: entry.amount,
      memo: entry.memo,
      keyId: entry.keyId,
      signerId: entry.signerId,
      signerName: signer?.name,
      signature: entry.signature,
      transferId: entry.transferId,
      entryType: entry.entryType,
      duesEventId: entry.duesEventId,
      duesPeriodLabel: duesEvent?.periodLabel,
    };

    if (reverted) {
      return {
        status: "reversed" as const,
        code: receipt.code,
        type: receipt.type,
        organizationId: receipt.organizationId,
        organizationName,
        fundId: receipt.fundId,
        fundName,
        currency,
        issuedAt: receipt.issuedAt,
        recordedAt: receipt.recordedAt,
        receiptFooterNote: orgConfig?.receiptFooterNote,
        entry: entryData,
      };
    }

    return {
      status: "recorded" as const,
      code: receipt.code,
      type: receipt.type,
      organizationId: receipt.organizationId,
      organizationName,
      fundId: receipt.fundId,
      fundName,
      currency,
      issuedAt: receipt.issuedAt,
      recordedAt: receipt.recordedAt,
      receiptFooterNote: orgConfig?.receiptFooterNote,
      entry: entryData,
    };
  },
});
