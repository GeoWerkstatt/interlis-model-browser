import { expect, test } from "@playwright/test";
import { codeFile, codeResult, constraintSnippet } from "./fixtures/codeResult.js";
import { searchModels, searchResult } from "./fixtures/searchResult.js";
import { mockApi } from "./support/mockApi.js";
import {
  announcement,
  expectOptions,
  filterButton,
  filterGroup,
  filterOption,
  filterPanel,
  modelLinks,
  openFilter,
  removeChip,
  resultCards,
  resultCount,
  searchFor,
  searchInput,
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

    // Without a term no name stands out, so only the kind of hit comes before the order of the text search.
    await page.goto("/?query=&languageElement=implication");

    await expect(modelLinks(page)).toHaveText(["SO_Wald_V1", "Grundwasser_V1_1", "Wasser", "Hydrologie_V1"]);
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
    await expect.poll(() => requests.search.at(-1).get("query")).toBe("Boden");
    // Both searches find the same models, so nothing tells when the second one is done: give a request time to go out.
    await page.waitForTimeout(500);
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

// Three elements whose texts find something or nothing, depending on which of them are left.
const threeElements = "/?query=Wasser&languageElement=implication&languageElement=bag-of&languageElement=view";
const implication = "Im Modelltext Implikation (=>)";
const failedTitle = "Suche im Modelltext fehlgeschlagen";
const failedHeading = (page) => page.getByRole("heading", { level: 1, name: failedTitle });

test.describe("a change of the texts", () => {
  test("shows that the search runs, without the old list and with the filter's last numbers", async ({ page }) => {
    let releaseResponse;
    const responseHeld = new Promise((resolve) => (releaseResponse = resolve));
    await mockApi(page, {
      code: async (params) => {
        if (params.getAll("text").length === 2) {
          return { json: fourModels };
        }
        await responseHeld;
        return { json: codeResult(codeFile(["Wasser"])) };
      },
    });
    await page.goto("/?query=Wasser&languageElement=implication&languageElement=bag-of");
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");

    await removeChip(page, implication).click();

    await expect(page.getByRole("heading", { level: 1, name: "Suche läuft …" })).toBeVisible();
    await expect(announcement(page)).toHaveText("Suche läuft …");
    await expect(modelLinks(page)).toHaveCount(0);
    await expect(filterOption(page, "INTERLIS 2.4", 3)).toBeEnabled();
    releaseResponse();
    await expect(resultCount(page)).toHaveText("1 Modell gefunden");
  });

  test("shows the results of other texts after a failure", async ({ page }) => {
    await mockApi(page, {
      code: (params) => (params.getAll("text").length === 2 ? { status: 500 } : { json: fourModels }),
    });
    await page.goto("/?query=Wasser&languageElement=implication&languageElement=bag-of");
    await expect(failedHeading(page)).toBeVisible();

    await removeChip(page, implication).click();

    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
  });

  test("keeps the columns and the sorting of the table, also after texts that find nothing", async ({ page }) => {
    await mockApi(page, {
      code: (params) => ({ json: params.getAll("text").join() === "BAG OF,VIEW" ? codeResult() : fourModels }),
    });
    // The grid reports a container without a size here.
    const consoleErrors = [];
    page.on("console", (message) => message.type() === "error" && consoleErrors.push(message.text()));
    await page.goto(`${threeElements}&view=table`);
    const table = page.getByRole("grid");
    const titleHeader = table.getByRole("columnheader", { name: "Titel" });
    const nameHeader = table.getByRole("columnheader", { name: "Modellbezeichnung" });
    const sortedNames = ["Grundwasser_V1_1", "Hydrologie_V1", "SO_Wald_V1", "Wasser"];
    await page.getByRole("button", { name: "Spalten" }).click();
    await page.getByRole("checkbox", { name: "Titel" }).check();
    await page.keyboard.press("Escape");
    await nameHeader.click();
    await expect(modelLinks(page)).toHaveText(sortedNames);

    await removeChip(page, implication).click();
    await expect(resultCount(page)).toHaveText("0 Modelle gefunden");
    await expect(table).toHaveCount(0);
    // The button of the sorted column stays visible for itself, so only an inert table keeps it out of reach.
    // Playwright still counts it by its role, so the focus tells.
    const sortButton = page.getByRole("button", { name: /sortieren/ });
    await sortButton.focus();
    await expect(sortButton).not.toBeFocused();
    await expect(page.getByRole("button", { name: "Spalten" })).toHaveCount(0);
    await removeChip(page, "Im Modelltext VIEW").click();

    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    await expect(titleHeader).toBeVisible();
    await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
    await expect(modelLinks(page)).toHaveText(sortedNames);
    expect(consoleErrors).toEqual([]);
  });
});

test.describe("the page scrolled past its header", () => {
  for (const view of ["list", "table"]) {
    test(`stays where it is while the text search runs, with the ${view}`, async ({ page }) => {
      let releaseResponse;
      const responseHeld = new Promise((resolve) => (releaseResponse = resolve));
      await mockApi(page, {
        code: async () => {
          await responseHeld;
          return { json: fourModels };
        },
      });
      await page.setViewportSize({ width: 1280, height: 600 });
      await page.goto(`/?query=Wasser&view=${view}`);
      await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
      await page.evaluate(() => window.scrollTo(0, 150));
      const places = () =>
        filterPanel(page).evaluate((panel) => ({ scroll: window.scrollY, filter: panel.getBoundingClientRect().top }));
      const placesBefore = await places();

      await page.getByRole("checkbox", { name: "BAG OF", exact: true }).evaluate((box) => box.click());

      await expect(page.getByRole("progressbar")).toBeInViewport();
      await expect(modelLinks(page)).toHaveCount(0);
      expect(await places()).toEqual(placesBefore);
      releaseResponse();
      await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    });
  }
});

test.describe("a filter that leaves at most two models", () => {
  const twoModels = codeResult(codeFile(["Wasser"]), codeFile(["SO_Wald_V1"]));
  const tick = (page, name) =>
    page.getByRole("checkbox", { name, exact: true }).evaluate((box) => {
      box.focus({ preventScroll: true });
      box.click();
    });
  const openScrolled = async (page, code) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    await mockApi(page, { code: () => ({ json: code }) });
    await page.goto("/?query=Wasser");
    await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
    await page.evaluate(() => window.scrollTo(0, 300));
  };
  const scrollTop = (page) => page.evaluate(() => window.scrollY);

  for (const [name, code] of [
    ["two models", twoModels],
    ["no model", codeResult()],
  ]) {
    test(`scrolls up to the header with ${name}`, async ({ page }) => {
      await openScrolled(page, code);

      await tick(page, "BAG OF");

      await expect(resultCount(page)).toHaveText(/^[02] Modelle gefunden$/);
      await expect(page.getByRole("banner")).toBeInViewport({ ratio: 1 });
      expect(await scrollTop(page)).toBe(0);
    });
  }

  test("leaves the page where it is with more models", async ({ page }) => {
    await openScrolled(page, fourModels);

    await tick(page, "BAG OF");

    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    // The browser itself makes up for the row of chips that appears above the models.
    expect(await scrollTop(page)).toBeGreaterThanOrEqual(300);
  });

  test("keeps the ticked option in view at the lower edge of the sidebar", async ({ page }) => {
    await openScrolled(page, twoModels);
    const option = page.getByRole("checkbox", { name: "BAG OF", exact: true });
    await option.evaluate((box) => {
      const sidebar = box.closest("aside");
      sidebar.scrollTop += box.getBoundingClientRect().bottom - sidebar.getBoundingClientRect().bottom + 4;
    });
    await expect(option).toBeInViewport({ ratio: 1 });

    await tick(page, "BAG OF");

    await expect(resultCount(page)).toHaveText("2 Modelle gefunden");
    await expect.poll(() => scrollTop(page)).toBe(0);
    await expect(option).toBeInViewport({ ratio: 1 });
  });

  test("stops short of the top rather than losing an option at the end of the sidebar", async ({ page }) => {
    await openScrolled(page, twoModels);
    await filterGroup(page, "Referenzierte Modelle").getByRole("button", { name: "Referenzierte Modelle" }).click();
    await filterPanel(page).evaluate((sidebar) => (sidebar.scrollTop = sidebar.scrollHeight));
    const option = filterOption(page, "CHAdminCodes_V1");
    await expect(option).toBeInViewport({ ratio: 1 });

    await option.evaluate((box) => box.click());

    await expect(resultCount(page)).toHaveText("1 Modell gefunden");
    await expect(option).toBeInViewport({ ratio: 1 });
    expect(await scrollTop(page)).toBeLessThan(100);
  });

  test.describe("for readers who like motion", () => {
    test.use({ reducedMotion: "no-preference" });

    test("scrolls smoothly, without a jump at the start", async ({ page }) => {
      await openScrolled(page, twoModels);
      await page.evaluate(() => {
        window.positions = [];
        window.sidebarTops = [];
        const sidebar = document.querySelector("aside");
        const record = () => {
          window.positions.push(window.scrollY);
          window.sidebarTops.push(sidebar.getBoundingClientRect().top);
          // The end of another scroll, which must not cut this one short.
          window.dispatchEvent(new Event("scrollend"));
          requestAnimationFrame(record);
        };
        record();
      });

      await tick(page, "BAG OF");

      await expect(resultCount(page)).toHaveText("2 Modelle gefunden");
      await expect.poll(() => scrollTop(page)).toBe(0);
      const recorded = await page.evaluate(() => window.positions);
      // Before, the browser makes up for the row of chips that appears above the models.
      const positions = recorded.slice(recorded.lastIndexOf(Math.max(...recorded)));
      expect(positions).toEqual(positions.toSorted((a, b) => b - a));
      const steps = new Set(positions);
      expect(steps.size).toBeGreaterThan(5);
      // A page that got shorter too early would push the sidebar up.
      const sidebarTops = await page.evaluate(() => window.sidebarTops);
      expect(Math.min(...sidebarTops)).toBe(sidebarTops[0]);
      // The page is as short as its content again.
      await expect.poll(() => page.evaluate(() => document.querySelector("[style*=min-height]"))).toBeNull();
    });
  });
});

