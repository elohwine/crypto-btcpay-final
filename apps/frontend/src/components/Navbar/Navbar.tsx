import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth";

// components
import NavbarButton from "./NavbarButton";

const Navbar: React.FC = () => {
  const { user } = useAuth();
  return (
    <nav className="navbar-inner no-select">
      <div className="logo">
        <Link to="/market">
          <img
            draggable="false"
            alt="Magnum Experts"
            src={`${process.env.PUBLIC_URL}/images/magnum-experts-logo.svg`}
          />
        </Link>
      </div>
      {/* Show sign in / sign up links for unauthenticated users so landing page has quick access */}
      {!user && (
        <div style={{ padding: "8px 12px", display: "flex", gap: 8 }}>
          <Link to="/auth" className="button button-outline">
            Sign in
          </Link>
          <Link to="/auth/register" className="button button-purple">
            Sign up
          </Link>
        </div>
      )}
      <h3>Account</h3>
      <ul>
        <li>
          <NavbarButton url="/dashboard" icon="dashboard" title="Home" />
        </li>
        <li>
          <NavbarButton url="/mining" icon="trending_up" title="Earn" />
        </li>
        <li>
          <NavbarButton url="/deposit" icon="account_balance_wallet" title="Deposit" />
        </li>
        <li>
          <NavbarButton url="/withdraw" icon="payments" title="Withdraw" />
        </li>
      </ul>
      <h3>More</h3>
      <ul>
        {user?.role === "ADMIN" && (
          <li>
            <NavbarButton url="/admin" icon="admin_panel_settings" title="Site operations" />
          </li>
        )}
        <li>
          <NavbarButton url="/team" icon="groups" title="Team" />
        </li>
        <li>
          <NavbarButton url="/me" icon="account_circle" title="My profile" />
        </li>
        <li>
          <NavbarButton url="/statements" icon="receipt_long" title="Statements" />
        </li>
        <li>
          <NavbarButton url="/notifications" icon="notifications" title="Notifications" />
        </li>
      </ul>
      <div className="copyright">
        <strong>Magnum Experts</strong>
        <p>
          {new Date().getFullYear()} &copy; All rights reserved.
        </p>
      </div>
    </nav>
  );
};

export default Navbar;
