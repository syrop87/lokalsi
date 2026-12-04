// Standalone Vitest config. Deliberately not built on Astro's `getViteConfig()`: that would load the
// Cloudflare Vite plugin (workerd runtime) for unit tests. Unit tests run in plain Node and only need
// the `@/` path alias, which `resolve.tsconfigPaths` reads from tsconfig.json.
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
