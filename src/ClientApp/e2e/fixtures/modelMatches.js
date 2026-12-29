/**
 * The response of `GET /model/{md5}/{name}/matches` for a file in which every line with `term` is a statement of its
 * own that matches with its first occurrence.
 */
export const matchesOf = (content, term) =>
  content.split("\n").flatMap((text, index) => {
    const start = text.indexOf(term);
    const line = index + 1;
    return start < 0 ? [] : [{ startLine: line, endLine: line, ranges: [{ line, start, length: term.length }] }];
  });

/** A model file of `count` lines, line n reading "line n" unless `replaced` maps n to another text. */
export const fileOfLines = (count, replaced = {}) =>
  Array.from({ length: count }, (_, index) => replaced[index + 1] ?? `line ${index + 1}`).join("\n");
