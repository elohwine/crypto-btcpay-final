import { useState, useEffect, useRef } from "react";
import ReactApexChart from "react-apexcharts";
import api from "../../../lib/api";
import Box from "../../Common/Box";

interface ISeries {
  series: any;
  options: any;
}

type Props = {
  symbol?: string;
};

const chartOptions = {
  chart: {
    type: "candlestick",
    height: 470,
    toolbar: {
      show: false,
    },
  },
  xaxis: {
    type: "datetime",
  },
  yaxis: {
    tooltip: {
      enabled: true,
    },
  },
};

const CandleStick: React.FC<Props> = ({ symbol = "BTC_USDT" }) => {
  const [state, setState] = useState<ISeries | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const buildCandles = (trades: any[]) => {
      const sorted = [...trades]
        .filter((row) => row?.createdAt && Number.isFinite(Number(row?.price)))
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );

      const buckets = new Map<number, number[]>();
      for (const trade of sorted) {
        const ts = new Date(trade.createdAt).getTime();
        const bucket = Math.floor(ts / 60000) * 60000;
        const existing = buckets.get(bucket) || [];
        existing.push(Number(trade.price));
        buckets.set(bucket, existing);
      }

      const candleData = Array.from(buckets.entries())
        .sort((a, b) => a[0] - b[0])
        .slice(-60)
        .map(([bucket, prices]) => ({
          x: new Date(bucket),
          y: [
            prices[0],
            Math.max(...prices),
            Math.min(...prices),
            prices[prices.length - 1],
          ],
        }));

      return candleData;
    };

    const load = async () => {
      if (!hasLoadedRef.current) {
        setLoading(true);
      }
      try {
        const res = await api.get(`/spot/trades/${symbol}`, {
          params: { limit: 400 },
        });
        if (!mounted) return;
        const trades = Array.isArray(res.data?.trades) ? res.data.trades : [];
        const candles = buildCandles(trades);
        if (!candles.length) {
          setState(null);
          hasLoadedRef.current = true;
          return;
        }
        setState({
          series: [{ data: candles }],
          options: chartOptions,
        });
        hasLoadedRef.current = true;
      } catch {
        if (!mounted) return;
        setState(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, [symbol]);

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        Market history
      </div>
      <div className="box-content box-content-height-nobutton">
        {loading ? (
          <div className="box-horizontal-padding box-vertical-padding">
            <p>Loading live candles...</p>
          </div>
        ) : state ? (
          <ReactApexChart
            height={470}
            type="candlestick"
            series={state.series}
            options={state.options}
          />
        ) : (
          <div className="box-horizontal-padding box-vertical-padding">
            <p>No live candle data yet.</p>
          </div>
        )}
      </div>
    </Box>
  );
};

export default CandleStick;
