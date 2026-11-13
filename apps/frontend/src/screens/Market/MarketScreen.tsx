import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Badge,
  Box as MantineBox,
  Button,
  Card,
  Drawer,
  Grid,
  Group,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  Title,
} from "@mantine/core";
import api from "../../lib/api";
import MainLayout from "../../layouts/MainLayout";
import Header from "../../components/Header/Header";
import Market from "../../components/Widgets/Market/Market";
import OrderBook from "../../components/Widgets/OrderBook/OrderBook";
import BuySell from "../../components/Widgets/BuySell/BuySell";
import BuyOrders from "../../components/Widgets/BuyOrders/BuyOrders";
import SellOrders from "../../components/Widgets/SellOrders/SellOrders";
import TradeHistory from "../../components/Widgets/TradeHistory/TradeHistory";
import OpenOrders from "../../components/Widgets/OpenOrders/OpenOrders";
import CoinVertical from "../../components/Widgets/Coin/CoinVertical";
import CandleStick from "../../components/Widgets/CandleStick/CandleStick";
import BankProcess from "../../components/Widgets/BankProcess/BankProcess";

interface ICrypto {
  id: number;
  name: string;
  icon: string;
  symbol: string;
  weight: string;
  amount: string;
  change: string;
  currency: string;
  exchange: string;
  description: string;
  financialRate: string;
  high24h?: string;
  low24h?: string;
  volume24h?: string;
  turnover24h?: string;
}

const DEFAULT_SYMBOL = "BTC_USDT";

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
};

const coinDataForSymbol = (symbol: string): ICrypto => {
  const normalized = String(symbol || DEFAULT_SYMBOL).toUpperCase().replace("/", "_");
  const [base = "BTC", quote = "USDT"] = normalized.split("_");
  return {
    id: 1,
    name: base === "BTC" ? "Bitcoin" : base,
    symbol: base,
    change: "--",
    currency: quote,
    exchange: `${base}/${quote}`,
    weight: "-- / --",
    financialRate: "Waiting for market data",
    icon: tokenIcon(base, symbolColor[base] || "#2563eb"),
    amount: "--",
    description: `Live spot terminal for ${base}/${quote} with order book, recent trades, and direct account funding.`,
    high24h: "--",
    low24h: "--",
    volume24h: "--",
    turnover24h: "--",
  };
};

