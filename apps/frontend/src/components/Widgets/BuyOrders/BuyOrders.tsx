import { useState, useEffect } from "react";
import api from "../../../lib/api";

// components
import Box from "../../Common/Box";
import BuyOrdersRow from "./BuyOrdersRow";

// interfaces
interface IPriceList {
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

const BuyOrders: React.FC<Props> = ({ symbol = "BTC_USDT" }) => {
  const [data, setData] = useState<IPriceList[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await api.get(`/spot/orderbook/${symbol}`, {
          params: { depth: 12 },
        });
        if (!mounted) return;
        const quoteCurrency = symbol.split("_")[1] || "USDT";
        const bids = Array.isArray(res.data?.bids) ? res.data.bids : [];
        if (!bids.length) {
          setData([]);
          return;
        }

        setData(
          bids.map((item: any, index: number) => ({
            id: index + 1,
            price: Number(item.price).toFixed(4),
            amount: Number(item.quantity).toFixed(8),
            total: Number(Number(item.price) * Number(item.quantity)).toFixed(4),
            currency: quoteCurrency,
            type: 1,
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
          <p>Buy orders</p>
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
                {data.map((item: IPriceList) => (
                  <BuyOrdersRow key={item.id.toString()} item={item} />
                ))}
              </tbody>
            </table>
          ) : (
            <div className="box-horizontal-padding box-vertical-padding">
              <p>No live buy orders yet.</p>
            </div>
          )}
        </div>
      </div>
    </Box>
  );
};

export default BuyOrders;
