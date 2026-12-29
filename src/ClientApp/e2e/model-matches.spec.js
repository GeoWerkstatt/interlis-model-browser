import { expect, test } from "@playwright/test";
import { codeFile, codeResult } from "./fixtures/codeResult.js";
import { findModelDetails } from "./fixtures/modelDetails.js";
import { fileOfLines, matchesOf } from "./fixtures/modelMatches.js";
import { md5Of } from "./fixtures/searchResult.js";
import { mockApi } from "./support/mockApi.js";
import { homeLink, resultCards, searchFor } from "./support/ui.js";

const wasser = `/detail/${md5Of(1)}/Wasser`;
const search = "?query=Wasser&modelText=CONSTRAINT";

/** The scroller that holds the model file. */
const preview = (page) => page.getByRole("region", { name: "Modellvorschau" });
const modelName = (page) => page.getByRole("heading", { level: 1 });
const spinner = (page) => page.getByRole("progressbar", { name: "Modell wird geladen …" });
const marks = (page) => preview(page).locator("mark");
const currentMarks = (page) => preview(page).locator("mark[aria-current=true]");
const position = (page) => page.getByRole("status").filter({ hasText: "Fundstelle" });
const previousButton = (page) => page.getByRole("button", { name: "Vorherige Fundstelle" });
const nextButton = (page) => page.getByRole("button", { name: "Nächste Fundstelle" });
const copyButton = (page) => page.getByRole("button", { name: "In die Zwischenablage kopieren" });
const threeLines = "CONSTRAINT 1;\nCONSTRAINT 2;\nCONSTRAINT 3;";

/** Answers the requests for Wasser with a file of this content and with its matches. */
const answer = (content, matches = matchesOf(content, "CONSTRAINT")) => ({
  model: () => ({ json: { ...findModelDetails(md5Of(1), "Wasser"), fileContent: { content } } }),
  matches: () => ({ json: matches }),
});

/** A promise to delay a response with, and the function that ends the delay. */
function held() {
  let release;
  const promise = new Promise((resolve) => (release = resolve));
  return { promise, release };
}

test.describe("the request for the matches", () => {
  test("runs beside the one for the model, and the page shows once both have answered", async ({ page }) => {
    const model = held();
    const matches = held();
    const answers = answer("CONSTRAINT;");
    const requests = await mockApi(page, {
      model: () => model.promise.then(answers.model),
      matches: () => matches.promise.then(answers.matches),
    });

    await page.goto(`${wasser}?query=Wasser&languageElement=implication&modelText=BAG`);

    await expect.poll(() => requests.model.length).toBe(1);
    await expect
      .poll(() => requests.matches)
      .toEqual([{ md5: md5Of(1), name: "Wasser", texts: ["CONSTRAINT =>", "BAG"] }]);
    model.release();
    // Nothing visible changes when the page waits as it should, so give it time to do it wrong.
    await page.waitForTimeout(300);
    await expect(spinner(page)).toBeVisible();
    await expect(modelName(page)).toHaveCount(0);
    matches.release();
    await expect(modelName(page)).toHaveText("Wasser");
    await expect(marks(page)).toHaveText(["CONSTRAINT"]);
    await expect(spinner(page)).toHaveCount(0);
  });

  for (const [name, params] of [
    ["without a filter by model text", "?query=Wasser&match=2"],
    ["when the link hides the filter", `${search}&hideFilter=true&match=2`],
  ]) {
    test(`is not sent ${name}`, async ({ page }) => {
      const requests = await mockApi(page, answer("CONSTRAINT;"));

      await page.goto(wasser + params);

      await expect(preview(page)).toBeVisible();
      await expect(marks(page)).toHaveCount(0);
      expect(requests.matches).toEqual([]);
    });
  }

  for (const [name, model, text] of [
    ["an unknown model", { status: 204 }, "Ungültige Modell-URL"],
    [
      "a model without a file",
      { json: { ...findModelDetails(md5Of(1), "Wasser"), fileContent: null } },
      "Keine Modellvorschau verfügbar",
    ],
  ]) {
    test(`does not hold back ${name}`, async ({ page }) => {
      await mockApi(page, { model: () => model, matches: () => held().promise });

      await page.goto(wasser + search);

      await expect(page.getByText(text)).toBeVisible();
      await expect(spinner(page)).toHaveCount(0);
    });
  }

  for (const [name, response] of [
    ["finds nothing", { json: [] }],
    ["does not know the model", { status: 204 }],
    ["fails, without asking again", { status: 500 }],
  ]) {
    test(`leaves the file unmarked when it ${name}`, async ({ page }) => {
      const requests = await mockApi(page, { ...answer("CONSTRAINT;"), matches: () => response });

      await page.goto(wasser + search);

      await expect(preview(page).locator("pre")).toHaveText("CONSTRAINT;");
      await expect(marks(page)).toHaveCount(0);
      expect(requests.matches).toHaveLength(1);
    });
  }
});

