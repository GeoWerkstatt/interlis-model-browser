import { tokenizeInterlis } from "./interlisSyntax";

/** The tokens between two positions of the text that `tokens` make up, the outer ones cut there. */
function tokensBetween(tokens, start, end) {
  let tokenStart = 0;
  return tokens.flatMap(({ kind, text }) => {
    const part = text.slice(Math.max(start - tokenStart, 0), Math.max(end - tokenStart, 0));
    tokenStart += text.length;
    return part === "" ? [] : [{ kind, text: part }];
  });
}

/**
 * The lines of a snippet as `GET /search/code` returns it, each with its number in the file and its parts in order: the
 * tokens (interlisSyntax.js) of a marked term or of the text between two of them. The ranges of a line are sorted and
 * do not overlap. A shortened snippet ends without the empty line that a cut after a line break leaves.
 */
export function snippetLinesOf({ startLine, code, isTruncated, ranges }) {
  const shownCode = isTruncated ? code.replace(/\n[^\S\n]*$/, "") : code;
  // The whole snippet at once, as a comment or a string can span lines. One opened before the first shown line is not
  // recognized, as the backend does not tell.
  const tokens = tokenizeInterlis(shownCode);
  let lineStart = 0;
  return shownCode.split("\n").map((line, index) => {
    const number = startLine + index;
    const start = lineStart;
    lineStart += line.length + 1;
    // Every other part, from the second on, is a marked term.
    const bounds = [
      0,
      ...ranges.filter((range) => range.line === number).flatMap((range) => [range.start, range.start + range.length]),
      line.length,
    ];
    const parts = bounds
      .slice(1)
      .map((end, part) => ({
        isMarked: part % 2 === 1,
        tokens: tokensBetween(tokens, start + bounds[part], start + end),
      }))
      .filter((part) => part.tokens.length > 0);
    return { number, parts };
  });
}
