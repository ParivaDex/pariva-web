"use client";

import { useState, useEffect, useCallback } from "react";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { getCandles } from "@/lib/api";

interface CandleData {
  t: number;
  o: string;
  c: string;
  h: string;
  l: string;
  v: string;
}

interface ChartEntry {
  time: number;
  price: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  bullish: boolean;
  // For candlestick rendering
  bodyBottom: number;
  bodyHeight: number;
  wickTop: number;
  wickBottom: number;
}

interface PriceChartProps {
  symbol: string;
  currentPrice?: string;
  funding?: string;
  volume24h?: string;
  yesterdayPrice?: string;
}

type ChartType = "line" | "area";

const INTERVALS = ["1m", "5m", "15m", "1h", "4h", "1d"];
const CHART_TYPES: { value: ChartType; label: string; icon: string }[] = [
  { value: "area", label: "Area", icon: "\u25E2" },
  { value: "line", label: "Line", icon: "\u2571" },
];

// Chart and volume use flex ratios (4:1) to fill available space

function formatTime(t: number, interval: string) {
  const d = new Date(t);
  return interval.includes("d")
    ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function formatPrice(v: number) {
  if (v >= 10000) return `$${(v / 1000).toFixed(1)}k`;
  if (v >= 1000) return `$${v.toFixed(0)}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4)}`;
}

const tooltipStyle = {
  backgroundColor: "#111827",
  border: "1px solid #374151",
  borderRadius: "8px",
  fontSize: "11px",
  padding: "8px 12px",
};

function CandleTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ payload: ChartEntry }>; label?: number }) {
  if (!active || !payload?.[0]) return null;
  const d = payload[0].payload;
  return (
    <div style={tooltipStyle} className="text-white">
      <div className="text-muted-foreground mb-1">{new Date(label ?? 0).toLocaleString()}</div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
        <span className="text-muted-foreground">O</span>
        <span className="font-mono">${d.open.toLocaleString()}</span>
        <span className="text-muted-foreground">H</span>
        <span className="font-mono text-emerald-400">${d.high.toLocaleString()}</span>
        <span className="text-muted-foreground">L</span>
        <span className="font-mono text-red-400">${d.low.toLocaleString()}</span>
        <span className="text-muted-foreground">C</span>
        <span className="font-mono">${d.price.toLocaleString()}</span>
        <span className="text-muted-foreground">Vol</span>
        <span className="font-mono">{d.volume.toFixed(4)}</span>
      </div>
    </div>
  );
}