for (const { name, content, ranges, marked } of [
  {
    name: "a part of a token and across tokens",
    content: "MANDATORY CONSTRAINT K1;",
    ranges: [{ line: 1, start: 13, length: 10 }],
    marked: ["STRAINT K1"],
  },
  {
    name: "neighboring terms",
    content: "x =>=> y;",
    ranges: [
      { line: 1, start: 2, length: 2 },
      { line: 1, start: 4, length: 2 },
    ],
    marked: ["=>", "=>"],
  },
  {
    name: "a phrase across lines with Windows line breaks",
    content: "a : BAG\r\n  OF b;\r\n",
    ranges: [
      { line: 1, start: 4, length: 3 },
      { line: 2, start: 2, length: 2 },
    ],
    marked: ["BAG", "OF"],
  },
  {
    name: "a line within a comment of several lines",
    content: "/* a\nBAG b\n*/ c;",
    ranges: [{ line: 2, start: 0, length: 3 }],
    marked: ["BAG"],
  },
  {
    name: "only what the file has",
    content: "BAG;\nOF;",
    ranges: [
      { line: 1, start: 0, length: 99 },
      { line: 2, start: 50, length: 3 },
      { line: 9, start: 0, length: 3 },
    ],
    marked: ["BAG;"],
  },
]) {
  test(`marks ${name}, and keeps the text of the file`, async ({ page }) => {
    await mockApi(page, answer(content, [{ startLine: 1, endLine: 1, ranges }]));

    await page.goto(wasser + search);

    await expect(marks(page)).toHaveText(marked);
    await expect(preview(page).locator("pre")).toHaveJSProperty("textContent", content);
  });
}

test("keeps the syntax colors inside a mark", async ({ page }) => {
  await mockApi(page, answer("MANDATORY CONSTRAINT K1;"));

  await page.goto(wasser + search);

  await expect(marks(page).locator("[data-token=keyword]")).toHaveText(["CONSTRAINT"]);
});

test.describe("the current match", () => {
  const implications = "A CONSTRAINT => a;\nB CONSTRAINT => b;\nC CONSTRAINT => c;";
  const matches = [1, 2, 3].map((line) => ({
    startLine: line,
    endLine: line,
    ranges: [
      { line, start: 2, length: 10 },
      { line, start: 13, length: 2 },
    ],
  }));
  const lineOf = (mark) => mark.evaluate((element) => element.previousSibling.textContent.trim().at(-1));

  test("has a frame round each of its terms, the others have none", async ({ page }) => {
    await mockApi(page, answer(implications, matches));

    await page.goto(`${wasser}${search}&match=2`);

    await expect(marks(page)).toHaveCount(6);
    await expect(currentMarks(page)).toHaveText(["CONSTRAINT", "=>"]);
    expect(await lineOf(currentMarks(page).first())).toBe("B");
    await expect(currentMarks(page).first()).toHaveCSS("outline-style", "solid");
    await expect(marks(page).first()).toHaveCSS("outline-style", "none");
  });

  for (const params of ["", "&match=0", "&match=4", "&match=1.5", "&match=abc", "&match="]) {
    test(`is the first one with "${params}" in the URL`, async ({ page }) => {
      await mockApi(page, answer(implications, matches));

      await page.goto(wasser + search + params);

      await expect(currentMarks(page)).toHaveCount(2);
      expect(await lineOf(currentMarks(page).first())).toBe("A");
    });
  }
});

