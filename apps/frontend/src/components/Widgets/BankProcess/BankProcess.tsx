import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, Badge, Button, Collapse, Modal, NumberInput, TextInput } from "@mantine/core";
import {
  IconAlertCircle,
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconClockHour4,
  IconCopy,
  IconExternalLink,
  IconInfoCircle,
  IconLoader,
  IconWallet,
  IconBuildingBank,
} from "@tabler/icons-react";
import api from "../../../lib/api";
import { notify } from "../../../ui/notifications/notify";
import QRWithLogo from "../../QRWithLogo";
import LottiePlayer from "../../LottiePlayer/LottiePlayer";
import SuccessAnim from "../../../assets/lottie/Success.json";
import styles from "./BankProcess.module.css";
import { useAppTheme, hexToRgba } from "../../../lib/themeUtils";
import { useAuth } from "../../../lib/auth";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DepositNetwork = {
  key: string;
  label: string;
  available: boolean;
  autoSendSupported: boolean;
  address?: string | null;
  tokenContract?: string | null;
  tokenDecimals?: number;
  reason?: string | null;
};

type Deposit = {
  depositId: string;
  status: string;
  network: string;
  currency: string;
  amount: number;
  expectedAmount: number;
  receiveAddress: string | null;
  tokenContract?: string | null;
  tokenDecimals?: number;
  payFrom?: string | null;
  txHash?: string | null;
  explorerUrl?: string | null;
  expiresAt?: string | null;
  expired?: boolean;
  createdAt?: string;
  confirmedAt?: string | null;
  autoSendSupported?: boolean;
};

type PayFrom = "binance" | "okx" | "mexc" | "wallet" | "tron" | "browser";

type ExchangeGuide = {
  key: PayFrom;
  name: string;
  hint: string;
  networks: Partial<Record<string, { pick: string; path: string }>>;
};

/** Exact withdraw labels each exchange shows, so users don't pick the wrong network. */
const PAY_SOURCES: ExchangeGuide[] = [
  {
    key: "binance",
    name: "Binance",
    hint: "Withdraw USDT from your Binance wallet.",
    networks: {
      TRC20: { pick: "TRX (TRC20)", path: "Wallet → Withdraw → USDT → Network: TRX (TRC20)" },
      BEP20: { pick: "BSC (BEP20)", path: "Wallet → Withdraw → USDT → Network: BSC (BEP20)" },
      ERC20: { pick: "ETH (ERC20)", path: "Wallet → Withdraw → USDT → Network: ETH (ERC20)" },
    },
  },
  {
    key: "okx",
    name: "OKX",
    hint: "Withdraw USDT from your OKX account.",
    networks: {
      TRC20: { pick: "USDT-TRC20", path: "Assets → Withdraw → USDT → Network: USDT-TRC20" },
      BEP20: { pick: "USDT-BSC", path: "Assets → Withdraw → USDT → Network: USDT-BSC" },
      ERC20: { pick: "USDT-ERC20", path: "Assets → Withdraw → USDT → Network: USDT-ERC20" },
    },
  },
  {
    key: "mexc",
    name: "MEXC",
    hint: "Withdraw USDT from your MEXC account.",
    networks: {
      TRC20: { pick: "TRC20", path: "Assets → Withdraw → USDT → Network: TRC20" },
      BEP20: { pick: "BEP20(BSC)", path: "Assets → Withdraw → USDT → Network: BEP20(BSC)" },
      ERC20: { pick: "ERC20", path: "Assets → Withdraw → USDT → Network: ERC20" },
    },
  },
  {
    key: "wallet",
    name: "Another wallet",
    hint: "Trust Wallet, Ledger, or any app that can send USDT.",
    networks: {
      TRC20: { pick: "Tron (TRC20)", path: "Send USDT on the Tron (TRC20) network" },
      BEP20: { pick: "BNB Smart Chain (BEP20)", path: "Send USDT on BNB Smart Chain (BEP20)" },
      ERC20: { pick: "Ethereum (ERC20)", path: "Send USDT on Ethereum (ERC20)" },
    },
  },
];

const ACTIVE_DEPOSIT_KEY = "active_deposit_id";
const POLL_MS = 10000;

// Friendly copy for each network. Keys mirror the backend network keys.
const NETWORK_COPY: Record<string, { name: string; short: string; hint: string; exchangeLabel: string }> = {
  TRC20: {
    name: "Tron",
    short: "TRC20",
    hint: "Lowest fees, usually arrives in 1–3 minutes.",
    exchangeLabel: "TRC20 (Tron)",
  },
  BEP20: {
    name: "BNB Smart Chain",
    short: "BEP20",
    hint: "Low fees, usually arrives in a few minutes.",
    exchangeLabel: "BEP20 (BSC)",
  },
  ERC20: {
    name: "Ethereum",
    short: "ERC20",
    hint: "Higher network fees, can take longer.",
    exchangeLabel: "ERC20 (Ethereum)",
  },
};

