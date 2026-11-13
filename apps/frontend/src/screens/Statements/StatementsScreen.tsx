import { useMemo, useState } from "react";
import { Badge, Card, Group, SegmentedControl, Stack, Table, Text } from "@mantine/core";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import { usePortfolioSnapshot } from "../../hooks/usePortfolioSnapshot";

const StatementsScreen: React.FC = () => {
  const { deposits, activityLog } = usePortfolioSnapshot();
  const [wallet, setWallet] = useState("earnings");
  const [type, setType] = useState("all");

  const rows = useMemo(() => {
    const depositRows = deposits.map((d) => ({
      id: d.depositId,
      source: "DEPOSIT",
      wallet: "earnings",
      direction: "IN",
      amount: Number(d.amount || 0),
      createdAt: d.createdAt,
      status: d.status,
    }));

    const transferRows = activityLog.map((a) => ({
      id: a.id,
      source: a.kind,
      wallet: a.kind === "TRANSFER_IN" ? "compounding" : "earnings",
      direction: a.kind === "TRANSFER_IN" ? "OUT" : "OUT",
      amount: Number(a.amount || 0),
      createdAt: a.createdAt,
      status: "RECORDED",
    }));

    return [...depositRows, ...transferRows]
      .filter((r) => (wallet === "all" ? true : r.wallet === wallet))
      .filter((r) => (type === "all" ? true : type === "income" ? r.direction === "IN" : r.direction === "OUT"))
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }, [deposits, activityLog, wallet, type]);

  const totals = useMemo(() => {
    const incoming = rows.filter((r) => r.direction === "IN").reduce((s, r) => s + r.amount, 0);
    const outgoing = rows.filter((r) => r.direction === "OUT").reduce((s, r) => s + r.amount, 0);
    return { incoming, outgoing };
  }, [rows]);

  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="receipt_long" title="Statements" />

        <Card radius="xl" withBorder>
          <Group justify="space-between" mb="sm">
            <SegmentedControl
              value={wallet}
              onChange={setWallet}
              data={[
                { label: "All", value: "all" },
                { label: "Earnings", value: "earnings" },
                { label: "Compounding", value: "compounding" },
              ]}
            />
            <SegmentedControl
              value={type}
              onChange={setType}
              data={[
                { label: "All", value: "all" },
                { label: "Income", value: "income" },
                { label: "Expense", value: "expense" },
              ]}
            />
          </Group>

          <Group mb="sm">
            <Badge color="green">In +{totals.incoming.toFixed(2)}</Badge>
            <Badge color="red">Out -{totals.outgoing.toFixed(2)}</Badge>
          </Group>

          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Type</Table.Th>
                <Table.Th>Wallet</Table.Th>
                <Table.Th>Direction</Table.Th>
                <Table.Th ta="right">Amount</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Time</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={6}><Text size="sm" c="dimmed">No records yet.</Text></Table.Td>
                </Table.Tr>
              )}
              {rows.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td>{r.source}</Table.Td>
                  <Table.Td>{r.wallet}</Table.Td>
                  <Table.Td>{r.direction}</Table.Td>
                  <Table.Td ta="right">{r.amount.toFixed(2)}</Table.Td>
                  <Table.Td>{r.status}</Table.Td>
                  <Table.Td>{new Date(r.createdAt).toLocaleString()}</Table.Td>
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

export default StatementsScreen;
