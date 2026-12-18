import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// esbuild n'émet pas les métadonnées de décorateurs dont NestJS a besoin : on passe par SWC.
export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    environment: "node",
    include: ["test/**/*.spec.ts"],
    setupFiles: ["test/setup.ts"],
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