test.describe("the links", () => {
  const openResults = async (page, params = "") => {
    await mockApi(page, {
      ...answer(threeLines),
      code: () => ({ json: codeResult(codeFile(["Wasser"], { matchCount: 3 })) }),
    });
    await page.goto(`/${search}${params}`);
    await expect(page.getByRole("link", { name: "Wasser", exact: true })).toBeVisible();
  };
  const detailUrl = (params = "") => new RegExp(`${wasser}\\?query=Wasser&modelText=CONSTRAINT${params}$`);

  test("lead from the snippet to its match, and from the further matches to the second one", async ({ page }) => {
    await openResults(page);
    await page.getByRole("link", { name: /MANDATORY CONSTRAINT/ }).click();
    await expect(page).toHaveURL(detailUrl("&match=1"));
    await expect(position(page)).toContainText("Fundstelle 1 von 3");
    await page.goBack();

    await page.getByRole("link", { name: "2 weitere Fundstellen" }).click();

    await expect(page).toHaveURL(detailUrl("&match=2"));
    await expect(position(page)).toContainText("Fundstelle 2 von 3");
  });

  for (const view of ["", "&view=table"]) {
    test(`have no match behind the model name${view && " in the table"}`, async ({ page }) => {
      await openResults(page, `${view}&match=3`);

      await page.getByRole("link", { name: "Wasser", exact: true }).click();

      await expect(page).toHaveURL(detailUrl(view));
      await expect(position(page)).toContainText("Fundstelle 1 von 3");
    });
  }

  test("drop the match on the way back and to the home page", async ({ page }) => {
    await openResults(page);
    await page.goto(`${wasser}${search}&match=2`);

    await expect(page.getByRole("link", { name: "Zurück zur Suche" })).toHaveAttribute("href", `/${search}`);
    await homeLink(page).click();

    await expect(page).toHaveURL(/:44416\/\??$/);
  });

  test("drop the match in a new search", async ({ page }) => {
    await openResults(page, "&match=2");

    await searchFor(page, "Wald");

    await expect(page).toHaveURL(/\/\?query=Wald&modelText=CONSTRAINT$/);
  });

  test("keep the filter but not the match for a referenced model", async ({ page }) => {
    const wasserLeitungen = `/detail/${md5Of(2)}/Wasser_Leitungen_V1`;
    await mockApi(page, { matches: () => ({ json: matchesOf("INTERLIS 2.3;", "INTERLIS") }) });
    await page.goto(`${wasserLeitungen}?query=Leitung&modelText=INTERLIS&match=1`);

    await page.getByRole("button", { name: "Wasser", exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`${wasser}\\?query=Leitung&modelText=INTERLIS$`));
    await expect(modelName(page)).toHaveText("Wasser");
    await expect(marks(page)).toHaveText(["INTERLIS"]);

    // No model has this name, so it is searched for.
    await page.goto(`${wasserLeitungen}?query=Leitung&modelText=INTERLIS&match=1`);
    await page.getByRole("button", { name: "Units", exact: true }).click();
    await expect(page).toHaveURL(/\/\?query=Units&modelText=INTERLIS$/);
  });
});

