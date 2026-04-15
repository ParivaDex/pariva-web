const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

async function fetchAPI(path: string, options?: RequestInit) {
  const res = await fetch(`${API_URL}/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(error.error || "API request failed");
  }
  return res.json();
}

// Market Data
export const getMarketPrices = () => fetchAPI("/market/prices");
export const getMarketInfo = () => fetchAPI("/market/info");
export const getOrderbook = (symbol: string) =>
  fetchAPI(`/market/orderbook?symbol=${symbol}`);
export const getRecentTrades = (symbol: string) =>
  fetchAPI(`/market/trades?symbol=${symbol}`);
export const getCandles = (symbol: string, interval = "1h") =>
  fetchAPI(`/market/candles?symbol=${symbol}&interval=${interval}`);

// Session
export const createSession = (commitment: string, nullifierHash: string, amount: number) =>
  fetchAPI("/session/create", {
    method: "POST",
    body: JSON.stringify({ commitment, nullifierHash, amount }),
  });

export const closeSession = (sessionId: string) =>
  fetchAPI("/session/close", {
    method: "POST",
    body: JSON.stringify({ sessionId }),
  });

export const restoreSession = (ephemeralPrivateKey: string) =>
  fetchAPI("/session/restore", {
    method: "POST",
    body: JSON.stringify({ ephemeralPrivateKey }),
  });

// Trading
export const placeMarketOrder = (
  sessionId: string,
  symbol: string,
  amount: string,
  side: "bid" | "ask",
  slippage = "0.5"
) =>
  fetchAPI("/order/market", {
    method: "POST",
    body: JSON.stringify({ sessionId, symbol, amount, side, slippage, orderType: "market" }),
  });

export const placeLimitOrder = (
  sessionId: string,
  symbol: string,
  amount: string,
  side: "bid" | "ask",
  price: string
) =>
  fetchAPI("/order/limit", {
    method: "POST",
    body: JSON.stringify({ sessionId, symbol, amount, side, price, orderType: "limit" }),
  });

// Account
export const getAccountInfo = (sessionId: string) =>
  fetchAPI(`/account/info?sessionId=${sessionId}`);
export const getPositions = (sessionId: string) =>
  fetchAPI(`/account/positions?sessionId=${sessionId}`);
export const getOpenOrders = (sessionId: string) =>
  fetchAPI(`/account/orders?sessionId=${sessionId}`);

// Wallet
export const getWalletBalance = (address: string) =>
  fetchAPI(`/wallet/balance?address=${address}`);

export const requestAirdrop = (address: string) =>
  fetchAPI("/wallet/airdrop", {
    method: "POST",
    body: JSON.stringify({ address }),
  });

export const mintTestUSDC = (address: string, amount: number = 1000) =>
  fetchAPI("/wallet/mint-usdc", {
    method: "POST",
    body: JSON.stringify({ address, amount }),
  });
