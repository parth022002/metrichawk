import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}", "./lib/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        mh: {
          navy: { 950: "#060F23", 900: "#061125", 800: "#071F42" },
          blue: { 700: "#0753BE", 600: "#0269D7", 500: "#078CF2" },
          indigo: { 700: "#1F3EA7" },
          violet: { 700: "#392AA2", 600: "#4740D9" },
          canvas: "#F7F9FC",
          surface: "#FFFFFF",
          border: "#E4E7EC",
          text: "#101828",
          muted: "#667085",
        },
        ink: "#060F23",
        canvas: "#F7F9FC",
        brand: "#0269D7",
        violet: "#4740D9",
        border: "#E4E7EC",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-inter)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        sm: "0 1px 2px rgba(16, 24, 40, 0.06)",
        card: "0 1px 2px rgba(16, 24, 40, 0.06)",
        md: "0 8px 24px rgba(16, 24, 40, 0.10)",
      },
      borderRadius: {
        sm: "6px",
        control: "8px",
        card: "12px",
        xl: "16px",
      },
    },
  },
  plugins: [],
};

export default config;
