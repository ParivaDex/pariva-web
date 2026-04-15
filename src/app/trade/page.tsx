"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWebSocket } from "../../hooks/useWebSocket";
import {
  useMarketPrices,
  useOrderbook,
  useRecentTrades,
  useAccountInfo,
  usePositions,
  useOpenOrders,
  usePlaceMarketOrder,
  usePlaceLimitOrder,
  queryKeys,
} from "../../hooks/useQueries";
import { getAccountInfo, restoreSession } from "../../lib/api";
import { getStoredSession, loadEncryptedKey } from "../../lib/sessionCrypto";
import { useWallet } from "@solana/wallet-adapter-react";
import { Badge } from "@/components/ui/badge";
import PriceChart from "@/components/PriceChart";

const SYMBOLS = ["BTC", "ETH", "SOL"];

interface PriceInfo {
  symbol: string;
  mark: string;
  mid: string;
  oracle: string;
  funding: string;
  next_funding: string;
  open_interest: string;
  volume_24h: string;
  yesterday_price: string;
  timestamp: number;
}

interface Position {
  symbol: string;
  side: string;
  amount: string;      // Pacifica returns "amount", not "size"
  entry_price: string;
  margin: string;
  funding: string;
  isolated: boolean;
  liquidation_price: string | null;
}

const OB_LEVELS = 12;

