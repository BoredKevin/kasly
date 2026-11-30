import { useState, useCallback, useEffect, useMemo, ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { ActiveWorkspaceContext } from "./activeWorkspaceContextInstance";

const DEPLOYMENT_SCOPE = (() => {
  const url = import.meta.env.VITE_CONVEX_URL;
  if (!url) return "default";
  try {
    return new URL(url).host.split(".")[0] || "default";
  } catch {
    return "default";
  }
})();

const STORAGE_KEY_ORG = `kasly_active_org_id_${DEPLOYMENT_SCOPE}`;
const getFundStorageKey = (orgId: string) =>
  `kasly_active_fund_${DEPLOYMENT_SCOPE}_${orgId}`;

export function ActiveWorkspaceProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const orgs = useQuery(
    api.organizations.listMine,
    isAuthenticated ? {} : "skip"
  );

  const [storedOrgId, setStoredOrgIdState] = useState<Id<"organizations"> | null>(() => {
    if (typeof window === "undefined") return null;
    const stored = localStorage.getItem(STORAGE_KEY_ORG);
    return (stored as Id<"organizations">) || null;
  });

  // Never expose an unvalidated localStorage org ID before `orgs` loads from the current deployment.
  const activeOrgId = useMemo<Id<"organizations"> | null>(() => {
    if (!orgs || orgs.length === 0) return null;
    if (storedOrgId && orgs.some((o) => o._id === storedOrgId)) {
      return storedOrgId;
    }
    return orgs[0]._id;
  }, [orgs, storedOrgId]);

  const [activeFundId, setActiveFundIdState] = useState<Id<"funds"> | null>(() => {
    if (typeof window === "undefined") return null;
    const storedOrg = localStorage.getItem(STORAGE_KEY_ORG);
    if (storedOrg) {
      const storedFund = localStorage.getItem(getFundStorageKey(storedOrg));
      if (storedFund) return storedFund as Id<"funds">;
    }
    return null;
  });

  useEffect(() => {
    if (typeof window === "undefined" || orgs === undefined) return;
    if (activeOrgId) {
      if (storedOrgId !== activeOrgId) {
        setStoredOrgIdState(activeOrgId);
        localStorage.setItem(STORAGE_KEY_ORG, activeOrgId);
        const storedFundForOrg = localStorage.getItem(getFundStorageKey(activeOrgId));
        setActiveFundIdState((storedFundForOrg as Id<"funds">) || null);
      }
    } else if (storedOrgId !== null) {
      setStoredOrgIdState(null);
      localStorage.removeItem(STORAGE_KEY_ORG);
      setActiveFundIdState(null);
    }
  }, [orgs, activeOrgId, storedOrgId]);

  const setActiveOrgId = useCallback((newOrgId: Id<"organizations"> | null) => {
    setStoredOrgIdState(newOrgId);
    if (typeof window === "undefined") return;
    if (newOrgId) {
      localStorage.setItem(STORAGE_KEY_ORG, newOrgId);
      const storedFundForOrg = localStorage.getItem(getFundStorageKey(newOrgId));
      setActiveFundIdState((storedFundForOrg as Id<"funds">) || null);
    } else {
      localStorage.removeItem(STORAGE_KEY_ORG);
      setActiveFundIdState(null);
    }
  }, []);

  const setActiveFundId = useCallback(
    (newFundId: Id<"funds"> | null) => {
      setActiveFundIdState(newFundId);
      if (typeof window === "undefined") return;
      if (activeOrgId) {
        const key = getFundStorageKey(activeOrgId);
        if (newFundId) {
          localStorage.setItem(key, newFundId);
        } else {
          localStorage.removeItem(key);
        }
      }
    },
    [activeOrgId]
  );

  return (
    <ActiveWorkspaceContext.Provider
      value={{
        activeOrgId,
        setActiveOrgId,
        activeFundId,
        setActiveFundId,
      }}
    >
      {children}
    </ActiveWorkspaceContext.Provider>
  );
}
