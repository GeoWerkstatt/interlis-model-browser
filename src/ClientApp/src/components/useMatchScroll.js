import { useLayoutEffect, useRef } from "react";

// The frame round a mark, which belongs to what has to be visible.
const FRAME_WIDTH = 2;

/**
 * Scrolls the code to a match, unless all its lines are visible already: then its first line comes to a third of the
 * height, so the comments above it show too. All lines are equally high.
 */
function scrollToLines(scroller, lineNumbers, { startLine, endLine }) {
  const lineHeight = parseFloat(getComputedStyle(lineNumbers).lineHeight);
  const scrollerTop = scroller.getBoundingClientRect().top + scroller.clientTop;
  const codeTop = lineNumbers.getBoundingClientRect().top - scrollerTop + scroller.scrollTop;
  const top = codeTop + (startLine - 1) * lineHeight;
  const bottom = codeTop + endLine * lineHeight;
  if (top < scroller.scrollTop || bottom > scroller.scrollTop + scroller.clientHeight) {
    scroller.scrollTop = top - scroller.clientHeight / 3;
  }
}

/**
 * Scrolls the code sideways to a mark, unless it is visible already: back to the start of the lines if the mark is
 * visible there, else as little as it takes. The line numbers cover the left edge of the scroller.
 */
function scrollToColumn(scroller, lineNumbers, mark) {
  const viewLeft = scroller.getBoundingClientRect().left + scroller.clientLeft + lineNumbers.offsetWidth;
  const viewWidth = scroller.clientWidth - lineNumbers.offsetWidth;
  const { left, right } = mark.getBoundingClientRect();
  const markLeft = left - FRAME_WIDTH - viewLeft + scroller.scrollLeft;
  const markRight = right + FRAME_WIDTH - viewLeft + scroller.scrollLeft;
  // At the start of a line the frame reaches under the line numbers, which no scrolling can change.
  if (Math.max(markLeft, 0) < scroller.scrollLeft || markRight > scroller.scrollLeft + viewWidth) {
    // A mark wider than the view shows from its start.
    scroller.scrollLeft = markRight <= viewWidth ? 0 : Math.min(markLeft, markRight - viewWidth);
  }
}

/**
 * Scrolls the code sideways to a mark once the web fonts have loaded, as their letters are not as wide as those of the
 * fallback font. Does nothing when the reader has scrolled sideways by then. Returns a function that cancels it.
 */
function scrollToColumnWithFonts(scroller, lineNumbers, mark) {
  const { scrollLeft } = scroller;
  let isCanceled = false;
  document.fonts.ready.then(() => {
    if (!isCanceled && scroller.scrollLeft === scrollLeft) {
      scrollToColumn(scroller, lineNumbers, mark);
    }
  });
  return () => {
    isCanceled = true;
  };
}

function isInWindow(element) {
  const { top, bottom } = element.getBoundingClientRect();
  return top >= 0 && bottom <= window.innerHeight;
}

/** Shows the page from the preview on; the theme keeps the card's distance to the edge of the window. */
const showPreview = (card) => card.scrollIntoView({ block: "start", behavior: "instant" });

/**
 * Scrolls the model preview to `match`, a match of `GET /model/{md5}/{name}/matches`, when it shows and whenever
 * another one becomes the current one, at once and before the browser paints. Once the web fonts have loaded, the code
 * scrolls sideways a second time if their letters, of another width, moved the match out of view. With
 * `opensAtPreview`, the page shows from the preview on, and the heading takes the focus, so the next Tab reaches the
 * buttons beside it. `card`, `heading` and `scroller` are refs; there is no scroller without a file and no match when
 * nothing was found.
 *
 * Returns a function to call when the reader asks for another match. Only then does the page follow, if the match would
 * else be outside the window; matches that change by themselves, as after a new request, leave the page where it is.
 */
export function useMatchScroll({ card, heading, scroller, match, opensAtPreview }) {
  const isJumpRequested = useRef(false);

  useLayoutEffect(() => {
    if (opensAtPreview) {
      showPreview(card.current);
      heading.current.focus({ preventScroll: true });
    }
  }, [card, heading, opensAtPreview]);

  useLayoutEffect(() => {
    const isJump = isJumpRequested.current;
    isJumpRequested.current = false;
    const mark = scroller.current?.querySelector("mark[aria-current=true]");
    // The file can have changed since it was searched and lack the match.
    if (!match || !mark) {
      return undefined;
    }
    const lineNumbers = scroller.current.querySelector("[data-line-numbers]");
    scrollToLines(scroller.current, lineNumbers, match);
    scrollToColumn(scroller.current, lineNumbers, mark);
    if (isJump && !isInWindow(mark)) {
      showPreview(card.current);
    }
    return scrollToColumnWithFonts(scroller.current, lineNumbers, mark);
  }, [card, scroller, match]);

  return () => {
    isJumpRequested.current = true;
  };
}
