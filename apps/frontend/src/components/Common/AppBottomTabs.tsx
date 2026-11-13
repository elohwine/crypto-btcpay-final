import { NavLink } from "react-router-dom";

const tabs = [
  { to: "/dashboard", label: "Home" },
  { to: "/mining", label: "Earn" },
  { to: "/team", label: "Team" },
  { to: "/me", label: "Me" },
];

const AppBottomTabs: React.FC = () => {
  return (
    <div className="app-bottom-tabs">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            `app-bottom-tab ${isActive ? "active" : ""}`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </div>
  );
};

export default AppBottomTabs;