const MarketScreen: React.FC = () => {
  const params = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSymbolRaw = String(
    params.symbol || searchParams.get("symbol") || DEFAULT_SYMBOL
  )
    .toUpperCase()
    .replace("/", "_");
  const requestedSymbol = requestedSymbolRaw;
  const isTradeEnabled = requestedSymbol === DEFAULT_SYMBOL;
  const [activeSymbol, setActiveSymbol] = useState<string>(requestedSymbol);
  const [coinInfo, setCoinInfo] = useState<ICrypto | null>(null);
  const [fundingOpen, setFundingOpen] = useState(false);
  const pollingRef = useRef(false);
  const resolvedMarketPrice =
    coinInfo && Number.isFinite(Number(coinInfo.amount))
      ? Number(coinInfo.amount)
      : null;

  useEffect(() => {
    if (!isTradeEnabled) {
      navigate(`/trade/${DEFAULT_SYMBOL}`, { replace: true });
      return;
    }
    setActiveSymbol(requestedSymbol);
  }, [requestedSymbol, isTradeEnabled, navigate]);

  useEffect(() => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("symbol", activeSymbol);
        return next;
      },
      { replace: true }
    );
  }, [activeSymbol, setSearchParams]);

  useEffect(() => {
    let mounted = true;

    const marketDescriptions: Record<string, string> = {
      BTC_USDT:
        "BTC/USDT remains the primary copy-trading pair. Deposits credit your USDT balance after confirmation, and realized PnL is reflected through spot fills.",
    };

    const load = async () => {
      if (pollingRef.current) return;
      pollingRef.current = true;
      try {
        const [marketsRes, tradesRes] = await Promise.all([
          api.get("/spot/markets", {
            params: { includeOrderBookTop: "true" },
          }),
          api.get(`/spot/trades/${activeSymbol}`, { params: { limit: 1 } }),
        ]);
        if (!mounted) return;
        const rows = Array.isArray(marketsRes.data) ? marketsRes.data : [];
        const market = rows.find((row: any) => row.symbol === activeSymbol);
        if (!market) {
          setCoinInfo(coinDataForSymbol(activeSymbol));
          return;
        }

        const latestTrade = Array.isArray(tradesRes.data?.trades)
          ? tradesRes.data.trades[0]
          : null;
        const marketLastPrice = Number(market.lastPrice || 0);
        const tradeLastPrice = Number(latestTrade?.price || 0);
        const lastPrice =
          marketLastPrice > 0
            ? marketLastPrice
            : tradeLastPrice > 0
            ? tradeLastPrice
            : 0;
        const bestBid = Number(market.bestBid || 0);
        const bestAsk = Number(market.bestAsk || 0);
        const spread = bestBid && bestAsk ? bestAsk - bestBid : Number(market.spread || 0);
        const high24h = Number(market.high24h || 0);
        const low24h = Number(market.low24h || 0);
        const volume24h = Number(market.volume24h || 0);
        const turnover24h = volume24h > 0 && lastPrice > 0 ? volume24h * lastPrice : 0;
        const lastTradeTimestamp =
          market.lastTradeAt || latestTrade?.createdAt || null;
        const [base = "BTC", quote = "USDT"] = activeSymbol.split("_");

        setCoinInfo({
          id: 1,
          name: base === "BTC" ? "Bitcoin" : base,
          symbol: base,
          currency: quote,
          exchange: `${base}/${quote}`,
          amount: lastPrice > 0 ? lastPrice.toFixed(4) : "--",
          change: spread ? `${spread >= 0 ? "+" : ""}${spread.toFixed(4)}` : "--",
          weight:
            bestBid && bestAsk
              ? `${bestBid.toFixed(2)} / ${bestAsk.toFixed(2)}`
              : "-- / --",
          financialRate: lastTradeTimestamp
            ? `Last trade ${new Date(lastTradeTimestamp).toLocaleTimeString()}`
            : "No trades yet",
          description:
            marketDescriptions[activeSymbol] ||
            `${base}/${quote} uses the same live spot stack, funding flow, and open-order management as the flagship pair.`,
          icon: tokenIcon(base, symbolColor[base] || "#2563eb"),
          high24h: high24h > 0 ? high24h.toFixed(4) : "--",
          low24h: low24h > 0 ? low24h.toFixed(4) : "--",
          volume24h: volume24h > 0 ? volume24h.toFixed(4) : "--",
          turnover24h: turnover24h > 0 ? turnover24h.toFixed(2) : "--",
        });
      } catch {
        if (!mounted) return;
        setCoinInfo(coinDataForSymbol(activeSymbol));
      } finally {
        pollingRef.current = false;
      }
    };

    load();
    const timer = window.setInterval(load, 12000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [activeSymbol]);

  return (
    <MainLayout>
      <div className="content spot-screen-shell">
        <Header title="Spot" />

        {coinInfo && (
          <Card className="spot-hero-card" radius="xl" p="xl" mb="lg">
            <Group justify="space-between" align="flex-start" gap="lg">
              <div>
                <Badge color="blue" variant="light" mb="sm">
                  Spot terminal
                </Badge>
                <Title order={2} className="spot-hero-title">
                  {coinInfo.exchange}
                </Title>
                <Text className="spot-hero-price">
                  {coinInfo.amount} {coinInfo.currency}
                </Text>
                <Text className="spot-hero-copy">{coinInfo.description}</Text>
              </div>
              <Group gap="sm">
                <Button radius="xl" onClick={() => setFundingOpen(true)}>
                  Fund account
                </Button>
                <Badge radius="xl" color="orange" variant="light">
                  Copy trading: BTC/USDT
                </Badge>
              </Group>
            </Group>

            <SimpleGrid cols={{ base: 2, md: 6 }} mt="xl" spacing="sm">
              <Card className="spot-stat-card" radius="lg" p="md">
                <Text size="xs" c="dimmed">Spread</Text>
                <Text fw={700}>{coinInfo.change}</Text>
              </Card>
              <Card className="spot-stat-card" radius="lg" p="md">
                <Text size="xs" c="dimmed">Bid / Ask</Text>
                <Text fw={700}>{coinInfo.weight}</Text>
              </Card>
              <Card className="spot-stat-card" radius="lg" p="md">
                <Text size="xs" c="dimmed">24h High</Text>
                <Text fw={700}>{coinInfo.high24h}</Text>
              </Card>
              <Card className="spot-stat-card" radius="lg" p="md">
                <Text size="xs" c="dimmed">24h Low</Text>
                <Text fw={700}>{coinInfo.low24h}</Text>
              </Card>
              <Card className="spot-stat-card" radius="lg" p="md">
                <Text size="xs" c="dimmed">24h Vol</Text>
                <Text fw={700}>{coinInfo.volume24h}</Text>
              </Card>
              <Card className="spot-stat-card" radius="lg" p="md">
                <Text size="xs" c="dimmed">24h Turnover</Text>
                <Text fw={700}>{coinInfo.turnover24h}</Text>
              </Card>
            </SimpleGrid>
          </Card>
        )}

        <Grid gutter="lg" align="stretch">
          <Grid.Col span={{ base: 12, lg: 3 }}>
            <Stack gap="lg">
              <Market activeSymbol={activeSymbol} onSelectSymbol={setActiveSymbol} />
              {coinInfo && <CoinVertical item={coinInfo} />}
            </Stack>
          </Grid.Col>

          <Grid.Col span={{ base: 12, lg: 6 }}>
            <Stack gap="lg">
              <Card className="spot-panel-card" radius="xl" p="sm">
                <CandleStick symbol={activeSymbol} />
              </Card>

              <Card className="spot-panel-card" radius="xl" p="sm">
                <Tabs defaultValue="orderbook" color="blue">
                  <Tabs.List>
                    <Tabs.Tab value="orderbook">Order Book</Tabs.Tab>
                    <Tabs.Tab value="trades">Recent Trades</Tabs.Tab>
                  </Tabs.List>
                  <Tabs.Panel value="orderbook" pt="md">
                    <OrderBook symbol={activeSymbol} />
                  </Tabs.Panel>
                  <Tabs.Panel value="trades" pt="md">
                    <TradeHistory symbol={activeSymbol} />
                  </Tabs.Panel>
                </Tabs>
              </Card>
            </Stack>
          </Grid.Col>

          <Grid.Col span={{ base: 12, lg: 3 }}>
            <Stack gap="lg">
              <BuySell symbol={activeSymbol} marketPrice={resolvedMarketPrice} />
              <OpenOrders symbol={activeSymbol} compact />
              <Card className="spot-funding-card" radius="xl" p="lg">
                <Text fw={700} size="lg">Funding</Text>
                <Text size="sm" c="dimmed" mt="xs">
                  Add USDT from any wallet or exchange. Confirmed deposits and trade fills update this spot balance.
                </Text>
                <Button fullWidth mt="md" radius="xl" onClick={() => setFundingOpen(true)}>
                  Open funding panel
                </Button>
              </Card>
            </Stack>
          </Grid.Col>
        </Grid>

        <Drawer
          opened={fundingOpen}
          onClose={() => setFundingOpen(false)}
          position="right"
          size="xl"
          title="Fund your spot account"
        >
          <MantineBox pb="xl">
            <BankProcess />
          </MantineBox>
        </Drawer>
      </div>
    </MainLayout>
  );
};

export default MarketScreen;
