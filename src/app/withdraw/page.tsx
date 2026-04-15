"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import {
  Transaction,
  TransactionInstruction,
  PublicKey,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddress,
} from "@solana/spl-token";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowRight,
  BadgeCheck,
  Clock3,
  ShieldCheck,
  Sparkles,
  Wallet,
  Waypoints,
  X,
} from "lucide-react";
import { useWalletBalance, queryKeys } from "../../hooks/useQueries";
import {
  PRIVACY_VAULT_PROGRAM_ID,
  MOCK_USDC_MINT,
  VAULT_TOKEN_ACCOUNT,
  VAULT_STATE_PDA,
  VAULT_AUTHORITY_PDA,
  TOKEN_PROGRAM_ID,
  USDC_DECIMALS,
} from "../../lib/program";

const WalletMultiButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then(
      (mod) => mod.WalletMultiButton,
    ),
  { ssr: false },
);

const WITHDRAW_DISCRIMINATOR = new Uint8Array([
  183, 18, 70, 156, 148, 109, 161, 34,
]);

interface DepositRecord {
  commitment: string;
  nullifierHash: string;
  amount: string;
  depositor: string;
  timestamp: number;
  txSignature?: string;
}

function formatAddress(value: string | null | undefined) {
  if (!value) return "Not connected";
  return `${value.slice(0, 6)}...${value.slice(-6)}`;
}

