import { expect, test } from "@playwright/test";
import { codeFile, codeResult } from "./fixtures/codeResult.js";
import { mockApi } from "./support/mockApi.js";
import {
  announcement,
  expectOptions,
  filterOption,
  modelLinks,
  removeChip,
  resultCount,
  searchFor,
} from "./support/ui.js";

// In an order that neither the names nor the dates give.
const fourModels = codeResult(
  codeFile(["Hydrologie_V1"]),
  codeFile(["SO_Wald_V1"]),
  codeFile(["Grundwasser_V1_1"]),
  codeFile(["Wasser"]),
);
const answerFourModels = { code: () => ({ json: fourModels }) };

test.describe("the filter by model text of a link", () => {
  test("shows the models of the files found: by name, kind of hit, then as the text search orders", async ({
    page,
  }) => {
    const requests = await mockApi(page, answerFourModels);

    await page.goto("/?query=Wasser&languageElement=implication");

    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    // By date, Grundwasser_V1_1 would come before SO_Wald_V1. Hydrologie_V1 only references a match.
    await expect(modelLinks(page)).toHaveText(["Wasser", "SO_Wald_V1", "Grundwasser_V1_1", "Hydrologie_V1"]);
    expect(requests.code.map((params) => params.toString())).toEqual(["text=CONSTRAINT+%3D%3E"]);
  });

  test("shows every model of a file", async ({ page }) => {
    await mockApi(page, {
      code: () => ({ json: codeResult(codeFile(["SO_Wald_V1", "Wasserbau_V2"])) }),
    });

    await page.goto("/?query=Wasser&modelText=BAG");

    await expect(modelLinks(page)).toHaveText(["Wasserbau_V2", "SO_Wald_V1"]);
  });

  test("sends the texts of suggestions and the own text together, each once", async ({ page }) => {
    const requests = await mockApi(page, answerFourModels);

    await page.goto("/?query=&languageElement=bag-of&languageElement=implication&modelText=+BAG+OF+");

    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    expect(requests.code.map((params) => params.getAll("text"))).toEqual([["CONSTRAINT =>", "BAG OF"]]);
  });

  test("ignores unknown elements and texts that the search would refuse", async ({ page }) => {
    const requests = await mockApi(page);

    for (const params of [
      "languageElement=unknown",
      "modelText=x",
      "modelText=%22%22",
      `modelText=${"x".repeat(201)}`,
    ]) {
      await page.goto(`/?query=Wasser&${params}`);
      await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
    }

    await expect(page.getByRole("list", { name: "Aktive Filter" })).toHaveCount(0);
    expect(requests.code).toEqual([]);
  });

  test("does not apply when the link hides the filter", async ({ page }) => {
    const requests = await mockApi(page);

    await page.goto("/?query=Wasser&hideFilter=true&languageElement=implication");

    await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
    expect(requests.code).toEqual([]);
  });

  test("narrows the numbers of the other groups and combines with them", async ({ page }) => {
    await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser&languageElement=implication");

    await expectOptions(page, "Schemasprache", [
      "INTERLIS 2.4, 3 Modelle",
      "INTERLIS 2.3, 0 Modelle",
      "INTERLIS 1, 1 Modell",
    ]);
    await filterOption(page, "INTERLIS 1").check();

    await expect(modelLinks(page)).toHaveText(["Grundwasser_V1_1"]);
  });

  test("stays in a new search without asking again", async ({ page }) => {
    const requests = await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser&languageElement=implication");
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");

    await searchFor(page, "Boden");

    await expect(page).toHaveURL(/\/\?query=Boden&languageElement=implication$/);
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    expect(requests.code).toHaveLength(1);
  });

  test("has a chip for each element and for the own text", async ({ page }) => {
    await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser&languageElement=implication&modelText=%5BUnits.cm");
    await expect(page.getByRole("list", { name: "Aktive Filter" }).getByRole("listitem")).toHaveCount(2);

    await removeChip(page, "Im Modelltext Implikation (=>)").click();

    await expect(page).toHaveURL(/\/\?query=Wasser&modelText=%5BUnits\.cm$/);
    await expect(removeChip(page, "Im Modelltext [Units.cm")).toBeFocused();
    await removeChip(page, "Im Modelltext [Units.cm").click();
    await expect(page).toHaveURL(/\/\?query=Wasser$/);
    await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
  });

  test("offers to reset the filters when no model matches", async ({ page }) => {
    await mockApi(page);
    await page.goto("/?query=Wasser&languageElement=view");
    await expect(resultCount(page)).toHaveText("0 Modelle gefunden");

    await page.getByRole("button", { name: "Alle Filter zurücksetzen" }).click();

    await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
  });
});

test("tells that the text search runs and keeps the filter usable with its last numbers", async ({ page }) => {
  let releaseResponse;
  const responseHeld = new Promise((resolve) => (releaseResponse = resolve));
  await mockApi(page, {
    code: async () => {
      await responseHeld;
      return { json: fourModels };
    },
  });

  await page.goto("/?query=Wasser&languageElement=implication");

  await expect(page.getByRole("heading", { level: 1, name: "Suche läuft …" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Suche läuft …" })).toBeVisible();
  await expect(announcement(page)).toHaveText("Suche läuft …");
  await expect(modelLinks(page)).toHaveCount(0);
  await expect(filterOption(page, "INTERLIS 2.4", 7)).toBeEnabled();
  releaseResponse();
  await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
  await expect(page.getByRole("progressbar")).toHaveCount(0);
});

test("says when the text search fails, and shows the results again without the filter", async ({ page }) => {
  await mockApi(page, { code: () => ({ status: 500 }) });
  await page.goto("/?query=Wasser&languageElement=implication");

  const title = "Suche im Modelltext fehlgeschlagen";
  const hint = "Bitte versuchen Sie es später noch einmal oder entfernen Sie den Filter.";
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText(hint).first()).toBeVisible();
  await expect(announcement(page)).toHaveText(`${title}. ${hint}`);
  await expect(modelLinks(page)).toHaveCount(0);
  await expect(filterOption(page, "INTERLIS 2.4", 7)).toBeEnabled();

  await removeChip(page, "Im Modelltext Implikation (=>)").click();

  await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
});