test.describe("a new search from the search field", () => {
  test("loads a failed text search again", async ({ page }) => {
    let isDown = true;
    await mockApi(page, { code: () => (isDown ? { status: 500 } : { json: fourModels }) });
    await page.goto("/?query=Wasser&languageElement=implication");
    await expect(failedHeading(page)).toBeVisible();
    isDown = false;

    await searchInput(page).press("Enter");

    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
  });

  test("loads the text search anew after more than an hour, also for another term", async ({ page }) => {
    await page.clock.install();
    const requests = await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser&languageElement=implication");
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    await page.clock.fastForward("01:01:00");

    await searchFor(page, "Boden");

    await expect.poll(() => requests.code.length).toBe(2);
    expect(requests.code.at(-1).getAll("text")).toEqual(["CONSTRAINT =>"]);
  });

  test("searches no texts while the link hides the filter", async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto("/?query=Wasser&hideFilter=true&languageElement=implication");
    await expect(resultCount(page)).toHaveText("12 Modelle gefunden");

    await searchFor(page, "Boden");

    await expect(page).toHaveURL(/query=Boden/);
    await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
    expect(requests.code).toEqual([]);
  });
});

test("keeps the order of the old results while another search loads", async ({ page }) => {
  let releaseResponse;
  const responseHeld = new Promise((resolve) => (releaseResponse = resolve));
  await mockApi(page, {
    ...answerFourModels,
    search: async (params) => {
      if (params.get("query") !== "Wasser") {
        await responseHeld;
      }
      return { json: searchResult };
    },
  });
  await page.goto("/?query=Wasser&languageElement=implication");
  const oldOrder = ["Wasser", "SO_Wald_V1", "Grundwasser_V1_1", "Hydrologie_V1"];
  await expect(modelLinks(page)).toHaveText(oldOrder);

  await searchFor(page, "SO_Wald_V1");

  await expect(page).toHaveURL(/query=SO_Wald_V1/);
  await expect(modelLinks(page)).toHaveText(oldOrder);
  releaseResponse();
  await expect(modelLinks(page)).toHaveText(["SO_Wald_V1", "Grundwasser_V1_1", "Wasser", "Hydrologie_V1"]);
});

