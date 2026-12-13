import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "apps/web",
      {
        test: {
          name: "node",
          hookTimeout: 30_000,
          testTimeout: 30_000,
          include: ["{spike,test}/**/*.test.ts", "{apps,packages}/{api,worker,core,db}/test/**/*.test.ts"],
        },
      },
    ],
  },
});
