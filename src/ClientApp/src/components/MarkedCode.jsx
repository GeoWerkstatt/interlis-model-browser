import { createContext, memo, useContext } from "react";
import { marksOf, segmentsOf } from "./codeSegments";
import { InterlisCode } from "./InterlisCode";
import { tokenizeInterlis } from "./interlisSyntax";

// The number of the current match. Only the marks read it, so another current match renders them alone.
const CurrentMatchContext = createContext(null);

/**
 * A model file with its INTERLIS syntax in color and the terms of all `matches` (GET /model/{md5}/{name}/matches) in
 * <mark>, those of the match number `currentMatch`, counted from 1, with aria-current. `matches` has to stay the same
 * array between renders: files are large, so their code renders only when the content or the matches change.
 */
export function MarkedCode({ content, matches, currentMatch }) {
  return (
    <CurrentMatchContext value={currentMatch}>
      <Segments content={content} matches={matches} />
    </CurrentMatchContext>
  );
}

const Segments = memo(function Segments({ content, matches }) {
  const ranges = matches.flatMap((match, index) => match.ranges.map((range) => ({ ...range, match: index + 1 })));
  return segmentsOf(tokenizeInterlis(content), marksOf(content, ranges)).map(({ mark, tokens }, index) =>
    mark ? (
      <Mark key={index} match={mark.match}>
        <InterlisCode tokens={tokens} />
      </Mark>
    ) : (
      <InterlisCode key={index} tokens={tokens} />
    ),
  );
});

// Gets its tokens as an element from Segments, so React leaves them alone when the mark renders again.
function Mark({ match, children }) {
  const isCurrent = useContext(CurrentMatchContext) === match;
  return <mark aria-current={isCurrent || undefined}>{children}</mark>;
}
