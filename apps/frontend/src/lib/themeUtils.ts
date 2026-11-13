import { MantineTheme, useMantineTheme } from "@mantine/core";

// Compatibility shim: provide a hook with the same API as Mantine's `useMantineColorScheme`
// backed by the app-level color scheme context. This lets components call
// `useMantineColorScheme()` even though the app uses a local provider.
import { useAppColorScheme } from "./color-scheme";

function normalizeHex(hex: string): string {
  if (!hex) return "#000000";
  if (hex.startsWith("#")) return hex;
  return hex;
}

function hexToRgb(hex: string) {
  const h = normalizeHex(hex).replace("#", "");
  const bigint = parseInt(
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h,
    16
  );
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return { r, g, b };
}

function luminanceFromHex(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  // convert to sRGB
  const srgb = [r, g, b]
    .map((v) => v / 255)
    .map((c) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    );
  // luminance
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function getContrastColor(hex: string) {
  try {
    const lum = luminanceFromHex(hex);
    // return dark text for light backgrounds and white text for dark backgrounds
    return lum > 0.5 ? "#000000" : "#ffffff";
  } catch (err) {
    return "#ffffff";
  }
}

export function getPrimaryForTheme(
  theme: MantineTheme | any,
  colorScheme: "light" | "dark"
) {
  const primaryColorName = (theme && theme.primaryColor) || "blue";
  const colors = (theme && theme.colors) || ({} as any);
  const shades = colors[primaryColorName];
  // prefer different shades per scheme for better contrast
  const shadeIndex = colorScheme === "dark" ? 4 : 6;
  if (Array.isArray(shades)) {
    return shades[shadeIndex] || shades[5] || shades[0];
  }
  // some themes might provide color strings directly
  if (typeof shades === "string") return shades;
  // fallback to theme.colors.blue[6] if available
  if (colors && colors.blue && Array.isArray(colors.blue))
    return colors.blue[6] || "#228be6";
  return "#228be6";
}

export function useAppTheme() {
  const theme = useMantineTheme();
  const colorScheme = (theme as any)?.colorScheme || "light";
  const primary = getPrimaryForTheme(
    theme as any,
    colorScheme as "light" | "dark"
  );
  const contrast = getContrastColor(primary);
  return { theme, primary, contrast };
}

export function useMantineColorScheme() {
  const ctx = useAppColorScheme();
  return {
    colorScheme: ctx.colorScheme,
    toggleColorScheme: ctx.toggleColorScheme,
  } as any;
}

/**
 * Convert a 3- or 6-digit hex color to an rgba() string with the given alpha (0-1).
 * Returns the input hex if parsing fails.
 */
export function hexToRgba(hex: string, alpha = 1) {
  try {
    if (!hex) return `rgba(0,0,0,${alpha})`;
    let h = hex.replace("#", "").trim();
    if (h.length === 3)
      h = h
        .split("")
        .map((c) => c + c)
        .join("");
    if (h.length !== 6) return hex;
    const bigint = parseInt(h, 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
  } catch (err) {
    return hex;
  }
}

export function getThemeColors(
  theme: MantineTheme | any,
  colorScheme: "light" | "dark"
) {
  // Best-effort mapping from Mantine theme to a small set of CSS vars used across the app.
  try {
    const colors = (theme && theme.colors) || {};
    const darkPalette = colors.dark || [];
    if (colorScheme === "dark") {
      const bg = darkPalette[8] || "#0b1220";
      const surface = darkPalette[7] || "#0f1724";
      const text = "#e6eef8";
      const muted = hexToRgba("#e6eef8", 0.7);
      const surfaceBorder = hexToRgba("#cbd5e1", 0.18);
      const surfaceBorderHover = hexToRgba("#e2e8f0", 0.28);
      const surfaceHover = hexToRgba("#e2e8f0", 0.1);
      const surfaceAlt = hexToRgba("#e2e8f0", 0.08);
      const border = hexToRgba("#cbd5e1", 0.28);
      const primaryOpaque = hexToRgba(getPrimaryForTheme(theme, colorScheme), 0.24);
      const primaryDark = getPrimaryForTheme(theme, colorScheme);
      const danger = "#f87171";
      const dangerBg = hexToRgba("#f87171", 0.18);
      const dangerDark = "#ef4444";
      const success = "#22c55e";
      const successDark = "#16a34a";
      const successBg = hexToRgba("#22c55e", 0.16);
      const usdt = "#22c55e";
      const btc = "#f59e0b";
      return {
        bg,
        surface,
        text,
        muted,
        surfaceBorder,
        surfaceBorderHover,
        surfaceHover,
        surfaceAlt,
        border,
        primaryOpaque,
        primaryDark,
        danger,
        dangerBg,
        dangerDark,
        success,
        successDark,
        successBg,
        usdt,
        btc,
      };
    }

    // light
    const bg = (theme && theme.white) || "#ffffff";
    const surface = (colors.gray && colors.gray[0]) || "#f8fafc";
    const text = "#111827";
    const muted = "#6b7280";
    const surfaceBorder = hexToRgba("#0f172a", 0.12);
    const surfaceBorderHover = hexToRgba("#0f172a", 0.2);
    const surfaceHover = hexToRgba("#0f172a", 0.06);
    const surfaceAlt = hexToRgba("#0f172a", 0.03);
    const border = hexToRgba("#0f172a", 0.12);
    const primaryOpaque = hexToRgba(getPrimaryForTheme(theme, colorScheme), 0.12);
    const primaryDark = getPrimaryForTheme(theme, colorScheme);
    const danger = "#dc2626";
    const dangerBg = hexToRgba("#dc2626", 0.12);
    const dangerDark = "#b91c1c";
    const success = "#16a34a";
    const successDark = "#15803d";
    const successBg = hexToRgba("#16a34a", 0.12);
    const usdt = "#00b638";
    const btc = "#f7931a";
    return {
      bg,
      surface,
      text,
      muted,
      surfaceBorder,
      surfaceBorderHover,
      surfaceHover,
      surfaceAlt,
      border,
      primaryOpaque,
      primaryDark,
      danger,
      dangerBg,
      dangerDark,
      success,
      successDark,
      successBg,
      usdt,
      btc,
    };
  } catch (err) {
    return {
      bg: "#ffffff",
      surface: "#f8fafc",
      text: "#111827",
      muted: "#6b7280",
      surfaceBorder: "rgba(15, 23, 42, 0.12)",
      surfaceBorderHover: "rgba(15, 23, 42, 0.2)",
      surfaceHover: "rgba(15, 23, 42, 0.06)",
      surfaceAlt: "rgba(15, 23, 42, 0.03)",
      border: "rgba(15, 23, 42, 0.12)",
      primaryOpaque: "rgba(37, 99, 235, 0.12)",
      primaryDark: "#2563eb",
      danger: "#dc2626",
      dangerBg: "rgba(220, 38, 38, 0.12)",
      dangerDark: "#b91c1c",
      success: "#16a34a",
      successDark: "#15803d",
      successBg: "rgba(22, 163, 74, 0.12)",
      usdt: "#00b638",
      btc: "#f7931a",
    };
  }
}
