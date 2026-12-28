namespace ModelRepoBrowser.Search;

/// <summary>
/// Why a search finds a model. Every found model has exactly one kind.
/// </summary>
public enum HitKind
{
    /// <summary>
    /// The model matches without looking at its referenced models.
    /// </summary>
    Direct,

    /// <summary>
    /// The model matches only through its original: it is a translation of the searched model.
    /// </summary>
    Translation,

    /// <summary>
    /// The model matches only through another referenced model.
    /// </summary>
    Reference,
}