export default function PriceChart({
  symbol,
  currentPrice,
  funding,
  volume24h,
  yesterdayPrice,
}: PriceChartProps) {
  const [interval, setIntervalState] = useState("1h");
  const [chartType, setChartType] = useState<ChartType>("area");
  const [chartData, setChartData] = useState<ChartEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showVolume, setShowVolume] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const data = await getCandles(symbol, interval);
        if (!active) return;
        if (Array.isArray(data)) {
          const formatted: ChartEntry[] = data.map((c: CandleData) => {
            const open = parseFloat(c.o);
            const close = parseFloat(c.c);
            const high = parseFloat(c.h);
            const low = parseFloat(c.l);
            const bullish = close >= open;
            return {
              time: c.t,
              price: close,
              open,
              high,
              low,
              volume: parseFloat(c.v),
              bullish,
              bodyBottom: Math.min(open, close),
              bodyHeight: Math.abs(close - open),
              wickTop: high,
              wickBottom: low,
            };
          });
          setChartData(formatted);
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => { active = false; };
  }, [symbol, interval]);

  const priceChange =
    currentPrice && yesterdayPrice && parseFloat(yesterdayPrice) > 0
      ? ((parseFloat(currentPrice) - parseFloat(yesterdayPrice)) /
          parseFloat(yesterdayPrice)) *
        100
      : 0;
  const isPositive = priceChange >= 0;

  const yDomain = useCallback(() => {
    if (chartData.length === 0) return [0, 0];
    const lows = chartData.map((d) => d.low);
    const highs = chartData.map((d) => d.high);
    const min = Math.min(...lows);
    const max = Math.max(...highs);
    const pad = (max - min) * 0.05;
    return [min - pad, max + pad];
  }, [chartData]);

  const maxVolume = chartData.length > 0 ? Math.max(...chartData.map((d) => d.volume)) : 1;

  function renderMainChart() {
    if (chartType === "line") {
      return (
        <LineChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis
            dataKey="time"
            tickFormatter={(t) => formatTime(t, interval)}
            stroke="#4b5563"
            fontSize={10}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={yDomain()}
            tickFormatter={formatPrice}
            stroke="#4b5563"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            width={65}
            orientation="right"
          />
          <Tooltip content={<CandleTooltip />} />
          {currentPrice && (
            <ReferenceLine
              y={parseFloat(currentPrice)}
              stroke="#6366f1"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}
          <Line
            type="monotone"
            dataKey="price"
            stroke={isPositive ? "#10b981" : "#ef4444"}
            strokeWidth={1.5}
            dot={false}
            activeDot={{ r: 3, fill: isPositive ? "#10b981" : "#ef4444" }}
          />
        </LineChart>
      );
    }

    // Area chart (default)
    return (
      <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={`gradient-${symbol}`} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="5%"
              stopColor={isPositive ? "#10b981" : "#ef4444"}
              stopOpacity={0.3}
            />
            <stop
              offset="95%"
              stopColor={isPositive ? "#10b981" : "#ef4444"}
              stopOpacity={0}
            />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
        <XAxis
          dataKey="time"
          tickFormatter={(t) => formatTime(t, interval)}
          stroke="#4b5563"
          fontSize={10}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          domain={yDomain()}
          tickFormatter={formatPrice}
          stroke="#4b5563"
          fontSize={10}
          tickLine={false}
          axisLine={false}
          width={65}
          orientation="right"
        />
        <Tooltip content={<CandleTooltip />} />
        {currentPrice && (
          <ReferenceLine
            y={parseFloat(currentPrice)}
            stroke="#6366f1"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
        )}
        <Area
          type="monotone"
          dataKey="price"
          stroke={isPositive ? "#10b981" : "#ef4444"}
          strokeWidth={2}
          fill={`url(#gradient-${symbol})`}
          dot={false}
          activeDot={{ r: 3, fill: isPositive ? "#10b981" : "#ef4444" }}
        />
      </AreaChart>
    );
  }

  return (
    <div className="flex h-full flex-col bg-gray-950">
      {/* Chart Header */}
      <div className="flex-shrink-0 border-b border-gray-800 px-4 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-white">{symbol}-PERP</span>
            {currentPrice && (
              <span className="text-lg font-bold tabular-nums">
                ${parseFloat(currentPrice).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            )}
            {priceChange !== 0 && (
              <Badge
                variant={isPositive ? "default" : "destructive"}
                className="text-[10px] px-1.5 py-0"
              >
                {isPositive ? "+" : ""}
                {priceChange.toFixed(2)}%
              </Badge>
            )}
            {/* Inline Stats */}
            <div className="hidden lg:flex items-center gap-3 ml-2 text-[11px] text-gray-500">
              {funding && (
                <span>Funding <span className="text-gray-300">{(parseFloat(funding) * 100).toFixed(4)}%</span></span>
              )}
              {volume24h && (
                <span>24h Vol <span className="text-gray-300">${parseFloat(volume24h).toLocaleString()}</span></span>
              )}
              {chartData.length > 0 && (
                <>
                  <span>O <span className="text-gray-300 font-mono">${chartData[chartData.length - 1]?.open.toLocaleString()}</span></span>
                  <span>H <span className="text-emerald-400 font-mono">${chartData[chartData.length - 1]?.high.toLocaleString()}</span></span>
                  <span>L <span className="text-red-400 font-mono">${chartData[chartData.length - 1]?.low.toLocaleString()}</span></span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex items-center justify-between mt-2">
          {/* Chart Type Selector */}
          <div className="flex gap-0.5 rounded-md bg-gray-900 p-0.5">
            {CHART_TYPES.map((ct) => (
              <button
                key={ct.value}
                onClick={() => setChartType(ct.value)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  chartType === ct.value
                    ? "bg-gray-700 text-white"
                    : "text-gray-500 hover:text-gray-300"
                }`}
                title={ct.label}
              >
                <span className="mr-1">{ct.icon}</span>
                {ct.label}
              </button>
            ))}
            <button
              onClick={() => setShowVolume(!showVolume)}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                showVolume
                  ? "bg-gray-700 text-white"
                  : "text-gray-500 hover:text-gray-300"
              }`}
              title="Toggle volume"
            >
              Vol
            </button>
          </div>
          {/* Interval Selector */}
          <div className="flex gap-0.5 rounded-md bg-gray-900 p-0.5">
            {INTERVALS.map((iv) => (
              <button
                key={iv}
                onClick={() => setIntervalState(iv)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                  interval === iv
                    ? "bg-emerald-600 text-white"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                {iv}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart Content — fills all remaining space */}
      <div className="flex-1 flex flex-col px-1 pb-1 min-h-0">
        {loading ? (
          <div className="flex flex-1 items-center justify-center text-muted-foreground">
            Loading chart...
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex flex-1 items-center justify-center text-muted-foreground">
            No chart data available
          </div>
        ) : (
          <>
            <div className={showVolume ? "flex-[4]" : "flex-1"} style={{ minHeight: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                {renderMainChart()}
              </ResponsiveContainer>
            </div>
            {/* Volume Bars */}
            {showVolume && (
              <div className="flex-[1]" style={{ minHeight: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 0, right: 5, bottom: 0, left: 0 }}>
                    <XAxis
                      dataKey="time"
                      tickFormatter={(t) => formatTime(t, interval)}
                      stroke="#4b5563"
                      fontSize={9}
                      tickLine={false}
                      axisLine={false}
                      hide
                    />
                    <YAxis
                      domain={[0, maxVolume * 1.2]}
                      hide
                      width={65}
                      orientation="right"
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelFormatter={(t) => formatTime(t, interval)}
formatter={(value) => [Number(value).toFixed(4), "Volume"]}
                    />
                    <Bar dataKey="volume" isAnimationActive={false} radius={[1, 1, 0, 0]}>
                      {chartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={entry.bullish ? "#10b98140" : "#ef444440"}
                          stroke={entry.bullish ? "#10b981" : "#ef4444"}
                          strokeWidth={0.5}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
