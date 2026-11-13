import { Card, Group, SimpleGrid, Stack, Text, Title, Button, Loader } from "@mantine/core";
import { Link } from "react-router-dom";
import { useMemo } from "react";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { usePortfolioSnapshot } from "../../hooks/usePortfolioSnapshot";
import { RATE_TIERS } from "../../lib/compounding";

const DashboardScreen: React.FC = () => {
  const {
    loading,
    balances,
    compounding,
    earnings,
    confirmedDepositTotal,
    dailyRate,
    perSession,
    countdown,
  } = usePortfolioSnapshot();

  const portfolio = compounding + earnings;
  const spotTotal = useMemo(() => {
    const usdt = balances.find((b) => b.currency === "USDT");
    return Number(usdt?.available || 0) + Number(usdt?.locked || 0);
  }, [balances]);

  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="dashboard" title="Compounding Home" />

        {loading ? (
          <div className="app-loader">
            <Loader size="sm" />
          </div>
        ) : (
          <>
            <Card radius="xl" p="lg" className="app-hero-card">
              <Group justify="space-between" align="flex-start" wrap="wrap">
                <Stack gap={2}>
                  <Text size="sm" c="dimmed">
                    Portfolio value
                  </Text>
                  <Title order={2}>{portfolio.toFixed(2)} USDT</Title>
                  <Text size="sm">{dailyRate.toFixed(1)}% / day</Text>
                </Stack>
                <Group>
                  <Button component={Link} to="/deposit" radius="xl">
                    Deposit
                  </Button>
                  <Button component={Link} to="/withdraw" radius="xl" variant="light">
                    Withdraw
                  </Button>
                </Group>
              </Group>

              <SimpleGrid cols={{ base: 1, sm: 3 }} mt="lg">
                <Card radius="md" withBorder>
                  <Text size="xs" c="dimmed">
                    Per session
                  </Text>
                  <Text fw={700}>{perSession.toFixed(4)} USDT</Text>
                </Card>
                <Card radius="md" withBorder>
                  <Text size="xs" c="dimmed">
                    Next drop
                  </Text>
                  <Text fw={700}>{countdown}</Text>
                </Card>
                <Card radius="md" withBorder>
                  <Text size="xs" c="dimmed">
                    Total confirmed deposits
                  </Text>
                  <Text fw={700}>{confirmedDepositTotal.toFixed(2)} USDT</Text>
                </Card>
              </SimpleGrid>
            </Card>

            <Card radius="xl" withBorder mt="md" style={{ borderColor: "var(--primary)", borderWidth: 2 }}>
              <Group justify="space-between" align="flex-start" wrap="wrap">
                <Stack gap={2}>
                  <Text size="sm" c="dimmed">
                    Spot trading balance
                  </Text>
                  <Title order={2}>{spotTotal.toFixed(2)} USDT</Title>
                  <Text size="xs" c="dimmed">
                    Available + locked in open orders
                  </Text>
                </Stack>
                <Group>
                  <Button
                    component={Link}
                    to="/trade/BTC_USDT"
                    radius="xl"
                    size="sm"
                    onClick={() => {
                      // #region agent log
                      fetch('http://127.0.0.1:7374/ingest/a2bc4807-abe3-41f5-8205-2f07fd27e9ea',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c6170'},body:JSON.stringify({sessionId:'0c6170',hypothesisId:'D',location:'DashboardScreen.tsx:TradeNow',message:'Trade Now clicked',data:{countdown,spotTotal,compounding,earnings,destination:'/market'},timestamp:Date.now()})}).catch(()=>{});
                      // #endregion
                      // #region agent log
                      fetch('http://127.0.0.1:7374/ingest/a2bc4807-abe3-41f5-8205-2f07fd27e9ea',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c6170'},body:JSON.stringify({sessionId:'0c6170',runId:'post-fix',hypothesisId:'D',location:'DashboardScreen.tsx:TradeNowRoute',message:'Trade Now targets BTC copy trading',data:{destination:'/trade/BTC_USDT'},timestamp:Date.now()})}).catch(()=>{});
                      // #endregion
                    }}
                  >
                    Trade Now
                  </Button>
                </Group>
              </Group>
            </Card>

            <SimpleGrid cols={{ base: 1, sm: 2 }} mt="md">
              <Card radius="xl" withBorder>
                <Text size="sm" c="dimmed">
                  Compounding account
                </Text>
                <Title order={3}>{compounding.toFixed(2)} USDT</Title>
                <Text size="xs" c="dimmed" mt={4}>
                  Profit drops twice daily.
                </Text>
              </Card>
              <Card radius="xl" withBorder>
                <Text size="sm" c="dimmed">
                  Earnings account
                </Text>
                <Title order={3}>{earnings.toFixed(2)} USDT</Title>
                <Text size="xs" c="dimmed" mt={4}>
                  Deposit credits land here first.
                </Text>
              </Card>
            </SimpleGrid>

            <Card radius="xl" withBorder mt="md">
              <Text fw={700}>Daily rate tiers</Text>
              <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} mt="sm">
                {RATE_TIERS.map((tier) => (
                  <Card key={`${tier.min}-${tier.max ?? "plus"}`} radius="md" withBorder>
                    <Text size="sm">
                      {tier.min} - {tier.max == null ? "10,000+" : tier.max} USDT
                    </Text>
                    <Text fw={700}>{tier.rate.toFixed(1)}% / day</Text>
                  </Card>
                ))}
              </SimpleGrid>
            </Card>
          </>
        )}

        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default DashboardScreen;
