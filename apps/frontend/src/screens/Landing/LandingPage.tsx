import React, { useEffect, useMemo, useState } from "react";
import {
  AspectRatio,
  AppShell,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Grid,
  Group,
  Image,
  SimpleGrid,
  Stack,
  Text,
  Title,
  useMantineTheme,
} from "@mantine/core";
import { Link } from "react-router-dom";
import { IconChartLine, IconShield, IconTrendingUp, IconWallet } from "@tabler/icons-react";
import api from "../../lib/api";
import ThemeSwitch from "../../components/ThemeSwitch/ThemeSwitch";
import { useMantineColorScheme } from "../../lib/themeUtils";

type MarketRow = {
  symbol: string;
  lastPrice?: number | string | null;
  lastTradeAt?: string | null;
  bestBid?: number | string | null;
  bestAsk?: number | string | null;
  spread?: number | string | null;
};

type Announcement = {
  title: string;
  date: string;
  body: string;
};

const announcements: Announcement[] = [
  {
    title: "USDT deposits are open",
    date: "2026-10-08",
    body:
      "Send USDT from Binance, OKX, MEXC, or any wallet on TRC20 or BEP20. Confirmed transfers land in your earnings balance.",
  },
  {
    title: "BTC/USDT copy trading",
    date: "2026-10-08",
    body:
      "Trade Now opens the BTC/USDT copy-trading terminal. Other pairs stay visible and are marked coming soon.",
  },
  {
    title: "Earnings drop twice a day",
    date: "2026-10-08",
    body:
      "Compounding profit is added at 07:00 and 15:00 UTC. The home countdown shows when the next session is paid.",
  },
];

const featureCards = [
  {
    title: "BTC/USDT copy trading",
    body: "The live terminal shows the BTC/USDT order book, recent trades, and a direct place-order form.",
    icon: IconChartLine,
  },
  {
    title: "USDT from any wallet",
    body: "Deposit from an exchange or a personal wallet. Paste a transaction id if you already sent it.",
    icon: IconWallet,
  },
  {
    title: "Account security",
    body: "Sign-in protects balances, withdrawals, and the compounding account.",
    icon: IconShield,
  },
  {
    title: "Twice-daily earnings",
    body: "Move USDT into compounding and each session profit is added to your earnings balance.",
    icon: IconTrendingUp,
  },
];

const marketTabs = [
  { key: "hot", label: "Hot List" },
  { key: "value", label: "Market Value" },
  { key: "gainers", label: "Top Gainers" },
] as const;

const pageImages = {
  hero:
    "https://images.pexels.com/photos/39449170/pexels-photo-39449170.jpeg?auto=compress&cs=tinysrgb&w=1600",
  marketPanel:
    "https://images.pexels.com/photos/38375328/pexels-photo-38375328.jpeg?auto=compress&cs=tinysrgb&w=1400",
  sectionChart:
    "https://images.pexels.com/photos/10628032/pexels-photo-10628032.png?auto=compress&cs=tinysrgb&w=1200",
};

