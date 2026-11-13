import { useEffect, useMemo, useState } from "react";
import { Alert, Card, Group, Stack, Text, Title } from "@mantine/core";
import { IconBell, IconCheck, IconInfoCircle } from "@tabler/icons-react";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import api from "../../lib/api";
import { notify } from "../../ui/notifications/notify";

type NotificationItem = {
  id: string;
  kind: "success" | "info" | "warning";
  title: string;
  message: string;
  createdAt: string;
};

function relativeTime(input: string) {
  const value = new Date(input).getTime();
  if (!Number.isFinite(value)) return "just now";
  const diffMs = Date.now() - value;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const NotificationsScreen: React.FC = () => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      setLoading(true);
      try {
        const res = await api.get("/auth/me/notifications");
        if (!mounted) return;
        setNotifications((res.data || []) as NotificationItem[]);
      } catch (error: any) {
        if (!mounted) return;
        const msg =
          error?.response?.data?.message ||
          error?.message ||
          "Failed to load notifications";
        notify.error(msg);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    run();
    return () => {
      mounted = false;
    };
  }, []);

  const hasItems = notifications.length > 0;
  const headerTitle = useMemo(
    () => (loading ? "Notifications (loading...)" : "Notifications"),
    [loading]
  );

  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="notifications" title={headerTitle} />
        {hasItems ? (
          <Stack gap="sm">
            {notifications.map((item) => (
              <Card key={item.id} radius="xl" withBorder>
                <Group justify="space-between" align="flex-start">
                  <Stack gap={4}>
                    <Group gap={8}>
                      <IconCheck size={16} color="green" />
                      <Title order={5}>{item.title}</Title>
                    </Group>
                    <Text size="sm" c="dimmed">{item.message}</Text>
                  </Stack>
                  <Text size="xs" c="dimmed">{relativeTime(item.createdAt)}</Text>
                </Group>
              </Card>
            ))}
          </Stack>
        ) : (
          <Card radius="xl" withBorder>
            <Alert icon={<IconBell size={16} />} color="blue" variant="light">
              {loading ? "Loading notifications..." : "No admin notifications yet."}
            </Alert>
            <Text size="sm" c="dimmed" mt="sm">
              Deposit confirmations and settlement notices will show here in a future update.
            </Text>
          </Card>
        )}

        <Card radius="xl" withBorder mt="md">
          <Group gap={8}>
            <IconInfoCircle size={16} />
            <Text fw={600}>Important</Text>
          </Group>
          <Text size="sm" c="dimmed" mt="sm">
            Irreversible wallet actions and payout changes are always highlighted before confirmation.
          </Text>
        </Card>
        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default NotificationsScreen;
