import { v } from "convex/values";
import { query, mutation } from "../_generated/server";
import { requirePermission } from "../authz";
import { PERMISSIONS } from "../permissions";
import { computeKeyIdFromJwk, importEcdsaPublicKey } from "./helpers";

const DEFAULT_EXPIRY_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Initiates a zero-trust device key registration request for a treasurer's browser-generated public key.
 * Owners and treasury admins can auto-approve their own device with a 90-day default expiry.
 */
export const requestDeviceRegistration = mutation({
  args: {
    organizationId: v.id("organizations"),
    publicKeyJwk: v.string(),
    deviceName: v.optional(v.string()),
    userAgentSummary: v.optional(v.string()),
    autoApproveIfAdmin: v.optional(v.boolean()),
  },
  returns: v.object({
    keyId: v.string(),
    status: v.union(v.literal("approved"), v.literal("pending")),
  }),
  handler: async (ctx, args) => {
    const { user, organization, permissions } = await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.SIGN_TREASURY
    );

    try {
      await importEcdsaPublicKey(args.publicKeyJwk);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to parse ECDSA P-256 key";
      throw new Error(`Invalid public key: ${msg}`);
    }

    const keyId = await computeKeyIdFromJwk(args.publicKeyJwk);

    const existingActiveKey = await ctx.db
      .query("treasurerKeys")
      .withIndex("by_organizationId_and_keyId", (q) =>
        q.eq("organizationId", args.organizationId).eq("keyId", keyId)
      )
      .first();

    if (existingActiveKey) {
      if (!existingActiveKey.revokedAt) {
        throw new Error("This device key is already registered and active for this organization.");
      } else {
        throw new Error("This device key was previously revoked and cannot be re-registered.");
      }
    }

    const existingPending = await ctx.db
      .query("pendingKeys")
      .withIndex("by_organizationId_and_keyId", (q) =>
        q.eq("organizationId", args.organizationId).eq("keyId", keyId)
      )
      .first();

    if (existingPending && existingPending.status === "pending") {
      throw new Error("A pending registration request already exists for this device key.");
    }

    const now = Date.now();
    const cleanDeviceName = args.deviceName?.trim() || undefined;
    const cleanUa = args.userAgentSummary?.trim() || undefined;
    const isAdmin =
      organization.ownerId === user._id ||
      permissions.has(PERMISSIONS.ADMINISTRATOR) ||
      permissions.has(PERMISSIONS.MANAGE_TREASURY);

    if (args.autoApproveIfAdmin && isAdmin) {
      await ctx.db.insert("treasurerKeys", {
        organizationId: args.organizationId,
        userId: user._id,
        publicKeyJwk: args.publicKeyJwk,
        keyId,
        label: cleanDeviceName,
        deviceName: cleanDeviceName,
        userAgentSummary: cleanUa,
        registeredAt: now,
        registeredBy: user._id,
        expiresAt: now + DEFAULT_EXPIRY_DAYS * MS_PER_DAY,
      });

      return { keyId, status: "approved" as const };
    }

    await ctx.db.insert("pendingKeys", {
      organizationId: args.organizationId,
      userId: user._id,
      publicKeyJwk: args.publicKeyJwk,
      keyId,
      label: cleanDeviceName,
      deviceName: cleanDeviceName,
      userAgentSummary: cleanUa,
      requestedAt: now,
      status: "pending",
    });

    return { keyId, status: "pending" as const };
  },
});

/**
 * Initiates a zero-trust key registration request for a treasurer's browser-generated public key.
 * Places the key into a pending state awaiting administrator approval.
 */
