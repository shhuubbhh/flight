import palette from "./src/palette.json";
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ...palette,
        slate: {
          100: "#F8F7FF",
          200: "#E6E1F3",
          300: "#D1CBE1",
          400: "#ABA1BF",
          500: "#978CAA",
          600: "#706187",
          700: "#44365A",
          800: "#2B2040",
          900: palette.deep,
          950: palette.midnight,
        },
        amberAlert: "#F59E0B",
        warnRed: "#FF365E",
        survivor: "#22C55E",
      },
      fontFamily: {
        display: ["'Chakra Petch'", "'Space Grotesk'", "system-ui", "sans-serif"],
        sans: ["'Inter'", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
    },
  },
  plugins: [],
};
