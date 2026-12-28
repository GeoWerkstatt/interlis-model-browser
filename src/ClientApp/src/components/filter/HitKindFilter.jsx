import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { HitKinds, hitKindOrder } from "../hitKinds";
import { FilterOptions } from "./FilterOptions";
import { FilterSection } from "./FilterSection";
import { optionOf } from "./options";

/**
 * The group of the filter for the kinds of hits: direct hits, translations and models that only reference a match. It
 * offers the kinds of the whole result and keeps a selected one that the result lacks. It is left out when every model
 * is a direct hit and nothing is selected, as there is nothing to tell apart.
 *
 * `counts` maps the kinds to the number of models under the other filters; onChange gets the selected kinds.
 */
export function HitKindFilter({ models, selected, counts, open, onToggle, onChange }) {
  const { t } = useTranslation("common");
  const foundKinds = useMemo(() => new Set(models.map((model) => model.hitKind)), [models]);

  if (selected.length === 0 && !foundKinds.has(HitKinds.Translation) && !foundKinds.has(HitKinds.Reference)) {
    return null;
  }
  const options = hitKindOrder
    .filter((kind) => foundKinds.has(kind) || selected.includes(kind))
    .map((kind) => ({ ...optionOf(kind, selected, counts), label: t(`hits-${kind}`) }));
  return (
    <FilterSection
      id="filter-hits"
      title={t("filter-chip-hits")}
      selectedCount={selected.length}
      open={open}
      onToggle={onToggle}
    >
      <FilterOptions options={options} selected={selected} onChange={onChange} />
    </FilterSection>
  );
}
