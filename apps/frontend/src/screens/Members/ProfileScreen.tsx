import {
  ActionIcon,
  Avatar,
  Badge,
  Button,
  Card,
  Group,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { useAuth } from "../../lib/auth";
import { usePortfolioSnapshot } from "../../hooks/usePortfolioSnapshot";
import { useAppTheme, hexToRgba } from "../../lib/themeUtils";

type ActionRowProps = {
  to: string;
  icon: string;
  title: string;
  subtitle?: string;
};

const ActionRow: React.FC<ActionRowProps> = ({ to, icon, title, subtitle }) => (
  <Button
    component={Link}
    to={to}
    variant="default"
    fullWidth
    justify="space-between"
    styles={{
      root: {
        minHeight: 58,
        borderRadius: 16,
        border: "1px solid var(--surface-border, rgba(15,23,42,0.12))",
        background: "linear-gradient(180deg, var(--surface, #fff) 0%, color-mix(in srgb, var(--surface, #fff) 88%, var(--primary) 12%) 100%)",
        padding: "10px 12px",
        boxShadow: "0 10px 24px color-mix(in srgb, var(--text) 6%, transparent)",
        textAlign: "left",
      },
      inner: {
        width: "100%",
        justifyContent: "space-between",
      },
      label: {
        width: "100%",
        display: "flex",
      },
    }}
  >
    <Group justify="space-between" align="center" wrap="nowrap" w="100%" style={{ flexWrap: "nowrap" }}>
      <Group gap={10} wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
              width: 32,
              height: 32,
              borderRadius: 999,
              display: "grid",
              placeItems: "center",
              background: "linear-gradient(180deg, var(--primary-opaque, rgba(65, 63, 188, 0.12)) 0%, color-mix(in srgb, var(--primary-opaque, rgba(65, 63, 188, 0.12)) 72%, var(--surface) 28%) 100%)",
              color: "var(--primary)",
              border: "1px solid var(--surface-border, rgba(15,23,42,0.12))",
              flexShrink: 0,
            }}
        >
          <i className="material-icons" style={{ fontSize: 18 }}>
            {icon}
          </i>
        </div>
        <Stack gap={0} style={{ minWidth: 0, flex: 1 }}>
          <Text fw={700} size="sm" style={{ color: "var(--text, #111827)" }}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              size="xs"
              style={{ color: "var(--muted, #6b7280)", lineHeight: 1.35, opacity: 0.9 }}
            >
              {subtitle}
            </Text>
          ) : null}
        </Stack>
      </Group>
      <i className="material-icons" style={{ color: "var(--muted)", fontSize: 19, opacity: 0.95 }}>
        chevron_right
      </i>
    </Group>
  </Button>
);

