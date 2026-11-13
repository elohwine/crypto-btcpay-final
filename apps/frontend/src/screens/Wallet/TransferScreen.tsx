import { useMemo, useState } from "react";
import { Alert, Button, Card, Group, NumberInput, Stack, Text, Title } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { usePortfolioSnapshot } from "../../hooks/usePortfolioSnapshot";
import { notify } from "../../ui/notifications/notify";

const TransferScreen: React.FC = () => {
  const { earnings, compounding, dailyRate, transferToCompounding } = usePortfolioSnapshot();
  const [amount, setAmount] = useState<number | "">("");

  const numericAmount = Number(amount || 0);
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0 && numericAmount <= earnings;
  const projectedCompounding = useMemo(
    () => compounding + numericAmount,
    [compounding, numericAmount]
  );

  const projectedRate = useMemo(() => {
    if (projectedCompounding < 10) return 0;
    if (projectedCompounding < 500) return 4.0;
    if (projectedCompounding < 1800) return 4.2;
    if (projectedCompounding < 3000) return 4.4;
    if (projectedCompounding < 5500) return 4.6;
    if (projectedCompounding < 10000) return 4.8;
    return 5.0;
  }, [projectedCompounding]);

  const submit = async () => {
    try {
      await transferToCompounding(Number(amount || 0));
      notify.success("Transfer recorded");
      setAmount("");
    } catch (e: any) {
      notify.error(e?.message || "Transfer failed");
    }
  };

  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="sync_alt" title="Transfer" />
        <Card radius="xl" withBorder>
          <Group justify="space-between" mb="md">
            <div>
              <Text size="sm" c="dimmed">Earnings account</Text>
              <Title order={3}>{earnings.toFixed(2)} USDT</Title>
            </div>
            <div>
              <Text size="sm" c="dimmed">Compounding account</Text>
              <Title order={3}>{compounding.toFixed(2)} USDT</Title>
            </div>
          </Group>

          <Stack>
            <Group justify="space-between" align="center">
              <Text size="sm" c="dimmed">Amount</Text>
              <Button variant="subtle" size="compact-xs" onClick={() => setAmount(earnings)}>
                Max
              </Button>
            </Group>
            <NumberInput
              label="Amount"
              placeholder="0.00"
              min={0}
              max={earnings}
              value={amount}
              onChange={(value) => setAmount(typeof value === "number" ? value : "")}
            />
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Current daily rate</Text>
              <Text fw={700}>{dailyRate.toFixed(1)}%</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Rate after transfer</Text>
              <Text fw={700}>{projectedRate.toFixed(1)}%</Text>
            </Group>
            <Button onClick={() => void submit()} disabled={!validAmount}>
              Move to compounding
            </Button>
          </Stack>
        </Card>

        <Alert mt="md" icon={<IconInfoCircle size={16} />} color="orange" variant="light">
          This transfer is irreversible. The moved capital remains in compounding for the active strategy cycle and can only be withdrawn after plan maturity.
        </Alert>
        <Alert mt="sm" icon={<IconInfoCircle size={16} />} color="blue" variant="light">
          Compounding plan balances are separate from spot trading. BTC/USDT trade profit or loss is reflected in your spot wallet after fills.
        </Alert>

        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default TransferScreen;
