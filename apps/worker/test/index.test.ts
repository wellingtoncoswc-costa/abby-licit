import { expect, it } from "vitest";
import { nome } from "../src/index.js";

it("exporta o nome do pacote", () => {
  expect(nome).toBe("@abby-licit/worker");
});
