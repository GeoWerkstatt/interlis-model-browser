import { useId, useImperativeHandle, useRef, useState } from "react";
import { Box, IconButton, InputAdornment, TextField, Tooltip, Typography } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { useTranslation } from "react-i18next";
import { isSearchText, MAX_TEXT_LENGTH } from "./modelText";

const labelLayout = { display: "block", mb: 1 };
const messageLayout = { color: "error.main", "&:not(:empty)": { mt: 1 } };

/**
 * The state of the field while it shows the applied text `value`. `refusal` numbers the refused attempts to apply the
 * typed text, and is 0 without one.
 */
const nothingTyped = (value) => ({ text: null, over: value, refusal: 0 });

/**
 * The field for a text of the reader's own. Enter or the arrow button applies the text, which then stays in the field;
 * the other button empties the field and removes the text. `value` is the applied text or null, and onChange gets the
 * new one. A text that the search would refuse is not applied, and a message says why. Escape returns from a text that
 * is not applied to the applied one, and then does nothing else, such as closing the drawer around the field.
 *
 * `ref` gets the function `apply`, which does the same as Enter for a control outside the field and returns whether the
 * text was applied. If not, the focus goes to the field, beside the message.
 */
export function ModelTextField({ ref, value, onChange }) {
  const { t } = useTranslation("common");
  const inputId = useId();
  const messageId = useId();
  const input = useRef(null);
  // Text not applied yet. It is dropped as soon as the URL holds another text than the one it was typed over.
  const [typed, setTyped] = useState(() => nothingTyped(value));
  if (typed.over !== value) {
    setTyped(nothingTyped(value));
  }
  const text = typed.text ?? value ?? "";
  const isRefused = typed.refusal > 0;

  const changeTo = (newValue) => {
    setTyped(nothingTyped(value));
    // A change of the filter starts the results over on their first page, which the same text has no reason to do.
    if (newValue !== value) {
      onChange(newValue);
    }
  };

  const apply = () => {
    const newValue = text.trim();
    const isAccepted = newValue === "" || isSearchText(newValue);
    if (isAccepted) {
      changeTo(newValue || null);
    } else {
      setTyped({ text, over: value, refusal: typed.refusal + 1 });
      input.current?.focus();
    }
    return isAccepted;
  };
  useImperativeHandle(ref, () => ({ apply }));

  const submit = (event) => {
    event.preventDefault();
    apply();
  };

  // The button goes away with the text, so the focus moves on to the field.
  const clear = () => {
    changeTo(null);
    input.current?.focus();
  };

  // The focus may be on the button that goes away with the text, so it moves to the field.
  const revertOnEscape = (event) => {
    if (event.key === "Escape" && text !== (value ?? "")) {
      event.stopPropagation();
      setTyped(nothingTyped(value));
      input.current?.focus();
    }
  };

  return (
    <Box component="form" noValidate onSubmit={submit}>
      <Typography component="label" htmlFor={inputId} variant="caption" sx={labelLayout}>
        {t("own-text")}
      </Typography>
      <TextField
        id={inputId}
        inputRef={input}
        fullWidth
        value={text}
        error={isRefused}
        onChange={(event) => setTyped({ text: event.target.value, over: value, refusal: 0 })}
        onKeyDown={revertOnEscape}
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
      {/* Always there, so screen readers hear the message when it appears. The key makes each refusal new to them. */}
      <Typography id={messageId} variant="caption" component="p" aria-live="polite" sx={messageLayout}>
        {isRefused && <span key={typed.refusal}>{t("text-too-short")}</span>}
      </Typography>
    </Box>
  );
}
