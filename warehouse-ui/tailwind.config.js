/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#0B1120",
        sidebar: "#111827",
        card: "#172033",
        border: "#1E293B",
        primary: {
          DEFAULT: "#6366F1",
          foreground: "#F8FAFC",
        },
        secondary: {
          DEFAULT: "#06B6D4",
          foreground: "#0B1120",
        },
        success: "#22C55E",
        warning: "#F59E0B",
        danger: "#EF4444",
        foreground: "#F8FAFC",
        muted: {
          DEFAULT: "#1E293B",
          foreground: "#94A3B8",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        card: "0 1px 3px 0 rgba(0, 0, 0, 0.35), 0 1px 2px -1px rgba(0, 0, 0, 0.25)",
        panel: "0 10px 30px -10px rgba(2, 6, 23, 0.7)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
