import { useLayoutEffect } from "react";
import { useNavigationType } from "react-router";

/**
 * Scrolls the page to its top when it was opened by a link, as the browser keeps the scroll position of the page
 * before. Back, forward and a reload are left to the browser, which restores the position. Rendered before the content
 * of a page, it runs before content that scrolls to a place of its own.
 */
export function OpenAtTop() {
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (navigationType === "PUSH") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [navigationType]);
  return null;
}
