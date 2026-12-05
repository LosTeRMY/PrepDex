// Configuration des tests : séparée de vite.config.ts pour ne pas charger le plugin d'extension (CRXJS),
// qui n'a rien à faire pendant les tests et les rendait instables.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["src/**/*.test.ts"] },
});
