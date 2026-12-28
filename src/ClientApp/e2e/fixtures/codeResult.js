import { searchModels } from "./searchResult.js";

/** A snippet on line 33 with two marked terms, CONSTRAINT and =>. */
export const constraintSnippet = {
  startLine: 33,
  code: "MANDATORY CONSTRAINT K1: IstBaurecht => (ArtSDR == #Baurecht);",
  isTruncated: false,
  ranges: [
    { line: 33, start: 10, length: 10 },
    { line: 33, start: 37, length: 2 },
  ],
};

/** A file in the response of `GET /search/code` that holds the test models with these names. */
export const codeFile = (names, { matchCount = 1, snippet = constraintSnippet } = {}) => ({
  models: searchModels
    .filter((model) => names.includes(model.name))
    .map(({ name, mD5, version, schemaLanguage, publishingDate, uri }) => ({
      name,
      md5: mD5,
      version,
      schemaLanguage,
      publishingDate,
      uri,
    })),
  matchCount,
  snippets: [snippet],
});

/** The response of `GET /search/code` with these files, in this order. */
export const codeResult = (...files) => ({ totalCount: files.length, files });
