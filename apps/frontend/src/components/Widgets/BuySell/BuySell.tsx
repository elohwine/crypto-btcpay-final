import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import api from "../../../lib/api";
import { notify } from "../../../ui/notifications/notify";
import { useAuth } from "../../../lib/auth";

// components
import Box from "../../Common/Box";
import OrderPreviewModal from "./OrderPreviewModal";

type Props = {
  symbol?: string;
  marketPrice?: number | null;
};

type SpotBalance = {
  currency: string;
  available: number;
  locked: number;
};

const DEFAULT_SYMBOL = "BTC_USDT";
const PRIMARY_TRADABLE_SYMBOL = "BTC_USDT";

const BuySell: React.FC<Props> = ({ symbol = DEFAULT_SYMBOL, marketPrice = null }) => {
  const { user } = useAuth();
  const location = useLocation();
  const [primaryTab, setPrimaryTab] = useState<number>(0);
  const [orderType, setOrderType] = useState<"LIMIT" | "MARKET">("LIMIT");
  const [price, setPrice] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [balances, setBalances] = useState<SpotBalance[]>([]);
  const [loadingBalances, setLoadingBalances] = useState<boolean>(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [liveBid, setLiveBid] = useState<number | null>(null);
  const [liveAsk, setLiveAsk] = useState<number | null>(null);
  const [hasBookLiquidity, setHasBookLiquidity] = useState<boolean>(true);
  const balancesLoadedRef = useRef(false);
  const pollingRef = useRef(false);
  const quotePollingRef = useRef(false);

  const [baseCurrency, quoteCurrency] = symbol.split("_");
  const isTradableSymbol = symbol === PRIMARY_TRADABLE_SYMBOL;
  const displayLivePrice =
    livePrice && livePrice > 0
      ? livePrice
      : marketPrice && marketPrice > 0
      ? marketPrice
      : null;

  const quoteBalance = balances.find((item) => item.currency === quoteCurrency);
  const baseBalance = balances.find((item) => item.currency === baseCurrency);

  const loadBalances = async () => {
    if (pollingRef.current) return;
    if (!user?.id) {
      setBalances([]);
      setLoadingBalances(false);
      balancesLoadedRef.current = false;
      return;
    }
    if (!balancesLoadedRef.current) {
      setLoadingBalances(true);
    }
    pollingRef.current = true;
    try {
      const res = await api.get("/spot/balances/me");
      const rows = Array.isArray(res.data) ? res.data : [];
      setBalances(rows);
      balancesLoadedRef.current = true;
    } catch (error: any) {
      if (error?.response?.status !== 401) {
        notify.error("Failed to load spot balances");
      }
    } finally {
      pollingRef.current = false;
      setLoadingBalances(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (!mounted) return;
      await loadBalances();
    };

    run();
    const timer = window.setInterval(run, 10000);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [symbol]);

  useEffect(() => {
    let mounted = true;

    const loadQuote = async () => {
      if (quotePollingRef.current) return;
      quotePollingRef.current = true;
      try {
        const [marketRes, orderBookRes, tradesRes] = await Promise.all([
          api.get("/spot/markets", { params: { includeOrderBookTop: "true" } }),
          api.get(`/spot/orderbook/${symbol}`, { params: { depth: 1 } }),
          api.get(`/spot/trades/${symbol}`, { params: { limit: 1 } }),
        ]);
        if (!mounted) return;

        const rows = Array.isArray(marketRes.data) ? marketRes.data : [];
        const row = rows.find((item: any) => String(item?.symbol) === symbol);
        const marketPrice = Number(row?.lastPrice || 0);
        const latestTrade = Array.isArray(tradesRes.data?.trades)
          ? tradesRes.data.trades[0]
          : null;
        const tradePrice = Number(latestTrade?.price || 0);

        const book = orderBookRes.data || {};
        const bidLevel = Array.isArray(book?.bids) && book.bids.length ? book.bids[0] : null;
        const askLevel = Array.isArray(book?.asks) && book.asks.length ? book.asks[0] : null;
        const bid = Number(bidLevel?.price ?? bidLevel?.[0] ?? 0);
        const ask = Number(askLevel?.price ?? askLevel?.[0] ?? 0);
        const liquidity = (Array.isArray(book?.bids) && book.bids.length > 0) || (Array.isArray(book?.asks) && book.asks.length > 0);
        const resolvedPrice = marketPrice > 0 ? marketPrice : tradePrice;

        setLivePrice(Number.isFinite(resolvedPrice) && resolvedPrice > 0 ? resolvedPrice : null);
        setLiveBid(Number.isFinite(bid) && bid > 0 ? bid : null);
        setLiveAsk(Number.isFinite(ask) && ask > 0 ? ask : null);
        setHasBookLiquidity(liquidity);
      } catch {
        if (!mounted) return;
        setLivePrice(null);
        setLiveBid(null);
        setLiveAsk(null);
        setHasBookLiquidity(false);
      } finally {
        quotePollingRef.current = false;
      }
    };

    loadQuote();
    const timer = window.setInterval(loadQuote, 5000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [symbol]);

  /**
   * Handles the primary tab change event.
   *
   * @param {number} tabNum - The number of the tab to be selected.
   */
  const handlePrimaryTab = (tabNum: number): void => {
    setPrimaryTab(tabNum);
  };

  const handleShowPreview = async () => {
    if (!isTradableSymbol) {
      notify.info("Trading is enabled only for BTC/USDT right now");
      return;
    }
    if (!user?.id) {
      notify.info("Sign in to place spot orders");
      return;
    }
    const numericPrice = Number(price);
    const numericQuantity = Number(quantity);
    if (orderType === "LIMIT" && (!Number.isFinite(numericPrice) || numericPrice <= 0)) {
      notify.error("Enter a valid limit price");
      return;
    }
    if (!Number.isFinite(numericQuantity) || numericQuantity <= 0) {
      notify.error("Enter a valid quantity");
      return;
    }

    setPreviewModalOpen(true);
  };

  const executeOrder = async () => {
    setSubmitting(true);
    try {
      const numericPrice = Number(price);
      const numericQuantity = Number(quantity);
      const payload = {
        symbol,
        side: primaryTab === 0 ? "BUY" : "SELL",
        type: orderType,
        ...(orderType === "LIMIT" ? { price: numericPrice } : {}),
        quantity: numericQuantity,
      };
      const res = await api.post("/spot/orders", payload);
      const fills = Array.isArray(res.data?.trades) ? res.data.trades.length : 0;
      notify.success(
        fills > 0
          ? `Order placed and matched with ${fills} fill${fills === 1 ? "" : "s"}`
            : orderType === "MARKET"
            ? "Market order executed"
            : "Limit order placed"
      );
      setPrice("");
      setQuantity("");
      setPreviewModalOpen(false);
      await loadBalances();
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        "Failed to place spot order";
      notify.error(String(msg));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseLivePrice = () => {
    const nextPrice =
      primaryTab === 0
        ? liveAsk || livePrice || marketPrice
        : liveBid || livePrice || marketPrice;
    if (!nextPrice || nextPrice <= 0) {
      notify.info("Live price is not available yet");
      return;
    }
    setPrice(nextPrice.toFixed(4));
  };

  useEffect(() => {
    if (orderType !== "LIMIT") return;
    if (price.trim().length > 0) return;
    const nextPrice =
      primaryTab === 0
        ? liveAsk || livePrice || marketPrice
        : liveBid || livePrice || marketPrice;
    if (nextPrice && nextPrice > 0) {
      setPrice(nextPrice.toFixed(4));
    }
  }, [orderType, primaryTab, liveAsk, liveBid, livePrice, marketPrice, price]);

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <div className="flex flex-center flex-space-between">
          <p>Buy-sell</p>
        </div>
      </div>
      <div className="box-horizontal-padding box-content-height-nobutton">
        <div style={{ marginBottom: 12 }}>
          <div className="gray" style={{ fontSize: 12, marginBottom: 6 }}>
            Trading pair
          </div>
          <strong>{baseCurrency}/{quoteCurrency}</strong>
          <div className="gray" style={{ fontSize: 12, marginTop: 8 }}>
            Live price: {displayLivePrice ? displayLivePrice.toFixed(4) : "--"} {quoteCurrency}
          </div>
          <div className="gray" style={{ fontSize: 12, marginTop: 4 }}>
            Best bid/ask: {liveBid ? liveBid.toFixed(4) : "--"} / {liveAsk ? liveAsk.toFixed(4) : "--"}
          </div>
          {!hasBookLiquidity && (
            <div className="gray" style={{ fontSize: 12, marginTop: 4 }}>
              Order book liquidity is currently empty. Last trade price is still live.
            </div>
          )}
          {!isTradableSymbol && (
            <div className="gray" style={{ fontSize: 12, marginTop: 4 }}>
              Display-only pair. Place trades on BTC/USDT for now.
            </div>
          )}
          <div className="gray" style={{ fontSize: 12, marginTop: 8 }}>
            {loadingBalances
              ? "Loading balances..."
              : !user?.id
              ? `Sign in to view ${quoteCurrency} and ${baseCurrency} balances`
              : `Available ${quoteCurrency}: ${Number(
                  quoteBalance?.available || 0
                ).toFixed(4)} | Available ${baseCurrency}: ${Number(
                  baseBalance?.available || 0
                ).toFixed(8)}`}
          </div>
          <div className="gray" style={{ fontSize: 12, marginTop: 4 }}>
            Locked {quoteCurrency}: {Number(quoteBalance?.locked || 0).toFixed(4)} | Locked {baseCurrency}: {Number(baseBalance?.locked || 0).toFixed(8)}
          </div>
        </div>

        <div className="tabs no-select" style={{ marginBottom: 12 }}>
          <button
            type="button"
            onClick={() => setOrderType("LIMIT")}
            className={orderType === "LIMIT" ? "active" : "passive"}
          >
            LIMIT
          </button>
          <button
            type="button"
            onClick={() => setOrderType("MARKET")}
            className={orderType === "MARKET" ? "active" : "passive"}
          >
            MARKET
          </button>
        </div>

        <div className="tabs no-select">
          <button
            type="button"
            onClick={() => handlePrimaryTab(0)}
            className={primaryTab === 0 ? "active" : "passive"}
          >
            BUY
          </button>
          <button
            type="button"
            onClick={() => handlePrimaryTab(1)}
            className={primaryTab === 1 ? "active" : "passive"}
          >
            SELL
          </button>
        </div>

        <div className="gray" style={{ fontSize: 12, marginBottom: 12 }}>
          {orderType === "LIMIT"
            ? "Limit orders rest on the book until they match or are cancelled."
            : "Market orders execute immediately against the best available book liquidity."}
        </div>
        {orderType === "LIMIT" && (
          <>
            <div className="buy-sell-line flex flex-center flex-space-between no-select">
              <div>
                <strong>Limit price</strong>
                <i className="material-icons" title="Quoted in the counter currency.">
                  info
                </i>
              </div>
              <div className="right">
                <input
                  type="text"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                />
                <strong>{quoteCurrency}</strong>
              </div>
            </div>
            <div className="buy-sell-line flex flex-center flex-space-between no-select" style={{ marginTop: 8 }}>
              <div className="gray" style={{ fontSize: 12 }}>
                {primaryTab === 0 ? "Buy defaults to best ask" : "Sell defaults to best bid"}
              </div>
              <button
                type="button"
                className="button button-medium"
                style={{ padding: "6px 10px" }}
                onClick={handleUseLivePrice}
              >
                Use live price
              </button>
            </div>
          </>
        )}
        <div className="buy-sell-line flex flex-center flex-space-between no-select">
          <div>
            <strong>Amount</strong>
            <i className="material-icons" title="Quantity in the base asset.">
              info
            </i>
          </div>
          <div className="right">
            <input
              type="text"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0"
            />
            <strong>{baseCurrency}</strong>
          </div>
        </div>
        <div className="buy-sell-percentage flex flex-center flex-space-between no-select">
          <span>{primaryTab === 0 ? `Spend ${quoteCurrency}` : `Sell ${baseCurrency}`}</span>
          <span>
            {orderType === "LIMIT"
              ? `Est. total: ${Number((Number(price || 0) * Number(quantity || 0)).toFixed(8)).toString()}`
              : `Executes at best available price`}
          </span>
        </div>
        <div className="box-button box-vertical-padding">
          {user?.id ? (
            <button
              type="button"
              onClick={handleShowPreview}
              disabled={submitting || !isTradableSymbol}
              className={`button ${primaryTab === 0 ? "button-green" : "button-red"} button-medium button-block`}
            >
              {!isTradableSymbol
                ? "Trading locked to BTC/USDT"
                : submitting
                ? "Submitting..."
                : primaryTab === 0
                ? `Place a ${orderType.toLowerCase()} buy order`
                : `Place a ${orderType.toLowerCase()} sell order`}
            </button>
          ) : (
            <Link
              to={`/auth?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
              className="button button-purple button-medium button-block"
            >
              Sign in to trade
            </Link>
          )}
        </div>

        <OrderPreviewModal
          opened={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          onConfirm={executeOrder}
          side={primaryTab === 0 ? "BUY" : "SELL"}
          symbol={symbol}
          orderType={orderType}
          price={orderType === "LIMIT" ? Number(price) : undefined}
          quantity={Number(quantity)}
          baseAvailable={Number(baseBalance?.available || 0)}
          quoteAvailable={Number(quoteBalance?.available || 0)}
          referencePrice={displayLivePrice}
          loading={submitting}
        />
      </div>
    </Box>
  );
};

export default BuySell;
