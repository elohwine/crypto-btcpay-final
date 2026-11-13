import React, { useEffect, useRef, useState } from "react";
import api from "../../../lib/api";
import { Loader, Text, Group, Stack, Card } from "@mantine/core";
import Box from "../../Common/Box";

type OrderBookLevel = {
  price: number;
  size: number;
  total: number;
};

type Props = {
  symbol?: string;
};

const OrderBook: React.FC<Props> = ({ symbol = "BTC_USDT" }) => {
  const [bids, setBids] = useState<OrderBookLevel[]>([]);
  const [asks, setAsks] = useState<OrderBookLevel[]>([]);
  const [loading, setLoading] = useState(false);
  const [maxSize, setMaxSize] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const loadOrderBook = async () => {
      if (document.visibilityState === "hidden") return;
      if (inFlightRef.current) return;
      if (!hasLoaded) {
        setLoading(true);
      }
      inFlightRef.current = true;
      try {
        const res = await api.get(`/spot/orderbook/${symbol}`, {
          params: { depth: 10 },
        });

        if (!mounted) return;

        const data = res.data || {};
        const bidRows = Array.isArray(data.bids) ? data.bids : [];
        const askRows = Array.isArray(data.asks) ? data.asks : [];

        const bidLevels: OrderBookLevel[] = bidRows.slice(0, 10).map((item: any) => {
          const price = Number(item[0] ?? item.price ?? 0);
          const size = Number(item[1] ?? item.quantity ?? item.size ?? 0);
          return { price, size, total: price * size };
        });
        // #region agent log
        const sample = bidRows[0];
        fetch('http://127.0.0.1:7374/ingest/a2bc4807-abe3-41f5-8205-2f07fd27e9ea',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c6170'},body:JSON.stringify({sessionId:'0c6170',hypothesisId:'F',location:'OrderBook.tsx:map',message:'order book size mapping',data:{rawKeys:sample&&typeof sample==='object'?Object.keys(sample):typeof sample,rawQuantity:sample?.quantity??null,rawSize:sample?.size??null,parsedSize:bidLevels[0]?.size??null,parsedTotal:bidLevels[0]?.total??null},timestamp:Date.now()})}).catch(()=>{});
        // #endregion

        const askLevels: OrderBookLevel[] = askRows.slice(0, 10).map((item: any) => {
          const price = Number(item[0] ?? item.price ?? 0);
          const size = Number(item[1] ?? item.quantity ?? item.size ?? 0);
          return { price, size, total: price * size };
        });

        setBids(bidLevels);
        setAsks(askLevels);
        setHasLoaded(true);

        const allSizes = [...bidLevels, ...askLevels].map((l) => l.size);
        const max = allSizes.length > 0 ? Math.max(...allSizes) : 0;
        setMaxSize(max);
      } catch {
        setBids([]);
        setAsks([]);
        setMaxSize(0);
      } finally {
        inFlightRef.current = false;
        if (!hasLoaded) {
          setLoading(false);
        }
      }
    };

    loadOrderBook();
    const timer = window.setInterval(loadOrderBook, 6000);
    return () => window.clearInterval(timer);
  }, [symbol, hasLoaded]);

  const [base, quote] = symbol.split("_");

  const OrderBookRow: React.FC<{ level: OrderBookLevel; side: "BID" | "ASK" }> = ({
    level,
    side,
  }) => {
    const barWidth = maxSize > 0 ? (level.size / maxSize) * 100 : 0;
    const barColor =
      side === "BID"
        ? "color-mix(in srgb, var(--success, #16a34a) 24%, transparent)"
        : "color-mix(in srgb, var(--danger, #dc2626) 24%, transparent)";
    const textColor = side === "BID" ? "var(--success, #16a34a)" : "var(--danger, #dc2626)";

    return (
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "6px 8px",
          fontSize: "0.85rem",
          position: "relative",
          borderBottom: "1px solid var(--surface-border, #ebebeb)",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            height: "100%",
            width: `${barWidth}%`,
            backgroundColor: barColor,
            zIndex: 0,
          }}
        />
        <div style={{ position: "relative", zIndex: 1, display: "flex", gap: "12px", width: "100%" }}>
          <span style={{ color: textColor, fontWeight: 600, minWidth: "80px" }}>
            {level.price.toFixed(2)}
          </span>
          <span style={{ color: "var(--text, #333)", minWidth: "80px" }}>
            {level.size.toFixed(8)}
          </span>
          <span style={{ color: "var(--muted, #999)", textAlign: "right", flex: 1 }}>
            {level.total.toFixed(2)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <p>Order Book – Top 10 Levels</p>
      </div>

      {loading && bids.length === 0 && asks.length === 0 ? (
        <div style={{ padding: "20px", textAlign: "center" }}>
          <Loader size="sm" />
        </div>
      ) : (
        <div className="box-content box-content-height-nobutton">
          <div style={{ fontSize: "0.75rem", padding: "8px", backgroundColor: "var(--surface-hover, #f5f5f5)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: "4px", borderBottom: "1px solid var(--surface-border)" }}>
              <span style={{ fontWeight: 700, minWidth: "80px" }}>Price ({quote})</span>
              <span style={{ fontWeight: 700, minWidth: "80px" }}>Size ({base})</span>
              <span style={{ fontWeight: 700, textAlign: "right", flex: 1 }}>Total ({quote})</span>
            </div>
          </div>

          {/* Asks (red, lowest prices first) */}
          <div style={{ borderBottom: "2px solid var(--primary, #3a38a7)" }}>
            {asks.length > 0 ? (
              asks.map((level, idx) => (
                <OrderBookRow key={`ask-${idx}`} level={level} side="ASK" />
              ))
            ) : (
              <div style={{ padding: "12px", textAlign: "center", color: "var(--muted)" }}>
                No sell orders
              </div>
            )}
          </div>

          {/* Bids (green, highest prices first) */}
          <div>
            {bids.length > 0 ? (
              bids.map((level, idx) => (
                <OrderBookRow key={`bid-${idx}`} level={level} side="BID" />
              ))
            ) : (
              <div style={{ padding: "12px", textAlign: "center", color: "var(--muted)" }}>
                No buy orders
              </div>
            )}
          </div>

          <div style={{ padding: "8px", fontSize: "0.75rem", color: "var(--muted, #999)", textAlign: "center", borderTop: "1px solid var(--surface-border)" }}>
            Updates every 6 seconds
          </div>
        </div>
      )}
    </Box>
  );
};

export default OrderBook;
