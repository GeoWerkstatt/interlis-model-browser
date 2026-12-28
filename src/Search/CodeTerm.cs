using System.Text.RegularExpressions;

namespace ModelRepoBrowser.Search;

/// <summary>
/// A word or a quoted phrase of a search text.
/// </summary>
/// <param name="Text">The word or phrase as typed, trimmed.</param>
/// <param name="Pattern">Finds the term in code. It runs in time linear in the length of the code.</param>
internal sealed record CodeTerm(string Text, Regex Pattern);
