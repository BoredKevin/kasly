#!/usr/bin/env node
/**
 * One-time non-interactive setup script for Convex Auth JWT keys (`JWT_PRIVATE_KEY` & `JWKS`).
 *
 * Usage:
 *   node scripts/setup-jwt-keys.mjs                  # Targets current dev deployment
 *   node scripts/setup-jwt-keys.mjs --prod           # Targets production deployment
 *   node scripts/setup-jwt-keys.mjs --force          # Overwrites existing keys if already set
 *   node scripts/setup-jwt-keys.mjs --deployment-name <name>
 */

import { generateKeyPairSync } from "node:crypto";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const force = args.includes("--force");
const isProd = args.includes("--prod");

const deploymentIdx = args.indexOf("--deployment-name");
const deploymentName =
  deploymentIdx !== -1 && args[deploymentIdx + 1] ? args[deploymentIdx + 1] : null;

const convexTargetFlags = [];
if (isProd) convexTargetFlags.push("--prod");
if (deploymentName) convexTargetFlags.push("--deployment-name", deploymentName);

function runConvexEnv(action, positionalArgs) {
  return spawnSync(
    "npx",
    ["convex", "env", action, ...convexTargetFlags, "--", ...positionalArgs],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
}

function hasEnvVar(name) {
  const res = runConvexEnv("get", [name]);
  return res.status === 0 && res.stdout.trim().length > 0;
}

if (!force) {
  const hasPriv = hasEnvVar("JWT_PRIVATE_KEY");
  const hasJwks = hasEnvVar("JWKS");
  if (hasPriv && hasJwks) {
    console.log(
      "JWT_PRIVATE_KEY and JWKS are already configured on this deployment. Pass --force to rotate them."
    );
    process.exit(0);
  }
}

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});

const privatePem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const publicJwk = publicKey.export({ format: "jwk" });

const jwtPrivateKey = privatePem.trimEnd().replace(/\n/g, " ");
const jwks = JSON.stringify({ keys: [{ use: "sig", ...publicJwk }] });

const setPriv = runConvexEnv("set", ["JWT_PRIVATE_KEY", jwtPrivateKey]);
if (setPriv.status !== 0) {
  console.error("Failed to set JWT_PRIVATE_KEY:", setPriv.stderr || setPriv.stdout);
  process.exit(setPriv.status ?? 1);
}

const setJwks = runConvexEnv("set", ["JWKS", jwks]);
if (setJwks.status !== 0) {
  console.error("Failed to set JWKS:", setJwks.stderr || setJwks.stdout);
  process.exit(setJwks.status ?? 1);
}

console.log(
  `Successfully configured JWT_PRIVATE_KEY and JWKS (${isProd ? "production" : "development"} deployment).`
);
