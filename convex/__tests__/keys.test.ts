/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";
import { PERMISSIONS } from "../permissions";
import { createTestUser, generateTestKeyPair, signPayload } from "./helpers";

const modules = import.meta.glob("../**/*.ts");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

async function setupOrgWithTreasurer(t: ReturnType<typeof convexTest>) {
  const { userId: ownerId, asUser: asOwner } = await createTestUser(
    t,
    "Org Owner",
    "owner@kasly.dev"
  );
  const { userId: treasurerId, asUser: asTreasurer } = await createTestUser(
    t,
    "Regular Treasurer",
    "treasurer@kasly.dev"
  );

  const orgId = await asOwner.mutation(api.organizations.create, {
    name: "Keys Test Org",
  });

  // Create a role with only SIGN_TREASURY (no MANAGE_TREASURY or ADMINISTRATOR)
  const roleId = await asOwner.mutation(api.roles.create, {
    organizationId: orgId,
    name: "Signer",
    permissions: [PERMISSIONS.SIGN_TREASURY],
  });

  await t.run(async (ctx) => {
    await ctx.db.insert("members", {
      organizationId: orgId,
      userId: treasurerId,
      roleIds: [roleId],
      joinedAt: Date.now(),
    });
  });

  return { orgId, ownerId, asOwner, treasurerId, asTreasurer };
}