const STATUS_COPY: Record<string, { label: string; tone: "waiting" | "done" | "warn" | "muted" }> = {
  PENDING: { label: "Waiting for payment", tone: "waiting" },
  PAID: { label: "Payment seen", tone: "waiting" },
  CONFIRMED: { label: "Added to balance", tone: "done" },
  PENDING_REVIEW: { label: "Being checked", tone: "warn" },
  EXPIRED: { label: "Expired", tone: "muted" },
  FAILED: { label: "Failed", tone: "warn" },
};

const formatAmount = (value: number | string | null | undefined) => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return "0";
  // show up to 6 decimals, trim trailing zeros
  return n.toFixed(6).replace(/\.?0+$/, "");
};

const shortAddress = (value: string | null | undefined) => {
  const v = String(value || "");
  if (v.length <= 16) return v;
  return `${v.slice(0, 8)}…${v.slice(-6)}`;
};

const copyText = async (value: string, label: string) => {
  try {
    await navigator.clipboard?.writeText(value);
    notify.success(`${label} copied`);
  } catch {
    notify.error("Copy failed — long-press to copy manually");
  }
};

const toBaseUnits = (amount: number | string, decimals: number) => {
  const s = String(amount);
  if (!s.includes(".")) return BigInt(s + "0".repeat(decimals)).toString();
  const [whole, frac] = s.split(".");
  const fracPadded = (frac + "0".repeat(decimals)).slice(0, decimals);
  const combined = (whole + fracPadded).replace(/^0+/, "") || "0";
  return BigInt(combined).toString();
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const BankProcess: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { primary, contrast } = useAppTheme();

  const [networks, setNetworks] = useState<DepositNetwork[]>([]);
  const [networksLoaded, setNetworksLoaded] = useState(false);
  const [minAmount, setMinAmount] = useState<number>(50);
  const [selectedNetwork, setSelectedNetwork] = useState<string>("TRC20");
  const [amount, setAmount] = useState<number | string>(50);
  const [payFrom, setPayFrom] = useState<PayFrom>("binance");
  const [browserWalletAvailable, setBrowserWalletAvailable] = useState(false);
  const [tronWalletAvailable, setTronWalletAvailable] = useState(false);

  const [deposit, setDeposit] = useState<Deposit | null>(null);
  const [creating, setCreating] = useState(false);
  const [sendingFromWallet, setSendingFromWallet] = useState(false);
  const [walletMessage, setWalletMessage] = useState<string | null>(null);

  const [showTxForm, setShowTxForm] = useState(false);
  const [txId, setTxId] = useState("");
  const [checkingTx, setCheckingTx] = useState(false);
  const [txMessage, setTxMessage] = useState<string | null>(null);

  const [history, setHistory] = useState<Deposit[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [successOpen, setSuccessOpen] = useState(false);
  const celebratedRef = useRef<string | null>(null);

  const availableNetworks = useMemo(() => networks.filter((n) => n.available), [networks]);
  const selectedInfo = networks.find((n) => n.key === selectedNetwork) || null;
  const copy = NETWORK_COPY[deposit?.network || selectedNetwork] || NETWORK_COPY.TRC20;
  const status = deposit?.status || null;
  const isDone = status === "CONFIRMED";
  const isExpired = Boolean(deposit && (deposit.status === "EXPIRED" || deposit.expired));
  const isReview = status === "PENDING_REVIEW";
  const isWaiting = Boolean(deposit && !isDone && !isReview && !isExpired);
  const canUseLinkedWallet = selectedNetwork === "TRC20" && tronWalletAvailable && Boolean(selectedInfo?.autoSendSupported);
  const canUseBrowserWallet =
    (selectedNetwork === "BEP20" || selectedNetwork === "ERC20") &&
    browserWalletAvailable &&
    Boolean(selectedInfo?.autoSendSupported);
  const activeGuide = PAY_SOURCES.find((s) => s.key === (deposit?.payFrom || payFrom)) || null;
  const networkGuide = activeGuide?.networks[deposit?.network || selectedNetwork];

  // ---------------------------------------------------------------------------
  // Data loading
  // ---------------------------------------------------------------------------

  const loadHistory = useCallback(async () => {
    if (!user?.id) {
      setHistory([]);
      return;
    }
    try {
      const res = await api.get("/deposits/me");
      setHistory(Array.isArray(res?.data) ? res.data : []);
    } catch {
      /* non-blocking */
    }
  }, [user?.id]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await api.get("/deposits/networks");
        if (!mounted) return;
        const rows: DepositNetwork[] = Array.isArray(res?.data?.networks) ? res.data.networks : [];
        setNetworks(rows);
        if (res?.data?.minAmount != null) setMinAmount(Math.max(50, Number(res.data.minAmount) || 50));
        const firstAvailable = rows.find((n) => n.available);
        if (firstAvailable && !rows.some((n) => n.key === "TRC20" && n.available)) {
          setSelectedNetwork(firstAvailable.key);
        }
      } catch {
        if (mounted) setNetworks([]);
      } finally {
        if (mounted) setNetworksLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Detect a Tron browser wallet (TronLink) without prompting the user.
  useEffect(() => {
    const check = () => {
      setTronWalletAvailable(Boolean((window as any).tronWeb));
      setBrowserWalletAvailable(Boolean((window as any).ethereum));
    };
    check();
    const t = setInterval(check, 2000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!canUseLinkedWallet && payFrom === "tron") setPayFrom("binance");
    if (!canUseBrowserWallet && payFrom === "browser") setPayFrom("binance");
  }, [canUseLinkedWallet, canUseBrowserWallet, payFrom]);

  // Restore an in-progress deposit after a refresh.
  useEffect(() => {
    if (!user?.id) return;
    const id = localStorage.getItem(ACTIVE_DEPOSIT_KEY);
    if (!id) return;
    (async () => {
      try {
        const res = await api.get(`/deposits/${id}`);
        const dep: Deposit | null = res?.data && !res.data.error ? res.data : null;
        if (dep && dep.status !== "CONFIRMED" && !(dep.status === "EXPIRED" || dep.expired)) {
          setDeposit(dep);
        } else {
          localStorage.removeItem(ACTIVE_DEPOSIT_KEY);
        }
      } catch {
        localStorage.removeItem(ACTIVE_DEPOSIT_KEY);
      }
    })();
  }, [user?.id]);

  // Poll the current deposit until it is confirmed.
  useEffect(() => {
    if (!deposit?.depositId || isDone) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await api.get(`/deposits/${deposit.depositId}`);
        if (cancelled) return;
        if (res?.data && !res.data.error) {
          setDeposit((prev) => ({ ...(prev || {}), ...res.data }));
        }
      } catch {
        /* retry on next tick */
      }
    };
    const t = setInterval(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [deposit?.depositId, isDone]);

  // Countdown clock.
  useEffect(() => {
    if (!deposit?.expiresAt || isDone) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deposit?.expiresAt, isDone]);

  // Celebrate once per deposit.
  useEffect(() => {
    if (!deposit?.depositId || !isDone) return;
    if (celebratedRef.current === deposit.depositId) return;
    celebratedRef.current = deposit.depositId;
    localStorage.removeItem(ACTIVE_DEPOSIT_KEY);
    setSuccessOpen(true);
    notify.success(`${formatAmount(deposit.amount)} USDT added to your balance`);
    loadHistory();
    const t = setTimeout(() => setSuccessOpen(false), 3500);
    return () => clearTimeout(t);
  }, [deposit?.depositId, deposit?.amount, isDone, loadHistory]);

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  const requireSignIn = () => {
    if (user?.id) return true;
    navigate(`/auth?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`);
    return false;
  };

  const sendWithTronWallet = async (dep: Deposit) => {
    const w = (window as any).tronWeb;
    if (!w || !w.ready) {
      setWalletMessage("Open your Tron wallet extension, unlock it, then try again.");
      return;
    }
    if (!dep.receiveAddress) {
      setWalletMessage("We couldn't get the deposit address. Please try again.");
      return;
    }
    const contractAddress = dep.tokenContract || selectedInfo?.tokenContract;
    if (!contractAddress) {
      setWalletMessage("USDT isn't available for one-click payment right now. Send it from your wallet instead.");
      return;
    }
    setSendingFromWallet(true);
    setWalletMessage("Approve the payment in your wallet…");
    try {
      if (w.request) {
        try {
          await w.request({ method: "tron_requestAccounts" });
        } catch {
          /* user may already be connected */
        }
      }
      const contract = await w.contract().at(contractAddress);
      const decimalsRaw = await contract.decimals().call();
      const decimals = Number(decimalsRaw?.toString?.() || decimalsRaw) || dep.tokenDecimals || 6;
      const units = toBaseUnits(dep.expectedAmount, decimals);
      const sendResult = await contract.transfer(dep.receiveAddress, units).send();
      const txHash =
        typeof sendResult === "string"
          ? sendResult
          : sendResult?.txID || sendResult?.txid || sendResult?.transaction?.txID || null;
      if (!txHash) {
        setWalletMessage("The payment wasn't sent. You can try again or send it from any wallet.");
        return;
      }
      setWalletMessage("Payment sent. Confirming on the network — this usually takes a minute.");
      // Report right away so the user doesn't have to wait for the watcher.
      let attempts = 0;
      while (attempts < 8) {
        attempts += 1;
        await new Promise((r) => setTimeout(r, attempts === 1 ? 6000 : 8000));
        try {
          const res = await api.post("/deposits/direct", { txHash, network: dep.network, depositId: dep.depositId });
          if (res?.data && !res.data.error) {
            setDeposit((prev) => ({ ...(prev || {}), ...res.data }));
            setWalletMessage(null);
            return;
          }
        } catch {
          /* keep trying */
        }
      }
      setWalletMessage("Payment sent. We'll add it to your balance as soon as the network confirms it.");
    } catch (e: any) {
      const msg = String(e?.message || e || "");
      setWalletMessage(
        /reject|denied|cancel/i.test(msg)
          ? "Payment cancelled in your wallet. You can try again or send it from any wallet."
          : "The wallet payment didn't go through. You can try again or send it from any wallet.",
      );
    } finally {
      setSendingFromWallet(false);
    }
  };

  const reportSentPayment = async (dep: Deposit, txHash: string) => {
    let attempts = 0;
    while (attempts < 8) {
      attempts += 1;
      await new Promise((r) => setTimeout(r, attempts === 1 ? 6000 : 8000));
      try {
        const res = await api.post("/deposits/direct", { txHash, network: dep.network, depositId: dep.depositId });
        if (res?.data && !res.data.error) {
          setDeposit((prev) => ({ ...(prev || {}), ...res.data }));
          setWalletMessage(null);
          return;
        }
      } catch {
        /* keep trying */
      }
    }
    setWalletMessage("Payment sent. We'll add it to your balance as soon as the network confirms it.");
  };

  /** MetaMask and other browser wallets (BNB Smart Chain or Ethereum). */
  const sendWithBrowserWallet = async (dep: Deposit) => {
    const eth = (window as any).ethereum;
    if (!eth?.request) {
      setWalletMessage("No browser wallet found. Send the payment from Binance, OKX, MEXC, or any wallet app instead.");
      return;
    }
    if (!dep.receiveAddress || !dep.tokenContract) {
      setWalletMessage("USDT isn't available for one-click payment on this network. Send it from your exchange instead.");
      return;
    }
    const chain = dep.network === "BEP20"
      ? { id: "0x38", name: "BNB Smart Chain", rpc: "https://bsc-dataseed.binance.org", symbol: "BNB" }
      : { id: "0x1", name: "Ethereum", rpc: "https://cloudflare-eth.com", symbol: "ETH" };
    setSendingFromWallet(true);
    setWalletMessage("Approve the payment in your wallet…");
    try {
      const accounts: string[] = await eth.request({ method: "eth_requestAccounts" });
      const from = accounts?.[0];
      if (!from) {
        setWalletMessage("Your wallet didn't share an account. Unlock it and try again.");
        return;
      }
      try {
        await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chain.id }] });
      } catch (switchErr: any) {
        if (switchErr?.code === 4902) {
          await eth.request({
            method: "wallet_addEthereumChain",
            params: [{ chainId: chain.id, chainName: chain.name, nativeCurrency: { name: chain.symbol, symbol: chain.symbol, decimals: 18 }, rpcUrls: [chain.rpc] }],
          });
        } else {
          throw switchErr;
        }
      }
      const decimals = dep.tokenDecimals || (dep.network === "BEP20" ? 18 : 6);
      const units = toBaseUnits(dep.expectedAmount, decimals);
      const data =
        "0xa9059cbb" +
        dep.receiveAddress.toLowerCase().replace(/^0x/, "").padStart(64, "0") +
        BigInt(units).toString(16).padStart(64, "0");
      const txHash = await eth.request({
        method: "eth_sendTransaction",
        params: [{ from, to: dep.tokenContract, data }],
      });
      if (!txHash) {
        setWalletMessage("The payment wasn't sent. You can try again or send it from your exchange.");
        return;
      }
      setWalletMessage("Payment sent. Confirming on the network — this usually takes a minute.");
      await reportSentPayment(dep, String(txHash));
    } catch (e: any) {
      const msg = String(e?.message || e || "");
      setWalletMessage(
        /reject|denied|cancel/i.test(msg)
          ? "Payment cancelled in your wallet. You can send it from Binance, OKX, or MEXC instead."
          : "The wallet payment didn't go through. You can send it from Binance, OKX, or MEXC instead.",
      );
    } finally {
      setSendingFromWallet(false);
    }
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignIn()) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      notify.error("Enter an amount greater than 0");
      return;
    }
    if (value < minAmount) {
      notify.error(`The minimum deposit is ${minAmount} USDT`);
      return;
    }
    if (!selectedInfo?.available) {
      notify.error("This network isn't available right now. Please pick another one.");
      return;
    }
    setCreating(true);
    setWalletMessage(null);
    setTxMessage(null);
    setShowTxForm(false);
    try {
      const body: Record<string, any> = { currency: "USDT", amount: value, network: selectedNetwork, payFrom };
      if (payFrom === "tron") {
        const w = (window as any).tronWeb;
        const addr = w?.defaultAddress?.base58 || "";
        if (addr) body.senderAddress = addr;
        body.payWithLinkedWallet = true;
      }
      const res = await api.post("/deposits", body);
      if (res?.data?.error) {
        notify.error(res.data.error);
        return;
      }
      const dep: Deposit = res.data;
      setDeposit(dep);
      localStorage.setItem(ACTIVE_DEPOSIT_KEY, dep.depositId);
      loadHistory();
      if (payFrom === "tron") await sendWithTronWallet(dep);
      if (payFrom === "browser") await sendWithBrowserWallet(dep);
    } catch (err: any) {
      notify.error(err?.response?.data?.message || err?.message || "We couldn't start the deposit. Please try again.");
    } finally {
      setCreating(false);
    }
  };

  const handleCheckTx = async () => {
    const value = txId.trim();
    if (!value) {
      notify.error("Paste the transaction ID first");
      return;
    }
    setCheckingTx(true);
    setTxMessage("Checking the network…");
    try {
      const res = await api.post("/deposits/direct", {
        txHash: value,
        network: deposit?.network || selectedNetwork,
        depositId: deposit?.depositId,
      });
      if (res?.data?.error) {
        setTxMessage(res.data.error);
        return;
      }
      setDeposit((prev) => ({ ...(prev || {}), ...res.data }));
      setTxId("");
      setTxMessage(null);
      if (res.data.status === "PENDING_REVIEW") {
        notify.info("Thanks — we've received your transaction and will check it shortly.");
      }
    } catch (err: any) {
      setTxMessage(err?.response?.data?.message || err?.message || "We couldn't check that transaction. Please try again.");
    } finally {
      setCheckingTx(false);
    }
  };

  const startOver = () => {
    localStorage.removeItem(ACTIVE_DEPOSIT_KEY);
    setDeposit(null);
    setWalletMessage(null);
    setTxMessage(null);
    setTxId("");
    setShowTxForm(false);
  };

  // ---------------------------------------------------------------------------
  // Derived display values
  // ---------------------------------------------------------------------------

  const remainingMs = deposit?.expiresAt ? new Date(deposit.expiresAt).getTime() - now : null;
  const countdown = (() => {
    if (remainingMs == null || remainingMs <= 0) return null;
    const total = Math.floor(remainingMs / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(s).padStart(2, "0")}`;
  })();

  const qrValue = (() => {
    if (!deposit?.receiveAddress) return "";
    if (deposit.network === "TRC20") return `tron:${deposit.receiveAddress}?amount=${deposit.expectedAmount}`;
    return deposit.receiveAddress;
  })();

  const usdtLogo = (() => {
    const svg = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#00b638"/><path d="M8 12.5c0-1.5 3-1.75 4.5-1.75 1.5 0 4.5.25 4.5 1.75s-3 1.75-4.5 1.75C11 14.25 8 14 8 12.5z" fill="#fff" opacity="0.95"/><path d="M12 7.5v9" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  })();

  const statusView = (() => {
    if (!deposit) return null;
    if (isDone) {
      return {
        icon: <IconCheck size={18} color="var(--success, #00b638)" />,
        title: `${formatAmount(deposit.amount)} USDT added to your balance`,
        body: "You can start using it right away.",
        tone: "done" as const,
      };
    }
    if (isReview) {
      return {
        icon: <IconClockHour4 size={18} />,
        title: "We've received your transaction",
        body: "It didn't match a deposit request exactly, so our team is checking it. This usually takes less than 24 hours.",
        tone: "warn" as const,
      };
    }
    if (isExpired) {
      return {
        icon: <IconAlertCircle size={18} />,
        title: "This deposit request has expired",
        body: "Already sent the payment? Paste the transaction ID below and we'll find it. Otherwise start a new deposit.",
        tone: "muted" as const,
      };
    }
    return {
      icon: <IconLoader size={18} className={styles.spin} />,
      title: walletMessage || "Waiting for your payment",
      body: walletMessage
        ? null
        : "We check the network automatically every 30 seconds. You can leave this page — your balance updates on its own.",
      tone: "waiting" as const,
    };
  })();

  // ---------------------------------------------------------------------------
  // Render helpers
  // ---------------------------------------------------------------------------

  const renderStepBadge = (n: number, active: boolean, done: boolean) => (
    <div
      className={styles.stepBadge}
      style={{
        background: done || active ? primary : "var(--surface)",
        color: done || active ? contrast : "var(--muted)",
        borderColor: done || active ? primary : "var(--surface-border)",
      }}
      aria-hidden
    >
      {done ? <IconCheck size={14} /> : n}
    </div>
  );

  const renderCopyRow = (label: string, value: string, display?: string, big?: boolean) => (
    <div className={styles.copyRow}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className={styles.copyLabel}>{label}</div>
        <div className={big ? styles.copyValueBig : styles.copyValue} title={value}>
          {display || value}
        </div>
      </div>
      <Button
        variant="light"
        size="xs"
        radius="md"
        leftSection={<IconCopy size={14} />}
        onClick={() => copyText(value, label)}
        aria-label={`Copy ${label.toLowerCase()}`}
      >
        Copy
      </Button>
    </div>
  );

  const renderStepOne = () => (
    <form onSubmit={handleContinue} className={styles.depositForm}>
      <div className={styles.stepHeader}>
        {renderStepBadge(1, true, false)}
        <div>
          <div className={styles.titleSmall}>How much do you want to add?</div>
          <div className={styles.subSmall}>You'll send USDT from any wallet or exchange.</div>
        </div>
      </div>

      <NumberInput
        value={amount}
        onChange={setAmount}
        min={minAmount}
        step={1}
        decimalScale={2}
        hideControls
        size="lg"
        radius="md"
        placeholder={`Amount (min ${minAmount} USDT)`}
        aria-label="Deposit amount in USDT"
        rightSection={<span className={styles.unitTag}>USDT</span>}
        rightSectionWidth={70}
        styles={{
          input: { backgroundColor: "var(--surface)", color: "var(--text)", borderColor: "var(--surface-border)", fontWeight: 600 },
        }}
      />

      <div>
        <div className={styles.fieldLabel}>Which network will you send on?</div>
        <div className={styles.networkGrid}>
          {availableNetworks.map((n) => {
            const c = NETWORK_COPY[n.key] || { name: n.label, short: n.key, hint: "" };
            const active = selectedNetwork === n.key;
            return (
              <button
                type="button"
                key={n.key}
                className={`${styles.methodCard} ${active ? styles.methodCardActive : ""}`}
                onClick={() => setSelectedNetwork(n.key)}
                aria-pressed={active}
              >
                <div className={styles.methodTitle}>
                  {c.name} <span className={styles.methodTag}>{c.short}</span>
                </div>
                <div className={styles.methodHint}>{c.hint}</div>
              </button>
            );
          })}
          {networksLoaded && !availableNetworks.length && (
            <Alert icon={<IconInfoCircle size={16} />} color="blue" variant="light">
              Deposits are temporarily unavailable. Please check back soon.
            </Alert>
          )}
        </div>
      </div>

      <div>
        <div className={styles.fieldLabel}>Where are you sending from?</div>
        <div className={styles.networkGrid}>
          {PAY_SOURCES.map((source) => {
            const active = payFrom === source.key;
            return (
              <button
                type="button"
                key={source.key}
                className={`${styles.methodCard} ${active ? styles.methodCardActive : ""}`}
                onClick={() => setPayFrom(source.key)}
                aria-pressed={active}
              >
                <div className={styles.methodTitle}>
                  <IconBuildingBank size={16} /> {source.name}
                </div>
                <div className={styles.methodHint}>{source.hint}</div>
              </button>
            );
          })}
          {canUseLinkedWallet && (
            <button
              type="button"
              className={`${styles.methodCard} ${payFrom === "tron" ? styles.methodCardActive : ""}`}
              onClick={() => setPayFrom("tron")}
              aria-pressed={payFrom === "tron"}
            >
              <div className={styles.methodTitle}>
                <IconWallet size={16} /> Tron browser wallet
              </div>
              <div className={styles.methodHint}>One click — approve the payment in your Tron wallet extension.</div>
            </button>
          )}
          {canUseBrowserWallet && (
            <button
              type="button"
              className={`${styles.methodCard} ${payFrom === "browser" ? styles.methodCardActive : ""}`}
              onClick={() => setPayFrom("browser")}
              aria-pressed={payFrom === "browser"}
            >
              <div className={styles.methodTitle}>
                <IconWallet size={16} /> MetaMask or browser wallet
              </div>
              <div className={styles.methodHint}>One click on BNB Smart Chain or Ethereum. Approve the payment in the extension.</div>
            </button>
          )}
        </div>
      </div>

      <Button type="submit" size="md" radius="md" fullWidth loading={creating} disabled={!availableNetworks.length}>
        {user?.id ? "Continue" : "Sign in to continue"}
      </Button>
    </form>
  );

  const renderStepTwo = () => {
    if (!deposit) return null;
    return (
      <div className={styles.depositForm}>
        <div className={styles.stepHeader}>
          {renderStepBadge(2, !isDone, isDone)}
          <div style={{ flex: 1 }}>
            <div className={styles.titleSmall}>{isDone ? "Payment received" : `Send exactly this amount on ${copy.name}`}</div>
            <div className={styles.subSmall}>
              {isDone
                ? "All done."
                : networkGuide
                ? `In ${activeGuide?.name || "your app"}, choose network ${networkGuide.pick}. A different network can lose your funds.`
                : `Use the ${copy.exchangeLabel} network. Sending on a different network can lose your funds.`}
            </div>
          </div>
          {!isDone && countdown && (
            <Badge variant="light" leftSection={<IconClockHour4 size={12} />} radius="md">
              {countdown}
            </Badge>
          )}
        </div>

        {!isDone && (
          <>
            {renderCopyRow("Amount to send", String(deposit.expectedAmount), `${formatAmount(deposit.expectedAmount)} USDT`, true)}
            {renderCopyRow("Deposit address", deposit.receiveAddress || "", deposit.receiveAddress || "")}
            <div className={styles.hintBox}>
              <IconInfoCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 600 }}>
                  {activeGuide ? (activeGuide.key === "wallet" ? "Sending from a wallet app" : `Sending from ${activeGuide.name}`) : "Sending the payment"}
                </div>
                <div>
                  {networkGuide?.path || `Send USDT on ${copy.exchangeLabel}`}. The exchange fee comes out on top, so the amount that <b>arrives</b> must
                  be {formatAmount(deposit.expectedAmount)} USDT. If it lands a little short, paste the transaction ID below and we'll find it.
                </div>
              </div>
            </div>
            {(deposit.payFrom === "tron" || payFrom === "tron") && deposit.network === "TRC20" && tronWalletAvailable && (
              <Button
                radius="md"
                size="md"
                fullWidth
                loading={sendingFromWallet}
                leftSection={<IconWallet size={16} />}
                onClick={() => sendWithTronWallet(deposit)}
              >
                Pay with my Tron browser wallet
              </Button>
            )}
            {(deposit.payFrom === "browser" || payFrom === "browser") &&
              (deposit.network === "BEP20" || deposit.network === "ERC20") &&
              browserWalletAvailable && (
              <Button
                radius="md"
                size="md"
                fullWidth
                loading={sendingFromWallet}
                leftSection={<IconWallet size={16} />}
                onClick={() => sendWithBrowserWallet(deposit)}
              >
                Pay with MetaMask
              </Button>
            )}
          </>
        )}

        {statusView && (
          <div
            className={`${styles.statusCard} ${
              statusView.tone === "done" ? styles.statusDone : statusView.tone === "warn" ? styles.statusWarn : statusView.tone === "muted" ? styles.statusMuted : styles.statusWaiting
            }`}
            role="status"
            aria-live="polite"
          >
            <div style={{ flexShrink: 0 }}>{statusView.icon}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>{statusView.title}</div>
              {statusView.body && <div className={styles.subSmall} style={{ marginTop: 4 }}>{statusView.body}</div>}
              {deposit.txHash && (
                <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span className={styles.subSmall}>Transaction {shortAddress(deposit.txHash)}</span>
                  {deposit.explorerUrl && (
                    <a href={deposit.explorerUrl} target="_blank" rel="noreferrer" className={styles.inlineLink}>
                      View <IconExternalLink size={12} />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {!isDone && !isReview && (
          <div>
            <button type="button" className={styles.disclosure} onClick={() => setShowTxForm((v) => !v)} aria-expanded={showTxForm}>
              {showTxForm ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
              Already sent it? Paste the transaction ID
            </button>
            <Collapse in={showTxForm}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                <TextInput
                  value={txId}
                  onChange={(e) => setTxId(e.currentTarget.value)}
                  placeholder="Transaction ID (TxID / hash) from your wallet or exchange"
                  aria-label="Transaction ID"
                  radius="md"
                  styles={{ input: { backgroundColor: "var(--surface)", color: "var(--text)", borderColor: "var(--surface-border)" } }}
                />
                <Button variant="light" radius="md" loading={checkingTx} onClick={handleCheckTx}>
                  Check payment
                </Button>
                {txMessage && (
                  <Alert icon={<IconInfoCircle size={16} />} color="blue" variant="light">
                    {txMessage}
                  </Alert>
                )}
              </div>
            </Collapse>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {isDone || isExpired || isReview ? (
            <Button radius="md" onClick={startOver} leftSection={<IconArrowLeft size={16} />}>
              {isDone ? "Make another deposit" : "Start a new deposit"}
            </Button>
          ) : (
            <Button variant="subtle" radius="md" onClick={startOver} leftSection={<IconArrowLeft size={16} />}>
              Change amount or network
            </Button>
          )}
          {isDone && (
            <Button variant="light" radius="md" onClick={() => navigate("/dashboard")}>
              Go to dashboard
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderSidePanel = () => {
    if (!deposit || isDone) {
      return (
        <div className={`${styles.card} ${styles.cardInnerFill}`}>
          <div className={styles.titleSmall}>How it works</div>
          <ol className={styles.howList}>
            <li>Tell us how much you want to add and which network you'll use.</li>
            <li>We show you an address and the exact amount to send. Pay from Binance, OKX, MEXC, or any wallet.</li>
            <li>Your balance updates automatically once the network confirms the payment — usually within minutes.</li>
          </ol>
          <div className={styles.hintBox}>
            <IconInfoCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>Only send USDT. Other coins sent to this address can't be recovered.</div>
          </div>
        </div>
      );
    }
    return (
      <div className={`${styles.card} ${styles.cardInnerFill}`}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className={styles.titleSmall}>Scan to pay</div>
          <div className={styles.netBadge}>{copy.exchangeLabel}</div>
        </div>
        <div className={styles.qrWrap}>
          <div className={styles.qrCard}>
            <div className={styles.qrContainer}>
              {qrValue ? (
                <QRWithLogo data={qrValue} logoSrc={usdtLogo} size={220} imageSize={0.18} type="svg" />
              ) : (
                <div style={{ width: 220, height: 220 }} />
              )}
            </div>
          </div>
        </div>
        <div className={styles.subSmall} style={{ textAlign: "center" }}>
          Scan with your wallet app, or copy the address and amount.
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <Button
            variant="outline"
            radius="md"
            size="sm"
            leftSection={<IconCopy size={14} />}
            onClick={() => copyText(deposit.receiveAddress || "", "Deposit address")}
            style={{ borderColor: primary, color: primary }}
          >
            Copy address
          </Button>
        </div>
      </div>
    );
  };

  const renderHistory = () => {
    if (!user?.id) return null;
    const rows = history.slice(0, 6);
    return (
      <div className={styles.card} style={{ marginTop: 4 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className={styles.titleSmall}>Your recent deposits</div>
          <button type="button" className={styles.ghostBtn} onClick={loadHistory}>
            Refresh
          </button>
        </div>
        {!rows.length ? (
          <div className={styles.subSmall}>No deposits yet. Your first one will show up here.</div>
        ) : (
          rows.map((item) => {
            const s = STATUS_COPY[item.status] || { label: item.status, tone: "muted" as const };
            const c = NETWORK_COPY[item.network] || NETWORK_COPY.TRC20;
            const isActive = deposit?.depositId === item.depositId;
            return (
              <button
                type="button"
                key={item.depositId}
                className={`${styles.historyItem} ${isActive ? styles.historyItemActive : ""}`}
                onClick={() => {
                  if (item.status === "CONFIRMED") return;
                  setDeposit(item);
                  localStorage.setItem(ACTIVE_DEPOSIT_KEY, item.depositId);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>
                    {formatAmount(item.status === "CONFIRMED" ? item.amount : item.expectedAmount)} USDT
                    <span className={styles.methodTag} style={{ marginLeft: 8 }}>{c.short}</span>
                  </div>
                  <div className={styles.subSmall}>{item.createdAt ? new Date(item.createdAt).toLocaleString() : ""}</div>
                </div>
                <span
                  className={`${styles.statusPill} ${
                    s.tone === "done" ? styles.statusDone : s.tone === "warn" ? styles.statusWarn : s.tone === "muted" ? styles.statusMuted : styles.statusWaiting
                  }`}
                >
                  {s.label}
                </span>
              </button>
            );
          })
        )}
      </div>
    );
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div style={{ fontFamily: "Poppins, sans-serif", color: "var(--text)" }}>
      <Modal opened={successOpen} onClose={() => setSuccessOpen(false)} title="Deposit received" size="sm" centered zIndex={99999999}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: 12 }}>
          <div aria-hidden style={{ borderRadius: 12, padding: 8, background: hexToRgba(primary, 0.06), pointerEvents: "none" }}>
            <LottiePlayer animationData={SuccessAnim} loop={false} autoplay style={{ width: 220, height: 220 }} />
          </div>
          <div style={{ marginTop: 8, fontWeight: 700, color: "var(--primary)" }}>
            {formatAmount(deposit?.amount)} USDT added to your balance
          </div>
        </div>
      </Modal>

      <div className={styles.columns}>
        <div className={styles.leftCol}>
          <div className={`${styles.card} ${styles.cardInnerFill}`}>{deposit ? renderStepTwo() : renderStepOne()}</div>
        </div>
        <div className={styles.rightCol}>{renderSidePanel()}</div>
      </div>

      {renderHistory()}
    </div>
  );
};

export default BankProcess;
