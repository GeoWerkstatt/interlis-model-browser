import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FilterSection } from "./FilterSection";
import { languageElementLabel, languageElements } from "./modelText";
import { ModelTextField } from "./ModelTextField";
import { toggleValue } from "./options";
import { ShortList } from "./ShortList";

// The cases that the filter was made for.
const SHORT_LIST_LENGTH = 4;

/**
 * The group of the filter for the text of the model files: language elements to tick and a field for a text of the
 * reader's own, of which one is enough. The options show no numbers, as each would take a search of its own. The field
 * stands below them, as the field above the options of other groups searches among those.
 *
 * `selected` holds the keys of the ticked elements and `modelText` the own text or null; onElementsChange and
 * onTextChange get their new values. `selectedCount` is the number that the heading shows.
 * `textFieldRef` is the ref of the field (ModelTextField).
 */
export function ModelTextFilter({
  selected,
  modelText,
  selectedCount,
  open,
  onToggle,
  onElementsChange,
  onTextChange,
  textFieldRef,
}) {
  const { t } = useTranslation("common");
  const options = useMemo(
    () =>
      languageElements.map(({ key }) => ({
        value: key,
        label: languageElementLabel(key, t),
        isSelected: selected.includes(key),
      })),
    [selected, t],
  );
  return (
    <FilterSection
      id="filter-modelText"
      title={t("model-text")}
      selectedCount={selectedCount}
      open={open}
      onToggle={onToggle}
    >
      <ShortList
        options={options}
        limit={SHORT_LIST_LENGTH}
        term=""
        onToggle={(key, isChecked) => onElementsChange(toggleValue(selected, key, isChecked))}
      />
      <ModelTextField ref={textFieldRef} value={modelText} onChange={onTextChange} />
    </FilterSection>
  );
}
