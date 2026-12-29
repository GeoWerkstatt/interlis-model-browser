/**
 * The marks of a text by their position in it, for ranges as the backend returns them: a line, the first character in
 * it and a length. `firstLine` is the number of the first line of `text`. A mark keeps the `match` of its range. What
 * lies outside the text is left out. The marks come in the order of the ranges.
 */
export function marksOf(text, ranges, firstLine = 1) {
  const lineStarts = [0];
  for (let lineBreak = text.indexOf("\n"); lineBreak >= 0; lineBreak = text.indexOf("\n", lineBreak + 1)) {
    lineStarts.push(lineBreak + 1);
  }
  return ranges.flatMap(({ line, start, length, match }) => {
    const index = line - firstLine;
    if (index < 0 || index >= lineStarts.length) {
      return [];
    }
    const lineEnd = index + 1 < lineStarts.length ? lineStarts[index + 1] - 1 : text.length;
    const markStart = lineStarts[index] + start;
    const end = Math.min(markStart + length, lineEnd);
    return markStart < end ? [{ start: markStart, end, match }] : [];
  });
}

/**
 * The tokens (interlisSyntax.js) in segments, each with its `mark` (marksOf), or null for tokens between marks. Tokens
 * are cut where a mark starts or ends, so together the texts stay the same. The marks have to be sorted and must not
 * overlap. Reads tokens and marks once, so the time grows with their sum.
 */
export function segmentsOf(tokens, marks) {
  const segments = [];
  let markIndex = 0;
  let tokenStart = 0;
  tokens.forEach(({ kind, text }) => {
    const tokenEnd = tokenStart + text.length;
    let start = tokenStart;
    while (start < tokenEnd) {
      while (markIndex < marks.length && marks[markIndex].end <= start) {
        markIndex++;
      }
      const next = marks[markIndex];
      const mark = next && next.start <= start ? next : null;
      const end = Math.min(tokenEnd, mark?.end ?? next?.start ?? tokenEnd);
      if (segments.length === 0 || segments.at(-1).mark !== mark) {
        segments.push({ mark, tokens: [] });
      }
      segments.at(-1).tokens.push({ kind, text: text.slice(start - tokenStart, end - tokenStart) });
      start = end;
    }
    tokenStart = tokenEnd;
  });
  return segments;
}