function buildWithdrawIx(
  withdrawer: PublicKey,
  destinationTokenAccount: PublicKey,
  commitmentBytes: Uint8Array,
  nullifierBytes: Uint8Array,
  amountRaw: bigint,
): TransactionInstruction {
  const data = new Uint8Array(8 + 32 + 32 + 8);
  data.set(WITHDRAW_DISCRIMINATOR, 0);
  data.set(commitmentBytes, 8);
  data.set(nullifierBytes, 40);
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, amountRaw, true);
  data.set(new Uint8Array(buf), 72);

  return new TransactionInstruction({
    programId: PRIVACY_VAULT_PROGRAM_ID,
    keys: [
      { pubkey: VAULT_STATE_PDA, isSigner: false, isWritable: true },
      { pubkey: VAULT_AUTHORITY_PDA, isSigner: false, isWritable: false },
      { pubkey: withdrawer, isSigner: true, isWritable: true },
      { pubkey: VAULT_TOKEN_ACCOUNT, isSigner: false, isWritable: true },
      { pubkey: destinationTokenAccount, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(data),
  });
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export default function WithdrawPage() {
  const { publicKey, connected, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const queryClient = useQueryClient();
  const address = publicKey?.toBase58() ?? null;
  const { data: balanceData } = useWalletBalance(address);
  const usdcBalance: number | null = (balanceData?.usdc as number) ?? null;

  const [destination, setDestination] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState("");
  const [result, setResult] = useState<{
    success?: boolean;
    error?: string;
    txSignature?: string;
  } | null>(null);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [selectedDeposit, setSelectedDeposit] = useState<string>("");
  const [isDepositPickerOpen, setIsDepositPickerOpen] = useState(false);

  const selectedRecord = useMemo(
    () =>
      deposits.find((deposit) => deposit.commitment === selectedDeposit) ??
      null,
    [deposits, selectedDeposit],
  );

  function handleSelectDeposit(deposit: DepositRecord) {
    setSelectedDeposit(deposit.commitment);
    setAmount(deposit.amount);
    setResult(null);
    setIsDepositPickerOpen(false);
  }

  useEffect(() => {
    const keys = JSON.parse(localStorage.getItem("deposits") || "[]");
    const records: DepositRecord[] = [];
    for (const key of keys) {
      const raw = localStorage.getItem(`deposit_${key}`);
      if (raw) records.push(JSON.parse(raw));
    }
    records.sort((a, b) => b.timestamp - a.timestamp);
    setDeposits(records);
    if (records.length > 0) {
      setSelectedDeposit(records[0].commitment);
      setAmount(records[0].amount);
    }
  }, []);

  async function handleWithdraw() {
    if (!publicKey || !destination || !amount || !selectedDeposit) return;
    setLoading(true);
    setResult(null);
    setStep("Preparing withdrawal...");

    try {
      const deposit = deposits.find((d) => d.commitment === selectedDeposit);
      if (!deposit) throw new Error("Deposit record not found");

      const commitmentBytes = hexToBytes(deposit.commitment);
      const nullifierBytes = hexToBytes(deposit.nullifierHash);
      const amountRaw = BigInt(
        Math.floor(parseFloat(amount) * 10 ** USDC_DECIMALS),
      );

      const destPubkey = new PublicKey(destination);
      const destAta = await getAssociatedTokenAddress(
        MOCK_USDC_MINT,
        destPubkey,
      );

      const tx = new Transaction();
      const destInfo = await connection.getAccountInfo(destAta);
      if (!destInfo) {
        tx.add(
          createAssociatedTokenAccountInstruction(
            publicKey,
            destAta,
            destPubkey,
            MOCK_USDC_MINT,
          ),
        );
      }

      const withdrawIx = buildWithdrawIx(
        publicKey,
        destAta,
        commitmentBytes,
        nullifierBytes,
        amountRaw,
      );
      tx.add(withdrawIx);
      tx.feePayer = publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

      setStep("Waiting for wallet signature...");
      const signature = await sendTransaction(tx, connection);

      setStep("Confirming on-chain...");
      await connection.confirmTransaction(signature, "confirmed");

      localStorage.removeItem(`deposit_${selectedDeposit}`);
      const stored = JSON.parse(localStorage.getItem("deposits") || "[]");
      const remaining = stored.filter((key: string) => key !== selectedDeposit);
      localStorage.setItem("deposits", JSON.stringify(remaining));

      const updatedRecords: DepositRecord[] = [];
      for (const key of remaining) {
        const raw = localStorage.getItem(`deposit_${key}`);
        if (raw) updatedRecords.push(JSON.parse(raw));
      }
      updatedRecords.sort((a, b) => b.timestamp - a.timestamp);
      setDeposits(updatedRecords);
      if (updatedRecords.length > 0) {
        setSelectedDeposit(updatedRecords[0].commitment);
        setAmount(updatedRecords[0].amount);
      } else {
        setSelectedDeposit("");
        setAmount("");
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });

      setResult({ success: true, txSignature: signature });
      setStep("");
    } catch (err: unknown) {
      console.error("Withdraw error:", err);
      setResult({
        error: err instanceof Error ? err.message : "Withdrawal failed",
      });
      setStep("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative isolate overflow-hidden py-12">
      <div className="privacy-grid pointer-events-none absolute inset-0 -z-20 opacity-30" />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-20 h-[32rem] bg-[radial-gradient(circle_at_top,rgba(34,197,94,0.12),transparent_48%),linear-gradient(180deg,rgba(3,7,18,0),rgba(3,7,18,0.92))]" />

      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/15 bg-cyan-400/8 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-cyan-100">
            <ArrowDownToLine className="h-4 w-4" />
            Withdraw Route
          </div>
          <h1 className="mt-6 text-4xl font-black tracking-[-0.04em] text-white md:text-6xl">
            Exit cleanly.
            <br />
            Keep the trail broken.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-gray-300">
            Pick a deposit record, choose a destination address, and move funds
            out of the vault without reconnecting the withdrawal to the wallet
            that funded your trading session.
          </p>
        </div>

        {!connected ? (
          <div className="privacy-panel mt-10 rounded-[2rem] p-8 md:p-10">
            <div className="mx-auto max-w-2xl text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-cyan-300/15 bg-cyan-400/8">
                <Wallet className="h-7 w-7 text-cyan-100" />
              </div>
              <h2 className="mt-6 text-2xl font-semibold text-white">
                Connect the wallet that controls the withdrawal
              </h2>
              <p className="mt-3 text-sm leading-7 text-gray-400">
                The app needs a connected wallet to sign the withdrawal
                transaction and create the destination token account if it does
                not already exist.
              </p>
              <div className="mt-8 flex justify-center">
                <WalletMultiButton className="bg-emerald-600! rounded-xl! hover:bg-emerald-700!" />
              </div>
            </div>
          </div>
        ) : deposits.length === 0 ? (
          <div className="privacy-panel mt-10 rounded-[2rem] p-8 md:p-10">
            <div className="mx-auto max-w-2xl text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-emerald-300/20 bg-emerald-400/10">
                <Sparkles className="h-7 w-7 text-emerald-200" />
              </div>
              <h2 className="mt-6 text-2xl font-semibold text-white">
                No deposit records are ready to withdraw yet
              </h2>
              <p className="mt-3 text-sm leading-7 text-gray-400">
                Withdraw flow reads deposit commitments from local storage. Make
                a deposit first, then come back here to select an exit route.
              </p>
              <div className="mt-8 flex justify-center">
                <Link
                  href="/deposit"
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-400 px-6 py-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-300"
                >
                  Open Deposit Flow
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-6">
              <div className="privacy-panel rounded-[2rem] p-7">
                <p className="text-sm font-semibold uppercase tracking-[0.28em] text-cyan-200/70">
                  Exit Context
                </p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                      Connected wallet
                    </p>
                    <p className="mt-3 font-mono text-sm text-cyan-100">
                      {formatAddress(publicKey?.toBase58())}
                    </p>
                  </div>
                  <div className="rounded-[1.5rem] border border-emerald-300/20 bg-emerald-400/10 p-5">
                    <p className="text-xs uppercase tracking-[0.22em] text-emerald-200/70">
                      On-chain USDC
                    </p>
                    <p className="mt-3 font-mono text-2xl font-semibold text-white">
                      {usdcBalance !== null
                        ? usdcBalance.toLocaleString()
                        : "—"}
                    </p>
                    <p className="mt-2 text-xs text-emerald-50/75">
                      Current wallet balance outside the privacy vault.
                    </p>
                  </div>
                </div>

                <div className="mt-5 rounded-[1.5rem] border border-cyan-300/15 bg-cyan-400/8 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.22em] text-cyan-100/70">
                        Available deposits
                      </p>
                      <p className="mt-2 font-mono text-2xl font-semibold text-white">
                        {deposits.length}
                      </p>
                    </div>
                    <div className="rounded-full border border-cyan-200/15 bg-slate-950/35 px-3 py-1 text-xs text-cyan-100/80">
                      local storage
                    </div>
                  </div>
                </div>
              </div>

              {selectedRecord && (
                <div className="rounded-[2rem] border border-white/10 bg-white/5 p-7">
                  <p className="text-sm font-semibold uppercase tracking-[0.28em] text-emerald-200/70">
                    Selected Deposit
                  </p>
                  <div className="mt-5 space-y-4">
                    <div className="rounded-[1.5rem] border border-white/8 bg-slate-950/40 p-5">
                      <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                        Amount
                      </p>
                      <p className="mt-2 font-mono text-2xl font-semibold text-white">
                        {selectedRecord.amount} USDC
                      </p>
                    </div>
                    <div className="rounded-[1.5rem] border border-white/8 bg-slate-950/40 p-5">
                      <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                        Deposit date
                      </p>
                      <p className="mt-2 text-sm font-semibold text-white">
                        {new Date(selectedRecord.timestamp).toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-[1.5rem] border border-white/8 bg-slate-950/40 p-5">
                      <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                        Commitment
                      </p>
                      <p className="mt-2 break-all font-mono text-xs leading-6 text-gray-300">
                        {selectedRecord.commitment}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-[2rem] border border-white/10 bg-white/5 p-7">
                <p className="text-sm font-semibold uppercase tracking-[0.28em] text-cyan-200/70">
                  Privacy Notes
                </p>
                <div className="mt-5 space-y-4">
                  {[
                    {
                      icon: ShieldCheck,
                      title: "Commitment-based exit",
                      copy: "Withdrawal uses the stored deposit record, not a public mapping back to your original funding wallet.",
                    },
                    {
                      icon: Waypoints,
                      title: "Destination can change",
                      copy: "You can send funds to another Solana address you control to keep the route segmented.",
                    },
                    {
                      icon: Clock3,
                      title: "Record is consumed after use",
                      copy: "Successful withdrawal removes the local deposit record so the same route is not reused accidentally.",
                    },
                  ].map((item) => {
                    const Icon = item.icon;

                    return (
                      <div
                        key={item.title}
                        className="flex gap-4 rounded-[1.5rem] border border-white/8 bg-slate-950/40 p-4"
                      >
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                          <Icon className="h-5 w-5 text-cyan-200" />
                        </div>
                        <div>
                          <p className="font-semibold text-white">
                            {item.title}
                          </p>
                          <p className="mt-1 text-sm leading-6 text-gray-400">
                            {item.copy}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="privacy-panel rounded-[2rem] p-7 md:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.28em] text-cyan-200/70">
                    Choose Exit Route
                  </p>
                  <h2 className="mt-3 text-3xl font-bold text-white">
                    Select a deposit and set the destination
                  </h2>
                </div>
                <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-300">
                  Withdraw flow
                </div>
              </div>

              <div className="mt-8">
                <p className="text-sm font-medium text-gray-300">
                  Deposit record
                </p>
                <button
                  type="button"
                  onClick={() => setIsDepositPickerOpen(true)}
                  className="mt-4 flex w-full items-center justify-between gap-4 rounded-[1.5rem] border border-white/10 bg-white/5 p-5 text-left transition-colors hover:bg-white/8"
                >
                  <div>
                    <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                      Selected route
                    </p>
                    <p className="mt-2 font-mono text-xl font-semibold text-white">
                      {selectedRecord?.amount ?? "—"} USDC
                    </p>
                    <p className="mt-2 text-sm text-gray-400">
                      {selectedRecord
                        ? new Date(selectedRecord.timestamp).toLocaleString()
                        : "Choose the deposit you want to consume"}
                    </p>
                    {selectedRecord && (
                      <p className="mt-2 font-mono text-xs leading-6 text-gray-500">
                        {formatAddress(selectedRecord.commitment)}
                      </p>
                    )}
                  </div>
                  <div className="rounded-full border border-cyan-300/15 bg-cyan-400/8 px-3 py-1 text-xs font-medium text-cyan-100">
                    Change
                  </div>
                </button>
              </div>

              <div className="mt-8 rounded-[1.75rem] border border-white/10 bg-slate-950/55 p-6">
                <label className="text-sm font-medium text-gray-300">
                  Destination address
                </label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Solana address for the withdrawal"
                  className="mt-3 w-full rounded-[1.25rem] border border-white/10 bg-white/5 px-4 py-4 font-mono text-sm text-white placeholder:text-gray-500 focus:border-emerald-300/30 focus:outline-none"
                />
                <p className="mt-3 text-sm leading-6 text-gray-400">
                  This can be any Solana address you control. It does not need
                  to match the wallet that made the deposit.
                </p>

                <div className="mt-6 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
                  <div>
                    <label className="text-sm font-medium text-gray-300">
                      Withdrawal amount
                    </label>
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="100.00"
                      min="1"
                      step="0.01"
                      className="mt-3 w-full rounded-[1.25rem] border border-white/10 bg-white/5 px-4 py-4 text-lg font-semibold text-white placeholder:text-gray-500 focus:border-emerald-300/30 focus:outline-none"
                    />
                    <p className="mt-3 text-sm leading-6 text-gray-400">
                      The amount is prefilled from the selected deposit. Keep it
                      aligned with the record you are consuming.
                    </p>
                  </div>
                  {selectedRecord && (
                    <button
                      type="button"
                      onClick={() => setAmount(selectedRecord.amount)}
                      className="rounded-2xl border border-cyan-300/15 bg-cyan-400/8 px-4 py-3 text-sm font-medium text-cyan-100 transition-colors hover:bg-cyan-400/12"
                    >
                      Reset to {selectedRecord.amount}
                    </button>
                  )}
                </div>

                {(step || result) && (
                  <div
                    className={`mt-6 rounded-[1.25rem] border p-4 text-sm ${
                      result?.error
                        ? "border-red-400/20 bg-red-500/10 text-red-200"
                        : "border-emerald-300/20 bg-emerald-400/10 text-emerald-100"
                    }`}
                  >
                    {result?.error ? (
                      <p>{result.error}</p>
                    ) : result?.success ? (
                      <div>
                        <p className="font-semibold">Withdrawal complete.</p>
                        {result.txSignature && (
                          <a
                            href={`https://explorer.solana.com/tx/${result.txSignature}?cluster=devnet`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 block break-all font-mono text-xs leading-6 text-cyan-100 hover:text-white"
                          >
                            {result.txSignature}
                          </a>
                        )}
                      </div>
                    ) : (
                      <p>{step}</p>
                    )}
                  </div>
                )}

                <button
                  onClick={handleWithdraw}
                  disabled={
                    loading || !destination || !amount || !selectedDeposit
                  }
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-6 py-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? step || "Processing..." : "Withdraw Anonymously"}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
              </div>

              <div className="mt-6 rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                <div className="flex items-start gap-3">
                  <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 p-3">
                    <BadgeCheck className="h-5 w-5 text-emerald-200" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Cleaner UX, same privacy model
                    </p>
                    <p className="mt-2 text-sm leading-6 text-gray-400">
                      This page now surfaces deposits, destination, and action
                      status in one readable flow so users do not have to infer
                      what record they are consuming or what will happen next.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {isDepositPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 px-4 backdrop-blur-sm">
          <div className="privacy-panel w-full max-w-2xl rounded-[2rem] p-6 md:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.28em] text-cyan-200/70">
                  Deposit Picker
                </p>
                <h3 className="mt-3 text-2xl font-bold text-white">
                  Choose the deposit to withdraw from
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDepositPickerOpen(false)}
                className="rounded-full border border-white/10 bg-white/5 p-2 text-gray-300 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close deposit picker"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 max-h-[26rem] space-y-3 overflow-y-auto pr-1">
              {deposits.map((deposit) => {
                const isActive = deposit.commitment === selectedDeposit;

                return (
                  <button
                    key={deposit.commitment}
                    type="button"
                    onClick={() => handleSelectDeposit(deposit)}
                    className={`w-full rounded-[1.5rem] border p-5 text-left transition-colors ${
                      isActive
                        ? "border-emerald-300/25 bg-emerald-400/10"
                        : "border-white/10 bg-white/5 hover:bg-white/8"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-xl font-semibold text-white">
                          {deposit.amount} USDC
                        </p>
                        <p className="mt-2 text-sm text-gray-400">
                          {new Date(deposit.timestamp).toLocaleString()}
                        </p>
                      </div>
                      {isActive && (
                        <div className="rounded-full border border-emerald-200/20 bg-slate-950/40 px-3 py-1 text-xs text-emerald-100">
                          selected
                        </div>
                      )}
                    </div>
                    <p className="mt-3 font-mono text-xs leading-6 text-gray-400">
                      {deposit.commitment}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setIsDepositPickerOpen(false)}
                className="rounded-2xl border border-white/12 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
