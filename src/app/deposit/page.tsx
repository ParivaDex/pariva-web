"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import {
  Transaction,
  TransactionInstruction,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
} from "@solana/spl-token";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  CircleDollarSign,
  Clock3,
  ShieldCheck,
  Sparkles,
  Vault,
  Wallet,
  Waypoints,
} from "lucide-react";
import {
  useWalletBalance,
  useCreateSession,
  queryKeys,
} from "../../hooks/useQueries";
import { saveEncryptedSession } from "../../lib/sessionCrypto";
import {
  FAUCET_PROGRAM_ID,
  PRIVACY_VAULT_PROGRAM_ID,
  MOCK_USDC_MINT,
  VAULT_TOKEN_ACCOUNT,
  VAULT_STATE_PDA,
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

const DEPOSIT_DISCRIMINATOR = new Uint8Array([
  242, 35, 198, 137, 82, 225, 242, 182,
]);
const MINT_TO_USER_DISCRIMINATOR = new Uint8Array([
  75, 194, 44, 77, 10, 65, 232, 85,
]);

const quickAmounts = [50, 100, 250];

function formatAddress(value: string | null | undefined) {
  if (!value) return "Not connected";
  return `${value.slice(0, 6)}...${value.slice(-6)}`;
}

function buildDepositIx(
  depositor: PublicKey,
  userTokenAccount: PublicKey,
  amountRaw: bigint,
  commitmentBytes: Uint8Array,
): TransactionInstruction {
  const data = new Uint8Array(8 + 8 + 32);
  data.set(DEPOSIT_DISCRIMINATOR, 0);
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, amountRaw, true);
  data.set(new Uint8Array(buf), 8);
  data.set(commitmentBytes, 16);

  return new TransactionInstruction({
    programId: PRIVACY_VAULT_PROGRAM_ID,
    keys: [
      { pubkey: VAULT_STATE_PDA, isSigner: false, isWritable: true },
      { pubkey: depositor, isSigner: true, isWritable: true },
      { pubkey: userTokenAccount, isSigner: false, isWritable: true },
      { pubkey: VAULT_TOKEN_ACCOUNT, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(data),
  });
}

function buildMintUsdcIx(
  user: PublicKey,
  userTokenAccount: PublicKey,
  amountRaw: bigint,
): TransactionInstruction {
  const [faucetState] = PublicKey.findProgramAddressSync(
    [Buffer.from("faucet_state")],
    FAUCET_PROGRAM_ID,
  );
  const [mintAuthority] = PublicKey.findProgramAddressSync(
    [Buffer.from("mint_authority")],
    FAUCET_PROGRAM_ID,
  );

  const data = new Uint8Array(8 + 8);
  data.set(MINT_TO_USER_DISCRIMINATOR, 0);
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, amountRaw, true);
  data.set(new Uint8Array(buf), 8);

  return new TransactionInstruction({
    programId: FAUCET_PROGRAM_ID,
    keys: [
      { pubkey: faucetState, isSigner: false, isWritable: true },
      { pubkey: MOCK_USDC_MINT, isSigner: false, isWritable: true },
      { pubkey: mintAuthority, isSigner: false, isWritable: false },
      { pubkey: user, isSigner: true, isWritable: true },
      { pubkey: userTokenAccount, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      {
        pubkey: ASSOCIATED_TOKEN_PROGRAM_ID,
        isSigner: false,
        isWritable: false,
      },
    ],
    data: Buffer.from(data),
  });
}

function DepositedBalance() {
  const stored = useMemo(() => {
    const keys: string[] = JSON.parse(localStorage.getItem("deposits") || "[]");
    let sum = 0;
    for (const key of keys) {
      const raw = localStorage.getItem(`deposit_${key}`);
      if (raw) {
        const record = JSON.parse(raw) as { amount?: string };
        sum += parseFloat(record.amount || "0");
      }
    }
    return { total: sum, count: keys.length };
  }, []);

  if (stored.count === 0) return null;

  return (
    <div className="rounded-[1.5rem] border border-cyan-300/15 bg-cyan-400/8 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-cyan-200/70">
            Already Shielded
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white">
            {stored.total.toLocaleString()} USDC
          </p>
        </div>
        <div className="rounded-full border border-cyan-200/15 bg-slate-950/40 px-3 py-1 text-xs text-cyan-100/80">
          {stored.count} deposit{stored.count > 1 ? "s" : ""}
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-gray-300">
        Funds already inside the vault can be withdrawn later without exposing a
        direct wallet-to-trade trail.
      </p>
    </div>
  );
}

export default function DepositPage() {
  const { publicKey, connected, sendTransaction, signMessage } = useWallet();
  const { connection } = useConnection();
  const queryClient = useQueryClient();
  const address = publicKey?.toBase58() ?? null;
  const { data: balanceData } = useWalletBalance(address);
  const createSessionMutation = useCreateSession();
  const usdcBalance: number | null = (balanceData?.usdc as number) ?? null;

  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState("");
  const [session, setSession] = useState<{
    sessionId: string;
    ephemeralPublicKey: string;
  } | null>(null);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [minting, setMinting] = useState(false);
  const [mintMsg, setMintMsg] = useState("");

  const parsedAmount = Number.parseFloat(amount);
  const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const hasInsufficientBalance =
    usdcBalance !== null && hasValidAmount && parsedAmount > usdcBalance;

  async function handleMintUSDC() {
    if (!publicKey) return;
    setMinting(true);
    setMintMsg("");
    try {
      const mintAmount = 1000;
      const mintAmountRaw = BigInt(mintAmount * 10 ** USDC_DECIMALS);

      const userAta = await getAssociatedTokenAddress(MOCK_USDC_MINT, publicKey);
      const mintIx = buildMintUsdcIx(publicKey, userAta, mintAmountRaw);

      const tx = new Transaction().add(mintIx);
      tx.feePayer = publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

      const sig = await sendTransaction(tx, connection);
      await connection.confirmTransaction(sig, "confirmed");

      queryClient.setQueryData(
        queryKeys.wallet.balance(address!),
        (prev: Record<string, number> | undefined) =>
          prev ? { ...prev, usdc: (prev.usdc ?? 0) + 1000 } : prev,
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });
      setMintMsg("1000 USDC minted (on-chain)!");
    } catch (err: unknown) {
      setMintMsg(err instanceof Error ? err.message : "Mint failed");
    } finally {
      setMinting(false);
      setTimeout(() => setMintMsg(""), 4000);
    }
  }

  async function handleDeposit() {
    if (!publicKey || !amount) return;
    setLoading(true);
    setError("");
    setStep("Generating commitment...");

    try {
      const nonce = crypto.getRandomValues(new Uint8Array(32));
      const encoder = new TextEncoder();
      const commitData = new Uint8Array([
        ...encoder.encode(publicKey.toBase58()),
        ...encoder.encode(amount),
        ...nonce,
      ]);
      const hashBuffer = await crypto.subtle.digest("SHA-256", commitData);
      const commitmentBytes = new Uint8Array(hashBuffer);
      const commitmentHex = Array.from(commitmentBytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      const nullData = new Uint8Array([
        ...commitmentBytes,
        ...crypto.getRandomValues(new Uint8Array(16)),
      ]);
      const nullBuf = await crypto.subtle.digest("SHA-256", nullData);
      const nullifierHash = Array.from(new Uint8Array(nullBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      setStep("Building transaction...");
      const amountRaw = BigInt(
        Math.floor(parseFloat(amount) * 10 ** USDC_DECIMALS),
      );
      const userAta = await getAssociatedTokenAddress(MOCK_USDC_MINT, publicKey);

      const depositIx = buildDepositIx(
        publicKey,
        userAta,
        amountRaw,
        commitmentBytes,
      );
      const tx = new Transaction().add(depositIx);
      tx.feePayer = publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

      setStep("Waiting for wallet signature...");
      const signature = await sendTransaction(tx, connection);

      setStep("Confirming on-chain...");
      await connection.confirmTransaction(signature, "confirmed");
      setTxSignature(signature);

      const depositedAmount = parseFloat(amount);
      queryClient.setQueryData(
        queryKeys.wallet.balance(address!),
        (prev: Record<string, number> | undefined) =>
          prev
            ? {
                ...prev,
                usdc: Math.max(0, (prev.usdc ?? 0) - depositedAmount),
              }
            : prev,
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });

      const record = {
        commitment: commitmentHex,
        nullifierHash,
        nonce: Array.from(nonce),
        amount,
        depositor: publicKey.toBase58(),
        timestamp: Date.now(),
        txSignature: signature,
      };
      localStorage.setItem(`deposit_${commitmentHex}`, JSON.stringify(record));
      const deposits = JSON.parse(localStorage.getItem("deposits") || "[]");
      deposits.push(commitmentHex);
      localStorage.setItem("deposits", JSON.stringify(deposits));

      setStep("Creating anonymous session...");
      const result = await createSessionMutation.mutateAsync({
        commitment: commitmentHex,
        nullifierHash,
        amount: parseFloat(amount),
      });
      setSession(result);

      const sessionEntry = {
        sessionId: result.sessionId,
        ephemeralPublicKey: result.ephemeralPublicKey,
        createdAt: Date.now(),
        label: `$${amount} deposit`,
      };
      const prevList = JSON.parse(localStorage.getItem("sessionList") || "[]");
      prevList.push(sessionEntry);
      localStorage.setItem("sessionList", JSON.stringify(prevList));

      if (result.ephemeralPrivateKey && signMessage) {
        setStep("Encrypting session key...");
        try {
          await saveEncryptedSession(signMessage, result);
        } catch {
          localStorage.setItem("activeSession", JSON.stringify(result));
          localStorage.setItem("ephemeralPrivateKey", result.ephemeralPrivateKey);
        }
      } else {
        localStorage.setItem("activeSession", JSON.stringify(result));
        if (result.ephemeralPrivateKey) {
          localStorage.setItem("ephemeralPrivateKey", result.ephemeralPrivateKey);
        }
      }
      setStep("");
    } catch (err: unknown) {
      console.error("Deposit error:", err);
      setError(err instanceof Error ? err.message : "Failed to deposit");
      setStep("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative isolate overflow-hidden py-12">
      <div className="privacy-grid pointer-events-none absolute inset-0 -z-20 opacity-30" />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-20 h-[32rem] bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.16),transparent_54%),linear-gradient(180deg,rgba(3,7,18,0),rgba(3,7,18,0.92))]" />

      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-emerald-200">
            <Vault className="h-4 w-4" />
            Deposit Route
          </div>
          <h1 className="mt-6 text-4xl font-black tracking-[-0.04em] text-white md:text-6xl">
            Lock funds once.
            <br />
            Trade from somewhere else.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-gray-300">
            Deposit USDC into the privacy vault, generate a detached session,
            and move into the trade interface with a much cleaner separation
            between funding wallet and market activity.
          </p>
        </div>

        {!connected ? (
          <div className="privacy-panel mt-10 rounded-[2rem] p-8 md:p-10">
            <div className="mx-auto max-w-2xl text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-emerald-300/20 bg-emerald-400/10">
                <Wallet className="h-7 w-7 text-emerald-200" />
              </div>
              <h2 className="mt-6 text-2xl font-semibold text-white">
                Connect a wallet before opening the private route
              </h2>
              <p className="mt-3 text-sm leading-7 text-gray-400">
                Deposit flow needs a connected wallet to mint demo USDC, sign the
                deposit transaction, and store the anonymous session locally.
              </p>
              <div className="mt-8 flex justify-center">
                <WalletMultiButton className="bg-emerald-600! rounded-xl! hover:bg-emerald-700!" />
              </div>
            </div>
          </div>
        ) : session ? (
          <div className="mt-10 grid gap-6 xl:grid-cols-[0.75fr_1.25fr]">
            <div className="space-y-6">
              <div className="privacy-panel rounded-[2rem] p-7">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 p-3">
                    <BadgeCheck className="h-5 w-5 text-emerald-200" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-200/70">
                      Deposit Confirmed
                    </p>
                    <h2 className="mt-1 text-2xl font-bold text-white">
                      Anonymous session is ready
                    </h2>
                  </div>
                </div>
                <p className="mt-5 text-sm leading-7 text-gray-300">
                  Your vault deposit is complete and the trading session has been
                  created. Use the session wallet below when moving into the
                  market screen.
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <Link
                    href="/trade"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-6 py-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-300"
                  >
                    Open Trade Screen
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/withdraw"
                    className="inline-flex items-center justify-center rounded-2xl border border-white/12 bg-white/5 px-6 py-4 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    Review Exit Path
                  </Link>
                </div>
              </div>

              <DepositedBalance />
            </div>

            <div className="privacy-panel rounded-[2rem] p-7 md:p-8">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                  <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                    Session ID
                  </p>
                  <p className="mt-3 break-all font-mono text-sm leading-6 text-white">
                    {session.sessionId}
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-emerald-300/20 bg-emerald-400/10 p-5">
                  <p className="text-xs uppercase tracking-[0.22em] text-emerald-200/70">
                    Ephemeral Wallet
                  </p>
                  <p className="mt-3 break-all font-mono text-sm leading-6 text-white">
                    {session.ephemeralPublicKey}
                  </p>
                </div>
              </div>

              {txSignature && (
                <div className="mt-4 rounded-[1.5rem] border border-cyan-300/15 bg-cyan-400/8 p-5">
                  <p className="text-xs uppercase tracking-[0.22em] text-cyan-200/70">
                    On-chain Transaction
                  </p>
                  <a
                    href={`https://explorer.solana.com/tx/${txSignature}?cluster=devnet`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 block break-all font-mono text-sm leading-6 text-cyan-100 hover:text-white"
                  >
                    {txSignature}
                  </a>
                </div>
              )}

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                  <ShieldCheck className="h-5 w-5 text-emerald-200" />
                  <p className="mt-4 text-sm font-semibold text-white">
                    Wallet identity separated
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                  <Sparkles className="h-5 w-5 text-cyan-200" />
                  <p className="mt-4 text-sm font-semibold text-white">
                    Session key stored locally
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                  <Waypoints className="h-5 w-5 text-emerald-200" />
                  <p className="mt-4 text-sm font-semibold text-white">
                    Withdrawal can go elsewhere
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
            <div className="space-y-6">
              <div className="privacy-panel rounded-[2rem] p-7">
                <p className="text-sm font-semibold uppercase tracking-[0.28em] text-emerald-200/70">
                  Wallet Context
                </p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                    <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                      Connected wallet
                    </p>
                    <p className="mt-3 font-mono text-sm text-emerald-300">
                      {formatAddress(publicKey?.toBase58())}
                    </p>
                  </div>
                  <div className="rounded-[1.5rem] border border-emerald-300/20 bg-emerald-400/10 p-5">
                    <p className="text-xs uppercase tracking-[0.22em] text-emerald-200/70">
                      Mock USDC
                    </p>
                    <p className="mt-3 font-mono text-2xl font-semibold text-white">
                      {usdcBalance !== null ? usdcBalance.toLocaleString() : "—"}
                    </p>
                    <p className="mt-2 text-xs text-emerald-50/75">
                      Available balance for testing the vault route.
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleMintUSDC}
                  disabled={minting}
                  className="mt-5 inline-flex items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-400/10 px-5 py-3 text-sm font-semibold text-emerald-100 transition-colors hover:bg-emerald-400/15 disabled:opacity-50"
                >
                  {minting ? "Minting..." : "Mint 1000 USDC"}
                </button>

                {mintMsg && (
                  <p
                    className={`mt-3 text-sm ${
                      mintMsg.toLowerCase().includes("failed")
                        ? "text-red-400"
                        : "text-emerald-300"
                    }`}
                  >
                    {mintMsg}
                  </p>
                )}
              </div>

              <DepositedBalance />

              <div className="rounded-[2rem] border border-white/10 bg-white/5 p-7">
                <p className="text-sm font-semibold uppercase tracking-[0.28em] text-cyan-200/70">
                  Route Preview
                </p>
                <div className="mt-5 space-y-4">
                  {[
                    {
                      icon: CircleDollarSign,
                      title: "Deposit hits the vault",
                      copy: "USDC leaves your main wallet and lands in the privacy contract.",
                    },
                    {
                      icon: Clock3,
                      title: "Commitment is created",
                      copy: "The chain stores a hash commitment instead of a direct trading identity.",
                    },
                    {
                      icon: Waypoints,
                      title: "Trading session spins up",
                      copy: "An ephemeral wallet is created for execution in the trade interface.",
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
                          <p className="font-semibold text-white">{item.title}</p>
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
                  <p className="text-sm font-semibold uppercase tracking-[0.28em] text-emerald-200/70">
                    Open Vault
                  </p>
                  <h2 className="mt-3 text-3xl font-bold text-white">
                    Deposit and create an anonymous session
                  </h2>
                </div>
                <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-300">
                  Devnet flow
                </div>
              </div>

              <div className="mt-8 rounded-[1.75rem] border border-white/10 bg-slate-950/55 p-6">
                <label className="text-sm font-medium text-gray-300">
                  Deposit amount
                </label>
                <div className="mt-3 rounded-[1.5rem] border border-white/10 bg-white/5 p-4">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="100.00"
                        min="1"
                        step="0.01"
                        className="w-full bg-transparent text-3xl font-semibold text-white placeholder:text-gray-500 focus:outline-none"
                      />
                      <p className="mt-2 text-sm text-gray-400">
                        Choose how much USDC to shield before entering the market.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-3 text-right">
                      <p className="text-xs uppercase tracking-[0.22em] text-emerald-200/70">
                        Available
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-white">
                        {usdcBalance !== null ? usdcBalance.toLocaleString() : "—"} USDC
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-3">
                    {quickAmounts.map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setAmount(String(value))}
                        className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-gray-300 transition-colors hover:border-emerald-300/30 hover:bg-emerald-400/10 hover:text-white"
                      >
                        {value} USDC
                      </button>
                    ))}
                    {usdcBalance !== null && (
                      <button
                        type="button"
                        onClick={() => setAmount(String(usdcBalance))}
                        className="rounded-full border border-cyan-300/15 bg-cyan-400/8 px-4 py-2 text-sm font-medium text-cyan-100 transition-colors hover:bg-cyan-400/12"
                      >
                        Max
                      </button>
                    )}
                  </div>
                </div>

                {(error || hasInsufficientBalance || step) && (
                  <div
                    className={`mt-4 rounded-[1.25rem] border p-4 text-sm ${
                      error || hasInsufficientBalance
                        ? "border-red-400/20 bg-red-500/10 text-red-200"
                        : "border-emerald-300/20 bg-emerald-400/10 text-emerald-100"
                    }`}
                  >
                    {error ||
                      (hasInsufficientBalance
                        ? "Amount exceeds available USDC balance."
                        : step)}
                  </div>
                )}

                <button
                  onClick={handleDeposit}
                  disabled={loading || !hasValidAmount || hasInsufficientBalance}
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-6 py-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? step || "Processing..." : "Deposit and Create Session"}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                  <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                    01
                  </p>
                  <p className="mt-3 text-sm font-semibold text-white">
                    Transfer into vault
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                  <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                    02
                  </p>
                  <p className="mt-3 text-sm font-semibold text-white">
                    Save commitment hash
                  </p>
                </div>
                <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-5">
                  <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                    03
                  </p>
                  <p className="mt-3 text-sm font-semibold text-white">
                    Spawn ephemeral trader
                  </p>
                </div>
              </div>

              <p className="mt-6 text-sm leading-7 text-gray-400">
                After the deposit completes, the app stores your session locally
                so the market screen can act through the generated ephemeral
                wallet instead of your funding address.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
