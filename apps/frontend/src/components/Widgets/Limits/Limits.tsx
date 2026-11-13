import { useState } from "react";

// components
import Box from "../../Common/Box";
import LimitsRow from "./LimitsRow";

// interfaces
interface ICrypto {
  id: number;
  icon: string;
  status: number;
  currency: string;
  limit24h: string;
  limit30d: string;
}

const Limits: React.FC = () => {
  const [data, setData] = useState<ICrypto[]>([]);

  return (
    <Box>
      <div className="box-title box-vertical-padding box-horizontal-padding no-select">
        <div className="flex flex-center flex-space-between">
          <div>
            <p>Limits</p>
          </div>
          <ul>
            <li>
              <button type="button" className="active">
                Deposit
              </button>
            </li>
            <li>
              <button type="button">Withdrawal</button>
            </li>
          </ul>
        </div>
      </div>
      <div className="box-content box-content-height-nobutton">
        <div className="limits-header-row flex flex-center flex-space-between no-select">
          <div>&nbsp;</div>
          <div className="center">
            <span className="gray">24h limit</span>
          </div>
          <div className="center">
            <span className="gray">30d limit</span>
          </div>
          <div className="center">
            <span className="gray">Status</span>
          </div>
        </div>

        {data && data.length > 0 ? (
          data.map((item) => (
            <LimitsRow key={item.id.toString()} item={item} />
          ))
        ) : (
          <div className="box-horizontal-padding box-vertical-padding">
            <p>Limits are not configured yet.</p>
          </div>
        )}
      </div>
    </Box>
  );
};

export default Limits;
