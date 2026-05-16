import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Semáforo de pagos (DA-010)
        pagado: "#22c55e",   // 🟢 verde
        parcial: "#eab308",  // 🟡 amarillo
        impago: "#ef4444",   // 🔴 rojo
      },
    },
  },
  plugins: [],
};

export default config;
