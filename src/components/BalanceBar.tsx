"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletBalance } from "@/hooks/useQueries";

export default function BalanceBar() {
  const { publicKey, connected } = useWallet();
  const address = publicKey?.toBase58() ?? null;

  const { data: balanceData } = useWalletBalance(address);
  const [statusMsg, setStatusMsg] = useState("");

  const solBalance: number | null = (balanceData?.sol as number) ?? null;
  const usdcBalance: number | null = (balanceData?.usdc as number) ?? null;
  const pacificaBalance =
    (balanceData?.pacifica as Record<string, string>) ?? null;

  if (!connected) return null;

  return (
    <div className="border-b border-border bg-card/50 px-6 py-2">
      <div className="mx-auto flex max-w-7xl items-center justify-between text-xs">
        <div className="flex items-center gap-4">
          {/* SOL Balance */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">SOL</span>
            <span className="font-mono font-medium">
              {solBalance !== null ? solBalance.toFixed(4) : "—"}
            </span>
          </div>

          <div className="h-3 w-px bg-border" />

          {/* USDC Balance (on-chain SPL token) */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">USDC</span>
            <span className="font-mono font-medium text-emerald-400">
              {usdcBalance !== null ? usdcBalance.toLocaleString() : "0"}
            </span>
          </div>

          {/* Pacifica Balance */}
          {pacificaBalance?.balance && (
            <>
              <div className="h-3 w-px bg-border" />
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Pacifica</span>
                <span className="font-mono font-medium">
                  ${parseFloat(pacificaBalance.balance).toLocaleString()}
                </span>
              </div>
              {pacificaBalance.account_equity && (
                <>
                  <div className="h-3 w-px bg-border" />
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">Equity</span>
                    <span className="font-mono font-medium">
                      $
                      {parseFloat(
                        pacificaBalance.account_equity,
                      ).toLocaleString()}
                    </span>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Status message */}
          {statusMsg && (
            <span
              className={
                statusMsg.startsWith("✓") ? "text-emerald-400" : "text-red-400"
              }
            >
              {statusMsg}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
