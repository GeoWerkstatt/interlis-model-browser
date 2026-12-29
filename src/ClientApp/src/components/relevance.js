import { hitKindOrder } from "./hitKinds";

const byNewest = (a, b) => new Date(b.publishingDate) - new Date(a.publishingDate);

/** The order of the text search, for models that all have a `codeFile` (codeFiles.js). */
export const byCodeFile = (a, b) => a.codeFile.rank - b.codeFile.rank;

/**
 * Exact name match first, then names that start with the query, then by kind of hit: direct, translation, reference.
 * `byLast` orders what is still equal, by default the newest first. Names compare regardless of upper and lower case.
 */
export function byRelevanceTo(query, byLast = byNewest) {
  const isExactMatch = (model) => model.name.toLowerCase() === query.toLowerCase();
  const startsWithQuery = (model) => model.name.toLowerCase().startsWith(query.toLowerCase());
  return (a, b) =>
    isExactMatch(b) - isExactMatch(a) ||
    startsWithQuery(b) - startsWithQuery(a) ||
    hitKindOrder.indexOf(a.hitKind) - hitKindOrder.indexOf(b.hitKind) ||
    byLast(a, b);
}