const ProfileScreen: React.FC = () => {
  const { user, signout } = useAuth();
  const { compounding, earnings, dailyRate, confirmedDepositTotal } = usePortfolioSnapshot();
  const [showEmail, setShowEmail] = useState(false);
  const { primary, contrast } = useAppTheme();

  const totalAssets = useMemo(() => compounding + earnings, [compounding, earnings]);
  const maskedEmail = useMemo(() => {
    const email = user?.email || "-";
    if (!email.includes("@")) return email;
    const [name, domain] = email.split("@");
    if (name.length <= 2) return `${name[0] || ""}***@${domain}`;
    return `${name.slice(0, 2)}***@${domain}`;
  }, [user?.email]);

  return (
    <SiteLayout>
      <div className="app-shell">
        <Header title="Account" />
        <Text size="sm" c="dimmed" mt={4} mb="sm">
          Manage your capital and profile
        </Text>

        <Card
          radius="xl"
          p="md"
          mt="sm"
          style={{
            background: `linear-gradient(145deg, ${primary} 0%, ${hexToRgba(primary, 0.86)} 54%, ${hexToRgba(primary, 0.62)} 100%)`,
            color: contrast,
            boxShadow: `0 14px 36px ${hexToRgba(primary, 0.28)}`,
            overflow: "hidden",
          }}
        >
          <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
            <Group gap={10} wrap="nowrap" style={{ minWidth: 0 }}>
              <Avatar
                radius="xl"
                size={42}
                style={{
                  background: `linear-gradient(180deg, ${hexToRgba(contrast, 0.18)} 0%, ${hexToRgba(contrast, 0.08)} 100%)`,
                  color: contrast,
                  border: `1px solid ${hexToRgba(contrast, 0.18)}`,
                }}
              >
                {(user?.email || "U")[0]?.toUpperCase()}
              </Avatar>
              <Stack gap={0} style={{ minWidth: 0 }}>
                <Text
                  fw={700}
                  size="lg"
                  style={{
                    lineHeight: 1.2,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "min(58vw, 320px)",
                  }}
                >
                  {showEmail ? user?.email || "-" : maskedEmail}
                </Text>
                <Group gap={6}>
                  <i className="material-icons" style={{ fontSize: 14, opacity: 0.84 }}>
                    military_tech
                  </i>
                  <Text size="sm" style={{ opacity: 0.86 }}>
                    {dailyRate.toFixed(1)}% daily tier
                  </Text>
                </Group>
              </Stack>
            </Group>
            <ActionIcon
              radius="xl"
              variant="filled"
              onClick={() => setShowEmail((v) => !v)}
              size="lg"
              style={{
                background: hexToRgba(contrast, 0.12),
                border: `1px solid ${hexToRgba(contrast, 0.16)}`,
                color: contrast,
                boxShadow: `0 8px 18px ${hexToRgba(contrast, 0.12)}`,
              }}
              aria-label={showEmail ? "Hide email" : "Show email"}
            >
              <i className="material-icons" style={{ fontSize: 18 }}>
                {showEmail ? "visibility_off" : "visibility"}
              </i>
            </ActionIcon>
          </Group>

          <Text mt="lg" size="xs" fw={700} style={{ letterSpacing: 1.6, opacity: 0.78 }}>
            TOTAL ASSETS
          </Text>
          <Title order={1} mt={2} style={{ color: contrast }}>
            ${totalAssets.toFixed(2)}
          </Title>

          <Group grow mt="md" gap={10}>
            <Card
              radius="xl"
              p="sm"
              style={{
                background: hexToRgba(contrast, 0.08),
                border: `1px solid ${hexToRgba(contrast, 0.12)}`,
                boxShadow: `inset 0 1px 0 ${hexToRgba(contrast, 0.08)}`,
              }}
            >
              <Text size="xs" fw={700} style={{ letterSpacing: 0.9, opacity: 0.92 }}>
                COMPOUNDING ACCOUNT
              </Text>
              <Text fw={800} size="xl" mt={2} style={{ lineHeight: 1.05 }}>
                {compounding.toFixed(2)}
              </Text>
            </Card>
            <Card
              radius="xl"
              p="sm"
              style={{
                background: hexToRgba(contrast, 0.08),
                border: `1px solid ${hexToRgba(contrast, 0.12)}`,
                boxShadow: `inset 0 1px 0 ${hexToRgba(contrast, 0.08)}`,
              }}
            >
              <Text size="xs" fw={700} style={{ letterSpacing: 0.9, opacity: 0.92 }}>
                EARNINGS ACCOUNT
              </Text>
              <Text fw={800} size="xl" mt={2} style={{ lineHeight: 1.05 }}>
                {earnings.toFixed(2)}
              </Text>
            </Card>
          </Group>

          <Group mt="md" justify="space-between" align="center" wrap="wrap" gap="sm">
            <Badge
              radius="xl"
              variant="white"
              color="gray"
              style={{
                background: hexToRgba(contrast, 0.12),
                color: contrast,
                border: `1px solid ${hexToRgba(contrast, 0.12)}`,
                letterSpacing: 0.2,
              }}
            >
              Spot funded: {confirmedDepositTotal.toFixed(2)} USDT
            </Badge>
            <Button
              component={Link}
              to="/market"
              size="sm"
              radius="xl"
              variant="white"
              color="dark"
              style={{ boxShadow: `0 10px 20px ${hexToRgba(contrast, 0.1)}` }}
            >
              Trade BTC/USDT now
            </Button>
          </Group>
        </Card>

        <Stack gap={8} mt="lg">
          <Text fw={800} size="xs" c="dimmed" style={{ letterSpacing: 2.2, opacity: 0.72 }}>
            WALLET
          </Text>
          <ActionRow
            to="/market"
            icon="candlestick_chart"
            title="Spot trade BTC/USDT"
            subtitle="Open the live spot terminal"
          />
          <ActionRow to="/deposit" icon="south" title="Deposit" subtitle="Credited to earnings account" />
          <ActionRow to="/withdraw" icon="north" title="Withdraw" subtitle="Earnings account · 5% fee" />
          <ActionRow to="/transfer" icon="swap_horiz" title="Transfer" subtitle="Earnings ↔ compounding account" />
          <ActionRow to="/statements" icon="description" title="Statements" subtitle="Every credit and debit" />
          <ActionRow to="/team" icon="groups" title="Team" subtitle="Referrals and commission" />
        </Stack>

        <Stack gap={8} mt="lg">
          <Text fw={800} size="xs" c="dimmed" style={{ letterSpacing: 2.2, opacity: 0.72 }}>
            HELP
          </Text>
          <ActionRow to="/faq" icon="help_outline" title="FAQ" />
          <ActionRow to="/support" icon="support_agent" title="Live support" />
          <ActionRow to="/notifications" icon="notifications" title="Notifications" />
        </Stack>

        <Button fullWidth mt="lg" color="red" variant="light" radius="xl" onClick={signout}>
          Log out
        </Button>

        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default ProfileScreen;
