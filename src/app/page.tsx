import Link from "next/link";
import {
  ArrowRight,
  LockKeyhole,
  ShieldCheck,
  Unlink,
  Vault,
  Wallet,
  Waves,
  Waypoints,
} from "lucide-react";

const heroStats = [
  {
    label: "Visibility on-chain",
    value: "Commitments only",
    detail: "Deposits resolve to hashes, not a public trade trail.",
  },
  {
    label: "Execution venue",
    value: "Pacifica perpetuals",
    detail: "Fast markets, live data, and a flow built for active traders.",
  },
  {
    label: "Exit path",
    value: "Any destination",
    detail: "Withdraw to a fresh Solana address when the session is done.",
  },
];

const privacyFlow: Array<{
  step: string;
  title: string;
  copy: string;
  icon: typeof Vault;
}> = [
  {
    step: "01",
    title: "Seal capital inside the vault",
    copy:
      "Deposit USDC once. The protocol stores a commitment hash instead of a direct identity-to-balance mapping.",
    icon: Vault,
  },
  {
    step: "02",
    title: "Route trades through a fresh session wallet",
    copy:
      "Orders are sent from an ephemeral session, so the wallet funding the vault is not the wallet hitting the market.",
    icon: Unlink,
  },
  {
    step: "03",
    title: "Exit without reconnecting the trail",
    copy:
      "Withdraw to any address you control and keep your trading activity detached from your main wallet footprint.",
    icon: Waypoints,
  },
];

const pillars: Array<{
  title: string;
  description: string;
  icon: typeof ShieldCheck;
}> = [
  {
    title: "Privacy that feels operational",
    description:
      "The experience is framed like a trading route, not a cryptography demo. Every step reinforces separation between funding and execution.",
    icon: LockKeyhole,
  },
  {
    title: "Signal-rich market surface",
    description:
      "Live pricing, orderflow, and session balances keep the interface useful once the user moves from story to action.",
    icon: Waves,
  },
  {
    title: "Purpose-built for Solana speed",
    description:
      "Fast wallet actions, quick confirmations, and simple flows make the privacy layer feel immediate instead of heavy.",
    icon: Wallet,
  },
  {
    title: "Clear trader narrative",
    description:
      "Home now explains why the product exists, how it works, and what makes it different before pushing users into deposit or trade.",
    icon: ShieldCheck,
  },
];

const traceRows = [
  {
    label: "Funding wallet",
    publicTrace: "Same address funds and trades",
    privateTrace: "Wallet is reduced to a commitment",
  },
  {
    label: "Market activity",
    publicTrace: "Orders are easy to correlate",
    privateTrace: "Trades come from a session wallet",
  },
  {
    label: "Withdrawal",
    publicTrace: "Exit path points back to origin",
    privateTrace: "Funds can land at a fresh address",
  },
];

