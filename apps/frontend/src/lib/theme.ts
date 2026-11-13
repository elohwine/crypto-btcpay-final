import { MantineThemeOverride } from "@mantine/core";

export const mantineTheme: MantineThemeOverride = {
  primaryColor: "blue",
  fontFamily:
    "Inter, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
  defaultRadius: "md",
  colors: {
    // Shades 7 and 8 must stay equal to the site.css --surface / --bg values.
    dark: [
      "#e6eef8",
      "#c3cfdf",
      "#94a3b8",
      "#64748b",
      "#3b4a61",
      "#2a374b",
      "#172133",
      "#0f1724",
      "#0b1220",
      "#070c16",
    ],
  },
  headings: {
    fontFamily:
      "Inter, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
  },
  components: {
    Button: {
      defaultProps: { fw: 500 },
    },
  },
};

export default mantineTheme;
