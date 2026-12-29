import { useEffect, useLayoutEffect, useRef } from "react";

const FEW_MODELS = 2;
// Longer than browsers take for a smooth scroll, for those that do not tell when it ends and for one that the reader stops.
const SCROLL_TIMEOUT_MS = 2000;
// How far from the lower edge of the window the control stays that the reader used last.
const CONTROL_MARGIN = 24;
const reducedMotion = "(prefers-reduced-motion: reduce)";

/**
 * How far the control reaches below the window once the page shows from its top, where the sidebar starts at the top of
 * the results instead of sticking below the search band. 0 or less when it stays in view, and for a control that the
 * reader has scrolled out of the sidebar already.
 */
function overflowAtTop(control, sidebar, page) {
  const { top: sidebarTop, bottom: sidebarBottom } = sidebar.getBoundingClientRect();
  const { top, bottom } = control.getBoundingClientRect();
  if (bottom <= sidebarTop || top >= sidebarBottom) {
    return 0;
  }
  const shift = page.getBoundingClientRect().top + window.scrollY - sidebarTop;
  return bottom + shift + CONTROL_MARGIN - window.innerHeight;
}

/**
 * Scrolls to the top of the page, while `page` keeps its height so that the browser does not jump there. `control`
 * stays in view: the sidebar scrolls along as far as it can, and the page stops short of its top for the rest. Returns
 * a function that ends it early.
 */
function scrollUp(page, height, sidebar, control) {
  // Before anything reads the layout: the browser would apply the shorter page then.
  page.style.minHeight = `${height}px`;
  const releaseHeight = () => {
    page.style.minHeight = "";
  };
  if (window.scrollY === 0) {
    releaseHeight();
    return undefined;
  }

  const behavior = matchMedia(reducedMotion).matches ? "instant" : "smooth";
  let top = 0;
  if (control && sidebar?.contains(control)) {
    const overflow = Math.max(overflowAtTop(control, sidebar, page), 0);
    const room = Math.max(sidebar.scrollHeight - sidebar.clientHeight - sidebar.scrollTop, 0);
    sidebar.scrollBy({ top: Math.min(overflow, room), behavior });
    top = Math.min(Math.max(overflow - room, 0), window.scrollY);
  }
  window.scrollTo({ top, behavior });

  if (behavior === "instant") {
    releaseHeight();
    return undefined;
  }
  // The end of an earlier scroll can arrive only now.
  const releaseAtTop = () => {
    if (window.scrollY <= top + 1) {
      releaseHeight();
    }
  };
  const timeout = setTimeout(releaseHeight, SCROLL_TIMEOUT_MS);
  window.addEventListener("scrollend", releaseAtTop);
  return () => {
    clearTimeout(timeout);
    window.removeEventListener("scrollend", releaseAtTop);
    releaseHeight();
  };
}

/**
 * Scrolls the page up to its header when a change leaves at most two models, or none: such a page is too short to stay
 * scrolled, and would jump. The control of the filter that the reader used last stays in view.
 *
 * `page` is the ref of the element that holds the filter and the results, `sidebar` that of the filter beside them, null
 * without it. `models` are the models shown, and `isSettled` is false while others load. Returns the handler for the
 * capture phase of changes in the sidebar: a filter that needs no search shows its models before the change bubbles.
 */
export function useScrollUpForFewModels({ page, sidebar, models, isSettled }) {
  const height = useRef(0);
  const shownModels = useRef(null);
  const lastControl = useRef(null);

  useEffect(() => {
    // Reports a new height only after the layout effect below ran, so that one still finds the height before the change.
    const observer = new ResizeObserver(([entry]) => {
      height.current = entry.borderBoxSize[0].blockSize;
    });
    observer.observe(page.current);
    return () => observer.disconnect();
  }, [page]);

  useLayoutEffect(() => {
    if (!isSettled || models === shownModels.current) {
      return undefined;
    }
    const isFirstResult = shownModels.current === null;
    shownModels.current = models;
    return isFirstResult || models.length > FEW_MODELS
      ? undefined
      : scrollUp(page.current, height.current, sidebar.current, lastControl.current);
  }, [page, sidebar, models, isSettled]);

  return (event) => {
    lastControl.current = event.target;
    // The observer lags behind while the browser draws no frames.
    height.current = page.current.offsetHeight;
  };
}
