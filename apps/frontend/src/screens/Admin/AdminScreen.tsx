import { FormEvent, useEffect, useState } from "react";
import axios from "axios";
import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  Pagination,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";
import api from "../../lib/api";
import { notify } from "../../ui/notifications/notify";

type Tab =
  | "overview"
  | "deposits"
  | "withdrawals"
  | "users"
  | "transactions"
  | "audit"
  | "announcements";
type Identity = { id: string; email: string; name: string | null };
type Deposit = {
  id: string;
  user: Identity;
  amount: number;
  expectedAmount: number | null;
  currency: string;
  network: string | null;
  status: string;
  txHash: string | null;
  walletAddress: string | null;
  senderAddress: string | null;
  createdAt: string;
  explorerUrl: string | null;
};
type Withdrawal = {
  id: string;
  user: Identity & { walletAddress: string | null };
  amount: number;
  fee: number;
  netAmount: number;
  currency: string;
  network: string;
  status: string;
  txHash: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  broadcastAt: string | null;
  completedAt: string | null;
  createdAt: string;
};
type Account = Identity & {
  role: string;
  createdAt: string;
  _count: { deposits: number; withdrawalRequests: number };
};
type AccountDetail = Account & {
  phone: string | null;
  walletAddress: string | null;
  spotBalances: { currency: string; available: number; locked: number }[];
  portfolio: { compoundingBalance: number } | null;
};
type Ledger = {
  id: string;
  user: Identity | null;
  account: string;
  currency: string | null;
  deltaMinor: string;
  refType: string;
  refId: string | null;
  createdAt: string;
};
type Audit = {
  id: string;
  actor: Identity;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
};
type Announcement = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
};
type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
type Overview = {
  users: number;
  pendingDeposits: number;
  reviewDeposits: number;
  pendingWithdrawals: number;
  pendingWithdrawalAmount: number;
  approvedWithdrawals: number;
  compoundingUSDT: number;
  balances: { currency: string; available: number; locked: number }[];
};
type Decision =
  | { kind: "review" | "verify"; deposit: Deposit }
  | { kind: "approve" | "reject"; withdrawal: Withdrawal }
  | { kind: "announce"; title: string; message: string };

const tabs: Tab[] = [
  "overview",
  "deposits",
  "withdrawals",
  "users",
  "transactions",
  "audit",
  "announcements",
];
const date = (value: string) => new Date(value).toLocaleString();
const amount = (value: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: 8 });
const message = (error: unknown) => {
  if (axios.isAxiosError<{ message?: string | string[] }>(error)) {
    const detail = error.response?.data?.message;
    return Array.isArray(detail) ? detail.join("; ") : detail || error.message;
  }
  return error instanceof Error ? error.message : "The operation failed";
};
const badge = (status: string) => (
  <Badge
    color={
      ["CONFIRMED", "APPROVED", "ADMIN"].includes(status)
        ? "green"
        : ["FAILED", "REJECTED"].includes(status)
        ? "red"
        : "yellow"
    }
  >
    {status}
  </Badge>
);

const AdminScreen = () => {
  const [access, setAccess] = useState<
    "loading" | "allowed" | "denied" | "error"
  >("loading");
  const [accessError, setAccessError] = useState("");
  const [accessRevision, setAccessRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setAccess("loading");
    api
      .get<{ role: string }>("/auth/me", { signal: controller.signal })
      .then(({ data }) =>
        setAccess(data.role === "ADMIN" ? "allowed" : "denied")
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setAccessError(message(error));
        setAccess("error");
      });
    return () => controller.abort();
  }, [accessRevision]);
  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="admin_panel_settings" title="Site operations" />
        {access === "loading" && (
          <Group>
            <Loader size="sm" />
            <Text>Checking administrator access...</Text>
          </Group>
        )}
        {access === "denied" && (
          <Alert color="red" title="Administrator access required">
            This account cannot access site operations.
          </Alert>
        )}
        {access === "error" && (
          <Alert color="red" title="Could not check access">
            {accessError}
            <Button mt="sm" onClick={() => setAccessRevision((v) => v + 1)}>
              Retry
            </Button>
          </Alert>
        )}
        {access === "allowed" && <Operations />}
        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

