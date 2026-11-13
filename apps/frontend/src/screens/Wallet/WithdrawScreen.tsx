import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Alert, Badge, Button, Card, Group, NumberInput, Select, Stack, Text, TextInput, Title } from "@mantine/core";
import { IconAlertCircle, IconCheck, IconClockHour4, IconLoader } from "@tabler/icons-react";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { usePortfolioSnapshot } from "../../hooks/usePortfolioSnapshot";
import { useAuth } from "../../lib/auth";
import api from "../../lib/api";
import { useMantineColorScheme } from "../../lib/themeUtils";
import { notify } from "../../ui/notifications/notify";

const WithdrawScreen: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const { colorScheme } = useMantineColorScheme();
  const { earnings, compounding, requestWithdraw, latestWithdrawal } = usePortfolioSnapshot();
  const [amount, setAmount] = useState<number | "">("");
  const [network, setNetwork] = useState("TRC20-USDT");
  const [walletAddress, setWalletAddress] = useState<string>("");
  const [savingWallet, setSavingWallet] = useState(false);

  const isDark = colorScheme === "dark";
  const pageBg = isDark ? "var(--bg, #0b1220)" : "var(--bg, #f8fafc)";
  const surface = isDark ? "var(--surface, #0f1724)" : "var(--surface, #ffffff)";
  const surfaceSoft = isDark ? "rgba(15, 23, 42, 0.7)" : "rgba(15, 23, 42, 0.03)";
  const surfaceElevated = isDark ? "rgba(15, 23, 42, 0.9)" : "#ffffff";
  const border = isDark ? "var(--surface-border, rgba(203,213,225,0.18))" : "var(--surface-border, rgba(15,23,42,0.12))";
  const text = isDark ? "var(--text, #e6eef8)" : "var(--text, #111827)";
  const muted = isDark ? "var(--muted, rgba(230,238,248,0.7))" : "var(--muted, #6b7280)";
  const infoAlertBg = isDark ? "rgba(37, 99, 235, 0.16)" : "rgba(37, 99, 235, 0.08)";
  const warningAlertBg = isDark ? "rgba(249, 115, 22, 0.14)" : "rgba(249, 115, 22, 0.1)";
  const buttonText = isDark ? "#f8fafc" : "#ffffff";

  const numericAmount = Number(amount || 0);
  const fee = numericAmount * 0.05;
  const net = numericAmount - fee;
  const dailyLimit = 500;
  const maxWithdrawAmount = Math.min(earnings, dailyLimit);
  const allowed =
    compounding > 10 &&
    numericAmount >= 5 &&
    numericAmount <= maxWithdrawAmount &&
    numericAmount <= earnings &&
    walletAddress.trim().length > 0;

  useEffect(() => {
    if (!user?.id) {
      setWalletAddress("");
      return;
    }
    setWalletAddress(String(user?.walletAddress || ""));
  }, [user?.id, user?.walletAddress]);

  const saveWallet = async () => {
    if (!user?.id) {
      window.location.href = `/auth?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`;
      return;
    }
    const nextAddress = walletAddress.trim();
    if (!nextAddress) {
      notify.error("Enter a wallet address first");
      return;
    }

    setSavingWallet(true);
    try {
      const res = await api.post("/auth/me/wallet", { walletAddress: nextAddress });
      const nextUser = res.data;
      localStorage.setItem("user", JSON.stringify(nextUser));
      sessionStorage.setItem("user", JSON.stringify(nextUser));

      const refreshed = await api.get("/auth/me");
      if (refreshed?.data) {
        localStorage.setItem("user", JSON.stringify(refreshed.data));
        sessionStorage.setItem("user", JSON.stringify(refreshed.data));
      }

      notify.success("Wallet address linked");
    } catch (e: any) {
      notify.error(e?.response?.data?.message || e?.message || "Failed to link wallet");
    } finally {
      setSavingWallet(false);
    }
  };

  const submit = async () => {
    if (!user?.id) {
      window.location.href = `/auth?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`;
      return;
    }
    try {
      await requestWithdraw(Number(amount || 0), network);
      notify.success("Withdrawal request recorded");
      setAmount("");
    } catch (e: any) {
      notify.error(e?.response?.data?.message || e?.message || "Withdrawal request failed");
    }
  };

  return (
    <SiteLayout>
      <div className="app-shell" style={{ background: pageBg, color: text }}>
        <Header icon="payments" title="Withdraw" showBack />
        <Card radius="xl" withBorder style={{ background: surface, borderColor: border, color: text }}>
          <Group justify="space-between">
            <div>
              <Text size="sm" style={{ color: muted }}>Withdrawable earnings</Text>
              <Title order={3} style={{ color: text }}>{earnings.toFixed(2)} USDT</Title>
            </div>
            <div>
              <Text size="sm" style={{ color: muted }}>Compounding account</Text>
              <Title order={3} style={{ color: text }}>{compounding.toFixed(2)} USDT</Title>
            </div>
          </Group>

          <Stack mt="md">
            <TextInput
              label="Withdrawal wallet address"
              placeholder={network.startsWith("TRC20") ? "T..." : "0x..."}
              value={walletAddress}
              onChange={(e) => setWalletAddress(e.currentTarget.value)}
              styles={{
                label: { color: text },
                input: {
                  backgroundColor: surfaceSoft,
                  color: text,
                  borderColor: border,
                  WebkitTextFillColor: text,
                },
              }}
            />
            <Button
              variant="light"
              onClick={() => void saveWallet()}
              loading={savingWallet}
              style={{ color: text, backgroundColor: isDark ? "rgba(148, 163, 184, 0.08)" : undefined }}
            >
              Link wallet address
            </Button>
            <NumberInput
              label="Amount"
              min={0}
              max={maxWithdrawAmount}
              placeholder="5.00"
              value={amount}
              onChange={(value) => setAmount(typeof value === "number" ? value : "")}
              styles={{
                label: { color: text },
                input: {
                  backgroundColor: surfaceSoft,
                  color: text,
                  borderColor: border,
                  WebkitTextFillColor: text,
                },
                wrapper: { color: text },
              }}
            />
            <Select
              label="Payout network"
              value={network}
              onChange={(v) => setNetwork(v || "TRC20-USDT")}
              data={["TRC20-USDT", "BEP20-USDT", "ERC20-USDT"]}
              styles={{
                label: { color: text },
                input: {
                  backgroundColor: surfaceSoft,
                  color: text,
                  borderColor: border,
                  WebkitTextFillColor: text,
                },
                dropdown: { backgroundColor: surfaceElevated, color: text, borderColor: border },
                option: { color: text, backgroundColor: surfaceElevated },
              }}
            />
            <Group justify="space-between">
              <Text size="sm" style={{ color: muted }}>Fee (5%)</Text>
              <Text fw={700} style={{ color: text }}>{fee.toFixed(2)} USDT</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" style={{ color: muted }}>You receive</Text>
              <Text fw={700} style={{ color: text }}>{Math.max(0, net).toFixed(2)} USDT</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" style={{ color: muted }}>Daily limit</Text>
              <Text fw={700} style={{ color: text }}>{maxWithdrawAmount.toFixed(2)} USDT</Text>
            </Group>
            {user?.id ? (
              <Button
                disabled={!allowed}
                onClick={() => void submit()}
                style={{ color: buttonText, backgroundColor: isDark ? "var(--primary)" : undefined }}
              >
                Request withdrawal
              </Button>
            ) : (
              <Button
                component={Link}
                to={`/auth?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
                style={{ color: buttonText }}
              >
                Sign in to withdraw
              </Button>
            )}
            <Button
              variant="light"
              component="a"
              href="/statements"
              style={{ color: text, backgroundColor: isDark ? "rgba(148, 163, 184, 0.08)" : undefined }}
            >
              Withdrawal history
            </Button>
          </Stack>
        </Card>

        {!user?.id && (
          <Alert
            mt="md"
            icon={<IconClockHour4 size={16} />}
            color="blue"
            variant="light"
            styles={{
              root: { background: infoAlertBg, borderColor: border, color: text },
              message: { color: text },
              title: { color: text },
              icon: { color: text },
            }}
          >
            You can view the withdrawal screen, but login is required before any request can be submitted.
          </Alert>
        )}

        <Card radius="xl" withBorder mt="md" style={{ background: surface, borderColor: border, color: text }}>
          <Group justify="space-between" align="flex-start">
            <div>
              <Text size="sm" style={{ color: muted }}>Latest withdrawal status</Text>
              <Title order={4} mt={4} style={{ color: text }}>
                {latestWithdrawal ? `${latestWithdrawal.amount.toFixed(2)} ${latestWithdrawal.currency}` : "No withdrawal yet"}
              </Title>
            </div>
            {latestWithdrawal && (
              <Badge
                color={latestWithdrawal.status === "APPROVED" ? "blue" : latestWithdrawal.status === "COMPLETED" ? "green" : latestWithdrawal.status === "REJECTED" ? "red" : "yellow"}
                variant="light"
                leftSection={latestWithdrawal.status === "APPROVED" ? <IconLoader size={12} /> : latestWithdrawal.status === "COMPLETED" ? <IconCheck size={12} /> : latestWithdrawal.status === "REJECTED" ? <IconAlertCircle size={12} /> : <IconClockHour4 size={12} />}
              >
                {latestWithdrawal.status}
              </Badge>
            )}
          </Group>
          <Alert
            mt="md"
            icon={<IconClockHour4 size={16} />}
            color="blue"
            variant="light"
            styles={{
              root: { background: infoAlertBg, borderColor: border, color: text },
              message: { color: text },
              title: { color: text },
              icon: { color: text },
            }}
          >
            Withdrawal requests are recorded immediately, then updated here as they move through approval and broadcast.
          </Alert>
        </Card>

        {!allowed && (
          <Alert
            mt="md"
            icon={<IconAlertCircle size={16} />}
            color="orange"
            variant="light"
            styles={{
              root: { background: warningAlertBg, borderColor: border, color: text },
              message: { color: text },
              title: { color: text },
              icon: { color: text },
            }}
          >
            Requirements: minimum 5 USDT, daily cap of {dailyLimit.toFixed(2)} USDT, amount cannot exceed earnings, and compounding account must stay above 10 USDT.
            {!walletAddress.trim() ? " Link your wallet address before requesting withdrawal." : ""}
          </Alert>
        )}

        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default WithdrawScreen;
