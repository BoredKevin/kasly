/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";
import {
  createTestUser,
  generateTestKeyPair,
  signPayload,
} from "./helpers";
import {
  normalizeReceiptCode,
  normalizeWhatsappNumber,
} from "../treasury/receipts";

const modules = import.meta.glob("../**/*.ts");

test("receipt helpers: Crockford Base32 normalization and WhatsApp phone normalization", () => {
  expect(normalizeReceiptCode("  ksl-ab12cd ")).toBe("KSL-AB12CD");
  expect(normalizeReceiptCode("ksl-il0oab")).toBe("KSL-1100AB");
  expect(normalizeReceiptCode("")).toBe("");

  expect(normalizeWhatsappNumber("081234567890")).toBe("6281234567890");
  expect(normalizeWhatsappNumber("+62 812-3456-7890")).toBe("6281234567890");
  expect(normalizeWhatsappNumber("   ")).toBeUndefined();
  expect(normalizeWhatsappNumber(undefined)).toBeUndefined();

  expect(() => normalizeWhatsappNumber("08123")).toThrow(/10 to 15 digits/);
  expect(() => normalizeWhatsappNumber("628123456789012345")).toThrow(
    /10 to 15 digits/
  );
});

test("receipts: config, physical batch, commitEntry/markDuesPaid linking, voiding, and public verification", async () => {
  const t = convexTest(schema, modules);

  const owner = await createTestUser(t, "Owner", "owner@example.com");
  const member = await createTestUser(t, "Member", "member@example.com");
  const outsider = await createTestUser(t, "Outsider", "outsider@example.com");

  const orgId = await owner.asUser.mutation(api.organizations.create, {
    name: "Receipt Org",
  });

  // Member joins via invite (has VIEW_TREASURY only)
  const invite = await owner.asUser.mutation(api.invites.create, {
    organizationId: orgId,
  });
  await member.asUser.mutation(api.invites.accept, { code: invite.code });

  // Create two funds
  const fundId = await owner.asUser.mutation(api.treasury.funds.create, {
    organizationId: orgId,
    name: "Kas Kelas",
    currency: "IDR",
  });
  const otherFundId = await owner.asUser.mutation(
    api.treasury.funds.create,
    {
      organizationId: orgId,
      name: "Dana Sosial",
      currency: "IDR",
    }
  );

  // Approve owner signing key
  const ownerKeys = await generateTestKeyPair();
  await owner.asUser.mutation(api.treasury.keys.requestKeyRegistration, {
    organizationId: orgId,
    publicKeyJwk: ownerKeys.publicKeyJwk,
    label: "Owner Key",
  });
  const pendingKeys = await owner.asUser.query(
    api.treasury.keys.listPendingKeys,
    { organizationId: orgId }
  );
  await owner.asUser.mutation(api.treasury.keys.approveKey, {
    pendingKeyId: pendingKeys[0]._id,
  });

  // 1. Receipt Config: non-manager cannot update
  await expect(
    member.asUser.mutation(api.treasury.receipts.updateReceiptConfig, {
      organizationId: orgId,
      publicReceiptsEnabled: false,
    })
  ).rejects.toThrow(/Forbidden/);

  await owner.asUser.mutation(api.treasury.receipts.updateReceiptConfig, {
    organizationId: orgId,
    publicReceiptsEnabled: true,
    adminWhatsappNumber: "081234567890",
    whatsappMessageTemplate: "Halo admin, cek kwitansi {{code}}",
    receiptFooterNote: "Simpan kwitansi ini sebagai bukti sah.",
    defaultPaperSize: "thermal_80mm",
  });

  const config = await member.asUser.query(
    api.treasury.receipts.getReceiptConfig,
    { organizationId: orgId }
  );
  expect(config.publicReceiptsEnabled).toBe(true);
  expect(config.adminWhatsappNumber).toBe("6281234567890");
  expect(config.defaultPaperSize).toBe("thermal_80mm");

  // 2. Physical Batch Creation
  await expect(
    member.asUser.mutation(api.treasury.receipts.createPhysicalBatch, {
      organizationId: orgId,
      fundId,
      count: 3,
    })
  ).rejects.toThrow(/Forbidden/);

  await expect(
    owner.asUser.mutation(api.treasury.receipts.createPhysicalBatch, {
      organizationId: orgId,
      fundId,
      count: 51,
    })
  ).rejects.toThrow(/between 1 and 50/);

  const batch = await owner.asUser.mutation(
    api.treasury.receipts.createPhysicalBatch,
    {
      organizationId: orgId,
      fundId,
      count: 4,
      label: "Buku Kwitansi #1",
    }
  );
  expect(batch.receipts.length).toBe(4);
  for (const r of batch.receipts) {
    expect(r.code).toMatch(/^KSL-[0-9A-HJKMNP-TV-Z]{6}$/);
  }

  const [slip1, slip2, slip3, slip4] = batch.receipts;

  // 3. Public verification of unrecorded receipt
  const unrecordedPublic = await t.query(
    api.treasury.receipts.getPublicReceipt,
    { code: slip1.code.toLowerCase() }
  );
  expect(unrecordedPublic.status).toBe("unrecorded");
  if (unrecordedPublic.status === "unrecorded") {
    expect(unrecordedPublic.canRecordAsTreasurer).toBe(false);
    expect(unrecordedPublic.adminWhatsappNumber).toBe("6281234567890");
  }

  const unrecordedTreasurer = await owner.asUser.query(
    api.treasury.receipts.getPublicReceipt,
    { code: slip1.code }
  );
  expect(unrecordedTreasurer.status).toBe("unrecorded");
  if (unrecordedTreasurer.status === "unrecorded") {
    expect(unrecordedTreasurer.canRecordAsTreasurer).toBe(true);
  }

  // 4. Commit entry atomically linking slip1
  const head1 = await owner.asUser.query(api.treasury.ledger.getLatestEntry, {
    fundId,
  });
  const sig1 = await signPayload(ownerKeys.keyPair.privateKey, {
    fundId,
    sequenceNumber: head1.nextSequenceNumber,
    previousHash: head1.nextPreviousHash,
    direction: "credit",
    amount: 50000,
    memo: "Iuran Tunai Budi",
    keyId: ownerKeys.keyId,
  });

  const commit1 = await owner.asUser.mutation(
    api.treasury.ledger.commitEntry,
    {
      fundId,
      direction: "credit",
      amount: 50000,
      memo: "Iuran Tunai Budi",
      keyId: ownerKeys.keyId,
      previousHash: head1.nextPreviousHash,
      signature: sig1,
      receiptCode: slip1.code,
    }
  );

  const recordedPublic = await t.query(
    api.treasury.receipts.getPublicReceipt,
    { code: slip1.code }
  );
  expect(recordedPublic.status).toBe("recorded");
  if (recordedPublic.status === "recorded") {
    expect(recordedPublic.entry.amount).toBe(50000);
    expect(recordedPublic.entry.memo).toBe("Iuran Tunai Budi");
  }

  // Reusing slip1 must fail
  const head2 = await owner.asUser.query(api.treasury.ledger.getLatestEntry, {
    fundId,
  });
  const sig2 = await signPayload(ownerKeys.keyPair.privateKey, {
    fundId,
    sequenceNumber: head2.nextSequenceNumber,
    previousHash: head2.nextPreviousHash,
    direction: "credit",
    amount: 25000,
    memo: "Duplicate attempt",
    keyId: ownerKeys.keyId,
  });

  await expect(
    owner.asUser.mutation(api.treasury.ledger.commitEntry, {
      fundId,
      direction: "credit",
      amount: 25000,
      memo: "Duplicate attempt",
      keyId: ownerKeys.keyId,
      previousHash: head2.nextPreviousHash,
      signature: sig2,
      receiptCode: slip1.code,
    })
  ).rejects.toThrow(/already linked/);

  // Wrong fund must fail
  const otherHead = await owner.asUser.query(
    api.treasury.ledger.getLatestEntry,
    { fundId: otherFundId }
  );
  const otherSig = await signPayload(ownerKeys.keyPair.privateKey, {
    fundId: otherFundId,
    sequenceNumber: otherHead.nextSequenceNumber,
    previousHash: otherHead.nextPreviousHash,
    direction: "credit",
    amount: 10000,
    memo: "Wrong fund",
    keyId: ownerKeys.keyId,
  });

  await expect(
    owner.asUser.mutation(api.treasury.ledger.commitEntry, {
      fundId: otherFundId,
      direction: "credit",
      amount: 10000,
      memo: "Wrong fund",
      keyId: ownerKeys.keyId,
      previousHash: otherHead.nextPreviousHash,
      signature: otherSig,
      receiptCode: slip2.code,
    })
  ).rejects.toThrow(/different fund/);

  // 5. markDuesPaid with receiptCode (slip2)
  await owner.asUser.mutation(api.treasury.dues.createManualDuesCycle, {
    organizationId: orgId,
    fundId,
    periodLabel: "November 2026",
    dueDate: Date.now(),
    amount: 20000,
  });

  const headForDues = await owner.asUser.query(
    api.treasury.ledger.getLatestEntry,
    { fundId }
  );
  const duesMemo = `Dues Payment (1 cycle: November 2026) - Member`;
  const duesSig = await signPayload(ownerKeys.keyPair.privateKey, {
    fundId,
    sequenceNumber: headForDues.nextSequenceNumber,
    previousHash: headForDues.nextPreviousHash,
    direction: "credit",
    amount: 20000,
    memo: duesMemo,
    keyId: ownerKeys.keyId,
  });

  await owner.asUser.mutation(api.treasury.dues.markDuesPaid, {
    organizationId: orgId,
    userId: member.userId,
    fundId,
    periodCount: 1,
    keyId: ownerKeys.keyId,
    previousHash: headForDues.nextPreviousHash,
    signature: duesSig,
    receiptCode: slip2.code,
  });

  const slip2Public = await t.query(api.treasury.receipts.getPublicReceipt, {
    code: slip2.code,
  });
  expect(slip2Public.status).toBe("recorded");

  // 6. Void slip3
  await expect(
    owner.asUser.mutation(api.treasury.receipts.voidReceipt, {
      receiptId: slip1._id,
      reason: "Already recorded",
    })
  ).rejects.toThrow(/Cannot void a recorded receipt/);

  await owner.asUser.mutation(api.treasury.receipts.voidReceipt, {
    receiptId: slip3._id,
    reason: "Damaged paper slip",
  });

  const voidedPublic = await t.query(api.treasury.receipts.getPublicReceipt, {
    code: slip3.code,
  });
  expect(voidedPublic.status).toBe("voided");

  // 7. getOrCreateForLedgerEntry + linkReceiptToEntry
  const entryWithoutReceipt = await owner.asUser.mutation(
    api.treasury.ledger.commitEntry,
    {
      fundId,
      direction: "credit",
      amount: 15000,
      memo: "Digital Entry",
      keyId: ownerKeys.keyId,
      previousHash: (
        await owner.asUser.query(api.treasury.ledger.getLatestEntry, { fundId })
      ).nextPreviousHash,
      signature: await signPayload(ownerKeys.keyPair.privateKey, {
        fundId,
        sequenceNumber: (
          await owner.asUser.query(api.treasury.ledger.getLatestEntry, {
            fundId,
          })
        ).nextSequenceNumber,
        previousHash: (
          await owner.asUser.query(api.treasury.ledger.getLatestEntry, {
            fundId,
          })
        ).nextPreviousHash,
        direction: "credit",
        amount: 15000,
        memo: "Digital Entry",
        keyId: ownerKeys.keyId,
      }),
    }
  );

  const digital1 = await member.asUser.mutation(
    api.treasury.receipts.getOrCreateForLedgerEntry,
    { ledgerEntryId: entryWithoutReceipt.entryId }
  );
  const digital2 = await member.asUser.mutation(
    api.treasury.receipts.getOrCreateForLedgerEntry,
    { ledgerEntryId: entryWithoutReceipt.entryId }
  );
  expect(digital1._id).toBe(digital2._id);
  expect(digital1.type).toBe("digital");

  // 8. Revert commit1 and verify slip1 becomes "reversed"
  const headForRevert = await owner.asUser.query(
    api.treasury.ledger.getLatestEntry,
    { fundId }
  );
  const revertReason = "Duplicate cash entry";
  const revertMemo = `Revert #${commit1.sequenceNumber}: ${revertReason}`;
  const revertSig = await signPayload(ownerKeys.keyPair.privateKey, {
    fundId,
    sequenceNumber: headForRevert.nextSequenceNumber,
    previousHash: headForRevert.nextPreviousHash,
    direction: "debit",
    amount: 50000,
    memo: revertMemo,
    keyId: ownerKeys.keyId,
  });

  await owner.asUser.mutation(api.treasury.ledger.revertEntry, {
    targetEntryId: commit1.entryId,
    reason: revertReason,
    keyId: ownerKeys.keyId,
    previousHash: headForRevert.nextPreviousHash,
    signature: revertSig,
  });

  const reversedPublic = await t.query(
    api.treasury.receipts.getPublicReceipt,
    { code: slip1.code }
  );
  expect(reversedPublic.status).toBe("reversed");

  // 9. Per-org publicReceiptsEnabled = false restricts public access
  await owner.asUser.mutation(api.treasury.receipts.updateReceiptConfig, {
    organizationId: orgId,
    publicReceiptsEnabled: false,
  });

  const restrictedUnauth = await t.query(
    api.treasury.receipts.getPublicReceipt,
    { code: slip4.code }
  );
  expect(restrictedUnauth.status).toBe("restricted");
  if (restrictedUnauth.status === "restricted") {
    expect(restrictedUnauth.requiresAuth).toBe(true);
  }

  const restrictedOutsider = await outsider.asUser.query(
    api.treasury.receipts.getPublicReceipt,
    { code: slip4.code }
  );
  expect(restrictedOutsider.status).toBe("restricted");
  if (restrictedOutsider.status === "restricted") {
    expect(restrictedOutsider.requiresAuth).toBe(false);
  }

  const allowedMember = await member.asUser.query(
    api.treasury.receipts.getPublicReceipt,
    { code: slip4.code }
  );
  expect(allowedMember.status).toBe("unrecorded");

  // getPublicEntry also respects per-org publicReceiptsEnabled = false
  const restrictedEntryUnauth = await t.query(
    api.treasury.ledger.getPublicEntry,
    { identifier: commit1.entryHash }
  );
  expect(restrictedEntryUnauth.status).toBe("unauthenticated");

  // 10. listReceipts filtering
  const voidedList = await member.asUser.query(
    api.treasury.receipts.listReceipts,
    {
      organizationId: orgId,
      status: "voided",
    }
  );
  expect(voidedList.length).toBe(1);
  expect(voidedList[0].code).toBe(slip3.code);
});