describe("treasury/keys", () => {
  test("requestDeviceRegistration registers device metadata and rejects invalid/duplicate keys", async () => {
    const t = convexTest(schema, modules);
    const { orgId, asTreasurer } = await setupOrgWithTreasurer(t);
    const { publicKeyJwk, keyId } = await generateTestKeyPair();

    // Invalid JWK should be rejected
    await expect(
      asTreasurer.mutation(api.treasury.keys.requestDeviceRegistration, {
        organizationId: orgId,
        publicKeyJwk: "not-valid-jwk",
        deviceName: "Bad Key",
      })
    ).rejects.toThrow("Invalid public key");

    const res = await asTreasurer.mutation(api.treasury.keys.requestDeviceRegistration, {
      organizationId: orgId,
      publicKeyJwk,
      deviceName: "  Chrome on Linux  ",
      userAgentSummary: "  Chrome 120 / Linux  ",
    });

    expect(res).toEqual({ keyId, status: "pending" });

    // Duplicate pending request should be rejected
    await expect(
      asTreasurer.mutation(api.treasury.keys.requestDeviceRegistration, {
        organizationId: orgId,
        publicKeyJwk,
        deviceName: "Chrome on Linux",
      })
    ).rejects.toThrow("A pending registration request already exists");
  });

  test("autoApproveIfAdmin approves immediately (~90-day expiry) for owner/admin, but stays pending for regular treasurer", async () => {
    const t = convexTest(schema, modules);
    const { orgId, asOwner, asTreasurer } = await setupOrgWithTreasurer(t);

    const ownerKey = await generateTestKeyPair();
    const before = Date.now();
    const ownerRes = await asOwner.mutation(api.treasury.keys.requestDeviceRegistration, {
      organizationId: orgId,
      publicKeyJwk: ownerKey.publicKeyJwk,
      deviceName: "Owner MacBook",
      autoApproveIfAdmin: true,
    });
    const after = Date.now();

    expect(ownerRes).toEqual({ keyId: ownerKey.keyId, status: "approved" });

    const activeKeys = await asOwner.query(api.treasury.keys.listActiveKeys, {
      organizationId: orgId,
    });
    expect(activeKeys).toHaveLength(1);
    expect(activeKeys[0].keyId).toBe(ownerKey.keyId);
    expect(activeKeys[0].expiresAt).toBeDefined();
    expect(activeKeys[0].expiresAt!).toBeGreaterThanOrEqual(before + 90 * MS_PER_DAY);
    expect(activeKeys[0].expiresAt!).toBeLessThanOrEqual(after + 90 * MS_PER_DAY);

    // Regular treasurer with autoApproveIfAdmin: true should still be pending
    const treasurerKey = await generateTestKeyPair();
    const treasurerRes = await asTreasurer.mutation(
      api.treasury.keys.requestDeviceRegistration,
      {
        organizationId: orgId,
        publicKeyJwk: treasurerKey.publicKeyJwk,
        deviceName: "Treasurer Laptop",
        autoApproveIfAdmin: true,
      }
    );

    expect(treasurerRes).toEqual({ keyId: treasurerKey.keyId, status: "pending" });
  });

  test("approveKey supports custom expiryDays and null (never expires)", async () => {
    const t = convexTest(schema, modules);
    const { orgId, asOwner, asTreasurer } = await setupOrgWithTreasurer(t);

    const keyCustom = await generateTestKeyPair();
    await asTreasurer.mutation(api.treasury.keys.requestDeviceRegistration, {
      organizationId: orgId,
      publicKeyJwk: keyCustom.publicKeyJwk,
      deviceName: "30-day Device",
    });

    const keyNever = await generateTestKeyPair();
    await asTreasurer.mutation(api.treasury.keys.requestDeviceRegistration, {
      organizationId: orgId,
      publicKeyJwk: keyNever.publicKeyJwk,
      deviceName: "Never-expire Device",
    });

    const pending = await asOwner.query(api.treasury.keys.listPendingKeys, {
      organizationId: orgId,
    });
    expect(pending).toHaveLength(2);

    const customPending = pending.find((p) => p.keyId === keyCustom.keyId)!;
    const neverPending = pending.find((p) => p.keyId === keyNever.keyId)!;

    const before = Date.now();
    await asOwner.mutation(api.treasury.keys.approveKey, {
      pendingKeyId: customPending._id,
      expiryDays: 30,
    });
    const after = Date.now();

    await asOwner.mutation(api.treasury.keys.approveKey, {
      pendingKeyId: neverPending._id,
      expiryDays: null,
    });

    const active = await asOwner.query(api.treasury.keys.listActiveKeys, {
      organizationId: orgId,
    });
    const activeCustom = active.find((k) => k.keyId === keyCustom.keyId)!;
    const activeNever = active.find((k) => k.keyId === keyNever.keyId)!;

    expect(activeCustom.expiresAt).toBeDefined();
    expect(activeCustom.expiresAt!).toBeGreaterThanOrEqual(before + 30 * MS_PER_DAY);
    expect(activeCustom.expiresAt!).toBeLessThanOrEqual(after + 30 * MS_PER_DAY);

    expect(activeNever.expiresAt).toBeUndefined();
  });

  test("extendKeyExpiry updates expiry, removes expiry with null, and rejects revoked keys", async () => {
    const t = convexTest(schema, modules);
    const { orgId, asOwner } = await setupOrgWithTreasurer(t);

    const { publicKeyJwk, keyId } = await generateTestKeyPair();
    await asOwner.mutation(api.treasury.keys.requestDeviceRegistration, {
      organizationId: orgId,
      publicKeyJwk,
      deviceName: "Extendable Device",
      autoApproveIfAdmin: true,
    });

    const active = await asOwner.query(api.treasury.keys.listActiveKeys, {
      organizationId: orgId,
    });
    const keyDoc = active.find((k) => k.keyId === keyId)!;

    const before = Date.now();
    const extended = await asOwner.mutation(api.treasury.keys.extendKeyExpiry, {
      treasurerKeyId: keyDoc._id,
      expiryDays: 180,
    });
    const after = Date.now();

    expect(extended.expiresAt).toBeDefined();
    expect(extended.expiresAt!).toBeGreaterThanOrEqual(before + 180 * MS_PER_DAY);
    expect(extended.expiresAt!).toBeLessThanOrEqual(after + 180 * MS_PER_DAY);

    const removed = await asOwner.mutation(api.treasury.keys.extendKeyExpiry, {
      treasurerKeyId: keyDoc._id,
      expiryDays: null,
    });
    expect(removed.expiresAt).toBeUndefined();

    // Revoke and verify extendKeyExpiry rejects
    await asOwner.mutation(api.treasury.keys.revokeKey, {
      treasurerKeyId: keyDoc._id,
    });

    await expect(
      asOwner.mutation(api.treasury.keys.extendKeyExpiry, {
        treasurerKeyId: keyDoc._id,
        expiryDays: 30,
      })
    ).rejects.toThrow("Cannot extend expiry of a revoked key.");
  });

  test("getMyDeviceStatus returns unregistered, pending, ready, expired, and revoked", async () => {
    const t = convexTest(schema, modules);
    const { orgId, asOwner, asTreasurer } = await setupOrgWithTreasurer(t);

    // 1. Unregistered
    const unregistered = await asTreasurer.query(api.treasury.keys.getMyDeviceStatus, {
      organizationId: orgId,
      currentKeyId: "non-existent-key",
    });
    expect(unregistered.status).toBe("unregistered");
    expect(unregistered.currentDevice).toBeUndefined();

    // 2. Pending
    const { publicKeyJwk, keyId } = await generateTestKeyPair();
    await asTreasurer.mutation(api.treasury.keys.requestDeviceRegistration, {
      organizationId: orgId,
      publicKeyJwk,
      deviceName: "Treasurer Phone",
    });

    const pendingStatus = await asTreasurer.query(api.treasury.keys.getMyDeviceStatus, {
      organizationId: orgId,
      currentKeyId: keyId,
    });
    expect(pendingStatus.status).toBe("pending");
    expect(pendingStatus.pendingDevices).toHaveLength(1);

    // 3. Ready (after approval)
    const pendingList = await asOwner.query(api.treasury.keys.listPendingKeys, {
      organizationId: orgId,
    });
    await asOwner.mutation(api.treasury.keys.approveKey, {
      pendingKeyId: pendingList[0]._id,
    });

    const readyStatus = await asTreasurer.query(api.treasury.keys.getMyDeviceStatus, {
      organizationId: orgId,
      currentKeyId: keyId,
    });
    expect(readyStatus.status).toBe("ready");
    expect(readyStatus.currentDevice?.keyId).toBe(keyId);

    // 4. Expired
    await t.run(async (ctx) => {
      const key = await ctx.db
        .query("treasurerKeys")
        .withIndex("by_organizationId_and_keyId", (q) =>
          q.eq("organizationId", orgId).eq("keyId", keyId)
        )
        .first();
      await ctx.db.patch("treasurerKeys", key!._id, {
        expiresAt: Date.now() - 1000,
      });
    });

    const expiredStatus = await asTreasurer.query(api.treasury.keys.getMyDeviceStatus, {
      organizationId: orgId,
      currentKeyId: keyId,
    });
    expect(expiredStatus.status).toBe("expired");

    // 5. Revoked
    await asOwner.mutation(api.treasury.keys.revokeKey, {
      treasurerKeyId: readyStatus.currentDevice!._id,
    });

    const revokedStatus = await asTreasurer.query(api.treasury.keys.getMyDeviceStatus, {
      organizationId: orgId,
      currentKeyId: keyId,
    });
    expect(revokedStatus.status).toBe("revoked");
  });

  test("commitEntry updates lastUsedAt on active key and rejects expired key", async () => {
    const t = convexTest(schema, modules);
    const { orgId, asOwner } = await setupOrgWithTreasurer(t);

    const fundId = await asOwner.mutation(api.treasury.funds.create, {
      organizationId: orgId,
      name: "Kas Utama",
      currency: "IDR",
    });

    const { keyPair, publicKeyJwk, keyId } = await generateTestKeyPair();
    await asOwner.mutation(api.treasury.keys.requestDeviceRegistration, {
      organizationId: orgId,
      publicKeyJwk,
      deviceName: "Signing Device",
      autoApproveIfAdmin: true,
    });

    // Commit entry #1 with valid key -> should update lastUsedAt
    const sig1 = await signPayload(keyPair.privateKey, {
      fundId,
      sequenceNumber: 1,
      previousHash: "GENESIS",
      direction: "credit",
      amount: 50000,
      memo: "Valid key entry",
      keyId,
    });

    await asOwner.mutation(api.treasury.ledger.commitEntry, {
      fundId,
      previousHash: "GENESIS",
      direction: "credit",
      amount: 50000,
      memo: "Valid key entry",
      keyId,
      signature: sig1,
    });

    const statusAfterCommit = await asOwner.query(api.treasury.keys.getMyDeviceStatus, {
      organizationId: orgId,
      currentKeyId: keyId,
    });
    expect(statusAfterCommit.currentDevice?.lastUsedAt).toBeDefined();

    // Expire the key and attempt entry #2
    await t.run(async (ctx) => {
      const key = await ctx.db
        .query("treasurerKeys")
        .withIndex("by_organizationId_and_keyId", (q) =>
          q.eq("organizationId", orgId).eq("keyId", keyId)
        )
        .first();
      await ctx.db.patch("treasurerKeys", key!._id, {
        expiresAt: Date.now() - 1000,
      });
    });

    const head = await asOwner.query(api.treasury.ledger.getLatestEntry, { fundId });
    const sig2 = await signPayload(keyPair.privateKey, {
      fundId,
      sequenceNumber: 2,
      previousHash: head.latestEntryHash,
      direction: "debit",
      amount: 10000,
      memo: "Expired key entry",
      keyId,
    });

    await expect(
      asOwner.mutation(api.treasury.ledger.commitEntry, {
        fundId,
        previousHash: head.latestEntryHash,
        direction: "debit",
        amount: 10000,
        memo: "Expired key entry",
        keyId,
        signature: sig2,
      })
    ).rejects.toThrow("has expired");
  });
});
