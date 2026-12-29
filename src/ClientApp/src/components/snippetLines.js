import { marksOf, segmentsOf } from "./codeSegments";
import { tokenizeInterlis } from "./interlisSyntax";

/**
 * The lines of a snippet as `GET /search/code` returns it, each with its number in the file and its parts in order: the
 * tokens (interlisSyntax.js) of a marked term or of the text between two of them. The ranges of a line are sorted and
 * do not overlap. A shortened snippet ends without the empty line that a cut after a line break leaves.
 */
export function snippetLinesOf({ startLine, code, isTruncated, ranges }) {
  const shownCode = isTruncated ? code.replace(/\n[^\S\n]*$/, "") : code;
  // The whole snippet at once, as a comment or a string can span lines. One opened before the first shown line is not
  // recognized, as the backend does not tell.
  const segments = segmentsOf(tokenizeInterlis(shownCode), marksOf(shownCode, ranges, startLine));
  const lines = [{ number: startLine, parts: [] }];
  segments.forEach(({ mark, tokens }) => {
    let part = null;
    tokens.forEach(({ kind, text }) =>
      text.split("\n").forEach((lineText, index) => {
        if (index > 0) {
          lines.push({ number: startLine + lines.length, parts: [] });
          part = null;
        }
        if (lineText === "") {
          return;
        }
        if (part === null) {
          part = { isMarked: mark !== null, tokens: [] };
          lines.at(-1).parts.push(part);
        }
        part.tokens.push({ kind, text: lineText });
      }),
    );
  });
  return lines;
}
