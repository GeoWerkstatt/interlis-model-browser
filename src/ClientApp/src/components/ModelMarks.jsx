import { Tooltip } from "@mui/material";
import HubRoundedIcon from "@mui/icons-material/HubRounded";
import { useTranslation } from "react-i18next";
import { HitKinds } from "./hitKinds";
import { TranslationIcon } from "./TranslationIcon";

// Above the link cover of a result card, so a mark takes hover and focus, which show its tooltip.
const markLayout = (theme) => ({
  position: "relative",
  zIndex: 1,
  fontSize: 16,
  color: "text.subtle",
  borderRadius: "2px",
  "&:focus-visible": theme.focusVisible,
});

/** An icon whose tooltip explains it on hover and on keyboard focus and names it for screen readers. */
function Mark({ icon: Icon, title, focusable }) {
  return (
    <Tooltip title={title}>
      <Icon role="img" aria-hidden={false} tabIndex={focusable ? 0 : undefined} sx={markLayout} />
    </Tooltip>
  );
}

/**
 * The marks of a model in the results: one for every translation, which names the original, and one for a model found
 * only because it references a model that matches the search term. A model can have both, when it translates another
 * model than the one searched for. With `focusable` each mark is a tab stop; leave it out where something else moves
 * the focus, as the table does.
 */
export function ModelMarks({ model, focusable = false }) {
  const { t } = useTranslation("common");
  return (
    <>
      {model.translationOf && (
        <Mark
          icon={TranslationIcon}
          title={t("translation-of-model", { model: model.translationOf })}
          focusable={focusable}
        />
      )}
      {model.hitKind === HitKinds.Reference && (
        <Mark icon={HubRoundedIcon} title={t("search-term-was-found-in-depends-on-model")} focusable={focusable} />
      )}
    </>
  );
}
