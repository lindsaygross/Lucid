import type { NextConfig } from "next";

// The site is fully static: the model runs in the visitor's browser, so there
// is no server. `next build` writes plain files to out/ that any static host
// can serve. Set NEXT_PUBLIC_BASE_PATH when hosting under a sub-path, e.g.
// "/Lucid" for GitHub Pages project sites.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath: basePath || undefined,
  images: { unoptimized: true },
};

export default nextConfig;
