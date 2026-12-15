import { createTheme } from "@mantine/core";

export const theme = createTheme({
  primaryColor: "violet",
  colors: {
    violet: [
      "#f2efff",
      "#e4dcfc",
      "#c7b7f6",
      "#aa90ee",
      "#916ee6",
      "#8058e1",
      "#7650d4",
      "#6441b8",
      "#59399f",
      "#4b3186",
    ],
  },
  fontFamily:
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  headings: {
    fontFamily:
      'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontWeight: "600",
  },
  defaultRadius: "md",
  components: {
    Button: { defaultProps: { fw: 500 } },
    Paper: {
      defaultProps: { withBorder: true, radius: "lg", p: "xl" },
      styles: { root: { borderColor: "#eae8ef" } },
    },
    Table: {
      styles: {
        th: {
          color: "#8b899a",
          fontSize: 11,
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: ".06em",
        },
        td: { fontSize: 13, paddingTop: 17, paddingBottom: 17 },
        tr: { borderColor: "#f0eef4" },
      },
    },
    TextInput: { defaultProps: { size: "sm" } },
  },
});