const LandingPage: React.FC = () => {
  const theme = useMantineTheme();
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === "dark";
  const primary = theme.colors[theme.primaryColor][isDark ? 5 : 6];
  const primaryDeep = theme.colors[theme.primaryColor][isDark ? 7 : 8];
  const pageBg = isDark ? "var(--bg, #0f172a)" : "var(--bg, #f8fafc)";
  const surface = isDark ? "rgba(15,23,42,0.72)" : "rgba(255,255,255,0.92)";
  const surfaceSoft = isDark ? "rgba(15,23,42,0.48)" : "rgba(255,255,255,0.72)";
  const textPrimary = isDark ? "#f8fafc" : "#0f172a";
  const textMuted = isDark ? "rgba(248,250,252,0.72)" : "#475569";
  const statCard = {
    background: isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.92)",
    border: `1px solid ${isDark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.12)"}`,
  };
  const marketCard = {
    background: isDark ? "rgba(15,23,42,0.55)" : "#f8fafc",
    border: `1px solid ${isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.10)"}`,
  };
  const [marketRows, setMarketRows] = useState<MarketRow[]>([]);
  const [activeTab, setActiveTab] = useState<(typeof marketTabs)[number]["key"]>("hot");

  useEffect(() => {
    let mounted = true;

    const loadMarkets = async () => {
      try {
        const response = await api.get("/spot/markets", {
          params: { includeOrderBookTop: "true" },
        });
        if (!mounted) return;
        setMarketRows(Array.isArray(response.data) ? response.data : []);
      } catch {
        if (!mounted) return;
        setMarketRows([
          { symbol: "BTC_USDT", lastPrice: null, lastTradeAt: null },
          { symbol: "ETH_USDT", lastPrice: null, lastTradeAt: null },
          { symbol: "TRX_USDT", lastPrice: null, lastTradeAt: null },
        ]);
      }
    };

    loadMarkets();
    const timer = window.setInterval(loadMarkets, 5000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  const selectedMarkets = useMemo(() => {
    const rows = [...marketRows];
    const byPrice = rows.sort((left, right) => Number(right.lastPrice || 0) - Number(left.lastPrice || 0));
    if (activeTab === "value") return byPrice;
    if (activeTab === "gainers") {
      return rows.sort((left, right) => Number(right.spread || 0) - Number(left.spread || 0));
    }
    return rows.sort((left, right) => Number(right.lastTradeAt ? new Date(right.lastTradeAt).getTime() : 0) - Number(left.lastTradeAt ? new Date(left.lastTradeAt).getTime() : 0));
  }, [activeTab, marketRows]);

  const heroMarkets = selectedMarkets.slice(0, 5);
  const marketSummary = heroMarkets.length || 3;

  return (
    <AppShell padding={0}>
      <Box
        py="sm"
        px="lg"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: isDark ? "rgba(2,6,23,0.8)" : "rgba(255,255,255,0.9)",
          backdropFilter: "blur(14px)",
          borderBottom: "1px solid var(--surface-border, rgba(148,163,184,0.22))",
        }}
      >
        <Container size="xl">
          <Group justify="space-between" align="center" wrap="wrap">
            <Stack gap={0}>
              <Text fw={700} size="sm" tt="uppercase" style={{ letterSpacing: "0.12em", color: primary }}>
                Magnum
              </Text>
              <Text size="xs" c="dimmed">
                Live BTC/USDT market terminal
              </Text>
            </Stack>
            <ThemeSwitch />
          </Group>
        </Container>
      </Box>

      <Box
        py={72}
        style={{
          background: isDark
            ? "linear-gradient(180deg, rgba(16,24,40,0.96) 0%, rgba(15,23,42,0.88) 100%)"
            : "linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)",
          color: textPrimary,
        }}
      >
        <Container size="xl">
          <Grid align="center" gutter={36}>
            <Grid.Col span={{ base: 12, md: 7 }}>
              <Badge variant="light" color="blue" size="lg" mb="md">
                Spot Trading Platform
              </Badge>
              <Title order={1} style={{ fontSize: "clamp(2rem, 6vw, 3.5rem)", lineHeight: 1.05, maxWidth: 780, color: textPrimary }}>
                Deposit USDT and copy trade BTC/USDT.
              </Title>
              <Text size="lg" mt="lg" style={{ maxWidth: 680, color: textMuted }}>
                Fund from Binance, OKX, MEXC, or any wallet. Compounding profit is paid into earnings twice a day.
              </Text>
              <Group mt="xl" gap="md">
                <Button size="lg" radius="md" component={Link} to="/trade/BTC_USDT">
                  Open BTC/USDT
                </Button>
                <Button size="lg" radius="md" component={Link} to="/dashboard" variant="default">
                  View Dashboard
                </Button>
                <Button size="lg" radius="md" component={Link} to="/members/signup" variant="outline" color="blue">
                  Sign Up
                </Button>
              </Group>

              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md" mt={36}>
                <Card radius="lg" p="md" style={statCard}>
                  <Text size="xs" tt="uppercase" style={{ color: textMuted }}>
                    Live pairs
                  </Text>
                  <Title order={3} c={textPrimary}>
                    {marketSummary}+
                  </Title>
                </Card>
                <Card radius="lg" p="md" style={statCard}>
                  <Text size="xs" tt="uppercase" style={{ color: textMuted }}>
                    Spot focus
                  </Text>
                  <Title order={3} c={textPrimary}>
                    BTC / USDT
                  </Title>
                </Card>
                <Card radius="lg" p="md" style={statCard}>
                  <Text size="xs" tt="uppercase" style={{ color: textMuted }}>
                    Platform status
                  </Text>
                  <Title order={3} c={textPrimary}>
                    Trading ready
                  </Title>
                </Card>
              </SimpleGrid>
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 5 }}>
              <Box mb="lg" style={{ position: "relative", height: 310 }}>
                <Card
                  radius="xl"
                  p={0}
                  style={{
                    width: "78%",
                    marginLeft: "auto",
                    overflow: "hidden",
                    border: `1px solid ${isDark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.10)"}`,
                    background: surfaceSoft,
                  }}
                >
                  <AspectRatio ratio={16 / 10}>
                    <Image
                      src={pageImages.hero}
                      alt="Crypto market chart overview"
                      fit="cover"
                    />
                  </AspectRatio>
                </Card>
                <Card
                  radius="lg"
                  p={0}
                  style={{
                    position: "absolute",
                    left: "8%",
                    top: 164,
                    width: "36%",
                    overflow: "hidden",
                    border: `1px solid ${isDark ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.12)"}`,
                    background: isDark ? "rgba(15,23,42,0.74)" : "rgba(255,255,255,0.96)",
                    boxShadow: "0 12px 24px rgba(2,6,23,0.24)",
                  }}
                >
                  <AspectRatio ratio={5 / 4}>
                    <Image
                      src={pageImages.marketPanel}
                      alt="Floating chart detail"
                      fit="cover"
                    />
                  </AspectRatio>
                </Card>
              </Box>
              <Card radius="xl" p="lg" style={{ background: surface, borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.10)" }}>
                <Group justify="space-between" mb="md">
                  <div>
                    <Text size="sm" style={{ color: textMuted }}>
                      Hot List
                    </Text>
                    <Title order={3} c={textPrimary}>
                      Market value
                    </Title>
                  </div>
                  <Button component={Link} to="/market" variant="white" color="dark" size="sm">
                    View more
                  </Button>
                </Group>
                <Group gap="xs" mb="md" wrap="wrap">
                  {marketTabs.map((tab) => (
                    <Button
                      key={tab.key}
                      size="xs"
                      radius="xl"
                      variant={activeTab === tab.key ? "filled" : "default"}
                      color={activeTab === tab.key ? "blue" : "gray"}
                      onClick={() => setActiveTab(tab.key)}
                    >
                      {tab.label}
                    </Button>
                  ))}
                </Group>
                <Stack gap="sm">
                  {heroMarkets.map((row) => {
                    const [base = "BTC", quote = "USDT"] = row.symbol.split("_");
                    const price = row.lastPrice ? Number(row.lastPrice).toFixed(4) : "--";
                    const change = row.spread ? Number(row.spread).toFixed(4) : "0.0000";

                    return (
                      <Card key={row.symbol} radius="lg" p="md" style={marketCard}>
                        <Group justify="space-between" align="center">
                          <div>
                              <Text fw={700} c={textPrimary}>
                              {base}
                            </Text>
                              <Text size="xs" style={{ color: textMuted }}>
                              /{quote}
                            </Text>
                          </div>
                          <div style={{ textAlign: "right" }}>
                              <Text fw={700} c={textPrimary}>
                              {price}
                            </Text>
                            <Text size="xs" c={Number(change) >= 0 ? "green.3" : "red.3"}>
                              {Number(change) >= 0 ? "+" : ""}{change}
                            </Text>
                          </div>
                        </Group>
                      </Card>
                    );
                  })}
                </Stack>
              </Card>
            </Grid.Col>
          </Grid>
        </Container>
      </Box>

      <Box py={72} style={{ background: pageBg }}>
        <Container size="xl">
          <Stack align="center" gap="xs" mb={36}>
            <Badge variant="light" color="blue" size="lg">
              Product description
            </Badge>
            <Title order={2} ta="center" c={textPrimary}>
              Fund, compound, and copy trade from one account
            </Title>
            <Text size="md" ta="center" style={{ maxWidth: 760, color: textMuted }}>
              Deposits, the BTC/USDT terminal, and twice-daily compounding earnings stay in the same USDT account.
            </Text>
          </Stack>

          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="lg">
            {featureCards.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card key={feature.title} radius="lg" p="lg" shadow="sm">
                  <Stack gap="md">
                    <Box>
                      <Icon size={30} color={primary} />
                    </Box>
                    <Title order={4}>{feature.title}</Title>
                    <Text size="sm" c="dimmed">
                      {feature.body}
                    </Text>
                  </Stack>
                </Card>
              );
            })}
          </SimpleGrid>
        </Container>
      </Box>

      <Box py={72} style={{ background: isDark ? "linear-gradient(180deg, rgba(15,23,42,0.98) 0%, rgba(2,6,23,0.96) 100%)" : "linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)" }}>
        <Container size="xl">
          <Grid gutter={32}>
            <Grid.Col span={{ base: 12, md: 7 }}>
              <Group justify="space-between" align="flex-end" mb={20}>
                <Stack gap="md">
                  <Badge variant="light" color="orange" size="lg" w="fit-content">
                    Announcements
                  </Badge>
                  <Title order={2}>Platform updates</Title>
                </Stack>
                <Card
                  radius="lg"
                  p={0}
                  style={{
                    width: 180,
                    overflow: "hidden",
                    border: "1px solid rgba(15,23,42,0.12)",
                    boxShadow: "0 14px 30px rgba(15,23,42,0.12)",
                    transform: "rotate(-2deg)",
                  }}
                >
                  <AspectRatio ratio={4 / 3}>
                    <Image
                      src={pageImages.sectionChart}
                      alt="Chart snapshot"
                      fit="cover"
                    />
                  </AspectRatio>
                </Card>
              </Group>

              <Stack gap="md">
                {announcements.map((item) => (
                  <Card key={item.title} radius="lg" p="lg" shadow="sm" style={{ background: surface, borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.10)" }}>
                    <Group justify="space-between" align="flex-start" mb="xs">
                      <Title order={4}>{item.title}</Title>
                      <Text size="sm" c="dimmed">
                        {item.date}
                      </Text>
                    </Group>
                    <Text size="sm" c="dimmed">
                      {item.body}
                    </Text>
                  </Card>
                ))}
              </Stack>
            </Grid.Col>

            <Grid.Col span={{ base: 12, md: 5 }}>
              <Card radius="xl" p="lg" shadow="sm" style={{ position: "sticky", top: 24, background: surface, borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.10)" }}>
                <Stack gap="md">
                  <Badge variant="light" color="cyan" size="lg" w="fit-content">
                    How it works
                  </Badge>
                  <Title order={3} c={textPrimary}>Deposit USDT, then open BTC/USDT.</Title>
                  <Text size="sm" style={{ color: textMuted }}>
                    Confirmed deposits credit earnings. Move funds into compounding and the next session profit is added automatically. Trade Now opens BTC/USDT copy trading.
                  </Text>
                  <Stack gap={8}>
                    <Text size="sm">Spot trading terminal and order book</Text>
                    <Text size="sm">Dashboard balances and recent orders</Text>
                    <Text size="sm">Announcements, onboarding, and sign-up CTAs</Text>
                    <Text size="sm">Account/security and user-center surfaces</Text>
                  </Stack>
                  <Group gap="sm" mt="md">
                    <Button component={Link} to="/market" size="md">
                      Open market
                    </Button>
                    <Button component={Link} to="/members/signup" size="md" variant="default">
                      Create account
                    </Button>
                  </Group>
                </Stack>
              </Card>
            </Grid.Col>
          </Grid>
        </Container>
      </Box>

      <Box py={68} style={{ background: `linear-gradient(135deg, ${primaryDeep}, ${primary})`, color: "white" }}>
        <Container size="xl">
          <Grid align="center">
            <Grid.Col span={{ base: 12, md: 7 }}>
              <Title order={3} c="white">
                Trade spot markets with a cleaner exchange home
              </Title>
              <Text c="white" mt="sm">
                The platform now starts where the user expects: market insight, account entry, and a direct path into the trading terminal.
              </Text>
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 5 }}>
              <Group justify="flex-end">
                <Button component={Link} to="/market" size="lg" radius="md" color="dark">
                  Go to spot market
                </Button>
                <Button component={Link} to="/members/signin" size="lg" radius="md" variant="white" color="dark">
                  Sign in
                </Button>
              </Group>
            </Grid.Col>
          </Grid>
        </Container>
      </Box>
    </AppShell>
  );
};

export default LandingPage;