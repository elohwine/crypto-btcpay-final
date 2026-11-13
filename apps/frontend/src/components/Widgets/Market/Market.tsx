import { useMemo, useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import api from "../../../lib/api";
import Box from "../../Common/Box";
import MarketRow from "./MarketRow";

interface ICrypto {
  id: number;
  symbol?: string;
  name: string;
  icon: string;
  date: string;
  amount: string;
  change: string;
  high: string;
  low: string;
  volume: string;
  status: number;
  currency: string;
  lineChartData: number[];
  selected?: boolean;
  actionLabel: string;
}

type Props = {
  activeSymbol?: string;
  onSelectSymbol?: (symbol: string) => void;
};

const tokenIcon = (symbol: string, color: string) => {
  const label = symbol.slice(0, 3).toUpperCase();
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${color}" />
        <stop offset="100%" stop-color="#0f172a" />
      </linearGradient>
    </defs>
    <circle cx="48" cy="48" r="46" fill="url(#g)" />
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Poppins, Arial" font-size="28" font-weight="700" fill="#ffffff">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const symbolColor: Record<string, string> = {
  BTC: "#f7931a",
  ETH: "#627eea",
  ADA: "#2563eb",
  TRX: "#ef4444",
  USDT: "#22c55e",
};

const Market: React.FC<Props> = ({ activeSymbol = "BTC_USDT", onSelectSymbol }) => {
  const [data, setData] = useState<ICrypto[]>([]);
  const [searchValue, setSearchValue] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const hasLoadedRef = useRef(false);
  const pollingRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (pollingRef.current) return;
      pollingRef.current = true;
      if (!hasLoadedRef.current) {
        setLoading(true);
      }
      try {
        const marketsRes = await api.get("/spot/markets", {
          params: { includeOrderBookTop: "true" },
        });
        if (!mounted) return;

        const rows = Array.isArray(marketsRes.data) ? marketsRes.data : [];
        const mapped: ICrypto[] = rows.map((row: any, idx: number) => {
          const symbol = String(row.symbol || "BTC_USDT");
          const [base = "BTC", quote = "USDT"] = symbol.split("_");
          const marketPrice = Number(row.lastPrice || 0);
          const spread = Number(row.spread || 0);
          const changePercent = Number(row.changePercent || 0);

          return {
            id: idx + 1,
            symbol,
            name: `${base}/${quote}`,
            icon: tokenIcon(base, symbolColor[base] || "#2563eb"),
            date: row.lastTradeAt || "Live",
            amount: marketPrice > 0 ? marketPrice.toFixed(4) : "--",
            currency: quote,
            change: `${changePercent >= 0 ? "+" : ""}${changePercent.toFixed(2)}%`,
            high: Number(row.high24h || 0) > 0 ? Number(row.high24h).toFixed(4) : "--",
            low: Number(row.low24h || 0) > 0 ? Number(row.low24h).toFixed(4) : "--",
            volume: Number(row.volume24h || 0) > 0 ? Number(row.volume24h).toFixed(4) : "--",
            lineChartData: [],
            status: spread > 0 ? 2 : 1,
            selected: symbol === activeSymbol,
            actionLabel: "Trade",
          };
        });

        setData(mapped);
        hasLoadedRef.current = true;
      } catch {
        if (!mounted) return;
        setData([]);
      } finally {
        pollingRef.current = false;
        if (mounted) setLoading(false);
      }
    };

    load();
    const timer = window.setInterval(load, 10000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [activeSymbol]);

  const filteredData = useMemo(() => {
    const query = searchValue.trim().toUpperCase();
    return data.filter((item) => {
      const symbol = String(item.symbol || item.name || "").toUpperCase();
      const matchesSearch = !query || symbol.includes(query);
      return matchesSearch;
    });
  }, [data, searchValue]);

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <div className="flex flex-center flex-space-between" style={{ gap: 12 }}>
          <strong>Markets</strong>
          <input
            type="text"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Search"
            aria-label="Search markets"
            style={{
              minWidth: 120,
              padding: "6px 10px",
              borderRadius: 8,
              border: "1px solid var(--border, rgba(0,0,0,0.12))",
              background: "var(--bg, transparent)",
              color: "var(--text)",
            }}
          />
        </div>
        <div style={{ marginTop: 12, fontSize: 12, color: "var(--muted)" }}>Live spot pairs from configured markets</div>
      </div>
      <div className="box-content box-content-height">
        {loading ? (
          <div className="box-horizontal-padding box-vertical-padding">
            <p>Loading live markets...</p>
          </div>
        ) : filteredData.length > 0 ? (
          filteredData.map((item) => (
            <MarketRow key={item.id.toString()} item={item} onSelect={onSelectSymbol} />
          ))
        ) : (
          <div className="box-horizontal-padding box-vertical-padding">
            <p>No live markets available.</p>
          </div>
        )}
      </div>
      <div className="box-button box-vertical-padding box-horizontal-padding spot-market-footer-cta">
        <Link
          to="/capital"
          className="button button-purple button-medium button-block"
        >
          See more
          <i className="material-icons button-icon-right">chevron_right</i>
        </Link>
      </div>
    </Box>
  );
};

export default Market;
