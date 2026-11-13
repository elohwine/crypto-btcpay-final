import React, { useState, useEffect, useMemo } from "react";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import mantineTheme from "../../lib/theme";
import AppColorSchemeContext from "../../lib/color-scheme";
import { getPrimaryForTheme, getContrastColor } from "../../lib/themeUtils";

interface UIRootProvidersProps {
  children: React.ReactNode;
}

export const UIRootProviders: React.FC<UIRootProvidersProps> = ({
  children,
}) => {
  const [colorScheme, setColorScheme] = useState<"light" | "dark">(() => {
    try {
      const stored = localStorage.getItem("mantine-color-scheme");
      if (stored === "light" || stored === "dark") return stored;
    } catch {
      // ignore
    }
    return "light";
  });

  const toggleColorScheme = (value?: "light" | "dark") => {
    const next = value || (colorScheme === "dark" ? "light" : "dark");
    setColorScheme(next);
    try {
      localStorage.setItem("mantine-color-scheme", next);
    } catch {
      // ignore
    }
  };

  const appliedTheme: any = useMemo(
    () => ({ ...mantineTheme, colorScheme }),
    [colorScheme]
  );

  // Keep CSS variable --primary in sync with Mantine theme primary color
  // Use useEffect so this runs client-side after hydration
  // Keep CSS variable --primary (and a contrast color) in sync with Mantine theme
  useEffect(() => {
    try {
      const primaryShade = getPrimaryForTheme(appliedTheme, colorScheme);
      const contrast = getContrastColor(primaryShade);
      document.documentElement.style.setProperty("--primary", primaryShade);
      document.documentElement.style.setProperty(
        "--primary-contrast",
        contrast
      );
      // also set background / surface / text CSS variables so existing CSS can react to color-scheme
      try {
        const themeColors = require("../../lib/themeUtils").getThemeColors(
          appliedTheme,
          colorScheme
        );
        if (themeColors) {
          document.documentElement.style.setProperty("--bg", themeColors.bg);
          document.documentElement.style.setProperty(
            "--surface",
            themeColors.surface
          );
          document.documentElement.style.setProperty(
            "--text",
            themeColors.text
          );
          document.documentElement.style.setProperty(
            "--muted",
            themeColors.muted
          );
          document.documentElement.style.setProperty(
            "--surface-border",
            themeColors.surfaceBorder
          );
          document.documentElement.style.setProperty(
            "--surface-border-hover",
            themeColors.surfaceBorderHover
          );
          document.documentElement.style.setProperty(
            "--surface-hover",
            themeColors.surfaceHover
          );
          document.documentElement.style.setProperty(
            "--surface-alt",
            themeColors.surfaceAlt
          );
          document.documentElement.style.setProperty(
            "--border",
            themeColors.border
          );
          document.documentElement.style.setProperty(
            "--primary-opaque",
            themeColors.primaryOpaque
          );
          document.documentElement.style.setProperty(
            "--primary-dark",
            themeColors.primaryDark
          );
          document.documentElement.style.setProperty(
            "--danger",
            themeColors.danger
          );
          document.documentElement.style.setProperty(
            "--danger-bg",
            themeColors.dangerBg
          );
          document.documentElement.style.setProperty(
            "--danger-dark",
            themeColors.dangerDark
          );
          document.documentElement.style.setProperty(
            "--success",
            themeColors.success
          );
          document.documentElement.style.setProperty(
            "--success-dark",
            themeColors.successDark
          );
          document.documentElement.style.setProperty(
            "--success-bg",
            themeColors.successBg
          );
          document.documentElement.style.setProperty("--usdt", themeColors.usdt);
          document.documentElement.style.setProperty("--btc", themeColors.btc);
        }
      } catch (e) {
        // ignore themeColors set failure
      }
    } catch (err) {
      // ignore; don't break rendering if theme reading fails
    }
  }, [appliedTheme, colorScheme]);

  return (
    <AppColorSchemeContext.Provider value={{ colorScheme, toggleColorScheme }}>
      <MantineProvider theme={appliedTheme} forceColorScheme={colorScheme}>
        <Notifications
          position="top-right"
          zIndex={3000}
          limit={4}
          autoClose={7000}
        />
        {children}
      </MantineProvider>
    </AppColorSchemeContext.Provider>
  );
};
