import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { execSync } from "node:child_process";

// Get shortened git commit hash
let buildHash = "dev";
try {
  buildHash = execSync("git rev-parse --short HEAD").toString().trim();
} catch {
  buildHash =
    process.env.VITE_BUILD_HASH ||
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.CF_PAGES_COMMIT_SHA?.slice(0, 7) ||
    "dev";
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __BUILD_HASH__: JSON.stringify(buildHash),
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor-react",
              test: /node_modules[\\/](react|react-dom|scheduler|wouter)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-convex",
              test: /node_modules[\\/](convex|@convex-dev|convex-passkey-auth)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-ui",
              test: /node_modules[\\/](@boredkevin|@radix-ui|lucide-react)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-jspdf",
              test: /node_modules[\\/](jspdf|jspdf-autotable)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-html2canvas",
              test: /node_modules[\\/]html2canvas[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-pdf-utils",
              test: /node_modules[\\/](fflate|canvg|qrcode|dompurify|rgbcolor|stackblur-canvas|svg-pathdata)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-i18n",
              test: /node_modules[\\/](i18next|react-i18next|i18next-browser-languagedetector)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor",
              test: /node_modules/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});