export default function TradePage() {
  const queryClient = useQueryClient();
  const [selectedSymbol, setSelectedSymbol] = useState("SOL");
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [side, setSide] = useState<"bid" | "ask">("bid");
  const [amount, setAmount] = useState("");
  const [price, setPrice] = useState("");
  const [slippage, setSlippage] = useState("0.5");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<"positions" | "orders">("positions");
  const [obView, setObView] = useState<"book" | "trades">("book");
  const { signMessage } = useWallet();
  const { isConnected, subscribe } = useWebSocket();

  // ── TanStack Query hooks ──
  const { data: prices = [] } = useMarketPrices();
  const { data: orderbook = { bids: [], asks: [] } } = useOrderbook(selectedSymbol);
  const { data: recentTrades = [] } = useRecentTrades(selectedSymbol);
  const { data: accountInfo } = useAccountInfo(sessionId);
  const { data: positions = [] } = usePositions(sessionId);
  const { data: openOrders = [] } = useOpenOrders(sessionId);

  // Load stored sessions list for session selector (with auto-migration)
  type SessionEntry = { sessionId: string; ephemeralPublicKey: string; createdAt: number; label?: string };
  const [sessionList] = useState<SessionEntry[]>(() => {
    try {
      const list: SessionEntry[] = JSON.parse(localStorage.getItem("sessionList") || "[]");

      // Auto-migrate: if activeSession exists but isn't in sessionList, add it
      const active = localStorage.getItem("activeSession");
      if (active) {
        const parsed = JSON.parse(active) as Record<string, string | number>;
        if (parsed?.sessionId && !list.some((s) => s.sessionId === parsed.sessionId)) {
          list.push({
            sessionId: String(parsed.sessionId),
            ephemeralPublicKey: String(parsed.ephemeralPublicKey || "unknown"),
            createdAt: Number(parsed.createdAt) || Date.now(),
            label: "Migrated session",
          });
          localStorage.setItem("sessionList", JSON.stringify(list));
        }
      }

      return Array.isArray(list) ? list : [];
    } catch { return []; }
  });

  const marketOrderMutation = usePlaceMarketOrder();
  const limitOrderMutation = usePlaceLimitOrder();

  // Track pending position after first order (shows loading in positions table)
  const [pendingPosition, setPendingPosition] = useState<{ symbol: string; side: string; amount: string } | null>(null);

  // Load session from localStorage — only decrypt key if backend session expired
  useEffect(() => {
    let cancelled = false;
    async function loadSession() {
      const session = getStoredSession();
      if (!session?.sessionId) return;

      let resolvedSessionId = session.sessionId;

      // Step 1: Try the stored sessionId directly (no signature needed)
      try {
        await getAccountInfo(session.sessionId);
        // Session still valid — no decryption needed
        if (!cancelled) setSessionId(resolvedSessionId);
        return;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message.toLowerCase() : "";
        const isExpired =
          message.includes("invalid or expired session") ||
          message.includes("unauthorized") ||
          message.includes("401");

        if (!isExpired) {
          // Some other error (e.g. network) — use sessionId anyway
          if (!cancelled) setSessionId(resolvedSessionId);
          return;
        }
      }

      // Step 2: Session expired on backend — now we need the key to restore
      console.log("[Trade] Session expired, attempting restore...");
      let ephKey: string | null = null;

      // Try plaintext first (no signature popup)
      ephKey = localStorage.getItem("ephemeralPrivateKey");

      // If no plaintext, try encrypted (will prompt signature)
      if (!ephKey && signMessage) {
        try {
          ephKey = await loadEncryptedKey(signMessage);
        } catch {
          console.warn("[Trade] Could not decrypt session key");
        }
      }

      if (ephKey) {
        try {
          const restored = await restoreSession(ephKey);
          localStorage.setItem("activeSession", JSON.stringify(restored));
          resolvedSessionId = restored.sessionId;
        } catch {
          console.warn("[Trade] Session restore failed");
        }
      }

      if (!cancelled) {
        setSessionId(resolvedSessionId);
      }
    }
    loadSession();

    return () => {
      cancelled = true;
    };
  }, [signMessage]);

  // ── WebSocket → cache updates ──
  useEffect(() => {
    return subscribe("prices", (data: unknown) => {
      const d = data as Record<string, unknown> | unknown[];
      const arr = Array.isArray(d) ? d : (d as Record<string, unknown>)?.data;
      if (Array.isArray(arr)) {
        queryClient.setQueryData(queryKeys.market.prices(), arr);
      }
    });
  }, [subscribe, queryClient]);

  useEffect(() => {
    return subscribe(`orderbook:${selectedSymbol}`, (data: unknown) => {
      const d = data as Record<string, unknown> | null;
      if (d?.bids && d?.asks) {
        queryClient.setQueryData(queryKeys.market.orderbook(selectedSymbol), d);
      }
    });
  }, [subscribe, selectedSymbol, queryClient]);

  useEffect(() => {
    return subscribe(`trades:${selectedSymbol}`, (data: unknown) => {
      if (Array.isArray(data)) {
        queryClient.setQueryData(
          queryKeys.market.trades(selectedSymbol),
          (prev: unknown[] | undefined) => [...(data as unknown[]), ...(prev ?? [])].slice(0, 20)
        );
      }
    });
  }, [subscribe, selectedSymbol, queryClient]);

  const currentPrice = (prices as PriceInfo[]).find((p) => p.symbol === selectedSymbol);

  // Set price when symbol is changed (via click handler, not effect)
  const handleSymbolChange = useCallback((sym: string) => {
    setSelectedSymbol(sym);
    const p = (prices as PriceInfo[]).find((x) => x.symbol === sym);
    if (p?.mark) setPrice(p.mark);
  }, [prices]);

  // Compute cumulative volumes for depth bars
  const askLevels = useMemo(() => {
    const asks = orderbook.asks.slice(0, OB_LEVELS);
    const result: Array<{ price: number; size: number; total: number }> = [];
    let cum = 0;
    for (const a of asks) {
      const price = parseFloat(a.price || a[0]);
      const size = parseFloat(a.amount || a[1]);
      cum += size;
      result.push({ price, size, total: cum });
    }
    return result;
  }, [orderbook.asks]);

  const bidLevels = useMemo(() => {
    const bids = orderbook.bids.slice(0, OB_LEVELS);
    const result: Array<{ price: number; size: number; total: number }> = [];
    let cum = 0;
    for (const b of bids) {
      const price = parseFloat(b.price || b[0]);
      const size = parseFloat(b.amount || b[1]);
      cum += size;
      result.push({ price, size, total: cum });
    }
    return result;
  }, [orderbook.bids]);

  const maxAskTotal = askLevels.length > 0 ? askLevels[askLevels.length - 1].total : 1;
  const maxBidTotal = bidLevels.length > 0 ? bidLevels[bidLevels.length - 1].total : 1;

  // Spread calculation
  const spread = useMemo(() => {
    if (orderbook.asks.length === 0 || orderbook.bids.length === 0) return null;
    const bestAsk = parseFloat(orderbook.asks[0]?.price || "0");
    const bestBid = parseFloat(orderbook.bids[0]?.price || "0");
    if (bestAsk === 0 || bestBid === 0) return null;
    return {
      value: (bestAsk - bestBid).toFixed(2),
      percent: (((bestAsk - bestBid) / bestAsk) * 100).toFixed(3),
    };
  }, [orderbook]);

  const isOrderLoading = marketOrderMutation.isPending || limitOrderMutation.isPending;
  const orderResult = marketOrderMutation.data ?? limitOrderMutation.data;
  const orderError =
    marketOrderMutation.error?.message ?? limitOrderMutation.error?.message ?? null;

  const handlePlaceOrder = useCallback(() => {
    if (!sessionId || !amount) return;

    // Reset previous mutation state
    marketOrderMutation.reset();
    limitOrderMutation.reset();

    // Show pending position immediately
    setPendingPosition({ symbol: selectedSymbol, side, amount });

    const onDone = () => {
      // Clear pending after a delay to let Pacifica index
      setTimeout(() => setPendingPosition(null), 6000);
    };

    if (orderType === "market") {
      marketOrderMutation.mutate(
        { sessionId, symbol: selectedSymbol, amount, side, slippage },
        { onSettled: onDone }
      );
    } else {
      if (!price) { setPendingPosition(null); return; }
      limitOrderMutation.mutate(
        { sessionId, symbol: selectedSymbol, amount, side, price },
        { onSettled: onDone }
      );
    }
  }, [
    sessionId, amount, price, orderType, side, slippage, selectedSymbol,
    marketOrderMutation, limitOrderMutation,
  ]);

  return (
    <div className="flex h-[calc(100vh-100px)] flex-col overflow-hidden p-1.5 gap-1.5">
      {/* ═══ Top Ticker Bar ═══ */}
      <div className="shrink-0 rounded-lg border border-gray-800 bg-gray-950">
        <div className="flex items-center">
          {SYMBOLS.map((sym) => {
            const p = (prices as PriceInfo[]).find((x) => x.symbol === sym);
            const isSelected = sym === selectedSymbol;
            const pChange =
              p?.mark && p?.yesterday_price && parseFloat(p.yesterday_price) > 0
                ? ((parseFloat(p.mark) - parseFloat(p.yesterday_price)) / parseFloat(p.yesterday_price)) * 100
                : 0;
            return (
              <button
                key={sym}
                onClick={() => handleSymbolChange(sym)}
                className={`relative flex items-center gap-3 border-r border-gray-800 px-5 py-3 text-left transition-colors ${
                  isSelected
                    ? "bg-gray-900"
                    : "hover:bg-gray-900/50"
                }`}
              >
                {isSelected && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500" />
                )}
                <div>
                  <div className="text-xs font-medium text-gray-400">{sym}-PERP</div>
                  <div className="text-base font-bold tabular-nums">
                    ${p?.mark ? parseFloat(p.mark).toLocaleString(undefined, { minimumFractionDigits: 2 }) : "—"}
                  </div>
                </div>
                {pChange !== 0 && (
                  <Badge
                    variant={pChange >= 0 ? "default" : "destructive"}
                    className="text-[10px] px-1.5 py-0"
                  >
                    {pChange >= 0 ? "+" : ""}{pChange.toFixed(2)}%
                  </Badge>
                )}
              </button>
            );
          })}

          {/* Collateral + Live indicator + Session */}
          <div className="ml-auto flex items-center gap-4 px-5">
            {/* Collateral balance */}
            {typeof accountInfo?.balance === "string" && (
              <div className="flex items-center gap-3 text-xs">
                <div className="flex items-center gap-1">
                  <span className="text-gray-500">Balance</span>
                  <span className="font-mono font-medium text-white">${parseFloat(String(accountInfo.balance)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="h-3 w-px bg-gray-800" />
                <div className="flex items-center gap-1">
                  <span className="text-gray-500">Equity</span>
                  <span className="font-mono font-medium">${parseFloat(String(accountInfo.account_equity ?? "0")).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="h-3 w-px bg-gray-800" />
                <div className="flex items-center gap-1">
                  <span className="text-gray-500">Available</span>
                  <span className="font-mono font-medium text-emerald-400">${parseFloat(String(accountInfo.available_to_spend ?? "0")).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                {parseFloat(String(accountInfo.total_margin_used ?? "0")) > 0 && (
                  <>
                    <div className="h-3 w-px bg-gray-800" />
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">Margin</span>
                      <span className="font-mono font-medium text-yellow-400">${parseFloat(String(accountInfo.total_margin_used)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-emerald-400 animate-pulse" : "bg-red-400"}`} />
              <span className="text-xs text-gray-500">{isConnected ? "Live" : "Offline"}</span>
            </div>

            {/* Session selector */}
            {sessionId ? (
              sessionList.length > 1 ? (
                <select
                  value={sessionId}
                  onChange={(e) => {
                    setSessionId(e.target.value);
                    const sel = sessionList.find((s) => s.sessionId === e.target.value);
                    if (sel) localStorage.setItem("activeSession", JSON.stringify(sel));
                  }}
                  className="rounded-md border border-gray-700 bg-gray-900 px-2 py-1 text-xs text-emerald-400 focus:outline-none focus:border-emerald-500"
                >
                  {sessionList.map((s, i) => (
                    <option key={s.sessionId} value={s.sessionId}>
                      Session {i + 1} — {s.ephemeralPublicKey.slice(0, 6)}...
                    </option>
                  ))}
                </select>
              ) : (
                <span className="flex items-center gap-1.5 text-xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span className="text-emerald-400">Anonymous Session</span>
                </span>
              )
            ) : (
              <a href="/deposit" className="text-xs text-yellow-500 hover:text-yellow-400 transition-colors">
                Deposit to start →
              </a>
            )}
          </div>
        </div>
      </div>

      {/* ═══ Main Trading Grid ═══ */}
      <div className="flex flex-1 gap-1.5 overflow-hidden">
        {/* ── Orderbook (Left) ── */}
        <div className="flex w-60 shrink-0 flex-col rounded-lg border border-gray-800 bg-gray-950 overflow-hidden">
          {/* Tab header: Book / Trades */}
          <div className="flex items-center border-b border-gray-800">
            <button
              onClick={() => setObView("book")}
              className={`flex-1 px-3 py-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                obView === "book" ? "text-white border-b-2 border-emerald-500" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              Orderbook
            </button>
            <button
              onClick={() => setObView("trades")}
              className={`flex-1 px-3 py-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                obView === "trades" ? "text-white border-b-2 border-emerald-500" : "text-gray-500 hover:text-gray-300"
              }`}
            >
              Trades
            </button>
          </div>

          {obView === "book" ? (
            <>
              {/* Column Headers */}
              <div className="grid grid-cols-3 px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-gray-600">
                <span>Price</span>
                <span className="text-right">Size</span>
                <span className="text-right">Total</span>
              </div>

              {/* Asks (sells) - reversed, no empty space above */}
              <div className="flex flex-col justify-end overflow-hidden">
                {[...askLevels].reverse().map((ask, i) => {
                  const depthPercent = (ask.total / maxAskTotal) * 100;
                  return (
                    <div
                      key={`ask-${i}`}
                      className="group relative grid grid-cols-3 items-center px-3 py-0.75 font-mono text-xs hover:bg-red-500/10 cursor-pointer"
                      onClick={() => setPrice(ask.price.toString())}
                    >
                      <div
                        className="absolute inset-y-0 right-0 bg-red-500/8 transition-all"
                        style={{ width: `${depthPercent}%` }}
                      />
                      <span className="relative z-10 text-red-400">
                        {ask.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                      <span className="relative z-10 text-right text-gray-400">
                        {ask.size.toFixed(4)}
                      </span>
                      <span className="relative z-10 text-right text-gray-600">
                        {ask.total.toFixed(4)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Spread / Current Price */}
              <div className="border-y border-gray-800 px-3 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-emerald-400 tabular-nums">
                    ${currentPrice?.mark ? parseFloat(currentPrice.mark).toLocaleString(undefined, { minimumFractionDigits: 2 }) : "—"}
                  </span>
                  {spread && (
                    <span className="text-[10px] text-gray-600">
                      Spread: ${spread.value} ({spread.percent}%)
                    </span>
                  )}
                </div>
              </div>

              {/* Bids (buys) */}
              <div className="flex flex-col overflow-hidden">
                {bidLevels.map((bid, i) => {
                  const depthPercent = (bid.total / maxBidTotal) * 100;
                  return (
                    <div
                      key={`bid-${i}`}
                      className="group relative grid grid-cols-3 items-center px-3 py-0.75 font-mono text-xs hover:bg-emerald-500/10 cursor-pointer"
                      onClick={() => setPrice(bid.price.toString())}
                    >
                      <div
                        className="absolute inset-y-0 right-0 bg-emerald-500/8 transition-all"
                        style={{ width: `${depthPercent}%` }}
                      />
                      <span className="relative z-10 text-emerald-400">
                        {bid.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                      <span className="relative z-10 text-right text-gray-400">
                        {bid.size.toFixed(4)}
                      </span>
                      <span className="relative z-10 text-right text-gray-600">
                        {bid.total.toFixed(4)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Recent Trades View */
            <>
              <div className="grid grid-cols-3 px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-gray-600">
                <span>Price</span>
                <span className="text-right">Size</span>
                <span className="text-right">Time</span>
              </div>
              <div className="flex-1 overflow-y-auto">
                {recentTrades.length > 0 ? (
                  (recentTrades as Record<string, string | number>[]).map((trade, i) => {
                    const isBuy = trade.side === "bid" || trade.side === "buy";
                    return (
                      <div
                        key={i}
                        className="grid grid-cols-3 items-center px-3 py-0.75 font-mono text-xs"
                      >
                        <span className={isBuy ? "text-emerald-400" : "text-red-400"}>
                          {parseFloat(String(trade.price)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                        <span className="text-right text-gray-400">
                          {parseFloat(String(trade.amount)).toFixed(4)}
                        </span>
                        <span className="text-right text-gray-600">
                          {(() => {
                            const ts = trade.created_at || trade.timestamp || trade.t;
                            if (!ts) return "—";
                            const d = new Date(typeof ts === "number" ? ts : parseInt(ts));
                            return isNaN(d.getTime()) ? "—" : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
                          })()}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-gray-600">
                    No recent trades
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── Chart (Center) ── */}
        <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-gray-800">
          <div className="flex-1 min-h-0">
            <PriceChart
              symbol={selectedSymbol}
              currentPrice={currentPrice?.mark}
              funding={currentPrice?.funding}
              volume24h={currentPrice?.volume_24h}
              yesterdayPrice={currentPrice?.yesterday_price}
            />
          </div>

          {/* ── Positions / Orders Panel (Bottom) ── */}
          <div className="shrink-0 border-t border-gray-800 bg-gray-950">
            <div className="flex items-center gap-0 border-b border-gray-800">
              <button
                onClick={() => setBottomTab("positions")}
                className={`px-4 py-2 text-xs font-medium transition-colors ${
                  bottomTab === "positions"
                    ? "border-b-2 border-emerald-500 text-white"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                Positions {(positions as Position[]).length > 0 && `(${(positions as Position[]).length})`}
              </button>
              <button
                onClick={() => setBottomTab("orders")}
                className={`px-4 py-2 text-xs font-medium transition-colors ${
                  bottomTab === "orders"
                    ? "border-b-2 border-emerald-500 text-white"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                Open Orders
              </button>
            </div>

            <div className="h-45 overflow-auto">
              {bottomTab === "positions" ? (
                (positions as Position[]).length > 0 ? (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-gray-600">
                        <th className="px-4 py-2 text-left font-medium">Symbol</th>
                        <th className="px-4 py-2 text-left font-medium">Side</th>
                        <th className="px-4 py-2 text-right font-medium">Size</th>
                        <th className="px-4 py-2 text-right font-medium">Entry</th>
                        <th className="px-4 py-2 text-right font-medium">Mark</th>
                        <th className="px-4 py-2 text-right font-medium">PnL</th>
                        <th className="px-4 py-2 text-right font-medium"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Pending position (loading) */}
                      {pendingPosition && !(positions as Position[]).some((p) => p.symbol === pendingPosition.symbol) && (
                        <tr className="border-t border-gray-800/50 animate-pulse">
                          <td className="px-4 py-2 font-medium text-gray-500">{pendingPosition.symbol}-PERP</td>
                          <td className={`px-4 py-2 font-medium ${pendingPosition.side === "bid" ? "text-emerald-400/50" : "text-red-400/50"}`}>
                            {pendingPosition.side === "bid" ? "LONG" : "SHORT"}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-gray-500">{pendingPosition.amount}</td>
                          <td className="px-4 py-2 text-right font-mono text-gray-600">pending...</td>
                          <td className="px-4 py-2 text-right font-mono text-gray-600">—</td>
                          <td className="px-4 py-2 text-right font-mono text-gray-600">—</td>
                          <td className="px-4 py-2"></td>
                        </tr>
                      )}
                      {(positions as Position[]).map((pos, i) => {
                        const entry = parseFloat(pos.entry_price || "0");
                        const size = parseFloat(pos.amount || "0");
                        // Find current mark price from price feed
                        const priceFeed = (prices as PriceInfo[]).find((p) => p.symbol === pos.symbol);
                        const mark = priceFeed ? parseFloat(priceFeed.mark) : entry;
                        const pnl = pos.side === "bid"
                          ? (mark - entry) * size
                          : (entry - mark) * size;
                        return (
                          <tr key={i} className="border-t border-gray-800/50 hover:bg-gray-900/50">
                            <td className="px-4 py-2 font-medium">{pos.symbol}-PERP</td>
                            <td className={`px-4 py-2 font-medium ${pos.side === "bid" ? "text-emerald-400" : "text-red-400"}`}>
                              {pos.side === "bid" ? "LONG" : "SHORT"}
                            </td>
                            <td className="px-4 py-2 text-right font-mono">{size}</td>
                            <td className="px-4 py-2 text-right font-mono">${entry.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="px-4 py-2 text-right font-mono">${mark.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className={`px-4 py-2 text-right font-mono font-medium ${pnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                              {pnl >= 0 ? "+" : ""}{pnl.toFixed(2)}
                            </td>
                            <td className="px-4 py-2 text-right">
                              <button
                                onClick={() => {
                                  if (!sessionId) return;
                                  const closeSide = pos.side === "bid" ? "ask" : "bid";
                                  const posKey = queryKeys.account.positions(sessionId);

                                  // 1. Cancel any in-flight refetches so they don't overwrite
                                  queryClient.cancelQueries({ queryKey: posKey });

                                  // 2. Optimistic: remove position from UI immediately
                                  queryClient.setQueryData(
                                    posKey,
                                    (prev: unknown[] | undefined) =>
                                      (prev ?? []).filter((p: unknown) => (p as Position).symbol !== pos.symbol)
                                  );

                                  // 3. Temporarily disable auto-refetch by setting stale time high
                                  queryClient.setQueryDefaults(posKey, { refetchInterval: false });

                                  // 4. Send close order
                                  marketOrderMutation.mutate(
                                    {
                                      sessionId,
                                      symbol: pos.symbol,
                                      amount: pos.amount,
                                      side: closeSide as "bid" | "ask",
                                      slippage: "3",
                                    },
                                    {
                                      onSettled: () => {
                                        // 5. Re-enable refetch after 8s (give Pacifica time to settle)
                                        setTimeout(() => {
                                          queryClient.setQueryDefaults(posKey, { refetchInterval: 5000 });
                                          queryClient.refetchQueries({ queryKey: queryKeys.account.all, type: "active" });
                                        }, 8000);
                                      },
                                    }
                                  );
                                }}
                                disabled={marketOrderMutation.isPending}
                                className="rounded bg-red-600/80 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-red-500 transition-colors disabled:opacity-50"
                              >
                                {marketOrderMutation.isPending ? "..." : "Close"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-gray-600">
                    No open positions
                  </div>
                )
              ) : (
                (openOrders as Record<string, string>[]).length > 0 ? (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-gray-600">
                        <th className="px-4 py-2 text-left font-medium">Symbol</th>
                        <th className="px-4 py-2 text-left font-medium">Side</th>
                        <th className="px-4 py-2 text-right font-medium">Size</th>
                        <th className="px-4 py-2 text-right font-medium">Price</th>
                        <th className="px-4 py-2 text-right font-medium">Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(openOrders as Record<string, string>[]).map((ord, i) => (
                        <tr key={i} className="border-t border-gray-800/50 hover:bg-gray-900/50">
                          <td className="px-4 py-2 font-medium">{ord.symbol || ord.s}-PERP</td>
                          <td className={`px-4 py-2 font-medium ${(ord.side || ord.S) === "bid" ? "text-emerald-400" : "text-red-400"}`}>
                            {(ord.side || ord.S) === "bid" ? "BUY" : "SELL"}
                          </td>
                          <td className="px-4 py-2 text-right font-mono">{ord.initial_amount || ord.amount || ord.a}</td>
                          <td className="px-4 py-2 text-right font-mono">${parseFloat(ord.price || ord.p || "0").toLocaleString()}</td>
                          <td className="px-4 py-2 text-right text-gray-500">{ord.order_type || ord.type || "limit"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-gray-600">
                    No open orders
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* ── Order Form (Right) ── */}
        <div className="flex w-65 shrink-0 flex-col rounded-lg border border-gray-800 bg-gray-950 overflow-hidden">
          <div className="border-b border-gray-800 px-4 py-2.5">
            <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider">Place Order</span>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {/* Order Type Toggle */}
            <div className="mb-4 flex rounded-lg bg-gray-900 p-1">
              <button
                onClick={() => setOrderType("market")}
                className={`flex-1 rounded-md py-2 text-xs font-semibold transition-all ${
                  orderType === "market"
                    ? "bg-gray-700 text-white shadow-sm"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                Market
              </button>
              <button
                onClick={() => setOrderType("limit")}
                className={`flex-1 rounded-md py-2 text-xs font-semibold transition-all ${
                  orderType === "limit"
                    ? "bg-gray-700 text-white shadow-sm"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                Limit
              </button>
            </div>

            {/* Side Toggle */}
            <div className="mb-5 flex gap-2">
              <button
                onClick={() => setSide("bid")}
                className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition-all ${
                  side === "bid"
                    ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20"
                    : "bg-gray-800 text-gray-500 hover:bg-gray-750 hover:text-gray-300"
                }`}
              >
                Long
              </button>
              <button
                onClick={() => setSide("ask")}
                className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition-all ${
                  side === "ask"
                    ? "bg-red-600 text-white shadow-lg shadow-red-600/20"
                    : "bg-gray-800 text-gray-500 hover:bg-gray-750 hover:text-gray-300"
                }`}
              >
                Short
              </button>
            </div>

            {/* Size Input */}
            <div className="mb-4">
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-gray-500">
                Size
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  step="0.001"
                  className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2.5 pr-16 text-sm font-mono text-white placeholder-gray-600 transition-colors focus:border-gray-600 focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-600">
                  {selectedSymbol}
                </span>
              </div>
            </div>

            {/* Price Input (limit only) */}
            {orderType === "limit" && (
              <div className="mb-4">
                <label className="mb-1.5 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-gray-500">
                  <span>Price</span>
                  {currentPrice?.mark && (
                    <button
                      type="button"
                      onClick={() => setPrice(currentPrice.mark)}
                      className="normal-case tracking-normal text-emerald-500 hover:text-emerald-400 transition-colors"
                    >
                      Mark: ${parseFloat(currentPrice.mark).toLocaleString()}
                    </button>
                  )}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder={currentPrice?.mark || "0.00"}
                    className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2.5 pr-16 text-sm font-mono text-white placeholder-gray-600 transition-colors focus:border-gray-600 focus:outline-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-600">
                    USD
                  </span>
                </div>
              </div>
            )}

            {/* Slippage (market only) */}
            {orderType === "market" && (
              <div className="mb-5">
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-gray-500">
                  Slippage Tolerance
                </label>
                <div className="flex gap-1.5">
                  {["0.1", "0.5", "1.0"].map((s) => (
                    <button
                      key={s}
                      onClick={() => setSlippage(s)}
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-all ${
                        slippage === s
                          ? "bg-emerald-600/20 text-emerald-400 ring-1 ring-emerald-600/50"
                          : "bg-gray-900 text-gray-500 hover:text-gray-300"
                      }`}
                    >
                      {s}%
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Order Summary */}
            {amount && (
              <div className="mb-4 rounded-lg bg-gray-900/50 p-3">
                <div className="flex justify-between text-[11px] text-gray-500">
                  <span>Order Value</span>
                  <span className="font-mono text-gray-300">
                    ~${currentPrice?.mark
                      ? (parseFloat(amount) * parseFloat(currentPrice.mark)).toLocaleString(undefined, { maximumFractionDigits: 2 })
                      : "—"}
                  </span>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              onClick={handlePlaceOrder}
              disabled={isOrderLoading || !amount || !sessionId}
              className={`w-full rounded-lg py-3 text-sm font-bold text-white transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                side === "bid"
                  ? "bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-600/10"
                  : "bg-red-600 hover:bg-red-500 shadow-lg shadow-red-600/10"
              }`}
            >
              {isOrderLoading
                ? "Placing Order..."
                : `${side === "bid" ? "Long" : "Short"} ${selectedSymbol}`}
            </button>

            {/* No Session Warning */}
            {!sessionId && (
              <div className="mt-3 rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-3 text-center">
                <a href="/deposit" className="text-xs text-yellow-500 hover:text-yellow-400 transition-colors">
                  Connect & deposit to enable trading →
                </a>
              </div>
            )}

            {/* Order Result */}
            {(orderResult || orderError) && (
              <div
                className={`mt-3 rounded-lg border p-3 text-xs ${
                  orderError
                    ? "border-red-500/20 bg-red-500/5 text-red-400"
                    : "border-emerald-500/20 bg-emerald-500/5 text-emerald-400"
                }`}
              >
                {orderError ? (
                  <p>Error: {orderError}</p>
                ) : (
                  <p>✓ Order placed successfully!</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
