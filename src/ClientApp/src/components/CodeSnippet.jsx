import { useMemo } from "react";
import { Link as RouterLink } from "react-router";
import { Box, Link, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import { InterlisCode } from "./InterlisCode";
import { snippetLinesOf } from "./snippetLines";
import { visuallyHidden } from "./visuallyHidden";

// Left out of a selection, as the line numbers are.
const linkNameLayout = { ...visuallyHidden, userSelect: "none" };

/**
 * The first match of the text search in a model's file, `file` (codeFiles.js), as code with line numbers and marked
 * terms, and below it how many more matches there are. The code links to the detail page at the first match, the number
 * at the second one; `detailLocationOf` gives the location for a match. The line numbers are left out of what screen
 * readers read. Before the code, screen readers hear that it is the first match, and its line.
 */
export function CodeSnippet({ file: { snippet, matchCount }, detailLocationOf }) {
  const { t } = useTranslation("common");
  const lines = useMemo(() => snippetLinesOf(snippet), [snippet]);
  const lineNumberDigits = String(lines.at(-1).number).length;

  return (
    <Stack sx={{ alignItems: "flex-start", gap: 2 }}>
      <Link
        component={RouterLink}
        to={detailLocationOf(1)}
        underline="none"
        style={{ "--line-number-digits": lineNumberDigits }}
        data-snippet-link
      >
        <Box component="span" sx={linkNameLayout}>
          {t("first-match", { line: snippet.startLine })}{" "}
        </Box>
        <code>
          {lines.map(({ number, parts }) => (
            <span key={number} data-line>
              <span aria-hidden>{number}</span>
              <span>
                {parts.map(({ isMarked, tokens }, index) =>
                  isMarked ? (
                    <mark key={index}>
                      <InterlisCode tokens={tokens} />
                    </mark>
                  ) : (
                    <InterlisCode key={index} tokens={tokens} />
                  ),
                )}
              </span>
            </span>
          ))}
          {snippet.isTruncated && (
            <span data-line>
              <span />
              <span data-ellipsis>…</span>
            </span>
          )}
        </code>
      </Link>
      {matchCount > 1 && (
        <Link component={RouterLink} to={detailLocationOf(2)} variant="caption" underline="hover">
          {t("more-matches", { count: matchCount - 1 })}
        </Link>
      )}
    </Stack>
  );
}
