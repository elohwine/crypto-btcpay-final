import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../lib/api";
import {
  formatCountdown,
  getDailyRate,
  getNextDropDate,
  type TransferLogItem,
} from "../lib/compounding";
import { useAuth } from "../lib/auth";

type DepositRow = {
  depositId: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
  txHash?: string | null;
};

type SpotBalanceRow = {
  currency: string;
  available: number;
  locked: number;
};

type StatementRow = {
  id: string;
  source: string;
  wallet: string;
  direction: "IN" | "OUT";
  amount: number;
  status: string;
  createdAt: string;
};

type WithdrawalRow = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
};

export function usePortfolioSnapshot() {
  const { user } = useAuth();
  const [deposits, setDeposits] = useState<DepositRow[]>([]);
  const [balances, setBalances] = useState<SpotBalanceRow[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [compounding, setCompounding] = useState<number>(0);
  const [activityLog, setActivityLog] = useState<TransferLogItem[]>([]);
  const [countdown, setCountdown] = useState("00:00:00");
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!hasLoadedRef.current) {
      setLoading(true);
    }
    try {
      const [depRes, balRes, portfolioRes, statementsRes, withdrawalsRes] = await Promise.all([
        api.get("/deposits/me"),
        api.get("/spot/balances/me"),
        api.get("/auth/me/portfolio"),
        api.get("/auth/me/statements"),
        api.get("/auth/me/withdrawals"),
      ]);
      setDeposits(Array.isArray(depRes.data) ? depRes.data : []);
      setBalances(Array.isArray(balRes.data) ? balRes.data : []);
      setCompounding(Number(portfolioRes?.data?.compounding || 0));
      setWithdrawals(Array.isArray(withdrawalsRes.data) ? withdrawalsRes.data : []);

      const statementRows = Array.isArray(statementsRes.data)
        ? (statementsRes.data as StatementRow[])
        : [];
      const transfers = statementRows
        .filter(
          (row) =>
            row.source === "TRANSFER_IN" || row.source === "WITHDRAW_REQUEST"
        )
        .map((row) => ({
          id: row.id,
          kind:
            row.source === "TRANSFER_IN" ? "TRANSFER_IN" : "WITHDRAW_REQUEST",
          amount: Number(row.amount || 0),
          currency: "USDT",
          createdAt: row.createdAt,
          note: row.source === "TRANSFER_IN" ? "Moved to compounding" : "Withdrawal request",
        })) as TransferLogItem[];
      setActivityLog(transfers);
      hasLoadedRef.current = true;
      // #region agent log
      const usdt = (Array.isArray(balRes.data) ? balRes.data : []).find((b: any) => b.currency === "USDT");
      fetch('http://127.0.0.1:7374/ingest/a2bc4807-abe3-41f5-8205-2f07fd27e9ea',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c6170'},body:JSON.stringify({sessionId:'0c6170',hypothesisId:'A-B',location:'usePortfolioSnapshot.ts:refresh',message:'portfolio snapshot loaded',data:{confirmedDeposits:(Array.isArray(depRes.data)?depRes.data:[]).filter((d:any)=>d.status==='CONFIRMED').reduce((s:number,d:any)=>s+Number(d.amount||0),0),spotAvailable:Number(usdt?.available||0),spotLocked:Number(usdt?.locked||0),compounding:Number(portfolioRes?.data?.compounding||0),earningsFromSpotAvailable:Number(usdt?.available||0),balanceCount:Array.isArray(balRes.data)?balRes.data.length:0},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
    } catch {
      setDeposits([]);
      setBalances([]);
      setCompounding(0);
      setActivityLog([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      hasLoadedRef.current = false;
      setLoading(false);
      setDeposits([]);
      setBalances([]);
      setWithdrawals([]);
      setWithdrawals([]);
      setCompounding(0);
      setActivityLog([]);
      return;
    }
    refresh();
    const t = window.setInterval(refresh, 10000);
    return () => window.clearInterval(t);
  }, [refresh, user?.id]);

  useEffect(() => {
    const tick = () => {
      const next = formatCountdown(getNextDropDate());
      setCountdown(next);
      // #region agent log
      if (next === "00:00:00" || next === "00:00:01" || next === "00:00:02") {
        fetch('http://127.0.0.1:7374/ingest/a2bc4807-abe3-41f5-8205-2f07fd27e9ea',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c6170'},body:JSON.stringify({sessionId:'0c6170',hypothesisId:'A-E',location:'usePortfolioSnapshot.ts:tick',message:'drop timer at zero, no earnings credit call exists',data:{countdown:next},timestamp:Date.now()})}).catch(()=>{});
      }
      // #endregion
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const earnings = useMemo(() => {
    const usdt = balances.find((b) => b.currency === "USDT");
    return Number(usdt?.available || 0);
  }, [balances]);

  const confirmedDepositTotal = useMemo(() => {
    return deposits
      .filter((d) => d.status === "CONFIRMED")
      .reduce((sum, d) => sum + Number(d.amount || 0), 0);
  }, [deposits]);

  const latestWithdrawal = useMemo(() => {
    return [...withdrawals].sort(
      (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
    )[0] || null;
  }, [withdrawals]);

  const dailyRate = useMemo(() => getDailyRate(compounding), [compounding]);
  const perSession = useMemo(
    () => (compounding * (dailyRate / 100)) / 2,
    [compounding, dailyRate]
  );

  const transferToCompounding = useCallback(
    async (amount: number) => {
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Enter a valid amount");
      }
      if (amount > earnings) {
        throw new Error("Amount exceeds earnings account");
      }
      await api.post("/auth/me/transfer", {
        currency: "USDT",
        amount,
      });
      await refresh();
    },
    [earnings, refresh]
  );

  const requestWithdraw = useCallback(
    async (amount: number, network: string) => {
      await api.post("/auth/me/withdraw", {
        currency: "USDT",
        amount,
        network,
      });
      await refresh();
    },
    [refresh]
  );

  return {
    loading,
    deposits,
    balances,
    earnings,
    compounding,
    confirmedDepositTotal,
    dailyRate,
    perSession,
    countdown,
    activityLog,
    refresh,
    latestWithdrawal,
    transferToCompounding,
    requestWithdraw,
  };
}