test.describe("the jump control", () => {
  test("steps through the matches in the URL, without entries in the history", async ({ page }) => {
    await mockApi(page, answer(threeLines));
    await page.goto(wasser + search);
    const entries = await page.evaluate(() => history.length);
    await expect(position(page)).toHaveText("Fundstelle 1 von 3, Zeile 1");
    await expect(previousButton(page)).toBeDisabled();

    await nextButton(page).click();

    await expect(page).toHaveURL(/&match=2$/);
    await expect(position(page)).toHaveText("Fundstelle 2 von 3, Zeile 2");
    await expect(previousButton(page)).toBeEnabled();
    await nextButton(page).click();
    await expect(position(page)).toHaveText("Fundstelle 3 von 3, Zeile 3");
    await expect(nextButton(page)).toBeDisabled();
    await previousButton(page).click();
    await previousButton(page).click();
    await expect(page).toHaveURL(/&match=1$/);
    expect(await page.evaluate(() => history.length)).toBe(entries);
  });

  test("keeps the focus on a button that has nowhere left to go", async ({ page }) => {
    await mockApi(page, answer(threeLines));
    await page.goto(`${wasser}${search}&match=2`);
    await nextButton(page).focus();

    await page.keyboard.press("Enter");

    await expect(nextButton(page)).toBeDisabled();
    await expect(nextButton(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/&match=3$/);
    await expect(nextButton(page)).toBeFocused();
  });

  test("changes nothing but the marks of the two matches in the code", async ({ page }) => {
    await mockApi(page, answer(threeLines));
    await page.goto(wasser + search);
    await preview(page).evaluate((code) => {
      window.changes = [];
      new MutationObserver((records) =>
        window.changes.push(...records.map(({ type, target }) => `${type} ${target.tagName}`)),
      ).observe(code, { subtree: true, childList: true, attributes: true, characterData: true });
    });

    await nextButton(page).click();

    await expect(position(page)).toContainText("Fundstelle 2");
    expect(await page.evaluate(() => window.changes)).toEqual(["attributes MARK", "attributes MARK"]);
  });

  test("has no buttons for a single match", async ({ page }) => {
    await mockApi(page, answer("CONSTRAINT;"));

    await page.goto(wasser + search);

    await expect(position(page)).toHaveText("Fundstelle 1 von 1, Zeile 1");
    await expect(nextButton(page)).toHaveCount(0);
    await expect(previousButton(page)).toHaveCount(0);
  });

  for (const [name, matches, text] of [
    ["nothing is found", { json: [] }, "Keine Fundstelle"],
    ["the model is not known", { status: 204 }, "Keine Fundstelle"],
    ["the request fails", { status: 500 }, "Suche im Modelltext fehlgeschlagen"],
  ]) {
    test(`says so when ${name}`, async ({ page }) => {
      await mockApi(page, { ...answer(threeLines), matches: () => matches });

      await page.goto(wasser + search);

      await expect(page.getByText(text, { exact: true })).toBeVisible();
      await expect(nextButton(page)).toHaveCount(0);
    });
  }

  test("is missing without a filter and without a file", async ({ page }) => {
    // The stub's own models: Wasser has a file, Abwasser_V2 has none.
    await mockApi(page, { matches: answer(threeLines).matches });
    await page.goto(`${wasser}?query=Wasser`);
    await expect(copyButton(page)).toBeVisible();
    await expect(position(page)).toHaveCount(0);

    await page.goto(`/detail/${md5Of(3)}/Abwasser_V2${search}`);
    await expect(page.getByText("Keine Modellvorschau verfügbar")).toBeVisible();
    await expect(position(page)).toHaveCount(0);
  });

  for (const { width, order } of [
    { width: 1280, order: [previousButton, nextButton, copyButton] },
    { width: 375, order: [copyButton, previousButton, nextButton] },
    { width: 320, order: [copyButton, previousButton, nextButton] },
  ]) {
    test(`fits a window ${width} px wide, and Tab follows what one sees`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const content = fileOfLines(
        1300,
        Object.fromEntries(Array.from({ length: 1200 }, (_, i) => [i + 1, "CONSTRAINT;"])),
      );
      await mockApi(page, answer(content));
      await page.goto(`${wasser}${search}&match=1100`);
      await expect(position(page)).toContainText("Fundstelle 1100 von 1200");

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const card = await preview(page).evaluate((code) => code.parentElement.getBoundingClientRect().height);
      expect(card).toBe(800 - 48);
      expect((await preview(page).boundingBox()).height).toBeGreaterThanOrEqual(240);

      await order[0](page).focus();
      for (const control of order.slice(1)) {
        await page.keyboard.press("Tab");
        await expect(control(page)).toBeFocused();
      }
      await page.keyboard.press("Tab");
      await expect(preview(page)).toBeFocused();
    });
  }

  test("shows a disabled button as such in contrast mode", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await mockApi(page, answer(threeLines));
    const colorOf = (button) => button.evaluate((element) => getComputedStyle(element).color);

    await page.goto(wasser + search);

    await expect(previousButton(page)).toBeDisabled();
    expect(await colorOf(previousButton(page))).not.toBe(await colorOf(nextButton(page)));
  });

  for (const { locale, title, position: positionText, nothing, failure } of [
    {
      locale: "de",
      title: "Modellvorschau",
      position: "Fundstelle 888 von 999",
      nothing: "Keine Fundstelle",
      failure: "Suche im Modelltext fehlgeschlagen",
    },
    {
      locale: "fr",
      title: "Aperçu du modèle",
      position: "Occurrence 888 sur 999",
      nothing: "Aucune occurrence",
      failure: "Échec de la recherche dans le texte du modèle",
    },
    {
      locale: "it",
      title: "Anteprima del modello",
      position: "Occorrenza 888 di 999",
      nothing: "Nessuna occorrenza",
      failure: "Ricerca nel testo del modello non riuscita",
    },
  ]) {
    test.describe(`in a window 320 px wide in ${locale}`, () => {
      test.use({ locale, viewport: { width: 320, height: 800 } });

      const manyMatches = answer(Array(999).fill("CONSTRAINT;").join("\n"));
      for (const { text, matches, buttonCount } of [
        { text: positionText, matches: manyMatches.matches, buttonCount: 3 },
        { text: nothing, matches: () => ({ json: [] }), buttonCount: 1 },
        { text: failure, matches: () => ({ status: 500 }), buttonCount: 1 },
      ]) {
        test(`fits with "${text}"`, async ({ page }) => {
          await mockApi(page, { ...manyMatches, matches });
          await page.goto(`${wasser}${search}&match=888`);
          const card = page.getByRole("region", { name: title }).locator("..");
          const buttons = card.getByRole("button");
          await expect(card.getByText(text)).toBeVisible();
          await expect(buttons).toHaveCount(buttonCount);
          await page.evaluate(() => document.fonts.ready);

          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
          const outer = await card.boundingBox();
          for (const element of [card.getByText(text), ...(await buttons.all())]) {
            const inner = await element.boundingBox();
            expect(inner.x).toBeGreaterThanOrEqual(outer.x);
            expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
            expect(inner.y).toBeGreaterThanOrEqual(outer.y);
            expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
          }
        });
      }
    });
  }

  test.describe("while the copy button tells its outcome", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });

    for (const width of [1280, 600, 375]) {
      test(`stays where it is at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await mockApi(page, answer(threeLines));
        await page.goto(wasser + search);
        await expect(position(page)).toBeVisible();
        // Fonts that arrive late move the page.
        await page.evaluate(() => document.fonts.ready);
        await copyButton(page).scrollIntoViewIfNeeded();
        const before = await nextButton(page).boundingBox();

        await copyButton(page).click();

        await expect(page.getByText("Kopiert")).toBeVisible();
        expect(await nextButton(page).boundingBox()).toEqual(before);
      });
    }
  });
});

const windowGap = 24;

/** The upper edge of the preview's card in the window. */
const cardTop = (page) => preview(page).evaluate((code) => code.parentElement.getBoundingClientRect().top);
const pageScroll = (page) => page.evaluate(() => window.scrollY);
/** Waits for the code and its fonts, as fonts that arrive late move it. */
const fontsLoaded = async (page) => {
  await expect(preview(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
};
const heading = (page) => page.getByRole("heading", { level: 2, name: "Modellvorschau" });

test.describe("the code scrolls", () => {
  const scrollTop = (page) => preview(page).evaluate((code) => code.scrollTop);
  const scrollLeft = (page) => preview(page).evaluate((code) => code.scrollLeft);
  /** How far the first current mark lies below the upper edge of the scroller, as a part of the scroller's height. */
  const heightOfMatch = (page) =>
    preview(page).evaluate((code) => {
      const { top } = code.querySelector("mark[aria-current]").getBoundingClientRect();
      return (top - code.getBoundingClientRect().top) / code.clientHeight;
    });
  /** Whether the first current mark is visible between the line numbers and the right edge of the scroller. */
  const isMatchInWidth = (page) =>
    preview(page).evaluate((code) => {
      const { left, right } = code.querySelector("mark[aria-current]").getBoundingClientRect();
      const numbers = code.querySelector("[data-line-numbers]").getBoundingClientRect();
      return left >= numbers.right && right <= code.getBoundingClientRect().left + code.clientWidth;
    });

  test("to the first match when the page opens, while the page stays at its top", async ({ page }) => {
    await mockApi(page, answer(fileOfLines(400, { 200: "CONSTRAINT;" })));

    await page.goto(wasser + search);

    await expect(position(page)).toContainText("Zeile 200");
    expect(await heightOfMatch(page)).toBeCloseTo(1 / 3, 1);
    expect(await pageScroll(page)).toBe(0);
    await expect(heading(page)).not.toBeFocused();
  });

  test("not when all lines of the match are visible, else to a third of its height", async ({ page }) => {
    const content = fileOfLines(400, { 2: "CONSTRAINT 1;", 5: "CONSTRAINT 2", 300: "CONSTRAINT 3;" });
    const [first, second, third] = matchesOf(content, "CONSTRAINT");
    // The second statement ends far below the window.
    await mockApi(page, answer(content, [first, { ...second, endLine: 90 }, third]));
    await page.goto(`${wasser}${search}&match=1`);
    expect(await scrollTop(page)).toBe(0);

    await nextButton(page).click();
    await expect(position(page)).toContainText("Zeile 5");
    // As near to a third as the start of the file allows.
    expect(await scrollTop(page)).toBe(0);

    await nextButton(page).click();
    await expect(position(page)).toContainText("Zeile 300");
    expect(await heightOfMatch(page)).toBeCloseTo(1 / 3, 1);
  });

  test("stays for a match that is near", async ({ page }) => {
    await mockApi(page, answer(fileOfLines(400, { 200: "CONSTRAINT 1;", 204: "CONSTRAINT 2;" })));
    await page.goto(wasser + search);
    await fontsLoaded(page);
    const before = await scrollTop(page);
    expect(before).toBeGreaterThan(0);

    await nextButton(page).click();

    await expect(position(page)).toContainText("Zeile 204");
    expect(await scrollTop(page)).toBe(before);
  });

  test("sideways only as far as a term needs it, and back to the start of the lines", async ({ page }) => {
    const farRight = `${" ".repeat(400)}CONSTRAINT 1; ${"x".repeat(200)}`;
    await mockApi(
      page,
      answer(fileOfLines(50, { 2: farRight, 4: "CONSTRAINT 2;", 6: `${" ".repeat(20)}CONSTRAINT 3;` })),
    );
    await page.goto(wasser + search);
    await fontsLoaded(page);
    expect(await scrollLeft(page)).toBeGreaterThan(0);
    expect(await isMatchInWidth(page)).toBe(true);

    await nextButton(page).click();

    await expect(position(page)).toContainText("Zeile 4");
    expect(await scrollLeft(page)).toBe(0);
    await nextButton(page).click();
    await expect(position(page)).toContainText("Zeile 6");
    expect(await scrollLeft(page)).toBe(0);
  });
});

test.describe("the page", () => {
  const longFile = fileOfLines(400, { 100: "CONSTRAINT 1;", 200: "CONSTRAINT 2;", 300: "CONSTRAINT 3;" });

  test("opens at the preview with a match in the URL, also after a reload", async ({ page }) => {
    await mockApi(page, answer(longFile));

    await page.goto(`${wasser}${search}&match=2`);

    await expect(heading(page)).toBeFocused();
    // The hidden part is an element of its own, which the description may set off with a space.
    await expect(heading(page)).toHaveAccessibleDescription(/^Fundstelle 2 von 3 ?, Zeile 200$/);
    await expect.poll(() => cardTop(page)).toBeCloseTo(windowGap, 0);
    await page.keyboard.press("Tab");
    await expect(previousButton(page)).toBeFocused();

    await page.reload();

    await expect(heading(page)).toBeFocused();
    await expect.poll(() => cardTop(page)).toBeCloseTo(windowGap, 0);
  });

  test("opens at the preview also when the matches could not be loaded", async ({ page }) => {
    await mockApi(page, { ...answer(longFile), matches: () => ({ status: 500 }) });

    await page.goto(`${wasser}${search}&match=2`);

    await expect(heading(page)).toHaveAccessibleDescription("Suche im Modelltext fehlgeschlagen");
    await expect.poll(() => cardTop(page)).toBeCloseTo(windowGap, 0);
  });

  test("opens at the preview from a snippet, also with the model in the cache", async ({ page }) => {
    await mockApi(page, {
      ...answer(longFile),
      code: () => ({ json: codeResult(codeFile(["Wasser"], { matchCount: 3 })) }),
    });
    await page.goto(`/${search}`);

    for (let visit = 0; visit < 2; visit++) {
      await page.getByRole("link", { name: "2 weitere Fundstellen" }).click();
      await expect(position(page)).toContainText("Fundstelle 2 von 3");
      await expect.poll(() => cardTop(page)).toBeCloseTo(windowGap, 0);
      await page.getByRole("link", { name: "Zurück zur Suche" }).click();
    }
  });

  test("opens at its top behind a model name, also with the model in the cache", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    await mockApi(page, answer(longFile));
    await page.goto("/?query=Wasser");
    const nameLink = page.getByRole("link", { name: "Wasser", exact: true });
    await nameLink.click();
    await expect(modelName(page)).toHaveText("Wasser");
    await page.getByRole("link", { name: "Zurück zur Suche" }).click();
    await expect(resultCards(page)).toHaveCount(10);
    await page.evaluate(() => window.scrollTo(0, 300));

    // Playwright's own click would scroll the link into view.
    await nameLink.evaluate((link) => link.click());

    await expect(modelName(page)).toHaveText("Wasser");
    expect(await pageScroll(page)).toBe(0);
  });

  test("opens at its top behind the chip of a referenced model, also with the model in the cache", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    await mockApi(page);
    await page.goto("/?query=Wasser");
    // Links only, so both detail pages are opened by the same type of navigation.
    await page.getByRole("link", { name: "Wasser", exact: true }).click();
    await expect(modelName(page)).toHaveText("Wasser");
    await page.getByRole("link", { name: "Zurück zur Suche" }).click();
    await page.getByRole("link", { name: "Wasser_Leitungen_V1", exact: true }).click();
    await expect(modelName(page)).toHaveText("Wasser_Leitungen_V1");
    await page.evaluate(() => window.scrollTo(0, 300));
    expect(await pageScroll(page)).toBe(300);

    // Playwright's own click could scroll the chip into view.
    await page.getByRole("button", { name: "Wasser", exact: true }).evaluate((chip) => chip.click());

    await expect(modelName(page)).toHaveText("Wasser");
    expect(await pageScroll(page)).toBe(0);
  });

  test("moves to the preview after a jump only when the match lies below the window", async ({ page }) => {
    await mockApi(page, answer(longFile));
    await page.goto(wasser + search);
    await fontsLoaded(page);
    // The header at the lower edge of the window, the code below it.
    await preview(page).evaluate((code) => window.scrollBy(0, code.getBoundingClientRect().top - window.innerHeight));

    await nextButton(page).evaluate((button) => button.click());

    await expect(position(page)).toContainText("Fundstelle 2");
    expect(await cardTop(page)).toBeCloseTo(windowGap, 0);
    const before = await pageScroll(page);
    await nextButton(page).evaluate((button) => button.click());
    await expect(position(page)).toContainText("Fundstelle 3");
    expect(await pageScroll(page)).toBe(before);
  });

  test("stays after a jump to a match in the window", async ({ page }) => {
    await mockApi(page, answer(longFile));
    await page.goto(wasser + search);
    await fontsLoaded(page);
    await preview(page).evaluate((code) => window.scrollBy(0, code.parentElement.getBoundingClientRect().top - 100));
    const before = await pageScroll(page);

    await nextButton(page).evaluate((button) => button.click());

    await expect(position(page)).toContainText("Fundstelle 2");
    expect(await pageScroll(page)).toBe(before);
  });
});
