import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        surface: "#10131a",
        "surface-dim": "#10131a",
        "surface-bright": "#363941",
        "surface-container-lowest": "#0b0e15",
        "surface-container-low": "#191c22",
        "surface-container": "#1d2027",
        "surface-container-high": "#272a31",
        "surface-container-highest": "#32353c",
        "on-surface": "#e0e2ec",
        "on-surface-variant": "#c1c7d3",
        outline: "#8b919d",
        "outline-variant": "#414751",
        primary: "#a4c9ff",
        "on-primary": "#00315d",
        "primary-container": "#4d93e5",
        "on-primary-container": "#002a51",
        "primary-fixed-dim": "#a4c9ff",
        secondary: "#b1c5ff",
        "secondary-container": "#1f438e",
        "on-secondary-container": "#97b3ff",
        tertiary: "#ffb953",
        "tertiary-container": "#c58305",
        error: "#ffb4ab",
        background: "#10131a",
        "on-background": "#e0e2ec",
        accent: "#4a90e2",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "JetBrains Mono", "monospace"],
      },
      spacing: {
        "sidebar-width": "280px",
        "chat-width": "320px",
        "canvas-margin": "32px",
      },
      borderRadius: {
        studio: "8px",
      },
      animation: {
        waveform: "waveform-grow 1s ease-in-out infinite alternate",
      },
      keyframes: {
        "waveform-grow": {
          "0%": { height: "8px" },
          "100%": { height: "24px" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
