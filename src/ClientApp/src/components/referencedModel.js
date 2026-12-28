/** A version as text that sorts by date: some repositories write 5.10.2021 instead of 2021-10-05. */
const sortableVersion = ({ version }) =>
  (version ?? "").replace(
    /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/,
    (_, day, month, year) => `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
  );

/** The models that pass the test, or all of them when none does. */
const preferring = (models, test) => (models.some(test) ? models.filter(test) : models);

/**
 * Of several models with the same name, the one that a reference to this name most likely means; undefined when there
 * are none. That is the one of the given version, which only a translation states of its original, then one in the
 * schema language of the referencing model, and then the newest version.
 */
export function referencedModelOf(models, { version, schemaLanguage }) {
  const ofVersion = preferring(models, (model) => model.version === version);
  const ofLanguage = preferring(ofVersion, (model) => model.schemaLanguage === schemaLanguage);
  return ofLanguage.toSorted((a, b) => sortableVersion(b).localeCompare(sortableVersion(a)))[0];
}