test.describe("on a narrow window, the filter drawer", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const link = "/?query=Wasser&languageElement=implication";
  const showButton = (page) => filterPanel(page).getByRole("button", { name: "Resultate anzeigen", exact: true });
  const drawerStatus = (page) => filterPanel(page).getByRole("status");

  test("announces that the text search runs, and then its result, with the same button", async ({ page }) => {
    let releaseResponse;
    const responseHeld = new Promise((resolve) => (releaseResponse = resolve));
    await mockApi(page, {
      code: async () => {
        await responseHeld;
        return { json: fourModels };
      },
    });
    await page.goto(link);

    await filterButton(page).click();

    await expect(showButton(page)).toBeVisible();
    await expect(drawerStatus(page)).toHaveText("Suche läuft …");
    releaseResponse();
    await expect(drawerStatus(page)).toHaveText("4 Modelle gefunden");
    await expect(showButton(page)).toBeVisible();
  });

  test("announces that the text search failed", async ({ page }) => {
    await mockApi(page, { code: () => ({ status: 500 }) });
    await page.goto(link);
    await expect(failedHeading(page)).toBeVisible();

    await filterButton(page).click();

    await expect(showButton(page)).toBeVisible();
    await expect(drawerStatus(page)).toHaveText(/^Suche im Modelltext fehlgeschlagen/);
  });
});

