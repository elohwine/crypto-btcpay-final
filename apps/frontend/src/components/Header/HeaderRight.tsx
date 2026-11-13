import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import SessionDropdown from "./SessionDropdown";
import ThemeSwitch from "../ThemeSwitch/ThemeSwitch";
import useClickOutside from "../../hooks/useClickOutside";

const HeaderRight: React.FC = () => {
  const location = useLocation();
  const spotMenuRef = useRef<HTMLLIElement | null>(null);
  const [spotMenuOpen, setSpotMenuOpen] = useState(false);
  // SessionDropdown handles auth display and signout. No need to access auth here.

  useClickOutside(spotMenuRef, () => setSpotMenuOpen(false));

  useEffect(() => {
    setSpotMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className="header-right no-select">
      <div className="flex flex-center">
        <ul className="header-menu nowrap">
          <li>
            <Link
              to="/market"
              className={
                location.pathname.toLowerCase().includes("/market")
                  ? "active"
                  : "passive"
              }
            >
              Markets
            </Link>
          </li>
          <li ref={spotMenuRef}>
            <button
              type="button"
              className={`spot-menu-button ${spotMenuOpen ? "active" : "passive"}`}
              onClick={() => setSpotMenuOpen((current) => !current)}
            >
              Trade
              <i className="material-icons" style={{ fontSize: 16, marginLeft: 4, verticalAlign: "middle" }}>
                arrow_drop_down
              </i>
            </button>
            {spotMenuOpen && (
              <ul className="box-dropdown" style={{ left: 0, right: "auto", top: 46, minWidth: 190 }}>
                <li>
                  <Link to="/market" onClick={() => setSpotMenuOpen(false)}>
                    <i className="material-icons">show_chart</i>
                    Spot market
                  </Link>
                </li>
                <li>
                  <Link to="/deposit" onClick={() => setSpotMenuOpen(false)}>
                    <i className="material-icons">account_balance_wallet</i>
                    Deposit
                  </Link>
                </li>
                <li>
                  <Link to="/transactions" onClick={() => setSpotMenuOpen(false)}>
                    <i className="material-icons">receipt_long</i>
                    Transactions
                  </Link>
                </li>
              </ul>
            )}
          </li>
          <li>
            <Link
              to="/dashboard"
              className={
                location.pathname.toLowerCase().includes("/dashboard")
                  ? "active"
                  : "passive"
              }
            >
              Dashboard
            </Link>
          </li>
          <li>
            <Link
              to="/team"
              className={
                location.pathname.toLowerCase().includes("/team")
                  ? "active"
                  : "passive"
              }
            >
              Team
            </Link>
          </li>
          <li>
            <Link
              to="/me"
              className={
                location.pathname.toLowerCase().includes("/me")
                  ? "active"
                  : "passive"
              }
            >
              Account
            </Link>
          </li>
        </ul>
        <ul className="header-icons nowrap">
          <li>
            <Link to="/search">
              <i className="material-icons">search</i>
            </Link>
          </li>
          <li>
            <Link
              to="/notifications"
              style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <span
                className="notification-badge"
                style={{
                  background: "var(--primary)",
                  color: "var(--primary-contrast)",
                }}
              >
                0
              </span>
              <i className="material-icons" style={{ color: "var(--primary)" }}>
                notifications
              </i>
            </Link>
          </li>
        </ul>
        <ul className="header-user nowrap">
          <li>
            <ThemeSwitch />
          </li>
          <li>
            <SessionDropdown />
          </li>
        </ul>
      </div>
    </div>
  );
};

export default HeaderRight;
