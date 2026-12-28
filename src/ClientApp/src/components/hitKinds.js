/** Why the search found a model. The URL holds the ticked kinds by these values. */
export const HitKinds = {
  /** The model matches the search term itself. */
  Direct: "direct",
  /** The model is a translation of a model that matches. */
  Translation: "translation",
  /** The model references a model that matches, without being its translation. */
  Reference: "reference",
};

/** The kinds as the filter lists them and the results are sorted, the closest to the search term first. */
export const hitKindOrder = [HitKinds.Direct, HitKinds.Translation, HitKinds.Reference];

/** The kind of a model as the backend returns it. A translation has both flags. */
export function hitKindOf({ isDependOnModelResult, isTranslationResult }) {
  if (!isDependOnModelResult) {
    return HitKinds.Direct;
  }
  return isTranslationResult ? HitKinds.Translation : HitKinds.Reference;
}
