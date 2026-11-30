import { Id } from "../../../../../convex/_generated/dataModel";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

export interface FundOption {
  _id: Id<"funds">;
  name: string;
  currency: string;
}

export interface AdvancedSigningOptionsProps {
  funds: FundOption[] | undefined;
  selectedFundId: Id<"funds"> | null;
  defaultFundId: Id<"funds"> | null;
  currentFundName?: string;
  isSigning: boolean;
  showAdvanced: boolean;
  onToggleAdvanced: () => void;
  onFundChange: (fundId: Id<"funds">) => void;
}

export function AdvancedSigningOptions({
  funds,
  selectedFundId,
  defaultFundId,
  currentFundName,
  isSigning,
  showAdvanced,
  onToggleAdvanced,
  onFundChange,
}: AdvancedSigningOptionsProps) {
  return (
    <div className="pt-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
        <span className="truncate max-w-[200px]">
          Fund: <strong className="text-foreground">{currentFundName ?? "Default"}</strong>
        </span>
        <button
          type="button"
          onClick={onToggleAdvanced}
          className="text-primary hover:underline flex items-center gap-1 cursor-pointer shrink-0 ml-2"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{showAdvanced ? "Hide Options" : "Fund Options"}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? "rotate-180" : ""}`} />
        </button>
      </div>

      {showAdvanced && (
        <div className="mt-2.5 p-3 bg-muted/20 border border-border/70 rounded-[var(--fintech-radius-sm)] space-y-3 animate-in fade-in-50 duration-150">
          {/* Target Destination Fund Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground">
                Destination Fund *
              </label>
              {selectedFundId === defaultFundId && defaultFundId && (
                <span className="text-[10px] font-mono text-primary px-1.5 py-0.5 bg-primary/10 border border-primary/20">
                  Auto-selected
                </span>
              )}
            </div>
            {funds && funds.length > 0 ? (
              <select
                value={selectedFundId ?? ""}
                onChange={(e) => onFundChange(e.target.value as Id<"funds">)}
                disabled={isSigning}
                className="w-full h-8 px-2 bg-background border border-border text-xs text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer rounded-[var(--fintech-radius-xs)]"
                required
              >
                {funds.map((fund) => (
                  <option key={fund._id} value={fund._id}>
                    {fund.name} ({fund.currency})
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-xs text-muted-foreground italic py-1">
                No active funds available.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