const element = (page, name) => page.getByRole("checkbox", { name, exact: true });
const ownText = (page) => page.getByRole("textbox", { name: "Eigener Text" });
const applyButton = (page) => page.getByRole("button", { name: "Text anwenden" });
const clearTextButton = (page) => page.getByRole("button", { name: "Text löschen" });

const firstElements = ["Externer Katalog", "Implikation (=>)", "EXISTENCE CONSTRAINT", "BAG OF"];
const otherElements = ["LIST OF", "MANDATORY CONSTRAINT", "SET CONSTRAINT", "REFERENCE TO", "UNIT", "VIEW", "FUNCTION"];

test.describe("the group «Im Modelltext»", () => {
  let requests;

  test.beforeEach(async ({ page }) => {
    requests = await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser");
    await openFilter(page);
  });

  test("offers four language elements first, all on request, none with a number", async ({ page }) => {
    await expectOptions(page, "Im Modelltext", firstElements);

    await filterGroup(page, "Im Modelltext").getByRole("button", { name: "Alle 11 anzeigen" }).click();

    await expectOptions(page, "Im Modelltext", [...firstElements, ...otherElements]);
    await expect(element(page, "LIST OF")).toBeFocused();
    await element(page, "VIEW").check();
    await filterGroup(page, "Im Modelltext").getByRole("button", { name: "Weniger anzeigen" }).click();
    await expectOptions(page, "Im Modelltext", [...firstElements, "VIEW"]);
  });

  test("filters by any of the ticked elements", async ({ page }) => {
    await element(page, "Implikation (=>)").check();
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    await element(page, "BAG OF").check();

    await expect(page).toHaveURL(/\/\?query=Wasser&languageElement=implication&languageElement=bag-of$/);
    await expect.poll(() => requests.code.at(-1).getAll("text")).toEqual(["CONSTRAINT =>", "BAG OF"]);
    await expect(filterPanel(page).getByRole("button", { name: "Im Modelltext, 2 ausgewählt" })).toBeVisible();
  });

  test("applies an own text with Enter, keeps it in the field and replaces it with the button", async ({ page }) => {
    await ownText(page).fill("  [Units.cm ");
    expect(requests.code).toHaveLength(0);
    await ownText(page).press("Enter");

    await expect(page).toHaveURL(/\/\?query=Wasser&modelText=%5BUnits\.cm$/);
    await expect(ownText(page)).toHaveValue("[Units.cm");
    await expect(ownText(page)).toBeFocused();
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");

    await ownText(page).fill("BAG");
    await applyButton(page).click();

    await expect(page).toHaveURL(/\/\?query=Wasser&modelText=BAG$/);
    await page.reload();
    await expect(ownText(page)).toHaveValue("BAG");
  });

  test("removes the own text with its button and with an empty field", async ({ page }) => {
    await expect(clearTextButton(page)).toHaveCount(0);
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await expect(page).toHaveURL(/modelText=BAG$/);

    await clearTextButton(page).click();

    await expect(page).toHaveURL(/\/\?query=Wasser$/);
    await expect(ownText(page)).toHaveValue("");
    await expect(ownText(page)).toBeFocused();

    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await expect(page).toHaveURL(/modelText=BAG$/);
    await ownText(page).fill("");
    await ownText(page).press("Enter");
    await expect(page).toHaveURL(/\/\?query=Wasser$/);
  });

  test("stays on the result page when the applied text does not change", async ({ page }) => {
    await page.goto("/?query=Wasser&page=2");
    await openFilter(page);

    await ownText(page).press("Enter");
    await ownText(page).fill("BAG");
    await clearTextButton(page).click();

    await expect(ownText(page)).toHaveValue("");
    await expect(page).toHaveURL(/\/\?query=Wasser&page=2$/);
  });

  test("refuses a text that is too short and leaves the applied one as it was", async ({ page }) => {
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await expect(page).toHaveURL(/modelText=BAG$/);

    await ownText(page).fill("=");
    await ownText(page).press("Enter");

    await expect(ownText(page)).toHaveAccessibleDescription("Mindestens 2 Zeichen eingeben.");
    await expect(ownText(page)).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/modelText=BAG$/);

    await ownText(page).fill("=>");
    await expect(ownText(page)).toHaveAccessibleDescription("");
    await expect(ownText(page)).toHaveAttribute("aria-invalid", "false");
  });

  test("empties the field when a chip or a reset removes the text, also one not applied yet", async ({ page }) => {
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await ownText(page).fill("BAG OF TEXT");
    await removeChip(page, "Im Modelltext BAG").click();
    await expect(ownText(page)).toHaveValue("");

    await element(page, "BAG OF").check();
    await ownText(page).fill("LIST");
    await filterPanel(page).getByRole("button", { name: "Alle zurücksetzen" }).click();

    await expect(ownText(page)).toHaveValue("");
    await expect(page).toHaveURL(/\/\?query=Wasser$/);
  });

  test("shows the filter again on the way back from a model", async ({ page }) => {
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");

    await modelLinks(page).first().click();
    await page.getByRole("link", { name: "Zurück zur Suche" }).click();

    await expect(ownText(page)).toHaveValue("BAG");
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    expect(requests.code).toHaveLength(1);
  });

  test("forgets an unapplied text when the text below it is removed, also after the way back", async ({ page }) => {
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await searchFor(page, "Wald");
    await expect(page).toHaveURL(/query=Wald/);
    await ownText(page).fill("LIST");
    await removeChip(page, "Im Modelltext BAG").click();

    await page.goBack();

    await expect(page).toHaveURL(/query=Wasser&modelText=BAG$/);
    await expect(ownText(page)).toHaveValue("BAG");
  });

  test("forgets it also when two steps back lead to the same search term", async ({ page }) => {
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await searchFor(page, "Wald");
    await expect(page).toHaveURL(/query=Wald/);
    await searchFor(page, "Wasser");
    await expect(page).toHaveURL(/query=Wasser&modelText=BAG$/);
    await ownText(page).fill("LIST");
    await removeChip(page, "Im Modelltext BAG").click();
    await expect(ownText(page)).toHaveValue("");

    await page.evaluate(() => window.history.go(-2));

    await expect(page).toHaveURL(/query=Wasser&modelText=BAG$/);
    await expect(ownText(page)).toHaveValue("BAG");
  });

  test("returns to the applied text with Escape", async ({ page }) => {
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await ownText(page).fill("LIST");

    await ownText(page).press("Escape");

    await expect(ownText(page)).toHaveValue("BAG");
    await expect(ownText(page)).toBeFocused();
    await expect(page).toHaveURL(/modelText=BAG$/);
  });

  test("tells a refused text again when it is entered again", async ({ page }) => {
    const message = filterPanel(page).getByText("Mindestens 2 Zeichen eingeben.");
    await ownText(page).fill("=");
    await ownText(page).press("Enter");
    const firstMessage = await message.elementHandle();

    await ownText(page).press("Enter");

    // Screen readers announce what a live region gets anew, not text that stays.
    await expect.poll(() => firstMessage.evaluate((node) => node.isConnected)).toBe(false);
    await expect(message).toBeVisible();
    await expect(ownText(page)).toHaveAccessibleDescription("Mindestens 2 Zeichen eingeben.");
  });

  test("starts over with a new search, but keeps the applied text", async ({ page }) => {
    const group = filterGroup(page, "Im Modelltext");
    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await ownText(page).fill("LIST");
    await group.getByRole("button", { name: "Alle 11 anzeigen" }).click();

    await searchFor(page, "Boden");

    await expect(page).toHaveURL(/query=Boden&modelText=BAG$/);
    await expect(ownText(page)).toHaveValue("BAG");
    await expectOptions(page, "Im Modelltext", firstElements);
  });

  test("empties the field on a reset from the chips above the results", async ({ page }) => {
    await element(page, "BAG OF").check();
    await ownText(page).fill("LIST");
    const chips = page.getByRole("list", { name: "Aktive Filter" });

    await chips.locator("..").getByRole("button", { name: "Alle zurücksetzen" }).click();

    await expect(chips).toHaveCount(0);
    await expect(ownText(page)).toHaveValue("");
  });

  test("cuts a longer text at 200 characters", async ({ page }) => {
    await ownText(page).pressSequentially("x".repeat(201));

    await expect(ownText(page)).toHaveValue("x".repeat(200));
  });
});

