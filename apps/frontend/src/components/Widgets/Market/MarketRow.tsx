import { Link } from "react-router-dom";

// interfaces
interface IProps {
  item: any;
  onSelect?: (symbol: string) => void;
}

const MarketRow: React.FC<IProps> = ({ item, onSelect }) => {
  const color = item.status === 1 ? "green" : "red";
  const isTradeEnabled = String(item?.symbol || "").toUpperCase() === "BTC_USDT";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(event) => {
        const target = event.target as HTMLElement | null;
        // #region agent log
        fetch('http://127.0.0.1:7374/ingest/a2bc4807-abe3-41f5-8205-2f07fd27e9ea',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c6170'},body:JSON.stringify({sessionId:'0c6170',hypothesisId:'C',location:'MarketRow.tsx:rowClick',message:'market row clicked',data:{symbol:item.symbol,isTradeEnabled,targetTag:target?.tagName||null,targetClass:target?.className||null,rowScrollWidth:(event.currentTarget as HTMLElement).scrollWidth,rowClientWidth:(event.currentTarget as HTMLElement).clientWidth},timestamp:Date.now()})}).catch(()=>{});
        // #endregion
        item.symbol && onSelect?.(item.symbol);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          item.symbol && onSelect?.(item.symbol);
        }
      }}
      className="market-row flex flex-center flex-space-between"
      style={{
        width: "100%",
        background: item.selected ? "var(--primary-opaque, rgba(0,0,0,0.04))" : "transparent",
        cursor: "pointer",
        textAlign: "left",
        borderRadius: 8,
      }}
    >
      <div>
        <div
          className="icon cover"
          style={{ backgroundImage: `url('${item.icon}')` }}
        />
      </div>
      <div>
        <p>
          <strong>{item.name}</strong>
          <span className="gray">{item.date}</span>
        </p>
      </div>
      <div>
        <p className="right">
          <strong>
            {item.amount} {item.currency}
          </strong>
          <span className={color}>{item.change}</span>
        </p>
      </div>
      <div>
        <p className="right">
          <strong>{item.high || "--"}</strong>
          <span className="gray">High</span>
        </p>
      </div>
      <div>
        <p className="right">
          <strong>{item.low || "--"}</strong>
          <span className="gray">Low</span>
        </p>
      </div>
      <div>
        <p className="right">
          <strong>{item.volume || "--"}</strong>
          <span className="gray">24H Vol</span>
        </p>
      </div>
      <div>
        {isTradeEnabled ? (
          <Link
            to={item.symbol ? `/trade/${item.symbol}` : "/market"}
            className="button button-purple button-small"
            style={{ minWidth: 86, textAlign: "center" }}
            onClick={(event) => {
              event.stopPropagation();
              const link = event.currentTarget as HTMLElement;
              // #region agent log
              fetch('http://127.0.0.1:7374/ingest/a2bc4807-abe3-41f5-8205-2f07fd27e9ea',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c6170'},body:JSON.stringify({sessionId:'0c6170',hypothesisId:'C',location:'MarketRow.tsx:tradeLink',message:'Trade link clicked',data:{symbol:item.symbol,href:item.symbol?`/trade/${item.symbol}`:'/market',linkWidth:link.offsetWidth,linkHeight:link.offsetHeight},timestamp:Date.now()})}).catch(()=>{});
              // #endregion
            }}
          >
            {item.actionLabel || "Trade"}
          </Link>
        ) : (
          <button
            type="button"
            className="button button-small"
            disabled
            style={{
              minWidth: 86,
              textAlign: "center",
              opacity: 0.6,
              cursor: "not-allowed",
            }}
            onClick={(event) => event.stopPropagation()}
            aria-label={`Trading disabled for ${item.name}`}
          >
            Coming soon
          </button>
        )}
      </div>
    </div>
  );
};

export default MarketRow;
