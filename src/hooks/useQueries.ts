"use client";

import {
  useQuery,
  useMutation,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";
import {
  getMarketPrices,
  getOrderbook,
  getRecentTrades,
  getCandles,
  getAccountInfo,
  getPositions,
  getOpenOrders,
  getWalletBalance,
  requestAirdrop,
  placeMarketOrder,
  placeLimitOrder,
  createSession,
  closeSession,
} from "../lib/api";

/* ------------------------------------------------------------------ */
/*  Query Keys — single source of truth for cache identity             */
/* ------------------------------------------------------------------ */
export const queryKeys = {
  market: {
    all: ["market"] as const,
    prices: () => ["market", "prices"] as const,
    orderbook: (symbol: string) => ["market", "orderbook", symbol] as const,
    trades: (symbol: string) => ["market", "trades", symbol] as const,
    candles: (symbol: string, interval: string) =>
      ["market", "candles", symbol, interval] as const,
  },
  account: {
    all: ["account"] as const,
    info: (sessionId: string) =>
      ["account", "info", sessionId] as const,
    positions: (sessionId: string) =>
      ["account", "positions", sessionId] as const,
    orders: (sessionId: string) =>
      ["account", "orders", sessionId] as const,
  },
  wallet: {
    all: ["wallet"] as const,
    balance: (address: string) => ["wallet", "balance", address] as const,
  },
} as const;

/* ------------------------------------------------------------------ */
/*  Query Hooks                                                        */
/* ------------------------------------------------------------------ */

/** Market prices (all symbols). staleTime = 5 s */
export function useMarketPrices(
  opts?: Partial<UseQueryOptions<unknown[], Error>>
) {
  return useQuery<unknown[], Error>({
    queryKey: queryKeys.market.prices(),
    queryFn: getMarketPrices,
    staleTime: 5_000,
    refetchInterval: 10_000,
    ...opts,
  });
}

/** Orderbook for a single symbol */
interface OrderbookData {
  bids: Array<Record<string, string>>;
  asks: Array<Record<string, string>>;
}

export function useOrderbook(
  symbol: string,
  opts?: Partial<UseQueryOptions<OrderbookData, Error>>
) {
  return useQuery<OrderbookData, Error>({
    queryKey: queryKeys.market.orderbook(symbol),
    queryFn: () => getOrderbook(symbol),
    staleTime: 2_000,
    ...opts,
  });
}

/** Recent trades for a symbol */
export function useRecentTrades(
  symbol: string,
  opts?: Partial<UseQueryOptions<unknown[], Error>>
) {
  return useQuery<unknown[], Error>({
    queryKey: queryKeys.market.trades(symbol),
    queryFn: async () => {
      const data = await getRecentTrades(symbol);
      return Array.isArray(data) ? data.slice(0, 20) : [];
    },
    staleTime: 2_000,
    ...opts,
  });
}

/** Candle data for a symbol + interval */
export function useCandles(
  symbol: string,
  interval: string,
  opts?: Partial<UseQueryOptions<unknown[], Error>>
) {
  return useQuery<unknown[], Error>({
    queryKey: queryKeys.market.candles(symbol, interval),
    queryFn: () => getCandles(symbol, interval),
    staleTime: 30_000,
    ...opts,
  });
}

/** Pacifica account info (balance, equity, margin) */
export function useAccountInfo(
  sessionId: string | null,
  opts?: Partial<UseQueryOptions<Record<string, unknown>, Error>>
) {
  return useQuery<Record<string, unknown>, Error>({
    queryKey: queryKeys.account.info(sessionId ?? ""),
    queryFn: () => getAccountInfo(sessionId!),
    enabled: !!sessionId,
    staleTime: 2_000,
    refetchInterval: 5_000,
    ...opts,
  });
}

/** Positions for an active session */
export function usePositions(
  sessionId: string | null,
  opts?: Partial<UseQueryOptions<unknown[], Error>>
) {
  return useQuery<unknown[], Error>({
    queryKey: queryKeys.account.positions(sessionId ?? ""),
    queryFn: () => getPositions(sessionId!),
    enabled: !!sessionId,
    staleTime: 1_000,
    refetchInterval: 5_000,
    ...opts,
  });
}

/** Open orders for an active session */
export function useOpenOrders(
  sessionId: string | null,
  opts?: Partial<UseQueryOptions<unknown[], Error>>
) {
  return useQuery<unknown[], Error>({
    queryKey: queryKeys.account.orders(sessionId ?? ""),
    queryFn: () => getOpenOrders(sessionId!),
    enabled: !!sessionId,
    staleTime: 1_000,
    refetchInterval: 5_000,
    ...opts,
  });
}

/** Wallet balance (SOL + USDC + Pacifica) */
export function useWalletBalance(
  address: string | null | undefined,
  opts?: Partial<UseQueryOptions<Record<string, unknown>, Error>>
) {
  return useQuery<Record<string, unknown>, Error>({
    queryKey: queryKeys.wallet.balance(address ?? ""),
    queryFn: () => getWalletBalance(address!),
    enabled: !!address,
    staleTime: 3_000,
    refetchInterval: 10_000,
    ...opts,
  });
}

/* ------------------------------------------------------------------ */
/*  Mutation Hooks                                                     */
/* ------------------------------------------------------------------ */

/** Aggressively refetch all account data after order */
function refetchAccountData(qc: ReturnType<typeof useQueryClient>) {
  // Force immediate refetch (not just invalidation which respects staleTime)
  qc.refetchQueries({ queryKey: queryKeys.account.all, type: "active" });
  qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
}

/** Place a market order — refetches positions + orders + account info on success */
export function usePlaceMarketOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      sessionId: string;
      symbol: string;
      amount: string;
      side: "bid" | "ask";
      slippage?: string;
    }) =>
      placeMarketOrder(
        vars.sessionId,
        vars.symbol,
        vars.amount,
        vars.side,
        vars.slippage
      ),
    onSuccess: () => refetchAccountData(qc),
  });
}

/** Place a limit order — refetches positions + orders + account info on success */
export function usePlaceLimitOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      sessionId: string;
      symbol: string;
      amount: string;
      side: "bid" | "ask";
      price: string;
    }) =>
      placeLimitOrder(
        vars.sessionId,
        vars.symbol,
        vars.amount,
        vars.side,
        vars.price
      ),
    onSuccess: () => refetchAccountData(qc),
  });
}

/** SOL airdrop — invalidates wallet balance on success */
export function useRequestAirdrop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (address: string) => requestAirdrop(address),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
    },
  });
}

/** Create anonymous trading session — invalidates wallet balance */
export function useCreateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      commitment: string;
      nullifierHash: string;
      amount: number;
    }) => createSession(vars.commitment, vars.nullifierHash, vars.amount),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
    },
  });
}

/** Close session */
export function useCloseSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => closeSession(sessionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.account.all });
      qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
    },
  });
}
