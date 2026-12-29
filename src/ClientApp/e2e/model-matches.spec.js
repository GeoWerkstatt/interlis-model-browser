import { expect, test } from "@playwright/test";
import { findModelDetails } from "./fixtures/modelDetails.js";
import { matchesOf } from "./fixtures/modelMatches.js";
import { md5Of } from "./fixtures/searchResult.js";
import { mockApi } from "./support/mockApi.js";

const wasser = `/detail/${md5Of(1)}/Wasser`;
const search = "?query=Wasser&modelText=CONSTRAINT";

/** The scroller that holds the model file. */
const preview = (page) => page.getByRole("region", { name: "Modellvorschau" });
const modelName = (page) => page.getByRole("heading", { level: 1 });
const spinner = (page) => page.getByRole("progressbar", { name: "Modell wird geladen …" });
const marks = (page) => preview(page).locator("mark");
const currentMarks = (page) => preview(page).locator("mark[aria-current=true]");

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
