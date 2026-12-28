import { defineConfig } from "vitest/config";

/** Mesures avec le vrai modèle, à part des tests ordinaires. */
export default defineConfig({
  root: new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
  resolve: { alias: { "@": new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1").replace(/\/$/, "") } },
  test: { include: ["src/eval/*.eval.ts"], disableConsoleIntercept: true },
});
