import { v } from "convex/values";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "../_generated/server";
import { internal } from "../_generated/api";

const MS_PER_DAY = 86_400_000;

export const getLegacyPublicDefault = internalQuery({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const row = await ctx.db
      .query("appSettings")
      .withIndex("by_key", (q) => q.eq("key", "enablePublicLedgerReceipts"))
      .unique();
    return row?.value ?? true;
  },
});

export const migrateOrgReceiptConfigs = internalMutation({
  args: {
    dryRun: v.boolean(),
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
    legacyPublicDefault: v.boolean(),
  },
  returns: v.object({
    created: v.number(),
    skipped: v.number(),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("organizations")
      .paginate({ cursor: args.cursor, numItems: args.numItems });

    let created = 0;
    let skipped = 0;
    const now = Date.now();

    for (const org of page.page) {
      const existing = await ctx.db
        .query("organizationReceiptConfig")
        .withIndex("by_organizationId", (q) => q.eq("organizationId", org._id))
        .unique();

      if (existing) {
        skipped++;
        continue;
      }

      created++;
      if (!args.dryRun) {
        await ctx.db.insert("organizationReceiptConfig", {
          organizationId: org._id,
          publicReceiptsEnabled: args.legacyPublicDefault,
          defaultPaperSize: "a4_4up",
          updatedBy: org.ownerId,
          updatedAt: now,
        });
      }
    }

    return {
      created,
      skipped,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const migratePendingKeys = internalMutation({
  args: {
    dryRun: v.boolean(),
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  returns: v.object({
    patched: v.number(),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("pendingKeys")
      .paginate({ cursor: args.cursor, numItems: args.numItems });

    let patched = 0;
    for (const item of page.page) {
      if (item.deviceName === undefined) {
        patched++;
        if (!args.dryRun) {
          await ctx.db.patch("pendingKeys", item._id, {
            deviceName: item.label?.trim() || "Legacy Device",
          });
        }
      }
    }

    return {
      patched,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const migrateTreasurerKeys = internalMutation({
  args: {
    dryRun: v.boolean(),
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
    setLegacyKeyExpiryDays: v.optional(v.number()),
  },
  returns: v.object({
    patched: v.number(),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("treasurerKeys")
      .paginate({ cursor: args.cursor, numItems: args.numItems });

    let patched = 0;
    const now = Date.now();

    for (const key of page.page) {
      const patch: {
        deviceName?: string;
        lastUsedAt?: number;
        expiresAt?: number;
      } = {};

      if (key.deviceName === undefined) {
        patch.deviceName = key.label?.trim() || "Legacy Device";
      }

      if (key.lastUsedAt === undefined) {
        const recentEntries = await ctx.db
          .query("ledgerEntries")
          .withIndex("by_organizationId_and_timestamp", (q) =>
            q.eq("organizationId", key.organizationId)
          )
          .order("desc")
          .take(100);

        const matchingEntry = recentEntries.find((e) => e.keyId === key.keyId);
        if (matchingEntry) {
          patch.lastUsedAt = matchingEntry.timestamp;
        }
      }

      if (
        args.setLegacyKeyExpiryDays !== undefined &&
        !key.revokedAt &&
        key.expiresAt === undefined
      ) {
        patch.expiresAt = now + args.setLegacyKeyExpiryDays * MS_PER_DAY;
      }

      if (Object.keys(patch).length > 0) {
        patched++;
        if (!args.dryRun) {
          await ctx.db.patch("treasurerKeys", key._id, patch);
        }
      }
    }

    return {
      patched,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});

export const cleanupLegacyAppSetting = internalMutation({
  args: {
    dryRun: v.boolean(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("appSettings")
      .withIndex("by_key", (q) => q.eq("key", "enablePublicLedgerReceipts"))
      .unique();

    if (!existing) {
      return false;
    }

    if (!args.dryRun) {
      await ctx.db.delete("appSettings", existing._id);
    }

    return true;
  },
});

export interface MigrationSummary {
  dryRun: boolean;
  orgConfigsCreated: number;
  orgConfigsSkipped: number;
  pendingKeysPatched: number;
  treasurerKeysPatched: number;
  legacyAppSettingRemoved: boolean;
}

export const run = internalAction({
  args: {
    dryRun: v.optional(v.boolean()),
    setLegacyKeyExpiryDays: v.optional(v.number()),
    removeLegacyAppSetting: v.optional(v.boolean()),
    batchSize: v.optional(v.number()),
  },
  returns: v.object({
    dryRun: v.boolean(),
    orgConfigsCreated: v.number(),
    orgConfigsSkipped: v.number(),
    pendingKeysPatched: v.number(),
    treasurerKeysPatched: v.number(),
    legacyAppSettingRemoved: v.boolean(),
  }),
  handler: async (ctx, args): Promise<MigrationSummary> => {
    const dryRun = args.dryRun ?? true;
    const removeLegacyAppSetting = args.removeLegacyAppSetting ?? false;
    const numItems = Math.max(1, Math.min(args.batchSize ?? 100, 500));

    // Step A: Seed organizationReceiptConfig
    const legacyPublicDefault: boolean = await ctx.runQuery(
      internal.migrations.v2ToV3.getLegacyPublicDefault,
      {}
    );

    let orgConfigsCreated = 0;
    let orgConfigsSkipped = 0;
    let orgCursor: string | null = null;
    let orgDone = false;

    while (!orgDone) {
      const res: {
        created: number;
        skipped: number;
        isDone: boolean;
        continueCursor: string;
      } = await ctx.runMutation(
        internal.migrations.v2ToV3.migrateOrgReceiptConfigs,
        {
          dryRun,
          cursor: orgCursor,
          numItems,
          legacyPublicDefault,
        }
      );
      orgConfigsCreated += res.created;
      orgConfigsSkipped += res.skipped;
      orgDone = res.isDone;
      orgCursor = res.continueCursor;
    }

    // Step B: Backfill pendingKeys
    let pendingKeysPatched = 0;
    let pendingCursor: string | null = null;
    let pendingDone = false;

    while (!pendingDone) {
      const res: {
        patched: number;
        isDone: boolean;
        continueCursor: string;
      } = await ctx.runMutation(internal.migrations.v2ToV3.migratePendingKeys, {
        dryRun,
        cursor: pendingCursor,
        numItems,
      });
      pendingKeysPatched += res.patched;
      pendingDone = res.isDone;
      pendingCursor = res.continueCursor;
    }

    // Step C: Backfill treasurerKeys
    let treasurerKeysPatched = 0;
    let keyCursor: string | null = null;
    let keyDone = false;

    while (!keyDone) {
      const res: {
        patched: number;
        isDone: boolean;
        continueCursor: string;
      } = await ctx.runMutation(
        internal.migrations.v2ToV3.migrateTreasurerKeys,
        {
          dryRun,
          cursor: keyCursor,
          numItems,
          setLegacyKeyExpiryDays: args.setLegacyKeyExpiryDays,
        }
      );
      treasurerKeysPatched += res.patched;
      keyDone = res.isDone;
      keyCursor = res.continueCursor;
    }

    // Step D: Optional legacy setting cleanup
    let legacyAppSettingRemoved = false;
    if (!dryRun && removeLegacyAppSetting) {
      legacyAppSettingRemoved = await ctx.runMutation(
        internal.migrations.v2ToV3.cleanupLegacyAppSetting,
        { dryRun }
      );
    }

    return {
      dryRun,
      orgConfigsCreated,
      orgConfigsSkipped,
      pendingKeysPatched,
      treasurerKeysPatched,
      legacyAppSettingRemoved,
    };
  },
});
