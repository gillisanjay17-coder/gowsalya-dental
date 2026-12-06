const c = (n) => `rgb(var(--c-${n}) / <alpha-value>)`;
/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope Variable"', "Manrope", '"Noto Sans Tamil"', "system-ui", "sans-serif"],
        tamil: ['"Noto Sans Tamil"', '"Manrope Variable"', "sans-serif"],
      },
      colors: {
        primary: { DEFAULT: c("primary"), hover: c("primary-hover"), soft: c("primary-soft") },
        secondary: c("secondary"),
        fg: c("foreground"),
        muted: c("muted-foreground"),
        canvas: c("canvas"),
        card: c("card"),
        line: c("border"),
        subtle: c("subtle"),
        kpi: {
          blue: c("kpi-blue"), blueLine: "#5B8DEF",
          lav: c("kpi-lav"), lavLine: "#9B7BF7",
          rose: c("kpi-rose"), roseLine: "#F17A9B",
          butter: c("kpi-butter"), butterLine: "#E9B949",
        },
        up: { DEFAULT: "#16A34A", bg: c("up-bg") },
        down: { DEFAULT: "#DC2626", bg: c("down-bg") },
        warn: { DEFAULT: "#B7791F", bg: c("warn-bg"), line: "#E9A23B" },
      },
      borderRadius: { card: "18px", panel: "24px", ctl: "12px" },
      boxShadow: { glow: "0 0 18px 2px rgba(93,193,158,.55)" },
      keyframes: {
        orb: { "0%,100%": { transform: "translateY(0) scale(1)" }, "50%": { transform: "translateY(-4px) scale(1.03)" } },
      },
      animation: { orb: "orb 5s ease-in-out infinite" },
    },
  },
  plugins: [],
};
