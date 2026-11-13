import { Button, Card, Group, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router-dom";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { RATE_TIERS } from "../../lib/compounding";

const MiningScreen: React.FC = () => {
  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="trending_up" title="Earn" />

        <Card radius="xl" withBorder>
          <Stack gap="xs">
            <Text size="sm" c="dimmed">Platform plan</Text>
            <Title order={2}>Earn 4.0% to 5.0% daily</Title>
            <Text size="sm" c="dimmed">
              Capital compounds twice per day and stays in the strategy balance until the plan cycle completes.
            </Text>
          </Stack>
          <Group mt="md">
            <Button component={Link} to="/deposit" radius="xl">Start compounding</Button>
            <Button component={Link} to="/team" variant="light" radius="xl">View rewards</Button>
          </Group>
        </Card>

        <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} mt="md">
          <Card withBorder radius="lg">
            <Text c="dimmed" size="sm">Daily yield</Text>
            <Title order={3}>4.0% - 5.0%</Title>
          </Card>
          <Card withBorder radius="lg">
            <Text c="dimmed" size="sm">Drop cadence</Text>
            <Title order={3}>Twice daily</Title>
          </Card>
          <Card withBorder radius="lg">
            <Text c="dimmed" size="sm">Plan duration</Text>
            <Title order={3}>50 days</Title>
          </Card>
        </SimpleGrid>

        <Card radius="xl" withBorder mt="md">
          <Title order={4} mb="sm">Capital tier</Title>
          <Stack gap={8}>
            {RATE_TIERS.map((tier) => (
              <Group key={`${tier.min}-${tier.max ?? "plus"}`} justify="space-between">
                <Text size="sm">
                  {tier.min.toLocaleString()} {tier.max ? `- ${tier.max.toLocaleString()}` : "+"} USDT
                </Text>
                <Text fw={700}>{tier.rate.toFixed(1)}% / day</Text>
              </Group>
            ))}
          </Stack>
        </Card>

        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default MiningScreen;
