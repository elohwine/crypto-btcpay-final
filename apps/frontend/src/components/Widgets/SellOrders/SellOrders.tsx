import { useState, useEffect } from "react";
import api from "../../../lib/api";

// components
import Box from "../../Common/Box";
import SellOrdersRow from "./SellOrdersRow";

// interfaces
interface IOrder {
  id: number;
  type: number;
  price: string;
  total: string;
  amount: string;
  currency: string;
}

type Props = {
  symbol?: string;
};

const SellOrders: React.FC<Props> = ({ symbol = "BTC_USDT" }) => {
  const [data, setData] = useState<IOrder[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await api.get(`/spot/orderbook/${symbol}`, {
          params: { depth: 12 },
        });
        if (!mounted) return;
        const quoteCurrency = symbol.split("_")[1] || "USDT";
        const asks = Array.isArray(res.data?.asks) ? res.data.asks : [];
        if (!asks.length) {
          setData([]);
          return;
        }

        setData(
          asks.map((item: any, index: number) => ({
            id: index + 1,
            price: Number(item.price).toFixed(4),
            amount: Number(item.quantity).toFixed(8),
            total: Number(Number(item.price) * Number(item.quantity)).toFixed(4),
            currency: quoteCurrency,
            type: 2,
          }))
        );
      } catch (e) {
        if (!mounted) return;
        setData([]);
      }
    };

    load();
    const timer = window.setInterval(load, 5000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [symbol]);

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <div className="flex flex-center flex-space-between">
          <p>Sell orders</p>
        </div>
      </div>
      <div className="box-content box-content-height-nobutton">
        <div className="orders-row">
          {data && data.length > 0 ? (
            <table>
              <thead>
                <tr>
                  <th className="left no-select">Price</th>
                  <th className="center no-select">Amount</th>
                  <th className="right no-select">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.map((item: IOrder) => (
                  <SellOrdersRow key={item.id.toString()} item={item} />
                ))}
              </tbody>
            </table>
          ) : (
            <div className="box-horizontal-padding box-vertical-padding">
              <p>No live sell orders yet.</p>
            </div>
          )}
        </div>
      </div>
    </Box>
  );
};

export default SellOrders;
