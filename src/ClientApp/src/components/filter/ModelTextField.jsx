import { useId, useRef, useState } from "react";
import { Box, IconButton, InputAdornment, TextField, Tooltip, Typography } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { useTranslation } from "react-i18next";
import { isSearchText, MAX_TEXT_LENGTH } from "./modelText";

const labelLayout = { display: "block", mb: 1 };
const messageLayout = { color: "error.main", "&:not(:empty)": { mt: 1 } };

/** The state of the field while it shows the applied text `value`. */
const nothingTyped = (value) => ({ text: null, over: value, isRefused: false });

/**
 * The field for a text of the reader's own. Enter or the arrow button applies the text, which then stays in the field;
 * the other button empties the field and removes the text. `value` is the applied text or null, and onChange gets the
 * new one. A text that the search would refuse is not applied, and a message says why.
 */
export function ModelTextField({ value, onChange }) {
  const { t } = useTranslation("common");
  const inputId = useId();
  const messageId = useId();
  const input = useRef(null);
  // Text not applied yet. It counts only as long as the URL keeps the text it was typed over.
  const [typed, setTyped] = useState(() => nothingTyped(value));
  const { text: typedText, isRefused } = typed.over === value ? typed : nothingTyped(value);
  const text = typedText ?? value ?? "";

  const changeTo = (newValue) => {
    setTyped(nothingTyped(value));
    // A change of the filter starts the results over on their first page, which the same text has no reason to do.
    if (newValue !== value) {
      onChange(newValue);
    }
  };

  const apply = (event) => {
    event.preventDefault();
    const newValue = text.trim();
    if (newValue === "" || isSearchText(newValue)) {
      changeTo(newValue || null);
    } else {
      setTyped({ text, over: value, isRefused: true });
    }
  };

  // The button goes away with the text, so the focus moves on to the field.
  const clear = () => {
    changeTo(null);
    input.current?.focus();
  };

  return (
    <Box component="form" noValidate onSubmit={apply}>
      <Typography component="label" htmlFor={inputId} variant="caption" sx={labelLayout}>
        {t("own-text")}
      </Typography>
      <TextField
        id={inputId}
        inputRef={input}
        fullWidth
        value={text}
        error={isRefused}
        onChange={(event) => setTyped({ text: event.target.value, over: value, isRefused: false })}
        placeholder={t("own-text-example")}
        autoComplete="off"
        slotProps={{
          htmlInput: {
            maxLength: MAX_TEXT_LENGTH,
            spellCheck: false,
            autoCapitalize: "off",
            "aria-describedby": isRefused ? messageId : undefined,
          },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                {text !== "" && (
                  <Tooltip title={t("clear-text")}>
                    <IconButton size="small" onClick={clear}>
                      <CloseRoundedIcon fontSize="inherit" />
                    </IconButton>
                  </Tooltip>
                )}
                <Tooltip title={t("apply-text")}>
                  <IconButton type="submit" size="small" edge="end">
                    <ArrowForwardRoundedIcon fontSize="inherit" />
                  </IconButton>
                </Tooltip>
              </InputAdornment>
            ),
          },
        }}
      />
      {/* Always there, so screen readers hear the message when it appears. */}
      <Typography id={messageId} variant="caption" component="p" aria-live="polite" sx={messageLayout}>
        {isRefused && t("text-too-short")}
      </Typography>
    </Box>
  );
}
