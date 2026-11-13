import { useRef, useState, useEffect } from "react";
import api from "../../../lib/api";

// components
import Box from "../../Common/Box";
import TradeHistoryRow from "./TradeHistoryRow";

// interfaces
interface IHistory {
  id: number;
  type: number;
  time: string;
  weight: number;
  amount: string;
  currency: string;
}

type Props = {
  symbol?: string;
};

const TradeHistory: React.FC<Props> = ({ symbol = "BTC_USDT" }) => {
  const ref = useRef<any>(null);
  const pollingRef = useRef(false);

  const [data, setData] = useState<IHistory[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      if (pollingRef.current) return;
      pollingRef.current = true;
      try {
        const res = await api.get(`/spot/trades/${symbol}`, {
          params: { limit: 12 },
        });
        if (!mounted) return;
        const quoteCurrency = symbol.split("_")[1] || "USDT";
        const trades = Array.isArray(res.data?.trades) ? res.data.trades : [];
        if (!trades.length) {
          setData([]);
          return;
        }

        setData(
          trades.map((item: any, index: number) => ({
            id: index + 1,
            amount: Number(item.price).toFixed(4),
            currency: quoteCurrency,
            weight: Number(item.quantity).toFixed(8),
            time: new Date(item.createdAt).toLocaleTimeString(),
            type: item.takerSide === "BUY" ? 1 : 2,
          }))
        );
      } catch (e) {
        if (!mounted) return;
        setData([]);
      } finally {
        pollingRef.current = false;
      }
    };

    load();
    const timer = window.setInterval(load, 10000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [symbol]);

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <div ref={ref} className="flex flex-center flex-space-between">
          Market history
        </div>
      </div>
      <div className="box-content box-content-height-nobutton">
        <div className="trade-history-row">
          {data && data.length > 0 ? (
            <table>
              <thead>
                <tr>
                  <th className="left no-select">Price</th>
                  <th className="center no-select">Amount</th>
                  <th className="center no-select">Order</th>
                  <th className="right no-select">Time</th>
                </tr>
              </thead>
              <tbody>
                {data.map((item: IHistory) => (
                  <TradeHistoryRow key={item.id.toString()} item={item} />
                ))}
              </tbody>
            </table>
          ) : (
            <div className="box-horizontal-padding box-vertical-padding">
              <p>No live trades yet.</p>
            </div>
          )}
        </div>
      </div>
    </Box>
  );
};

export default TradeHistory;
