import { expect, test } from "@playwright/test";
import { translationResult } from "./fixtures/translationResult.js";
import { mockApi } from "./support/mockApi.js";
import { modelLinks } from "./support/ui.js";

test.beforeEach(async ({ page }) => {
  await mockApi(page, { search: () => ({ json: translationResult }) });
});

test("lists direct hits, then translations, then models that reference the searched one", async ({ page }) => {
  await page.goto("/?query=Boden_V1");

  await expect(modelLinks(page)).toHaveText(["Boden_V1", "CouvertureDuSol_V1", "Catasto_V1", "Kataster_V1"]);
});