export default function Home() {
  return (
    <div className="relative isolate overflow-hidden pb-24">
      <div className="privacy-grid pointer-events-none absolute inset-0 -z-20 opacity-60" />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-20 h-[42rem] bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.18),transparent_52%),radial-gradient(circle_at_80%_15%,rgba(59,130,246,0.12),transparent_28%),linear-gradient(180deg,rgba(5,8,10,0.96),rgba(3,7,18,1))]" />
      <div className="privacy-orb pointer-events-none absolute left-[8%] top-28 -z-10 h-64 w-64 rounded-full bg-emerald-400/14" />
      <div className="privacy-orb pointer-events-none absolute right-[10%] top-52 -z-10 h-72 w-72 rounded-full bg-cyan-400/10 [animation-delay:-3s]" />

      <section className="mx-auto max-w-7xl px-6 pb-16 pt-12 md:pb-20 md:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-emerald-200">
              <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_18px_rgba(110,231,183,0.95)]" />
              Pacifica Privacy Perps
            </div>

            <h1 className="mt-6 max-w-4xl text-5xl font-black leading-[0.95] tracking-[-0.05em] text-white md:text-7xl">
              Trade the market.
              <br />
              <span className="bg-[linear-gradient(135deg,#ffffff_0%,#a7f3d0_38%,#67e8f9_100%)] bg-clip-text text-transparent">
                Leave less of yourself behind.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-lg leading-8 text-gray-300 md:text-xl">
              ParivaDex turns anonymous perpetual trading into a clear, modern
              route: deposit into a privacy vault, execute through a fresh
              session wallet, and withdraw without stitching your activity back
              to your main address.
            </p>

            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <Link
                href="/deposit"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-7 py-4 text-base font-semibold text-slate-950 transition-transform hover:-translate-y-0.5 hover:bg-emerald-300"
              >
                Start Private Route
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/trade"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/5 px-7 py-4 text-base font-semibold text-white transition-colors hover:border-emerald-300/40 hover:bg-white/10"
              >
                Explore Market Screen
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-3 text-sm text-gray-400">
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                Solana settlement
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                Pacifica execution
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                Session-based anonymity
              </span>
            </div>
          </div>

          <div className="privacy-panel relative overflow-hidden rounded-[2rem] p-6 md:p-8">
            <div className="absolute inset-x-6 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(52,211,153,0.7),transparent)]" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.26em] text-emerald-200/70">
                  Stealth Routing
                </p>
                <h2 className="mt-2 text-2xl font-bold text-white">
                  Trading flow without the obvious linkage
                </h2>
              </div>
              <div className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200">
                Live topology
              </div>
            </div>

            <div className="mt-8 rounded-[1.75rem] border border-white/10 bg-slate-950/60 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.22em] text-gray-500">
                <span>Route map</span>
                <span>shielded</span>
              </div>

              <div className="mt-6 grid gap-3">
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-4">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <Wallet className="h-5 w-5 text-cyan-200" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">
                      Main wallet funds vault
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                      Visible deposit, but not a readable trade identity.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-center py-1 text-emerald-300/80">
                  <ArrowRight className="h-4 w-4" />
                </div>

                <div className="relative overflow-hidden rounded-2xl border border-emerald-300/20 bg-[linear-gradient(135deg,rgba(16,185,129,0.16),rgba(15,23,42,0.92))] px-4 py-5">
                  <div className="absolute inset-y-0 right-0 w-24 bg-[radial-gradient(circle_at_center,rgba(103,232,249,0.22),transparent_70%)]" />
                  <div className="relative flex items-center gap-3">
                    <div className="rounded-2xl border border-emerald-200/20 bg-slate-950/50 p-3">
                      <Unlink className="h-5 w-5 text-emerald-200" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white">
                        Ephemeral session takes over execution
                      </p>
                      <p className="mt-1 text-sm text-emerald-50/75">
                        Orders hit Pacifica through a fresh wallet context.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-center py-1 text-cyan-300/80">
                  <ArrowRight className="h-4 w-4" />
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-4">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <Waypoints className="h-5 w-5 text-cyan-200" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">
                      Withdraw to a new endpoint
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                      Exit capital without rebuilding the original trail.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                  What stays public
                </p>
                <p className="mt-2 text-base font-semibold text-white">
                  Deposit and withdrawal events
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-emerald-200/70">
                  What gets separated
                </p>
                <p className="mt-2 text-base font-semibold text-white">
                  Identity, trading route, and destination wallet
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {heroStats.map((item) => (
            <div
              key={item.label}
              className="rounded-[1.5rem] border border-white/10 bg-white/5 px-5 py-5 backdrop-blur-sm"
            >
              <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                {item.label}
              </p>
              <p className="mt-3 text-xl font-semibold text-white">{item.value}</p>
              <p className="mt-2 text-sm leading-6 text-gray-400">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-8 md:py-12">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.28em] text-emerald-200/70">
              How it Works
            </p>
            <h2 className="mt-3 text-3xl font-bold text-white md:text-4xl">
              A privacy flow designed like an execution pipeline
            </h2>
          </div>
          <p className="max-w-2xl text-sm leading-7 text-gray-400 md:text-base">
            The redesign keeps the product story tight: capital enters through a
            vault, trading happens in a detached session, and exit liquidity can
            land elsewhere.
          </p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {privacyFlow.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.step}
                className="privacy-panel rounded-[1.75rem] p-6 shadow-[0_24px_60px_rgba(2,6,23,0.34)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.24em] text-gray-500">
                    Step {item.step}
                  </span>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <Icon className="h-5 w-5 text-emerald-200" />
                  </div>
                </div>
                <h3 className="mt-8 text-2xl font-semibold text-white">
                  {item.title}
                </h3>
                <p className="mt-4 text-sm leading-7 text-gray-400">
                  {item.copy}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid gap-6 xl:grid-cols-[0.72fr_1.28fr]">
          <div className="privacy-panel rounded-[2rem] p-7">
            <p className="text-sm font-semibold uppercase tracking-[0.28em] text-cyan-200/70">
              Public vs Private
            </p>
            <h2 className="mt-3 text-3xl font-bold text-white">
              Less correlation. Better separation.
            </h2>
            <p className="mt-5 text-sm leading-7 text-gray-400">
              ParivaDex is not pretending the chain disappears. It changes what
              can be easily linked, so trading behavior is not trivially attached
              to the wallet that originally funded it.
            </p>

            <div className="mt-8 rounded-[1.5rem] border border-emerald-300/20 bg-emerald-400/10 p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl border border-emerald-200/20 bg-slate-950/40 p-3">
                  <ShieldCheck className="h-5 w-5 text-emerald-200" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Built for traders who want utility first
                  </p>
                  <p className="mt-1 text-sm text-emerald-50/75">
                    Privacy is positioned as workflow design, not marketing copy.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-slate-950/60 shadow-[0_30px_90px_rgba(0,0,0,0.28)]">
            <div className="grid grid-cols-[1.1fr_1fr_1fr] border-b border-white/10 bg-white/5 px-6 py-4 text-xs font-semibold uppercase tracking-[0.22em] text-gray-500">
              <div>Surface</div>
              <div>Linked flow</div>
              <div>ParivaDex flow</div>
            </div>

            {traceRows.map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-1 gap-4 border-b border-white/[0.06] px-6 py-6 last:border-b-0 md:grid-cols-[1.1fr_1fr_1fr]"
              >
                <div className="text-sm font-semibold text-white">{row.label}</div>
                <div className="rounded-2xl border border-rose-300/[0.12] bg-rose-400/[0.06] p-4 text-sm leading-6 text-rose-100/80">
                  {row.publicTrace}
                </div>
                <div className="rounded-2xl border border-emerald-300/[0.16] bg-emerald-400/[0.08] p-4 text-sm leading-6 text-emerald-50/85">
                  {row.privateTrace}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {pillars.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="rounded-[1.75rem] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(15,23,42,0.72))] p-6"
              >
                <div className="inline-flex rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <Icon className="h-5 w-5 text-cyan-200" />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-white">
                  {item.title}
                </h3>
                <p className="mt-3 text-sm leading-7 text-gray-400">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="privacy-panel mt-8 rounded-[2rem] px-7 py-8 md:px-10">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold uppercase tracking-[0.28em] text-emerald-200/70">
                Ready to Route
              </p>
              <h2 className="mt-3 text-3xl font-bold text-white md:text-4xl">
                Turn the homepage into a reason to trust the product before the
                first click.
              </h2>
              <p className="mt-4 text-sm leading-7 text-gray-400 md:text-base">
                Deposit flow, trade screen, and withdraw screen already exist.
                The new home now gives them a sharper frame, stronger contrast,
                and a cleaner product narrative.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/deposit"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-100"
              >
                Open Deposit
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/trade"
                className="inline-flex items-center justify-center rounded-2xl border border-white/[0.12] bg-transparent px-6 py-4 text-sm font-semibold text-white transition-colors hover:bg-white/[0.08]"
              >
                View Trade Interface
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
