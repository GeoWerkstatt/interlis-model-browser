import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Box, Card, CardContent, CardHeader, IconButton, Tooltip, Typography, useMediaQuery } from "@mui/material";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { MarkedCode } from "./MarkedCode";
import { MatchControl } from "./MatchControl";
import { SearchParams, readMatch, withChanges } from "./SearchParams";
import { useMatchScroll } from "./useMatchScroll";

// How long the confirmation of a copy stays visible.
const COPY_MESSAGE_MS = 4000;

const noMatches = [];

const headingLayout = (theme) => ({ "&:focus-visible": theme.focusVisible });

/**
 * The content of a model file, `content`, with line numbers and its INTERLIS syntax in color, below a header with the
 * file name and a button that copies the whole file. Says so when there is no content. `textSearch` holds the matches
 * of the filter by model text, or that finding them failed, and is null without such a filter. The matches are marked,
 * and the URL tells which of them is the current one.
 */
export function ModelPreview({ fileName, content, textSearch }) {
  const { t } = useTranslation("common");
  const headingId = useId();
  const statusId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const hasControlInHeader = useMediaQuery((theme) => theme.breakpoints.up("sm"), { noSsr: true });
  const matches = textSearch?.matches ?? noMatches;
  const currentMatch = readMatch(searchParams, matches.length);
  const card = useRef(null);
  const heading = useRef(null);
  const scroller = useRef(null);
  // As the page was opened: the buttons set the parameter too, but the reader is at the preview then.
  const [opensAtPreview] = useState(() => !!content && textSearch !== null && searchParams.has(SearchParams.Match));
  const requestJump = useMatchScroll({ card, heading, scroller, match: matches[currentMatch - 1], opensAtPreview });

  // The way back stays one step, however many matches a reader looks at.
  const jumpTo = (match) => {
    requestJump();
    setSearchParams(withChanges(searchParams, { [SearchParams.Match]: match }), { replace: true });
  };

  const matchControl = content && textSearch && (
    <MatchControl id={statusId} textSearch={textSearch} currentMatch={currentMatch} onJump={jumpTo} />
  );

  return (
    <Card ref={card} variant="preview">
      <CardHeader
        title={t("model-preview")}
        subheader={fileName}
        slotProps={{
          title: {
            component: "h2",
            id: headingId,
            sx: headingLayout,
            ...(matchControl && { ref: heading, tabIndex: -1, "aria-describedby": statusId }),
          },
          subheader: { variant: "monoS" },
        }}
        action={content && <CopyButton text={content}>{hasControlInHeader && matchControl}</CopyButton>}
      />
      {!hasControlInHeader && matchControl && <Box data-match-row>{matchControl}</Box>}
      {content ? (
        <Code ref={scroller} content={content} matches={matches} currentMatch={currentMatch} labelledBy={headingId} />
      ) : (
        <Typography variant="body2" sx={{ px: 5, py: 4, color: "text.secondary" }}>
          {t("no-model-preview")}
        </Typography>
      )}
    </Card>
  );
}

/**
 * The code in a scroller that keyboard users reach with Tab and scroll with the arrow keys. The line numbers are left
 * out of what screen readers read and of what a selection copies.
 */
function Code({ ref, content, matches, currentMatch, labelledBy }) {
  const lineNumbers = useMemo(() => lineNumbersOf(content), [content]);
  return (
    <CardContent ref={ref} role="region" aria-labelledby={labelledBy} tabIndex={0}>
      <div data-code>
        <div data-line-numbers aria-hidden>
          {lineNumbers}
        </div>
        <pre>
          <code>
            <MarkedCode content={content} matches={matches} currentMatch={currentMatch} />
          </code>
        </pre>
      </div>
    </CardContent>
  );
}

/** The numbers of the lines of `text`, one per line. A line break at the end starts no line of its own. */
function lineNumbersOf(text) {
  const lines = text.split(/\r?\n/);
  const count = lines.at(-1) === "" ? lines.length - 1 : lines.length;
  return Array.from({ length: count }, (_, index) => index + 1).join("\n");
}

/**
 * Copies `text` to the clipboard and says beside the button, also to screen readers, whether that worked; `children`
 * stand between the message and the button. Each attempt puts a new message element into the status region, so screen
 * readers announce a repeated message again.
 */
function CopyButton({ text, children }) {
  const { t } = useTranslation("common");
  const [copy, setCopy] = useState({ attempt: 0, message: null });

  useEffect(() => {
    if (!copy.message) {
      return undefined;
    }
    const timeout = setTimeout(() => setCopy((current) => ({ ...current, message: null })), COPY_MESSAGE_MS);
    return () => clearTimeout(timeout);
  }, [copy]);

  const copyText = async () => {
    const message = await copyToClipboard(text);
    setCopy(({ attempt }) => ({ attempt: attempt + 1, message }));
  };

  return (
    <>
      <Typography
        role="status"
        variant="caption"
        data-copy-message
        sx={{ color: copy.message === "copy-failed" ? "error.main" : "text.secondary" }}
      >
        {copy.message && <span key={copy.attempt}>{t(copy.message)}</span>}
      </Typography>
      {children}
      <Tooltip title={t("copy-to-clipboard")}>
        <IconButton onClick={copyText}>
          <ContentCopyRoundedIcon />
        </IconButton>
      </Tooltip>
    </>
  );
}

/**
 * Writes `text` to the clipboard and resolves to the translation key of the outcome. The browser refuses without the
 * user's permission or in a frame that was not allowed to write to the clipboard, and has no clipboard API on pages
 * served without HTTPS.
 */
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "copy-failed";
  }
}