export const requestKeyRegistration = mutation({
  args: {
    organizationId: v.id("organizations"),
    publicKeyJwk: v.string(),
    label: v.optional(v.string()),
  },
  returns: v.string(), // Returns derived keyId
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.SIGN_TREASURY
    );

    // Validate that JWK is structurally valid and can be imported as ECDSA P-256
    try {
      await importEcdsaPublicKey(args.publicKeyJwk);
    } catch (e: any) {
      throw new Error(`Invalid public key: ${e.message || "Failed to parse ECDSA P-256 key"}`);
    }

    const keyId = await computeKeyIdFromJwk(args.publicKeyJwk);

    // Check if key is already active in this organization
    const existingActiveKey = await ctx.db
      .query("treasurerKeys")
      .withIndex("by_organizationId_and_keyId", (q) =>
        q.eq("organizationId", args.organizationId).eq("keyId", keyId)
      )
      .first();

    if (existingActiveKey) {
      if (!existingActiveKey.revokedAt) {
        throw new Error("This public key is already registered and active for this organization.");
      } else {
        throw new Error("This public key was previously revoked and cannot be re-registered. Please generate a new keypair.");
      }
    }

    // Check if there is already a pending request for this key
    const existingPending = await ctx.db
      .query("pendingKeys")
      .withIndex("by_organizationId_and_keyId", (q) =>
        q.eq("organizationId", args.organizationId).eq("keyId", keyId)
      )
      .first();

    if (existingPending && existingPending.status === "pending") {
      throw new Error("A pending registration request already exists for this public key.");
    }

    await ctx.db.insert("pendingKeys", {
      organizationId: args.organizationId,
      userId: user._id,
      publicKeyJwk: args.publicKeyJwk,
      keyId,
      label: args.label?.trim() || undefined,
      requestedAt: Date.now(),
      status: "pending",
    });

    return keyId;
  },
});

/**
 * Lists all pending key registration requests awaiting admin review.
 */
export const listPendingKeys = query({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.array(
    v.object({
      _id: v.id("pendingKeys"),
      _creationTime: v.number(),
      organizationId: v.id("organizations"),
      userId: v.id("users"),
      userName: v.optional(v.string()),
      userEmail: v.optional(v.string()),
      keyId: v.string(),
      publicKeyJwk: v.string(),
      label: v.optional(v.string()),
      deviceName: v.optional(v.string()),
      userAgentSummary: v.optional(v.string()),
      requestedAt: v.number(),
      status: v.string(),
    })
  ),
  handler: async (ctx, args) => {
    await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    const pending = await ctx.db
      .query("pendingKeys")
      .withIndex("by_organizationId_and_status", (q) =>
        q.eq("organizationId", args.organizationId).eq("status", "pending")
      )
      .take(100);

    const results = await Promise.all(
      pending.map(async (item) => {
        const user = await ctx.db.get("users", item.userId);
        return {
          _id: item._id,
          _creationTime: item._creationTime,
          organizationId: item.organizationId,
          userId: item.userId,
          userName: user?.name,
          userEmail: user?.email,
          keyId: item.keyId,
          publicKeyJwk: item.publicKeyJwk,
          label: item.label,
          deviceName: item.deviceName,
          userAgentSummary: item.userAgentSummary,
          requestedAt: item.requestedAt,
          status: item.status,
        };
      })
    );

    return results;
  },
});

/**
 * Approves a pending public key registration request, enabling the key to sign transactions.
 */
