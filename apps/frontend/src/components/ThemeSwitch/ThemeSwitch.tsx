import React from "react";
import { IconSun, IconMoon } from "@tabler/icons-react";
import { useMantineColorScheme } from "../../lib/themeUtils";

const ThemeSwitch: React.FC = () => {
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  const isDark = colorScheme === "dark";
  const label = isDark ? "Dark mode enabled - switch to light" : "Light mode enabled - switch to dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      className={`theme-switch ${isDark ? "dark" : "light"}`}
      onClick={() => toggleColorScheme()}
      title={label}
      aria-label={label}
    >
      <span className="theme-switch-track" aria-hidden>
        <IconSun size={14} className="theme-switch-glyph sun" />
        <IconMoon size={14} className="theme-switch-glyph moon" />
        <span className="theme-switch-thumb">
          {isDark ? <IconMoon size={14} /> : <IconSun size={14} />}
        </span>
      </span>
      <span className="theme-switch-label" aria-hidden>
        {isDark ? "Dark" : "Light"}
      </span>
    </button>
  );
};

export default ThemeSwitch;
