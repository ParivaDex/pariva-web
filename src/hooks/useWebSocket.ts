"use client";

import { useEffect, useRef, useState, useCallback } from "react";

function getWsUrl() {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws`;
  }
  return "ws://localhost:3001/ws";
}
const WS_URL = getWsUrl();
type ChannelCallback = (data: unknown) => void;

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReconnectRef = useRef(true);
  const [isConnected, setIsConnected] = useState(false);
  const listenersRef = useRef<Map<string, Set<ChannelCallback>>>(new Map());

  useEffect(() => {
    shouldReconnectRef.current = true;

    function connect() {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => setIsConnected(true);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            channel?: string;
            data?: unknown;
          };
          const channel = msg.channel;
          if (channel && listenersRef.current.has(channel)) {
            listenersRef.current.get(channel)!.forEach((cb) => cb(msg.data));
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (!shouldReconnectRef.current) return;
        reconnectTimerRef.current = setTimeout(() => connect(), 3000);
      };

      ws.onerror = () => ws.close();
    }

    connect();

    return () => {
      shouldReconnectRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close();
    };
  }, []);

  const subscribe = useCallback((channel: string, callback: ChannelCallback) => {
    if (!listenersRef.current.has(channel)) {
      listenersRef.current.set(channel, new Set());
    }
    listenersRef.current.get(channel)!.add(callback);

    return () => {
      listenersRef.current.get(channel)?.delete(callback);
    };
  }, []);

  return { isConnected, subscribe };
}
