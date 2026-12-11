import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Unit tests only (lib/outbound/*.test.ts) — pure functions with no DB/
// network, so a plain node environment is enough; no React/jsdom setup
// needed since nothing here renders a component.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
});
