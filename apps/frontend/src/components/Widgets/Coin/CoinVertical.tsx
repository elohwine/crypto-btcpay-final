import { useState } from "react";

// components
import Box from "../../Common/Box";

// interfaces
interface IProps {
  item: any;
}

const CoinVertical: React.FC<IProps> = ({ item }) => {
  const [showMore, setShowMore] = useState<boolean>(false);

  /**
   * Toggles the state of showMore to true or false.
   */
  const handleShowMore = (): void => setShowMore(!showMore);

  /**
   * Slices the description of the item.
   * @param {string} description - The description of the item.
   * @returns {string} The sliced description.
   */
  const handleSliceDescription = (description: string): string => {
    if (description) {
      if (description.length > 100) {
        return `${item.description
          .replace(/(\r\n|\n|\r)/gm, " ")
          .replace(/\s+/g, " ")
          .slice(0, 100)}...`;
      }

      return description;
    }

    return "";
  };

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <div className="flex flex-center flex-space-between">
          <p>About</p>
        </div>
      </div>
      <div className="widget-coin-vertical box-content-height-nobutton">
        <div className="center">
          <div
            className="icon cover"
            style={{
              backgroundImage: `url('${item.icon}')`,
            }}
          />
        </div>
        <div>
          <div className="center">
            <h3>{item.name}</h3>
            <strong>{item.symbol}</strong>
            <div className="coin-price no-select">
              1 {item.symbol} = {item.amount} {item.currency}
            </div>
          </div>
          <div
            className="box-horizontal-padding"
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 10,
              marginTop: 12,
            }}
          >
            <div
              style={{
                background: "var(--surface-alt, rgba(0,0,0,0.03))",
                borderRadius: 10,
                padding: 10,
              }}
            >
              <div className="gray" style={{ fontSize: 12 }}>
                Pair
              </div>
              <strong>{item.exchange || `${item.symbol}/${item.currency}`}</strong>
            </div>
            <div
              style={{
                background: "var(--surface-alt, rgba(0,0,0,0.03))",
                borderRadius: 10,
                padding: 10,
              }}
            >
              <div className="gray" style={{ fontSize: 12 }}>
                Spread
              </div>
              <strong>{item.change || "--"}</strong>
            </div>
            <div
              style={{
                background: "var(--surface-alt, rgba(0,0,0,0.03))",
                borderRadius: 10,
                padding: 10,
              }}
            >
              <div className="gray" style={{ fontSize: 12 }}>
                Bid / Ask
              </div>
              <strong>{item.weight || "-- / --"}</strong>
            </div>
            <div
              style={{
                background: "var(--surface-alt, rgba(0,0,0,0.03))",
                borderRadius: 10,
                padding: 10,
              }}
            >
              <div className="gray" style={{ fontSize: 12 }}>
                Last update
              </div>
              <strong>{item.financialRate || "--"}</strong>
            </div>
          </div>
          <div className="box-horizontal-padding box-vertical-padding">
            {showMore ? (
              <p>{item.description}</p>
            ) : (
              <p>{handleSliceDescription(item.description)}</p>
            )}
            <button
              type="button"
              className="pointer"
              onClick={() => handleShowMore()}
            >
              {showMore ? "See less..." : "See more..."}
            </button>
          </div>
        </div>
      </div>
    </Box>
  );
};

export default CoinVertical;
