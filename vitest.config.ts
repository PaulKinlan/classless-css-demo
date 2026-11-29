import { cloudflareTest } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // @cloudflare/vitest-pool-workers bundles an older workerd than
        // Wrangler, so clamp the test runtime to the newest date it supports.
        // Production and `wrangler dev` still use wrangler.jsonc's date.
        compatibilityDate: "2026-07-30",
      },
    }),
  ],
});
