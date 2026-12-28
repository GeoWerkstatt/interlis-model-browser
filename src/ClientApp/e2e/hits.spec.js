import { expect, test } from "@playwright/test";
import { searchResult } from "./fixtures/searchResult.js";
import { translationResult } from "./fixtures/translationResult.js";
import { mockApi } from "./support/mockApi.js";
import {
  expectOptions,
  filterGroup,
  filterOption,
  filterPanel,
  modelLinks,
  openFilter,
  removeChip,
  resultCount,
  searchFor,
} from "./support/ui.js";

test.beforeEach(async ({ page }) => {
  await mockApi(page, { search: () => ({ json: translationResult }) });
});

test("lists direct hits, then translations, then models that reference the searched one", async ({ page }) => {
  await page.goto("/?query=Boden_V1");

  await expect(modelLinks(page)).toHaveText(["Boden_V1", "CouvertureDuSol_V1", "Catasto_V1", "Kataster_V1"]);
});

test("offers the kinds of hits, none ticked, each with its number of models", async ({ page }) => {
  await page.goto("/?query=Boden_V1");
  await openFilter(page);

  await expectOptions(page, "Treffer", [
    "Direkte Treffer, 1 Modell",
    "Übersetzungen, 1 Modell",
    "Verweisende Modelle, 2 Modelle",
  ]);
  for (const option of await filterGroup(page, "Treffer").getByRole("checkbox").all()) {
    await expect(option).not.toBeChecked();
  }
  await expect(filterPanel(page).getByRole("region").first()).toHaveAccessibleName("Treffer");
});

test("shows the models of the ticked kinds and keeps them in the URL", async ({ page }) => {
  await page.goto("/?query=Boden_V1");
  await openFilter(page);

  await filterOption(page, "Direkte Treffer").check();
  await filterOption(page, "Übersetzungen").check();

  await expect(modelLinks(page)).toHaveText(["Boden_V1", "CouvertureDuSol_V1"]);
  await expect(page).toHaveURL(/\/\?query=Boden_V1&hit=direct&hit=translation$/);

  await page.reload();
  await expect(resultCount(page)).toHaveText("2 Modelle gefunden");
  await expect(filterOption(page, "Verweisende Modelle")).not.toBeChecked();

  await removeChip(page, "Treffer Direkte Treffer").click();
  await expect(modelLinks(page)).toHaveText(["CouvertureDuSol_V1"]);
  await expect(removeChip(page, "Treffer Übersetzungen")).toBeFocused();
});

test("greys out a kind that has no models under the other filters", async ({ page }) => {
  await page.goto("/?query=Boden_V1&schemaLanguage=ili2_3");
  await openFilter(page);

  await expectOptions(page, "Treffer", [
    "Direkte Treffer, 0 Modelle",
    "Übersetzungen, 1 Modell",
    "Verweisende Modelle, 0 Modelle",
  ]);
  await expect(filterOption(page, "Direkte Treffer")).toBeDisabled();
  await expect(filterOption(page, "Übersetzungen")).toBeEnabled();
});

test("leaves out a kind that the whole result lacks", async ({ page }) => {
  await mockApi(page);
  await page.goto("/?query=Wasser");
  await openFilter(page);

  await expectOptions(page, "Treffer", ["Direkte Treffer, 10 Modelle", "Verweisende Modelle, 2 Modelle"]);
});

test("leaves out the group when every model is a direct hit", async ({ page }) => {
  await mockApi(page, { search: () => ({ json: { ...searchResult, subsidiarySites: [] } }) });
  await page.goto("/?query=Wasser");
  await openFilter(page);

  await expect(filterOption(page, "INTERLIS 2.4")).toBeVisible();
  await expect(filterGroup(page, "Treffer")).toHaveCount(0);
});

test("keeps a ticked kind that a new search lacks, and the focus when the group goes", async ({ page }) => {
  await mockApi(page, {
    search: (params) => ({
      json: params.get("query") === "Abwasser" ? { ...searchResult, subsidiarySites: [] } : translationResult,
    }),
  });
  await page.goto("/?query=Boden_V1");
  await openFilter(page);
  await filterOption(page, "Übersetzungen").check();
  await searchFor(page, "Abwasser");
  await expect(resultCount(page)).toHaveText("0 Modelle gefunden");
  await expect(filterOption(page, "Übersetzungen", 0)).toBeChecked();

  await filterOption(page, "Übersetzungen").press("Space");

  await expect(filterGroup(page, "Treffer")).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?query=Abwasser$/);
  await expect(filterPanel(page).getByRole("button", { name: "Modellablagen" })).toBeFocused();
});

test("ignores unknown kinds and the parameter of the former switch", async ({ page }) => {
  await page.goto("/?query=Boden_V1&hit=other&hideReferencedModelResults=true");
  await openFilter(page);

  await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
  await expect(page.getByRole("list", { name: "Aktive Filter" })).toHaveCount(0);
});
