import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import KeyboardArrowUpRoundedIcon from "@mui/icons-material/KeyboardArrowUpRounded";
import { useTranslation } from "react-i18next";
import { visuallyHidden } from "./visuallyHidden";

const layout = { flex: "1 1 auto", display: "flex", alignItems: "center", gap: 2 };
const textLayout = { position: "relative", color: "text.secondary" };
const buttonsLayout = { display: "flex", gap: 1, ml: "auto" };

/**
 * Tells which match of a search in the model text the preview shows, and leads to the previous and the next one:
 * `onJump` gets the number of the match to show. Says so when nothing was found or the search failed. Screen readers
 * hear the position when it changes, with its line, as the line numbers of the code are hidden from them. `id` goes to
 * the text.
 */
export function MatchControl({ id, textSearch: { matches, failed }, currentMatch, onJump }) {
  const { t } = useTranslation("common");
  if (matches.length === 0) {
    return (
      <Box data-match-control sx={layout}>
        <Typography id={id} variant="body2" sx={textLayout}>
          {failed ? t("model-text-search-failed") : t("no-match")}
        </Typography>
      </Box>
    );
  }

  const { startLine } = matches[currentMatch - 1];
  return (
    <Box data-match-control sx={layout}>
      <Typography id={id} role="status" variant="body2" sx={textLayout}>
        {t("match-position", { position: currentMatch, count: matches.length })}
        <Box component="span" sx={visuallyHidden}>
          , {t("line", { line: startLine })}
        </Box>
      </Typography>
      {matches.length > 1 && (
        <Box sx={buttonsLayout}>
          <JumpButton
            label={t("previous-match")}
            Icon={KeyboardArrowUpRoundedIcon}
            disabled={currentMatch === 1}
            onClick={() => onJump(currentMatch - 1)}
          />
          <JumpButton
            label={t("next-match")}
            Icon={KeyboardArrowDownRoundedIcon}
            disabled={currentMatch === matches.length}
            onClick={() => onJump(currentMatch + 1)}
          />
        </Box>
      )}
    </Box>
  );
}

/** Disabled with aria-disabled, as the disabled attribute would take the focus from a reader at the last match. */
function JumpButton({ label, Icon, disabled, onClick }) {
  return (
    <Tooltip title={label}>
      <IconButton aria-disabled={disabled || undefined} onClick={disabled ? undefined : onClick}>
        <Icon />
      </IconButton>
    </Tooltip>
  );
}
