import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        surface: "var(--surface)",
        border: "var(--border)",
        foreground: "var(--foreground)",
        teosfer: {
          gold: "#D48A16",
          goldHover: "#B87410",
          brand: "#1657C8",
          brandHover: "#1048AA",
          teal: "#0F8F91",
          dark: "#0B1730",
          canvas: "#F4F7FB",
          surface: "#FFFFFF",
          success: "#14845C",
          muted: "#718096",
        },
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
      boxShadow: {
        "teosfer-card": "0 16px 40px -30px rgba(15,23,42,0.35)",
        "teosfer-hero": "0 26px 72px -46px rgba(15,17,23,0.82)",
      },
    },
  },
  plugins: [],
};

export default config;
