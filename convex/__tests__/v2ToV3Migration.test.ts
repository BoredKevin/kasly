/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import { internal } from "../_generated/api";
import schema from "../schema";
import { createTestUser, generateTestKeyPair } from "./helpers";

const modules = import.meta.glob("../**/*.ts");

async function seedLegacyDatabase(t: ReturnType<typeof convexTest>) {
  const { userId: ownerId } = await createTestUser(
    t,
    "Legacy Owner",
    "legacy-owner@kasly.dev"
  );
  const { publicKeyJwk: jwk1, keyId: keyId1 } = await generateTestKeyPair();
  const { publicKeyJwk: jwk2, keyId: keyId2 } = await generateTestKeyPair();
  const { publicKeyJwk: jwk3, keyId: keyId3 } = await generateTestKeyPair();

  const entryTimestamp = Date.now() - 3600_000;

  return await t.run(async (ctx) => {
    // Legacy global appSetting
    await ctx.db.insert("appSettings", {
      key: "enablePublicLedgerReceipts",
      value: false,
      description: "Legacy setting",
    });

    // Org 1: no organizationReceiptConfig yet
    const org1Id = await ctx.db.insert("organizations", {
      name: "Legacy Org 1",
      ownerId,
    });

    // Org 2: already has organizationReceiptConfig
    const org2Id = await ctx.db.insert("organizations", {
      name: "Already Migrated Org 2",
      ownerId,
    });
    await ctx.db.insert("organizationReceiptConfig", {
      organizationId: org2Id,
      publicReceiptsEnabled: true,
      defaultPaperSize: "thermal_80mm",
      updatedBy: ownerId,
      updatedAt: entryTimestamp,
    });

    const fundId = await ctx.db.insert("funds", {
      organizationId: org1Id,
      name: "Kas Utama",
      currency: "IDR",
      createdBy: ownerId,
      isArchived: false,
    });

    // Pending keys without deviceName
    const pendingWithLabelId = await ctx.db.insert("pendingKeys", {
      organizationId: org1Id,
      userId: ownerId,
      publicKeyJwk: jwk3,
      keyId: keyId3,
      label: "  Bendahara Laptop  ",
      requestedAt: entryTimestamp,
      status: "pending",
    });

    // Active legacy treasurerKey without deviceName, lastUsedAt, expiresAt
    const activeKeyDocId = await ctx.db.insert("treasurerKeys", {
      organizationId: org1Id,
      userId: ownerId,
      publicKeyJwk: jwk1,
      keyId: keyId1,
      label: "Desktop Chrome",
      registeredAt: entryTimestamp - 1000,
      registeredBy: ownerId,
    });

    // Revoked legacy treasurerKey without label/deviceName
    const revokedKeyDocId = await ctx.db.insert("treasurerKeys", {
      organizationId: org1Id,
      userId: ownerId,
      publicKeyJwk: jwk2,
      keyId: keyId2,
      registeredAt: entryTimestamp - 2000,
      registeredBy: ownerId,
      revokedAt: entryTimestamp - 500,
    });

    // Signed ledger entry for keyId1
    await ctx.db.insert("ledgerEntries", {
      organizationId: org1Id,
      fundId,
      sequenceNumber: 1,
      previousHash: "GENESIS",
      entryHash: "fake-hash-1",
      timestamp: entryTimestamp,
      direction: "credit",
      amount: 50000,
      memo: "Initial dues",
      keyId: keyId1,
      signerId: ownerId,
      signature: "fake-sig",
    });

    return {
      org1Id,
      org2Id,
      pendingWithLabelId,
      activeKeyDocId,
      revokedKeyDocId,
      entryTimestamp,
    };
  });
}

