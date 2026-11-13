import { useEffect, useMemo, useState } from "react";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import TopBar from "../../components/Tables/TopBar/TopBar";
import api from "../../lib/api";

type StatementRow = {
  id: string;
  source: string;
  wallet: string;
  direction: "IN" | "OUT";
  amount: number;
  status: string;
  createdAt: string;
};

const TransactionsScreen: React.FC = () => {
  const [data, setData] = useState<StatementRow[]>([]);
  const [keyword, setKeyword] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get("/auth/me/statements");
        if (!mounted) return;
        const rows = Array.isArray(res.data) ? (res.data as StatementRow[]) : [];
        setData(rows);
      } catch {
        if (!mounted) return;
        setData([]);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return data;
    return data.filter((item) => {
      const hay = `${item.source} ${item.wallet} ${item.status} ${item.id}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, keyword]);

  const handleSearchValue = (e: React.ChangeEvent<HTMLInputElement>): void => {
    setKeyword(e.target.value);
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
  };

  return (
    <SiteLayout>
      <Header icon="sort" title="Transactions" />
      <TopBar
        searchValue={keyword}
        searchSubmit={handleSearchSubmit}
        searchOnChange={handleSearchValue}
      />

      {loading ? (
        <div className="box-horizontal-padding box-vertical-padding">
          <p>Loading transactions...</p>
        </div>
      ) : filtered.length > 0 ? (
        <table className="data-table">
          <thead>
            <tr>
              <th className="left">Type</th>
              <th className="left">Wallet</th>
              <th className="left responsive-hide">Date</th>
              <th className="center">Direction</th>
              <th className="center">Amount</th>
              <th className="center">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <td className="left">{item.source}</td>
                <td className="left">{item.wallet}</td>
                <td className="left responsive-hide">{new Date(item.createdAt).toLocaleString()}</td>
                <td className="center">{item.direction}</td>
                <td className="center">{Number(item.amount || 0).toFixed(2)}</td>
                <td className="center">{item.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="box-horizontal-padding box-vertical-padding">
          <p>No transaction records found.</p>
        </div>
      )}
    </SiteLayout>
  );
};

export default TransactionsScreen;
