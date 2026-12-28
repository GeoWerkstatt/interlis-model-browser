import { createSvgIcon } from "@mui/material/utils";

/**
 * A speech bubble with exchange arrows, for translated models. Material's own icon for translations shows an Asian
 * character, which does not fit models in the national languages of Switzerland.
 */
export const TranslationIcon = createSvgIcon(
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 2.9H20A1.1 1.1 0 0 1 21.1 4V16A1.1 1.1 0 0 1 20 17.1H7L2.9 21.1V4A1.1 1.1 0 0 1 4 2.9Z" />
    <path d="M7.5 7.8H16.3M14.3 5.8L16.3 7.8L14.3 9.8M16.5 12.4H7.7M9.7 10.4L7.7 12.4L9.7 14.4" />
  </svg>,
  "Translation",
);
