import { useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../../../lib/api";
import { useAuth } from "../../../lib/auth";

// components
import Box from "../../Common/Box";
import MyAssetsRow from "./MyAssetsRow";
import { Button } from "@mantine/core";
import { useAppTheme } from "../../../lib/themeUtils";
import { notify } from "../../../ui/notifications/notify";

const ThemeBuy: React.FC = () => {
  const { primary, contrast } = useAppTheme();
  return (
    <Button
      component={Link}
      to="/"
      size="xs"
      style={{ background: primary, color: contrast, borderColor: primary }}
    >
      Buy crypto
    </Button>
  );
};

// interfaces
interface ICrypto {
  id: number;
  name: string;
  icon: string;
  symbol: string;
  amount: string;
  change: string;
  status: number;
  currency: string;
  changePeriod: string;
  barChartData: number[];
  lineChartData: number[];
}

const MyAssets: React.FC = () => {
  const { user } = useAuth();
  const ref = useRef<any>(null);

  const [data, setData] = useState<ICrypto[]>([]);

  useEffect(() => {
    let mounted = true;
    const iconByCurrency: Record<string, string> = {
      BTC: "https://icons.iconarchive.com/icons/cjdowner/cryptocurrency-flat/256/Bitcoin-BTC-icon.png",
      ETH: "https://icons.iconarchive.com/icons/cjdowner/cryptocurrency-flat/1024/Ethereum-ETH-icon.png",
      USDT: "https://icons.iconarchive.com/icons/cjdowner/cryptocurrency-flat/1024/Tether-USDT-icon.png",
      TRX: "https://icons.iconarchive.com/icons/cjdowner/cryptocurrency-flat/1024/Tron-TRX-icon.png",
    };

    const load = async () => {
      if (!user?.id) {
        setData([]);
        return;
      }
      try {
        const res = await api.get("/spot/balances/me");
        if (!mounted) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        if (!rows.length) {
          setData([]);
          return;
        }

        const mapped: ICrypto[] = rows.map((row: any, index: number) => {
          const available = Number(row.available || 0);
          const locked = Number(row.locked || 0);
          const currency = String(row.currency || "USDT").toUpperCase();
          return {
            id: index + 1,
            name: currency === "USDT" ? "Tether" : currency,
            symbol: currency,
            icon: iconByCurrency[currency] || iconByCurrency.USDT,
            amount: available.toFixed(currency === "USDT" ? 4 : 8),
            currency,
            change: `Locked ${locked.toFixed(currency === "USDT" ? 4 : 8)}`,
            changePeriod: "spot",
            barChartData: [available, available + locked, Math.max(available - locked, 0), available, locked],
            lineChartData: [available, available + 0.1, available + locked, available, Math.max(available - 0.1, 0)],
            status: available >= locked ? 1 : 2,
          };
        });

        setData(mapped);
      } catch (error: any) {
        if (!mounted) return;
        if (error?.response?.status !== 401) {
          notify.error("Failed to load spot assets");
        }
        setData([]);
      }
    };

    load();
    const timer = window.setInterval(load, 5000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [user?.id]);

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <div className="flex flex-center flex-space-between">
          <p style={{ color: "var(--text)", fontWeight: 600 }}>My assets</p>
          <div ref={ref}>
            <ThemeBuy />
          </div>
        </div>
      </div>
      <div className="box-content">
        {!user?.id ? (
          <div className="box-horizontal-padding box-vertical-padding">
            <p>Sign in to view funded spot balances.</p>
            <ThemeBuy />
          </div>
        ) : data && data.length > 0 ? (
          data.map((item) => (
            <MyAssetsRow key={item.id.toString()} item={item} />
          ))
        ) : (
          <div className="box-horizontal-padding box-vertical-padding">
            <p>No funded spot balances yet.</p>
            <ThemeBuy />
          </div>
        )}
      </div>
    </Box>
  );
};

export default MyAssets;
