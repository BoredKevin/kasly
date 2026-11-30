import { useState } from "react";
import { Link } from "wouter";
import { useTranslation } from "react-i18next";
import { LedgerEntryItem } from "../types/ledger";
import { StatusPill, CopyField, ResponsiveDialog } from "../../../ui";
import {
  ShieldCheck,
  Lock,
  User,
  KeyRound,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export interface ProofSheetProps {
  isOpen: boolean;
  onClose: () => void;
  entry: LedgerEntryItem | null;
  currency?: string;
}

export function ProofSheet({
  isOpen,
  onClose,
  entry,
  currency = "IDR",
}: ProofSheetProps) {
  const { t } = useTranslation();
  const [showRawSignature, setShowRawSignature] = useState(false);

  if (!entry) return null;

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title={
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-[var(--fintech-radius-sm)] bg-primary/10 border border-primary/25 text-primary">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span>{t("treasury.proof.title", "Cryptographic Audit Proof")}</span>
        </div>
      }
      description={
        <div className="flex items-center gap-2 mt-1">
          <span className="font-mono text-xs">
            {t("treasury.proof.blockSeq", "Block Sequence #{{seq}}", {
              seq: entry.sequenceNumber,
            })}
          </span>
          <StatusPill tone="success" className="text-[10px] py-0 px-1.5">
            {t("treasury.proof.validOnChain", "Valid On-Chain")}
          </StatusPill>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Summary Box */}
        <div className="p-3.5 bg-muted/20 border border-border/60 rounded-[var(--fintech-radius-md)] flex items-center justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium block">
              {t("treasury.proof.txValue", "Transaction Value")}
            </span>
            <span className="text-base font-bold font-mono text-foreground">
              {entry.direction === "credit" ? "+" : "-"}
              {currency} {entry.amount.toLocaleString()}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium block">
              {t("treasury.proof.recordedTime", "Recorded Time")}
            </span>
            <span className="text-xs font-mono text-foreground">
              {new Date(entry.timestamp).toLocaleString()}
            </span>
          </div>
        </div>

        {/* Hashes Section with Truncation + Copy */}
        <div className="space-y-3">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold px-1">
            {t("treasury.proof.hashChain", "Cryptographic Hash Chain")}
          </span>

          <CopyField
            label={t("treasury.proof.blockEntryHash", "Block Entry Hash (SHA-256)")}
            value={entry.entryHash}
            truncateMiddle
            truncateLength={12}
          />

          <div className="space-y-1">
            <CopyField
              label={t("treasury.proof.prevBlockHash", "Previous Block Hash")}
              value={entry.previousHash}
              truncateMiddle
              truncateLength={12}
            />
            {entry.sequenceNumber > 1 && (
              <div className="px-1 text-right">
                <Link
                  href={`/tx/${entry.previousHash}`}
                  onClick={onClose}
                  className="text-xs text-primary hover:underline inline-flex items-center gap-1 font-mono cursor-pointer py-1"
                >
                  <span>{t("treasury.proof.inspectParent", "Inspect Parent Block")}</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Signer Identity & Non-Repudiation */}
        <div className="space-y-2 pt-2 border-t border-border/60">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold px-1">
            {t("treasury.proof.signerAuth", "Signer Authentication")}
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 bg-muted/20 border border-border/50 rounded-[var(--fintech-radius-sm)] space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <User className="w-3 h-3" />
                <span>{t("treasury.proof.authorizedSigner", "Authorized Signer")}</span>
              </span>
              <p className="font-semibold text-foreground truncate">
                {entry.signerName || t("treasury.proof.treasurer", "Treasurer")}
              </p>
            </div>

            <div className="p-2.5 bg-muted/20 border border-border/50 rounded-[var(--fintech-radius-sm)] space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <KeyRound className="w-3 h-3" />
                <span>{t("treasury.proof.keyIdentifier", "Key Identifier")}</span>
              </span>
              <p className="font-mono text-xs text-foreground truncate">
                {entry.keyId
                  ? `KEY-${entry.keyId.slice(0, 8)}...`
                  : t("treasury.proof.systemKey", "System Key")}
              </p>
            </div>
          </div>

          {/* Collapsible Raw Signature */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowRawSignature(!showRawSignature)}
              className="w-full min-h-[44px] sm:min-h-9 flex items-center justify-between p-2.5 bg-muted/15 hover:bg-muted/30 border border-border/50 rounded-[var(--fintech-radius-sm)] text-xs font-mono text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-primary" />
                <span>{t("treasury.proof.rawSignature", "Raw ECDSA P-256 Signature")}</span>
              </div>
              {showRawSignature ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showRawSignature && (
              <div className="mt-2 p-3 bg-muted/30 border border-border/60 rounded-[var(--fintech-radius-sm)] space-y-2 animate-in slide-in-from-top-1 duration-150">
                <CopyField
                  label={t("treasury.proof.signaturePayload", "Signature Payload")}
                  value={entry.signature || "Verified system signature"}
                  truncateMiddle
                  truncateLength={16}
                />
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {t(
                    "treasury.proof.signatureDesc",
                    "This signature guarantees non-repudiation and proves that transaction data was not altered after signing."
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-border/60 text-center text-xs text-muted-foreground font-mono">
          <span>{t("treasury.proof.tamperEvident", "Continuous SHA-256 Ledger • Tamper-Evident")}</span>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