test("stays on the second result page when the applied text is entered again", async ({ page }) => {
  const allModels = codeResult(codeFile(searchModels.map((model) => model.name)));
  await mockApi(page, { code: () => ({ json: allModels }) });
  await page.goto("/?query=Wasser&modelText=BAG&page=2");
  await openFilter(page);
  await expect(modelLinks(page)).toHaveCount(2);

  await ownText(page).press("Enter");

  await expect(ownText(page)).toHaveValue("BAG");
  await expect(page).toHaveURL(/modelText=BAG&page=2$/);
  await expect(modelLinks(page)).toHaveCount(2);
});

test.describe("in a narrow window", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("applies an own text in the drawer and returns the focus to its button", async ({ page }) => {
    await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser");
    await openFilter(page);

    await ownText(page).fill("BAG");
    await ownText(page).press("Enter");
    await expect(filterPanel(page).getByRole("status")).toHaveText("4 Modelle gefunden");
    await filterPanel(page).getByRole("button", { name: "Resultate anzeigen" }).click();

    await expect(filterPanel(page)).toHaveCount(0);
    await expect(filterButton(page)).toBeFocused();
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
  });

  test("applies a typed own text with the button that shows the results", async ({ page }) => {
    await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser");
    await openFilter(page);
    await ownText(page).fill("BAG");

    await filterPanel(page).getByRole("button", { name: "Resultate anzeigen" }).click();

    await expect(filterPanel(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/\?query=Wasser&modelText=BAG$/);
    await expect(resultCount(page)).toHaveText("4 Modelle gefunden");
    await expect(filterButton(page)).toBeFocused();
  });

  test("stays open for a typed text that is too short, and says why", async ({ page }) => {
    await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser");
    await openFilter(page);
    await ownText(page).fill("=");

    await filterPanel(page).getByRole("button", { name: "Resultate anzeigen" }).click();

    await expect(ownText(page)).toBeFocused();
    await expect(ownText(page)).toHaveAccessibleDescription("Mindestens 2 Zeichen eingeben.");
    await expect(page).toHaveURL(/\/\?query=Wasser$/);
  });

  test("keeps the drawer open on Escape only while the field holds unapplied text", async ({ page }) => {
    await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser");
    await openFilter(page);
    await ownText(page).fill("LIST");

    await ownText(page).press("Escape");

    await expect(ownText(page)).toHaveValue("");
    await expect(ownText(page)).toBeFocused();

    await ownText(page).press("Escape");

    await expect(filterPanel(page)).toHaveCount(0);
    await expect(filterButton(page)).toBeFocused();
  });

  test("empties the field on a reset from the drawer's footer", async ({ page }) => {
    await mockApi(page, answerFourModels);
    await page.goto("/?query=Wasser");
    await openFilter(page);
    await element(page, "BAG OF").check();
    await ownText(page).fill("LIST");

    await filterPanel(page).getByRole("button", { name: "Zurücksetzen", exact: true }).click();

    await expect(ownText(page)).toHaveValue("");
    await expect(page).toHaveURL(/\/\?query=Wasser$/);
  });
});