describe("migrations/v2ToV3", () => {
  test("dryRun reports exact counts without mutating any rows", async () => {
    const t = convexTest(schema, modules);
    const seeded = await seedLegacyDatabase(t);

    const summary = await t.action(internal.migrations.v2ToV3.run, {
      dryRun: true,
      setLegacyKeyExpiryDays: 90,
      removeLegacyAppSetting: true,
    });

    expect(summary).toEqual({
      dryRun: true,
      orgConfigsCreated: 1,
      orgConfigsSkipped: 1,
      pendingKeysPatched: 1,
      treasurerKeysPatched: 2,
      legacyAppSettingRemoved: false,
    });

    // Verify nothing was mutated
    await t.run(async (ctx) => {
      const org1Config = await ctx.db
        .query("organizationReceiptConfig")
        .withIndex("by_organizationId", (q) =>
          q.eq("organizationId", seeded.org1Id)
        )
        .unique();
      expect(org1Config).toBeNull();

      const pending = await ctx.db.get(
        "pendingKeys",
        seeded.pendingWithLabelId
      );
      expect(pending?.deviceName).toBeUndefined();

      const activeKey = await ctx.db.get("treasurerKeys", seeded.activeKeyDocId);
      expect(activeKey?.deviceName).toBeUndefined();
      expect(activeKey?.lastUsedAt).toBeUndefined();
      expect(activeKey?.expiresAt).toBeUndefined();

      const appSetting = await ctx.db
        .query("appSettings")
        .withIndex("by_key", (q) => q.eq("key", "enablePublicLedgerReceipts"))
        .unique();
      expect(appSetting).not.toBeNull();
    });
  });

  test("applies migration, respects setLegacyKeyExpiryDays, is idempotent, and cleans up legacy appSetting", async () => {
    const t = convexTest(schema, modules);
    const seeded = await seedLegacyDatabase(t);

    const before = Date.now();
    const firstRun = await t.action(internal.migrations.v2ToV3.run, {
      dryRun: false,
      setLegacyKeyExpiryDays: 90,
    });
    const after = Date.now();

    expect(firstRun).toEqual({
      dryRun: false,
      orgConfigsCreated: 1,
      orgConfigsSkipped: 1,
      pendingKeysPatched: 1,
      treasurerKeysPatched: 2,
      legacyAppSettingRemoved: false,
    });

    await t.run(async (ctx) => {
      const org1Config = await ctx.db
        .query("organizationReceiptConfig")
        .withIndex("by_organizationId", (q) =>
          q.eq("organizationId", seeded.org1Id)
        )
        .unique();
      expect(org1Config).not.toBeNull();
      expect(org1Config?.publicReceiptsEnabled).toBe(false);
      expect(org1Config?.defaultPaperSize).toBe("a4_4up");

      // Org 2's existing config was preserved
      const org2Config = await ctx.db
        .query("organizationReceiptConfig")
        .withIndex("by_organizationId", (q) =>
          q.eq("organizationId", seeded.org2Id)
        )
        .unique();
      expect(org2Config?.publicReceiptsEnabled).toBe(true);
      expect(org2Config?.defaultPaperSize).toBe("thermal_80mm");

      const pending = await ctx.db.get(
        "pendingKeys",
        seeded.pendingWithLabelId
      );
      expect(pending?.deviceName).toBe("Bendahara Laptop");

      const activeKey = await ctx.db.get("treasurerKeys", seeded.activeKeyDocId);
      expect(activeKey?.deviceName).toBe("Desktop Chrome");
      expect(activeKey?.lastUsedAt).toBe(seeded.entryTimestamp);
      expect(activeKey?.expiresAt).toBeGreaterThanOrEqual(
        before + 90 * 86_400_000
      );
      expect(activeKey?.expiresAt).toBeLessThanOrEqual(
        after + 90 * 86_400_000
      );

      const revokedKey = await ctx.db.get(
        "treasurerKeys",
        seeded.revokedKeyDocId
      );
      expect(revokedKey?.deviceName).toBe("Legacy Device");
      expect(revokedKey?.expiresAt).toBeUndefined();
    });

    // Second run: strictly idempotent (0 inserts, 0 patches)
    const secondRun = await t.action(internal.migrations.v2ToV3.run, {
      dryRun: false,
      setLegacyKeyExpiryDays: 90,
    });

    expect(secondRun).toEqual({
      dryRun: false,
      orgConfigsCreated: 0,
      orgConfigsSkipped: 2,
      pendingKeysPatched: 0,
      treasurerKeysPatched: 0,
      legacyAppSettingRemoved: false,
    });

    // Third run with removeLegacyAppSetting: true removes the legacy appSettings row
    const cleanupRun = await t.action(internal.migrations.v2ToV3.run, {
      dryRun: false,
      removeLegacyAppSetting: true,
    });

    expect(cleanupRun).toEqual({
      dryRun: false,
      orgConfigsCreated: 0,
      orgConfigsSkipped: 2,
      pendingKeysPatched: 0,
      treasurerKeysPatched: 0,
      legacyAppSettingRemoved: true,
    });

    await t.run(async (ctx) => {
      const appSetting = await ctx.db
        .query("appSettings")
        .withIndex("by_key", (q) => q.eq("key", "enablePublicLedgerReceipts"))
        .unique();
      expect(appSetting).toBeNull();
    });
  });
});
