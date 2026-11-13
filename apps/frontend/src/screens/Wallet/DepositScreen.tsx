import { Card, Stack, Text, Title } from "@mantine/core";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import BankProcess from "../../components/Widgets/BankProcess/BankProcess";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { useMantineColorScheme } from "../../lib/themeUtils";

const DepositScreen: React.FC = () => {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === "dark";
  const pageBg = isDark ? "var(--bg, #0b1220)" : "var(--bg, #f8fafc)";
  const surface = isDark ? "var(--surface, #0f1724)" : "var(--surface, #ffffff)";
  const border = isDark ? "var(--surface-border, rgba(203,213,225,0.18))" : "var(--surface-border, rgba(15,23,42,0.12))";
  const text = isDark ? "var(--text, #e6eef8)" : "var(--text, #111827)";
  const muted = isDark ? "var(--muted, rgba(230,238,248,0.7))" : "var(--muted, #6b7280)";

  return (
    <SiteLayout>
      <div className="app-shell" style={{ background: pageBg, color: text }}>
        <Header icon="account_balance_wallet" title="Deposit" showBack />
        <Stack gap="md">
          <Card radius="xl" withBorder style={{ background: surface, borderColor: border, color: text }}>
            <Title order={4} style={{ color: text }}>Add USDT</Title>
            <Text size="sm" style={{ color: muted }} mt={4}>
              Send USDT from Binance, OKX, MEXC, or any wallet. Your balance updates automatically once the network confirms the payment.
            </Text>
          </Card>
          <BankProcess />
        </Stack>
        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default DepositScreen;