export const approveKey = mutation({
  args: {
    pendingKeyId: v.id("pendingKeys"),
    expiryDays: v.optional(v.union(v.number(), v.null())),
  },
  returns: v.string(), // Returns keyId
  handler: async (ctx, args) => {
    const pendingKey = await ctx.db.get("pendingKeys", args.pendingKeyId);
    if (!pendingKey) {
      throw new Error("Pending key request not found.");
    }

    const { user } = await requirePermission(
      ctx,
      pendingKey.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    if (pendingKey.status !== "pending") {
      throw new Error(`Cannot approve request: Current status is '${pendingKey.status}'.`);
    }

    const now = Date.now();

    // Mark pending request as approved
    await ctx.db.patch("pendingKeys", args.pendingKeyId, {
      status: "approved",
      reviewedBy: user._id,
      reviewedAt: now,
    });

    const expiresAt =
      args.expiryDays === null
        ? undefined
        : now + (args.expiryDays ?? DEFAULT_EXPIRY_DAYS) * MS_PER_DAY;

    // Add to trusted treasurer keys table
    await ctx.db.insert("treasurerKeys", {
      organizationId: pendingKey.organizationId,
      userId: pendingKey.userId,
      publicKeyJwk: pendingKey.publicKeyJwk,
      keyId: pendingKey.keyId,
      label: pendingKey.label,
      deviceName: pendingKey.deviceName,
      userAgentSummary: pendingKey.userAgentSummary,
      registeredAt: now,
      registeredBy: user._id,
      expiresAt,
    });

    return pendingKey.keyId;
  },
});

/**
 * Extends or removes the expiry of an active treasurer device key.
 */
export const extendKeyExpiry = mutation({
  args: {
    treasurerKeyId: v.id("treasurerKeys"),
    expiryDays: v.union(v.number(), v.null()),
  },
  returns: v.object({
    expiresAt: v.optional(v.number()),
  }),
  handler: async (ctx, args) => {
    const key = await ctx.db.get("treasurerKeys", args.treasurerKeyId);
    if (!key) {
      throw new Error("Treasurer key not found.");
    }

    await requirePermission(
      ctx,
      key.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    if (key.revokedAt) {
      throw new Error("Cannot extend expiry of a revoked key.");
    }

    const expiresAt =
      args.expiryDays === null
        ? undefined
        : Date.now() + args.expiryDays * MS_PER_DAY;

    await ctx.db.patch("treasurerKeys", args.treasurerKeyId, {
      expiresAt,
    });

    return { expiresAt };
  },
});

/**
 * Rejects a pending public key registration request.
 */
export const rejectKey = mutation({
  args: {
    pendingKeyId: v.id("pendingKeys"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const pendingKey = await ctx.db.get("pendingKeys", args.pendingKeyId);
    if (!pendingKey) {
      throw new Error("Pending key request not found.");
    }

    const { user } = await requirePermission(
      ctx,
      pendingKey.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    if (pendingKey.status !== "pending") {
      throw new Error(`Cannot reject request: Current status is '${pendingKey.status}'.`);
    }

    await ctx.db.patch("pendingKeys", args.pendingKeyId, {
      status: "rejected",
      reviewedBy: user._id,
      reviewedAt: Date.now(),
    });

    return null;
  },
});

/**
 * Revokes an active public key. Historical transactions signed by this key remain valid,
 * but no new ledger entries signed by this key will be accepted.
 */
export const revokeKey = mutation({
  args: {
    treasurerKeyId: v.id("treasurerKeys"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const key = await ctx.db.get("treasurerKeys", args.treasurerKeyId);
    if (!key) {
      throw new Error("Treasurer key not found.");
    }

    await requirePermission(
      ctx,
      key.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    if (key.revokedAt) {
      return null; // Already revoked
    }

    await ctx.db.patch("treasurerKeys", args.treasurerKeyId, {
      revokedAt: Date.now(),
    });

    return null;
  },
});

/**
 * Lists all registered keys (both active and revoked) in the organization.
 */
export const listActiveKeys = query({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.array(
    v.object({
      _id: v.id("treasurerKeys"),
      _creationTime: v.number(),
      organizationId: v.id("organizations"),
      userId: v.id("users"),
      userName: v.optional(v.string()),
      userEmail: v.optional(v.string()),
      keyId: v.string(),
      publicKeyJwk: v.string(),
      label: v.optional(v.string()),
      deviceName: v.optional(v.string()),
      userAgentSummary: v.optional(v.string()),
      registeredAt: v.number(),
      registeredBy: v.id("users"),
      registeredByName: v.optional(v.string()),
      expiresAt: v.optional(v.number()),
      lastUsedAt: v.optional(v.number()),
      revokedAt: v.optional(v.number()),
      isRevoked: v.boolean(),
    })
  ),
  handler: async (ctx, args) => {
    await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.MANAGE_TREASURY
    );

    const keys = await ctx.db
      .query("treasurerKeys")
      .withIndex("by_organizationId", (q) =>
        q.eq("organizationId", args.organizationId)
      )
      .take(200);

    const results = await Promise.all(
      keys.map(async (k) => {
        const user = await ctx.db.get("users", k.userId);
        const regUser = await ctx.db.get("users", k.registeredBy);
        return {
          _id: k._id,
          _creationTime: k._creationTime,
          organizationId: k.organizationId,
          userId: k.userId,
          userName: user?.name,
          userEmail: user?.email,
          keyId: k.keyId,
          publicKeyJwk: k.publicKeyJwk,
          label: k.label,
          deviceName: k.deviceName,
          userAgentSummary: k.userAgentSummary,
          registeredAt: k.registeredAt,
          registeredBy: k.registeredBy,
          registeredByName: regUser?.name,
          expiresAt: k.expiresAt,
          lastUsedAt: k.lastUsedAt,
          revokedAt: k.revokedAt,
          isRevoked: k.revokedAt !== undefined,
        };
      })
    );

    return results;
  },
});

/**
 * Retrieves the registered public keys associated with the currently authenticated user.
 */
export const getMyKeys = query({
  args: {
    organizationId: v.id("organizations"),
  },
  returns: v.array(
    v.object({
      _id: v.id("treasurerKeys"),
      _creationTime: v.number(),
      organizationId: v.id("organizations"),
      userId: v.id("users"),
      keyId: v.string(),
      publicKeyJwk: v.string(),
      label: v.optional(v.string()),
      registeredAt: v.number(),
      revokedAt: v.optional(v.number()),
      isRevoked: v.boolean(),
    })
  ),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.SIGN_TREASURY
    );

    const keys = await ctx.db
      .query("treasurerKeys")
      .withIndex("by_organizationId_and_userId", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", user._id)
      )
      .take(100);

    return keys.map((k) => ({
      _id: k._id,
      _creationTime: k._creationTime,
      organizationId: k.organizationId,
      userId: k.userId,
      keyId: k.keyId,
      publicKeyJwk: k.publicKeyJwk,
      label: k.label,
      registeredAt: k.registeredAt,
      revokedAt: k.revokedAt,
      isRevoked: k.revokedAt !== undefined,
    }));
  },
});

const deviceRecordValidator = v.object({
  _id: v.id("treasurerKeys"),
  keyId: v.string(),
  deviceName: v.optional(v.string()),
  userAgentSummary: v.optional(v.string()),
  label: v.optional(v.string()),
  registeredAt: v.number(),
  expiresAt: v.optional(v.number()),
  lastUsedAt: v.optional(v.number()),
  revokedAt: v.optional(v.number()),
});

const pendingDeviceValidator = v.object({
  _id: v.id("pendingKeys"),
  keyId: v.string(),
  deviceName: v.optional(v.string()),
  userAgentSummary: v.optional(v.string()),
  label: v.optional(v.string()),
  requestedAt: v.number(),
});

/**
 * Returns the current user's device signing status and their registered/pending devices.
 */
export const getMyDeviceStatus = query({
  args: {
    organizationId: v.id("organizations"),
    currentKeyId: v.optional(v.string()),
  },
  returns: v.object({
    status: v.union(
      v.literal("ready"),
      v.literal("pending"),
      v.literal("expired"),
      v.literal("revoked"),
      v.literal("unregistered")
    ),
    currentDevice: v.optional(deviceRecordValidator),
    devices: v.array(deviceRecordValidator),
    pendingDevices: v.array(pendingDeviceValidator),
  }),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.organizationId,
      PERMISSIONS.SIGN_TREASURY
    );

    const keys = await ctx.db
      .query("treasurerKeys")
      .withIndex("by_organizationId_and_userId", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", user._id)
      )
      .take(100);

    const pendingAll = await ctx.db
      .query("pendingKeys")
      .withIndex("by_organizationId_and_status", (q) =>
        q.eq("organizationId", args.organizationId).eq("status", "pending")
      )
      .take(100);

    const myPending = pendingAll
      .filter((p) => p.userId === user._id)
      .map((p) => ({
        _id: p._id,
        keyId: p.keyId,
        deviceName: p.deviceName,
        userAgentSummary: p.userAgentSummary,
        label: p.label,
        requestedAt: p.requestedAt,
      }));

    const devices = keys.map((k) => ({
      _id: k._id,
      keyId: k.keyId,
      deviceName: k.deviceName,
      userAgentSummary: k.userAgentSummary,
      label: k.label,
      registeredAt: k.registeredAt,
      expiresAt: k.expiresAt,
      lastUsedAt: k.lastUsedAt,
      revokedAt: k.revokedAt,
    }));

    let status: "ready" | "pending" | "expired" | "revoked" | "unregistered" = "unregistered";
    let currentDevice: (typeof devices)[number] | undefined = undefined;

    if (args.currentKeyId) {
      const matched = devices.find((d) => d.keyId === args.currentKeyId);
      if (matched) {
        currentDevice = matched;
        if (matched.revokedAt !== undefined) {
          status = "revoked";
        } else if (matched.expiresAt !== undefined && matched.expiresAt < Date.now()) {
          status = "expired";
        } else {
          status = "ready";
        }
      } else if (myPending.some((p) => p.keyId === args.currentKeyId)) {
        status = "pending";
      }
    } else if (myPending.length > 0) {
      status = "pending";
    }

    return {
      status,
      currentDevice,
      devices,
      pendingDevices: myPending,
    };
  },
});
