export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#080F1E",
        deepblue: "#14243D",
        aviation: "#38BDF8",
        amberAlert: "#F59E0B",
        warnRed: "#EF4444",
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