function Operations() {
  const [tab, setTab] = useState<Tab>("overview");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [users, setUsers] = useState<Account[]>([]);
  const [ledger, setLedger] = useState<Ledger[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [account, setAccount] = useState<AccountDetail | null>(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState("");
  const [txHash, setTxHash] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const pageSize = 25;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = {
      page,
      pageSize,
      q: q || undefined,
      status: status || undefined,
      userId: userId || undefined,
    };
    const config = { params, signal: controller.signal };
    const load = async () => {
      switch (tab) {
        case "overview":
          setOverview(
            (await api.get<Overview>("/admin/overview", config)).data
          );
          break;
        case "deposits": {
          const { data } = await api.get<Page<Deposit>>(
            "/admin/deposits",
            config
          );
          setDeposits(data.items);
          setTotal(data.total);
          break;
        }
        case "withdrawals": {
          const { data } = await api.get<Page<Withdrawal>>(
            "/admin/withdrawals",
            config
          );
          setWithdrawals(data.items);
          setTotal(data.total);
          break;
        }
        case "users": {
          const { data } = await api.get<Page<Account>>("/admin/users", config);
          setUsers(data.items);
          setTotal(data.total);
          break;
        }
        case "transactions": {
          const { data } = await api.get<Page<Ledger>>(
            "/admin/transactions",
            config
          );
          setLedger(data.items);
          setTotal(data.total);
          break;
        }
        case "audit": {
          const { data } = await api.get<Page<Audit>>("/admin/audit", config);
          setAudit(data.items);
          setTotal(data.total);
          break;
        }
        case "announcements": {
          const { data } = await api.get<Page<Announcement>>(
            "/admin/announcements",
            config
          );
          setAnnouncements(data.items);
          setTotal(data.total);
          break;
        }
      }
    };
    load()
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(message(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tab, page, q, status, userId, revision]);

  const changeTab = (value: string | null) => {
    if (!tabs.includes(value as Tab)) return;
    setTab(value as Tab);
    setPage(1);
    setStatus(null);
    setSearch("");
    setQ("");
    setUserId(null);
  };
  const openDecision = (value: Decision) => {
    setDecision(value);
    setNote("");
    setActionError("");
    setTxHash("deposit" in value ? value.deposit.txHash || "" : "");
  };
  const showAccount = async (id: string) => {
    setAccountLoading(true);
    try {
      setAccount(
        (await api.get<AccountDetail>(`/admin/users/${encodeURIComponent(id)}`))
          .data
      );
    } catch (failure: unknown) {
      notify.error(message(failure));
    } finally {
      setAccountLoading(false);
    }
  };
  const accountRecords = (
    target: "deposits" | "withdrawals" | "transactions"
  ) => {
    if (!account) return;
    changeTab(target);
    setUserId(account.id);
    setAccount(null);
  };
  const submitDecision = async (event: FormEvent) => {
    event.preventDefault();
    if (!decision || saving) return;
    setSaving(true);
    setActionError("");
    try {
      if (decision.kind === "announce") {
        await api.post("/admin/announcements", {
          title: decision.title,
          message: decision.message,
        });
        setAnnouncementTitle("");
        setAnnouncementMessage("");
      } else if ("deposit" in decision) {
        await api.post(
          `/admin/deposits/${decision.deposit.id}/${decision.kind}`,
          {
            note: note.trim(),
            ...(decision.kind === "verify" ? { txHash: txHash.trim() } : {}),
          },
          { timeout: 60000 }
        );
      } else {
        await api.post(
          `/admin/withdrawals/${decision.withdrawal.id}/${decision.kind}`,
          decision.kind === "reject"
            ? { reason: note.trim() }
            : { note: note.trim() }
        );
      }
      notify.success(
        decision.kind === "verify"
          ? "Payment verified on-chain and deposit confirmed"
          : "Operation recorded"
      );
      setDecision(null);
      setRevision((v) => v + 1);
    } catch (failure: unknown) {
      setActionError(
        `${message(
          failure
        )}. If the response was lost, refresh the records before retrying.`
      );
    } finally {
      setSaving(false);
    }
  };
  const empty = (columns: number) => (
    <Table.Tr>
      <Table.Td colSpan={columns}>
        <Text c="dimmed">No matching records.</Text>
      </Table.Td>
    </Table.Tr>
  );
  const identity = (user: Identity) => (
    <Button
      variant="subtle"
      size="compact-sm"
      disabled={accountLoading}
      onClick={() => showAccount(user.id)}
    >
      {user.email}
    </Button>
  );

  return (
    <Stack>
      <Alert color="blue">
        Operations only: no server settings or private keys. Deposit credit
        requires on-chain verification. Every decision and announcement is
        logged.
      </Alert>
      <Tabs value={tab} onChange={changeTab}>
        <Tabs.List style={{ flexWrap: "nowrap", overflowX: "auto" }}>
          {tabs.map((value) => (
            <Tabs.Tab
              key={value}
              value={value}
              style={{ textTransform: "capitalize", flexShrink: 0 }}
            >
              {value}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs>
      <Group justify="space-between">
        {tab !== "overview" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQ(search.trim());
            }}
          >
            <Group align="end">
              <TextInput
                label="Search records"
                placeholder={
                  tab === "announcements"
                    ? "Announcement title"
                    : "Email, ID, or reference"
                }
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value)}
                maxLength={200}
              />
              <Button type="submit">Search</Button>
            </Group>
          </form>
        )}
        {["deposits", "withdrawals"].includes(tab) && (
          <Select
            label="Status"
            placeholder="All statuses"
            clearable
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            data={
              tab === "deposits"
                ? [
                    "PENDING_REVIEW",
                    "PENDING",
                    "CONFIRMED",
                    "PAID",
                    "EXPIRED",
                    "FAILED",
                  ]
                : ["PENDING", "APPROVED", "REJECTED"]
            }
          />
        )}
        <Button
          variant="light"
          loading={loading}
          onClick={() => setRevision((v) => v + 1)}
        >
          Refresh
        </Button>
      </Group>
      {userId && (
        <Alert>
          User filter: {userId}{" "}
          <Button
            variant="subtle"
            size="xs"
            onClick={() => {
              setUserId(null);
              setPage(1);
            }}
          >
            Clear
          </Button>
        </Alert>
      )}
      {error && (
        <Alert color="red" title="Unable to load records">
          {error}
        </Alert>
      )}
      {loading && (
        <Group>
          <Loader size="sm" />
          <Text>Loading records...</Text>
        </Group>
      )}
      {!loading && !error && (
        <>
          {tab === "overview" && overview && (
            <>
              <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
                {[
                  ["Users", overview.users],
                  ["Pending deposits", overview.pendingDeposits],
                  ["Flagged deposits", overview.reviewDeposits],
                  [
                    "Pending withdrawals",
                    `${overview.pendingWithdrawals} (${amount(
                      overview.pendingWithdrawalAmount
                    )} USDT)`,
                  ],
                  ["Approved, not completed", overview.approvedWithdrawals],
                  [
                    "Compounding account balances",
                    `${amount(overview.compoundingUSDT)} USDT`,
                  ],
                ].map(([label, value]) => (
                  <Card key={label} withBorder>
                    <Text c="dimmed">{label}</Text>
                    <Title order={3}>{value}</Title>
                  </Card>
                ))}
              </SimpleGrid>
              <Card withBorder>
                <Title order={4}>Customer account balances</Title>
                <Text size="sm" c="dimmed">
                  Internal available/locked balances, not proof of on-chain
                  custody or a solvency report.
                </Text>
                {overview.balances.length === 0 && (
                  <Text>No account balances recorded.</Text>
                )}
                {overview.balances.map((b) => (
                  <Text key={b.currency}>
                    {b.currency}: {amount(b.available)} available /{" "}
                    {amount(b.locked)} locked
                  </Text>
                ))}
              </Card>
            </>
          )}
          {tab === "deposits" && (
            <>
              <Alert color="yellow">
                Review notes do not credit funds. Verify checks the transaction,
                token, receiving address, amount, sender when recorded, and
                network confirmation before crediting. Mismatched or ambiguous
                payments remain uncredited.
              </Alert>
              <Table.ScrollContainer minWidth={1000}>
                <Table striped>
                  <Table.Thead>
                    <Table.Tr>
                      {[
                        "Account / deposit",
                        "Amount",
                        "Network / address",
                        "Status",
                        "Transaction",
                        "Created",
                        "Actions",
                      ].map((h) => (
                        <Table.Th key={h}>{h}</Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {deposits.length === 0 && empty(7)}
                    {deposits.map((d) => (
                      <Table.Tr key={d.id}>
                        <Table.Td>
                          {identity(d.user)}
                          <Text size="xs">{d.id}</Text>
                        </Table.Td>
                        <Table.Td>
                          {amount(d.amount)} {d.currency}
                          <Text size="xs">
                            Expected: {amount(d.expectedAmount ?? d.amount)}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          {d.network || "Legacy"}
                          <Text size="xs">
                            {d.walletAddress || "No receiver"}
                          </Text>
                        </Table.Td>
                        <Table.Td>{badge(d.status)}</Table.Td>
                        <Table.Td>
                          {d.explorerUrl ? (
                            <a
                              href={d.explorerUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {d.txHash}
                            </a>
                          ) : (
                            d.txHash || "Not submitted"
                          )}
                        </Table.Td>
                        <Table.Td>{date(d.createdAt)}</Table.Td>
                        <Table.Td>
                          <Group gap="xs">
                            <Button
                              size="xs"
                              variant="light"
                              onClick={() =>
                                openDecision({ kind: "review", deposit: d })
                              }
                            >
                              Review note
                            </Button>
                            {["PENDING", "PENDING_REVIEW", "EXPIRED"].includes(
                              d.status
                            ) && (
                              <Button
                                size="xs"
                                onClick={() =>
                                  openDecision({ kind: "verify", deposit: d })
                                }
                              >
                                Verify payment
                              </Button>
                            )}
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </>
          )}
          {tab === "withdrawals" && (
            <>
              <Alert color="yellow">
                Approval authorizes a payout; it does not send funds.
                Broadcasting is not offered here because the existing payout
                code includes mock network handling. Completion timestamps below
                are historical records, not fresh chain verification.
              </Alert>
              <Table.ScrollContainer minWidth={1100}>
                <Table striped>
                  <Table.Thead>
                    <Table.Tr>
                      {[
                        "Account / request",
                        "Gross / fee / net",
                        "Network / current wallet",
                        "Decision",
                        "Payout tracking",
                        "Created",
                        "Actions",
                      ].map((h) => (
                        <Table.Th key={h}>{h}</Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {withdrawals.length === 0 && empty(7)}
                    {withdrawals.map((w) => (
                      <Table.Tr key={w.id}>
                        <Table.Td>
                          {identity(w.user)}
                          <Text size="xs">{w.id}</Text>
                        </Table.Td>
                        <Table.Td>
                          {amount(w.amount)} {w.currency}
                          <Text size="xs">
                            Fee: {amount(w.fee)} / Net: {amount(w.netAmount)}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          {w.network}
                          <Text size="xs">
                            {w.user.walletAddress || "No linked wallet"}
                          </Text>
                          <Text size="xs" c="dimmed">
                            Current profile address, not a payout snapshot
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          {badge(w.status)}
                          {w.approvedAt && (
                            <Text size="xs">
                              Approved: {date(w.approvedAt)} by {w.approvedBy}
                            </Text>
                          )}
                          {w.rejectionReason && (
                            <Text size="xs">{w.rejectionReason}</Text>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs">
                            {w.txHash || "No transaction recorded"}
                          </Text>
                          {w.broadcastAt && (
                            <Text size="xs">
                              Broadcast recorded: {date(w.broadcastAt)}
                            </Text>
                          )}
                          {w.completedAt && (
                            <Text size="xs">
                              Completion recorded: {date(w.completedAt)}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td>{date(w.createdAt)}</Table.Td>
                        <Table.Td>
                          {w.status === "PENDING" && (
                            <Group gap="xs">
                              <Button
                                size="xs"
                                onClick={() =>
                                  openDecision({
                                    kind: "approve",
                                    withdrawal: w,
                                  })
                                }
                              >
                                Approve
                              </Button>
                              <Button
                                size="xs"
                                color="red"
                                variant="light"
                                onClick={() =>
                                  openDecision({
                                    kind: "reject",
                                    withdrawal: w,
                                  })
                                }
                              >
                                Reject
                              </Button>
                            </Group>
                          )}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </>
          )}
          {tab === "users" && (
            <Table.ScrollContainer minWidth={650}>
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    {[
                      "Account",
                      "Role",
                      "Deposits / withdrawals",
                      "Joined",
                      "Details",
                    ].map((h) => (
                      <Table.Th key={h}>{h}</Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {users.length === 0 && empty(5)}
                  {users.map((u) => (
                    <Table.Tr key={u.id}>
                      <Table.Td>
                        {u.email}
                        <Text size="xs">{u.name || u.id}</Text>
                      </Table.Td>
                      <Table.Td>{badge(u.role)}</Table.Td>
                      <Table.Td>
                        {u._count.deposits} / {u._count.withdrawalRequests}
                      </Table.Td>
                      <Table.Td>{date(u.createdAt)}</Table.Td>
                      <Table.Td>
                        <Button
                          size="xs"
                          loading={accountLoading}
                          onClick={() => showAccount(u.id)}
                        >
                          View account
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
          {tab === "transactions" && (
            <>
              <Alert>
                Ledger entries show exact stored minor units. Historical sources
                use different scales; these entries are not summed or converted
                into a misleading account balance.
              </Alert>
              <Table.ScrollContainer minWidth={900}>
                <Table striped>
                  <Table.Thead>
                    <Table.Tr>
                      {[
                        "Time",
                        "User",
                        "Account",
                        "Currency",
                        "Delta (stored minor units)",
                        "Type / reference",
                      ].map((h) => (
                        <Table.Th key={h}>{h}</Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {ledger.length === 0 && empty(6)}
                    {ledger.map((l) => (
                      <Table.Tr key={l.id}>
                        <Table.Td>{date(l.createdAt)}</Table.Td>
                        <Table.Td>
                          {l.user ? identity(l.user) : "Platform"}
                        </Table.Td>
                        <Table.Td>{l.account}</Table.Td>
                        <Table.Td>{l.currency || "Unspecified"}</Table.Td>
                        <Table.Td>{l.deltaMinor}</Table.Td>
                        <Table.Td>
                          {l.refType}
                          <Text size="xs">{l.refId}</Text>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </>
          )}
          {tab === "audit" && (
            <Table.ScrollContainer minWidth={900}>
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    {[
                      "Time",
                      "Administrator",
                      "Action",
                      "Target",
                      "Details",
                    ].map((h) => (
                      <Table.Th key={h}>{h}</Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {audit.length === 0 && empty(5)}
                  {audit.map((a) => (
                    <Table.Tr key={a.id}>
                      <Table.Td>{date(a.createdAt)}</Table.Td>
                      <Table.Td>{a.actor.email}</Table.Td>
                      <Table.Td>{a.action}</Table.Td>
                      <Table.Td>
                        {a.targetType}
                        <Text size="xs">{a.targetId}</Text>
                      </Table.Td>
                      <Table.Td>
                        <Text
                          size="xs"
                          style={{
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {JSON.stringify(a.details, null, 2)}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
          {tab === "announcements" && (
            <>
              <Card withBorder>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    openDecision({
                      kind: "announce",
                      title: announcementTitle.trim(),
                      message: announcementMessage.trim(),
                    });
                  }}
                >
                  <Stack>
                    <Title order={4}>Publish a site announcement</Title>
                    <Text size="sm">
                      Visible to all users in Notifications. This does not send
                      email or SMS.
                    </Text>
                    <TextInput
                      required
                      minLength={3}
                      maxLength={120}
                      label="Title"
                      value={announcementTitle}
                      onChange={(e) =>
                        setAnnouncementTitle(e.currentTarget.value)
                      }
                    />
                    <Textarea
                      required
                      minLength={3}
                      maxLength={2000}
                      label="Message"
                      value={announcementMessage}
                      onChange={(e) =>
                        setAnnouncementMessage(e.currentTarget.value)
                      }
                      autosize
                      minRows={3}
                    />
                    <Button
                      type="submit"
                      disabled={
                        announcementTitle.trim().length < 3 ||
                        announcementMessage.trim().length < 3
                      }
                    >
                      Preview announcement
                    </Button>
                  </Stack>
                </form>
              </Card>
              {announcements.length === 0 && (
                <Text c="dimmed">No matching announcements.</Text>
              )}
              {announcements.map((a) => (
                <Card withBorder key={a.id}>
                  <Title order={5}>{a.title}</Title>
                  <Text style={{ whiteSpace: "pre-wrap" }}>{a.message}</Text>
                  <Text size="xs" c="dimmed">
                    {date(a.createdAt)}
                  </Text>
                </Card>
              ))}
            </>
          )}
          {tab !== "overview" && (
            <Group justify="space-between">
              <Text size="sm">{total} records</Text>
              <Pagination
                total={Math.max(1, Math.ceil(total / pageSize))}
                value={page}
                onChange={setPage}
              />
            </Group>
          )}
        </>
      )}
      <Modal
        opened={account !== null}
        onClose={() => setAccount(null)}
        title="User account"
        size="lg"
      >
        {account && (
          <Stack>
            <Title order={4}>{account.email}</Title>
            <Text>
              {account.name || "No name"} / {account.role}
            </Text>
            <Text size="sm">ID: {account.id}</Text>
            <Text size="sm">Joined: {date(account.createdAt)}</Text>
            <Text size="sm">Phone: {account.phone || "Not provided"}</Text>
            <Text size="sm">
              Linked wallet: {account.walletAddress || "Not linked"}
            </Text>
            {account.spotBalances.map((b) => (
              <Text key={b.currency}>
                {b.currency}: {amount(b.available)} available /{" "}
                {amount(b.locked)} locked
              </Text>
            ))}
            <Text>
              Compounding: {amount(account.portfolio?.compoundingBalance || 0)}{" "}
              USDT
            </Text>
            <Group>
              <Button onClick={() => accountRecords("deposits")}>
                Deposits ({account._count.deposits})
              </Button>
              <Button onClick={() => accountRecords("withdrawals")}>
                Withdrawals ({account._count.withdrawalRequests})
              </Button>
              <Button onClick={() => accountRecords("transactions")}>
                Transactions
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
      <Modal
        opened={decision !== null}
        onClose={() => {
          if (!saving) setDecision(null);
        }}
        closeOnClickOutside={!saving}
        closeOnEscape={!saving}
        withCloseButton={!saving}
        title="Confirm operation"
        size="lg"
      >
        {decision && (
          <form onSubmit={submitDecision}>
            <Stack>
              {decision.kind === "announce" ? (
                <>
                  <Title order={4}>{decision.title}</Title>
                  <Text style={{ whiteSpace: "pre-wrap" }}>
                    {decision.message}
                  </Text>
                  <Alert color="yellow">
                    Publish this message to every user's Notifications?
                  </Alert>
                </>
              ) : (
                <>
                  <Text fw={600} style={{ textTransform: "capitalize" }}>
                    {decision.kind}{" "}
                    {"deposit" in decision
                      ? `deposit for ${decision.deposit.user.email}`
                      : `withdrawal for ${decision.withdrawal.user.email}`}
                  </Text>
                  {"withdrawal" in decision && (
                    <Alert color="yellow">
                      {decision.withdrawal.amount}{" "}
                      {decision.withdrawal.currency} gross /{" "}
                      {decision.withdrawal.netAmount} net on{" "}
                      {decision.withdrawal.network}.{" "}
                      {decision.kind === "reject"
                        ? "Rejection returns the reserved gross amount once."
                        : "Approval does not broadcast a transaction."}
                    </Alert>
                  )}
                  {decision.kind === "verify" && (
                    <>
                      <Alert color="yellow">
                        This will credit only a verified matching on-chain
                        payment. Do not retry a timed-out request until you
                        refresh the deposit record.
                      </Alert>
                      <TextInput
                        label="Transaction hash"
                        required
                        pattern="(0x)?[0-9a-fA-F]{64}"
                        value={txHash}
                        onChange={(e) => setTxHash(e.currentTarget.value)}
                        disabled={saving}
                      />
                    </>
                  )}
                  <Textarea
                    label={
                      decision.kind === "reject"
                        ? "Rejection reason (visible to the user)"
                        : "Decision / review note"
                    }
                    required
                    minLength={3}
                    maxLength={2000}
                    value={note}
                    onChange={(e) => setNote(e.currentTarget.value)}
                    disabled={saving}
                    minRows={3}
                  />
                </>
              )}
              {actionError && <Alert color="red">{actionError}</Alert>}
              <Group justify="end">
                <Button
                  variant="default"
                  disabled={saving}
                  onClick={() => setDecision(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  color={decision.kind === "reject" ? "red" : "blue"}
                  loading={saving}
                  disabled={
                    decision.kind !== "announce" && note.trim().length < 3
                  }
                >
                  Confirm{" "}
                  {decision.kind === "announce" ? "publication" : decision.kind}
                </Button>
              </Group>
            </Stack>
          </form>
        )}
      </Modal>
    </Stack>
  );
}

export default AdminScreen;
