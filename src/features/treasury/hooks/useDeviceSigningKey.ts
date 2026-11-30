import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import {
  generateTreasurerKeypair,
  exportPublicKeyJwk,
  computeKeyIdFromJwk,
  detectDeviceName,
  getUserAgentSummary,
  storeDeviceKey,
  loadDeviceKey,
  signLedgerPayload,
  SigningPayload,
  StoredDeviceKeyRecord,
} from "../../../lib/treasury-crypto";

export type DeviceSigningStatus =
  | "loading"
  | "ready"
  | "pending"
  | "expired"
  | "revoked"
  | "unregistered";

export function useDeviceSigningKey(organizationId: Id<"organizations">) {
  const viewer = useQuery(api.users.viewer);
  const userId = viewer?._id;

  const [localRecord, setLocalRecord] = useState<StoredDeviceKeyRecord | null>(null);
  const [localLoaded, setLocalLoaded] = useState(false);
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestRegistration = useMutation(api.treasury.keys.requestDeviceRegistration);

  useEffect(() => {
    let mounted = true;
    if (!userId) {
      setLocalRecord(null);
      setLocalLoaded(false);
      return;
    }

    loadDeviceKey(organizationId, userId)
      .then((rec) => {
        if (mounted) {
          setLocalRecord(rec);
          setLocalLoaded(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setLocalRecord(null);
          setLocalLoaded(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, [organizationId, userId]);

  const deviceStatusQuery = useQuery(
    api.treasury.keys.getMyDeviceStatus,
    userId && localLoaded
      ? { organizationId, currentKeyId: localRecord?.keyId }
      : "skip"
  );

  const status: DeviceSigningStatus =
    !userId || !localLoaded || deviceStatusQuery === undefined
      ? "loading"
      : !localRecord && deviceStatusQuery.status === "ready"
        ? "unregistered"
        : deviceStatusQuery.status;

  const authorizeThisDevice = useCallback(
    async (customDeviceName?: string) => {
      if (!userId) {
        throw new Error("You must be signed in to authorize this device.");
      }

      setIsAuthorizing(true);
      setError(null);

      try {
        const keypair = await generateTreasurerKeypair();
        const publicKeyJwk = await exportPublicKeyJwk(keypair.publicKey);
        const keyId = await computeKeyIdFromJwk(publicKeyJwk);
        const deviceName = customDeviceName?.trim() || detectDeviceName();
        const userAgentSummary = getUserAgentSummary();

        // Register on Convex first; never persist orphaned local key if mutation fails
        const result = await requestRegistration({
          organizationId,
          publicKeyJwk,
          deviceName,
          userAgentSummary,
          autoApproveIfAdmin: true,
        });

        const record: Omit<StoredDeviceKeyRecord, "deviceScope"> = {
          keyId,
          publicKey: keypair.publicKey,
          privateKey: keypair.privateKey,
          publicKeyJwk,
          deviceName,
          createdAt: Date.now(),
        };

        await storeDeviceKey(organizationId, userId, record);
        setLocalRecord({
          ...record,
          deviceScope: `${organizationId}:${userId}`,
        });

        return result;
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to authorize this device.";
        setError(message);
        throw err;
      } finally {
        setIsAuthorizing(false);
      }
    },
    [organizationId, requestRegistration, userId]
  );

  const signPayload = useCallback(
    async (payload: Omit<SigningPayload, "keyId">) => {
      if (!localRecord) {
        throw new Error("This device is not authorized for signing.");
      }
      if (status !== "ready") {
        throw new Error(`Device signing key is not ready (status: ${status}).`);
      }
      const fullPayload: SigningPayload = {
        ...payload,
        keyId: localRecord.keyId,
      };
      const signed = await signLedgerPayload(localRecord.privateKey, fullPayload);
      return {
        ...signed,
        keyId: localRecord.keyId,
      };
    },
    [localRecord, status]
  );

  return {
    status,
    keyId: localRecord?.keyId ?? deviceStatusQuery?.currentDevice?.keyId ?? null,
    deviceName:
      deviceStatusQuery?.currentDevice?.deviceName ??
      localRecord?.deviceName ??
      detectDeviceName(),
    expiresAt: deviceStatusQuery?.currentDevice?.expiresAt ?? null,
    devices: deviceStatusQuery?.devices ?? [],
    pendingDevices: deviceStatusQuery?.pendingDevices ?? [],
    isAuthorizing,
    error,
    authorizeThisDevice,
    signPayload,
  };
}
