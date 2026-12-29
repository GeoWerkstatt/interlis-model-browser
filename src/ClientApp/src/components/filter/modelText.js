/**
 * The filter for the text of the model files. A suggestion is nothing but a stored search text of
 * `GET /search/code`, so it finds the same as that text typed by a reader. The URL holds the keys, and the search gets
 * the texts in the order of this list. Names without a labelKey are INTERLIS keywords and read the same in every
 * language.
 */
export const languageElements = [
  { key: "external-catalogue", text: "CatalogueObjects", labelKey: "language-element-external-catalogue" },
  { key: "implication", text: "CONSTRAINT =>", labelKey: "language-element-implication" },
  { key: "existence-constraint", text: "EXISTENCE CONSTRAINT" },
  { key: "bag-of", text: "BAG OF" },
  { key: "list-of", text: "LIST OF" },
  { key: "mandatory-constraint", text: "MANDATORY CONSTRAINT" },
  { key: "set-constraint", text: "SET CONSTRAINT" },
  { key: "reference-to", text: "REFERENCE TO" },
  { key: "unit", text: "UNIT" },
  { key: "view", text: "VIEW" },
  { key: "function", text: "FUNCTION" },
];

const elementsByKey = new Map(languageElements.map((element) => [element.key, element]));

export const isLanguageElement = (key) => elementsByKey.has(key);

export function languageElementLabel(key, t) {
  const { text, labelKey } = elementsByKey.get(key);
  return labelKey ? t(labelKey) : text;
}

const MIN_TEXT_LENGTH = 2;
export const MAX_TEXT_LENGTH = 200;

/** Whether the backend accepts the trimmed text: it needs its length and something besides quotes and spaces. */
export const isSearchText = (text) =>
  text.length >= MIN_TEXT_LENGTH && text.length <= MAX_TEXT_LENGTH && /[^\s"]/.test(text);

/** The own text of a URL value, trimmed; null for a missing one and for one that the backend would refuse. */
export function readModelText(value) {
  const text = value?.trim() ?? "";
  return isSearchText(text) ? text : null;
}

/** The texts to search for, each once and always in the same order, so that equal filters share one cache entry. */
export function searchTextsOf({ languageElements: selected, modelText }) {
  const texts = languageElements.filter(({ key }) => selected.includes(key)).map(({ text }) => text);
  return [...new Set(modelText === null ? texts : [...texts, modelText])];
}