test.describe("in French", () => {
  test.use({ locale: "fr" });

  test("names the group, its field and its suggestions", async ({ page }) => {
    await mockApi(page);
    await page.goto("/?query=Wasser");

    await expect(page.getByRole("region", { name: "Dans le texte du modèle" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Texte libre" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Catalogue externe" })).toBeVisible();
  });
});

test.describe("the code snippet of a card", () => {
  const cardOf = (page, name) =>
    resultCards(page).filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });
  const snippetLink = (card) => card.getByRole("link", { name: /CONSTRAINT/ });

  const showCard = async (page, options) => {
    await mockApi(page, { code: () => ({ json: codeResult(codeFile(["Wasser"], options)) }) });
    await page.goto("/?query=Wasser&languageElement=implication");
    await expect(resultCount(page)).toHaveText("1 Modell gefunden");
    return cardOf(page, "Wasser");
  };

  test("shows the first match with its line number, syntax colors and marked terms", async ({ page }) => {
    const card = await showCard(page);

    await expect(snippetLink(card).locator("code")).toHaveText(`33${constraintSnippet.code}`);
    await expect(snippetLink(card).locator("mark")).toHaveText(["CONSTRAINT", "=>"]);
    await expect(snippetLink(card).locator("[data-token=keyword]")).toHaveText(["MANDATORY", "CONSTRAINT"]);
    await expect(card.getByRole("link", { name: /weitere Fundstelle/ })).toHaveCount(0);
  });

  test("says what the link of the snippet leads to before its code", async ({ page }) => {
    const card = await showCard(page);

    await expect(snippetLink(card)).toHaveAccessibleName(`Erste Fundstelle, Zeile 33: ${constraintSnippet.code}`);
  });

  test("marks a phrase across tokens and lines, and numbers each line", async ({ page }) => {
    const card = await showCard(page, {
      snippet: {
        startLine: 9,
        code: "  Orte: BAG\n    OF Ort; CONSTRAINT",
        isTruncated: false,
        ranges: [
          { line: 9, start: 8, length: 3 },
          { line: 10, start: 4, length: 6 },
        ],
      },
    });

    await expect(snippetLink(card).locator("mark")).toHaveText(["BAG", "OF Ort"]);
    await expect(snippetLink(card).locator("[data-line]")).toHaveText(["9  Orte: BAG", "10    OF Ort; CONSTRAINT"]);
  });

  test("ends a shortened snippet with an ellipsis, also without a marked term", async ({ page }) => {
    const card = await showCard(page, { snippet: { ...constraintSnippet, isTruncated: true, ranges: [] } });

    await expect(snippetLink(card).locator("[data-line]").last()).toHaveText("…");
    await expect(snippetLink(card).locator("mark")).toHaveCount(0);
  });

  test("marks parts of a token and neighboring terms, and keeps empty lines and indentation", async ({ page }) => {
    const card = await showCard(page, {
      snippet: {
        startLine: 9,
        code: "  MANDATORY CONSTRAINT K1;\n\n    x =>=> y",
        isTruncated: false,
        ranges: [
          { line: 9, start: 14, length: 5 },
          { line: 11, start: 6, length: 2 },
          { line: 11, start: 8, length: 2 },
        ],
      },
    });
    const lines = snippetLink(card).locator("[data-line]");

    await expect(snippetLink(card).locator("mark")).toHaveText(["NSTRA", "=>", "=>"]);
    await expect(lines).toHaveCount(3);
    // toHaveText would normalize the whitespace.
    expect(await lines.allTextContents()).toEqual(["9  MANDATORY CONSTRAINT K1;", "10", "11    x =>=> y"]);
  });

  test("shows no empty line before the ellipsis of a snippet cut after a line break", async ({ page }) => {
    const card = await showCard(page, {
      snippet: { startLine: 9, code: "MANDATORY CONSTRAINT K1:\n", isTruncated: true, ranges: [] },
    });

    await expect(snippetLink(card).locator("[data-line]")).toHaveText(["9MANDATORY CONSTRAINT K1:", "…"]);
  });

  test("leaves line numbers and the ellipsis out of a selection", async ({ page }) => {
    const card = await showCard(page, { snippet: { ...constraintSnippet, isTruncated: true } });

    const selected = await snippetLink(card).evaluate((element) => {
      window.getSelection().selectAllChildren(element);
      return window.getSelection().toString();
    });

    expect(selected.trim()).toBe(constraintSnippet.code);
  });

  test("keeps the number column 32 px wide and widens it for line numbers of five digits", async ({ page }) => {
    const numberOfLine = (card, index) => snippetLink(card).locator("[data-line] > :first-child").nth(index);
    const snippet = { startLine: 9999, code: "CONSTRAINT\n;", isTruncated: false, ranges: [] };
    const card = await showCard(page, { snippet: { ...snippet, code: "CONSTRAINT" } });
    expect((await numberOfLine(card, 0).boundingBox()).width).toBe(32);

    // The second line has the number 10000.
    await showCard(page, { snippet });

    await expect(numberOfLine(card, 1)).toHaveText("10000");
    expect(await numberOfLine(card, 1).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect((await numberOfLine(card, 0).boundingBox()).width).toBeGreaterThan(32);
  });

  test("links to the details, and tells how many more matches there are", async ({ page }) => {
    const card = await showCard(page, { matchCount: 38 });

    await expect(card.getByRole("link", { name: "37 weitere Fundstellen" })).toBeVisible();
    await snippetLink(card).click();

    await expect(page).toHaveURL(/\/detail\/0{31}1\/Wasser\?query=Wasser&languageElement=implication&match=1$/);
  });

  test("tells a single further match in the singular", async ({ page }) => {
    const card = await showCard(page, { matchCount: 2 });

    await expect(card.getByRole("link", { name: "1 weitere Fundstelle", exact: true })).toBeVisible();
  });

  test("wraps long lines instead of widening the card", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const code = `CONSTRAINT ${"x".repeat(300)};`;
    const card = await showCard(page, { snippet: { ...constraintSnippet, code, ranges: [] } });

    const fits = (element) => element.scrollWidth <= element.clientWidth;
    expect(await snippetLink(card).evaluate(fits)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("shows only with the filter, and not in the table", async ({ page }) => {
    const card = await showCard(page);
    await page.getByRole("button", { name: "Tabelle" }).click();
    await expect(page.getByRole("grid")).toBeVisible();
    await expect(page.locator("mark")).toHaveCount(0);

    await page.getByRole("button", { name: "Liste" }).click();
    await removeChip(page, "Im Modelltext Implikation (=>)").click();

    await expect(resultCount(page)).toHaveText("12 Modelle gefunden");
    await expect(snippetLink(card)).toHaveCount(0);
  });
});
