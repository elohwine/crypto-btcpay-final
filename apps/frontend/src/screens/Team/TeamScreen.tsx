import { useEffect, useMemo, useState } from "react";
import { Button, Card, Group, SegmentedControl, SimpleGrid, Stack, Table, Text, TextInput, Title } from "@mantine/core";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { useAuth } from "../../lib/auth";
import api from "../../lib/api";
import { notify } from "../../ui/notifications/notify";

type TeamMember = {
  id: string;
  name: string;
  level: "L1" | "L2" | "L3";
  capital: number;
  commission: number;
  status: "Active" | "Pending";
};

type TeamOverview = {
  inviteCode: string;
  inviteLink: string;
  stats: {
    teamSize: number;
    teamCapital: number;
    withdrawn: number;
    commission: number;
  };
  rewardStructure: Array<{
    level: "L1" | "L2" | "L3";
    firstDepositPct: number;
    payoutPct: number;
  }>;
  downlines: TeamMember[];
};

const TeamScreen: React.FC = () => {
  const { user } = useAuth();
  const [team, setTeam] = useState<TeamOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("all");

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      setLoading(true);
      try {
        const res = await api.get("/auth/me/team");
        if (!mounted) return;
        setTeam(res.data as TeamOverview);
      } catch (error: any) {
        if (!mounted) return;
        const msg =
          error?.response?.data?.message ||
          error?.message ||
          "Failed to load team overview";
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

  const code = team?.inviteCode || "";
  const link = team?.inviteLink || `${window.location.origin}/auth/register`;
  const downlines = team?.downlines || [];

  const filteredDownlines = useMemo(() => {
    return downlines.filter((member) => {
      const matchesLevel = level === "all" || member.level === level;
      const matchesSearch = `${member.name} ${member.level}`.toLowerCase().includes(search.toLowerCase());
      return matchesLevel && matchesSearch;
    });
  }, [level, search]);

  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value);
    notify.success("Copied");
  };

  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="groups" title="Team" />

        <Card radius="xl" withBorder>
          <Stack>
            <Text size="sm" c="dimmed">Your invite code</Text>
            <Group>
              <Title order={3}>{loading ? "..." : code}</Title>
              <Button variant="light" onClick={() => copy(code)}>Copy code</Button>
            </Group>
            <TextInput value={link} readOnly />
            <Group>
              <Button onClick={() => copy(link)}>Copy link</Button>
              <Button variant="light" component="a" href={`https://t.me/share/url?url=${encodeURIComponent(link)}`} target="_blank">
                Telegram
              </Button>
              <Button variant="light" component="a" href={`https://wa.me/?text=${encodeURIComponent(link)}`} target="_blank">
                WhatsApp
              </Button>
            </Group>
          </Stack>
        </Card>

        <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} mt="md">
          <Card withBorder radius="lg"><Text size="sm" c="dimmed">Team size</Text><Title order={3}>{team?.stats.teamSize ?? 0}</Title></Card>
          <Card withBorder radius="lg"><Text size="sm" c="dimmed">Team capital</Text><Title order={3}>{(team?.stats.teamCapital ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Title></Card>
          <Card withBorder radius="lg"><Text size="sm" c="dimmed">Withdrawn</Text><Title order={3}>{(team?.stats.withdrawn ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Title></Card>
          <Card withBorder radius="lg"><Text size="sm" c="dimmed">Commission</Text><Title order={3}>{(team?.stats.commission ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Title></Card>
        </SimpleGrid>

        <Card radius="xl" withBorder mt="md">
          <Text fw={700}>Reward structure</Text>
          <Table mt="sm" striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Level</Table.Th>
                <Table.Th>First deposit</Table.Th>
                <Table.Th>Per payout</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {(team?.rewardStructure || []).map((r) => (
                <Table.Tr key={r.level}>
                  <Table.Td>{r.level}</Table.Td>
                  <Table.Td>{r.firstDepositPct}%</Table.Td>
                  <Table.Td>{r.payoutPct}%</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>

        <Card radius="xl" withBorder mt="md">
          <Group justify="space-between" align="center" mb="sm">
            <Text fw={700}>Downline viewer</Text>
            <TextInput
              placeholder="Search member"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </Group>
          <SegmentedControl
            value={level}
            onChange={setLevel}
            data={[{ label: "All", value: "all" }, { label: "L1", value: "L1" }, { label: "L2", value: "L2" }, { label: "L3", value: "L3" }]}
          />
          <Table mt="sm" striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Member</Table.Th>
                <Table.Th>Level</Table.Th>
                <Table.Th>Capital</Table.Th>
                <Table.Th>Commission</Table.Th>
                <Table.Th>Status</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredDownlines.length === 0 ? (
                <Table.Tr><Table.Td colSpan={5}><Text c="dimmed" size="sm">No team members yet.</Text></Table.Td></Table.Tr>
              ) : filteredDownlines.map((member) => (
                <Table.Tr key={member.name}>
                  <Table.Td>{member.name}</Table.Td>
                  <Table.Td>{member.level}</Table.Td>
                  <Table.Td>${member.capital.toLocaleString()}</Table.Td>
                  <Table.Td>${member.commission.toFixed(2)}</Table.Td>
                  <Table.Td>{member.status}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>

        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default TeamScreen;
