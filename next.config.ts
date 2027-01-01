import type { NextConfig } from "next";

// Sin cacheComponents: toda pantalla depende de la sesión y se genera al pedirla.
const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
