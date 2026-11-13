import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth";

const SessionDropdown: React.FC = () => {
  const { user, signout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const email = user?.email || "";
  const displayName = (user as any)?.name || email.split("@")[0] || "Account";
  const initial = String(displayName || "U").slice(0, 1).toUpperCase();

  useEffect(() => {
    if (!isOpen) return;
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("touchstart", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("touchstart", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [isOpen]);

  if (!user) return null;
  const close = () => setIsOpen(false);

  return (
    <div className="session-dropdown" ref={dropdownRef}>
      <button
        type="button"
        className={`session-dropdown-trigger ${isOpen ? "open" : ""}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={email ? `Account menu for ${email}` : "Account menu"}
        title={email || "Account menu"}
      >
        <span className="session-dropdown-avatar" aria-hidden>
          {initial}
        </span>
        <span className="session-dropdown-trigger-text">{displayName}</span>
        <span className={`session-dropdown-chevron ${isOpen ? "open" : ""}`} aria-hidden>
          ▾
        </span>
      </button>
      {isOpen && (
        <ul className="session-dropdown-menu" role="menu">
          <li className="session-dropdown-identity" role="presentation">
            <span className="session-dropdown-avatar large" aria-hidden>
              {initial}
            </span>
            <span className="session-dropdown-identity-text">
              <span className="session-dropdown-identity-name">{displayName}</span>
              <span className="session-dropdown-identity-email">{email}</span>
            </span>
          </li>
          {user.role === "ADMIN" && (
            <li>
              <Link to="/admin" onClick={close} role="menuitem">
                <i className="material-icons">admin_panel_settings</i>
                <span>Site operations</span>
              </Link>
            </li>
          )}
          <li>
            <Link to="/me" onClick={close} role="menuitem">
              <i className="material-icons">settings</i>
              <span>Account settings</span>
            </Link>
          </li>
          <li>
            <Link to="/notifications" onClick={close} role="menuitem">
              <i className="material-icons">notifications</i>
              <span>Notifications</span>
            </Link>
          </li>
          <li>
            <Link to="/team" onClick={close} role="menuitem">
              <i className="material-icons">groups</i>
              <span>Team rewards</span>
            </Link>
          </li>
          <li className="session-dropdown-divider" role="separator" />
          <li>
            <button
              type="button"
              role="menuitem"
              className="session-logout"
              onClick={() => {
                close();
                signout();
              }}
            >
              <i className="material-icons" aria-hidden>logout</i>
              <span>Sign out</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
};

export default SessionDropdown;
