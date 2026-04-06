/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "system-ui", "sans-serif"],
        display: ["Syne", "Outfit", "system-ui", "sans-serif"],
      },
      colors: {
        cosmos: {
          void: "#030306",
          deep: "#0a0a12",
          mist: "#12101c",
          accent: "#a78bfa",
          glow: "#22d3ee",
        },
      },
      boxShadow: {
        glow: "0 0 60px -12px rgba(139, 92, 246, 0.35)",
        "glow-sm": "0 0 24px -8px rgba(34, 211, 238, 0.25)",
        inner: "inset 0 1px 0 0 rgba(255,255,255,0.06)",
      },
      animation: {
        "fade-up": "fadeUp 0.6s ease-out forwards",
        shimmer: "shimmer 8s ease-in-out infinite",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%, 100%": { opacity: "0.4" },
          "50%": { opacity: "0.8" },
        },
      },
    },
  },
  plugins: [],
};
