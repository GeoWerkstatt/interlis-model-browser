using System.Text.RegularExpressions;

namespace ModelRepoBrowser.Crawler;

/// <summary>
/// Reads which models of an INTERLIS file are declared as the translation of another model (<c>TRANSLATION OF</c>).
/// </summary>
internal static class TranslationDeclarations
{
    // The files come from outside, so the time to read one has to grow linearly with its length. Running without
    // backtracking makes a single match linear, but not a scan over many matches: an opener that fails to match for
    // lack of its end can read to the end of the input each time. So every opener matches and consumes what it read,
    // a string up to the end of its line, a block comment or an explanation up to the end of the file.
    // Strings, line comments, block comments and explanations in one alternation: the one that starts first wins, so
    // the // in "https://..." starts no explanation and a quote in a comment starts no string.
    private static readonly Regex TextWithoutKeywords = new(
        """
        "(?:[^"\\\r\n]|\\[^\r\n])*"?|!![^\r\n]*|/\*.*?(?:\*/|\z)|//.*?(?://|\z)
        """,
        RegexOptions.NonBacktracking | RegexOptions.Singleline);

    // The header of a model ends at its equals sign. The version of the original is a string in square brackets, which
    // is blank here.
    private static readonly Regex TranslatedModel = new(
        @"\bMODEL\s+(?<model>\w+)\b[^=;]*?\bTRANSLATION\s+OF\s+(?<original>\w+)(?:\s*\[(?<version>\s*)\])?",
        RegexOptions.NonBacktracking);

    /// <summary>
    /// Finds the originals of the translated models in an INTERLIS file.
    /// </summary>
    /// <param name="content">The content of the file. Content that is not valid INTERLIS gives no or fewer results.</param>
    /// <returns>The original for the name of each translated model.</returns>
    internal static IReadOnlyDictionary<string, TranslationOriginal> FindOriginals(string content)
    {
        // Blanks of the same length keep every position, so the version can be read from the content.
        var declarations = TextWithoutKeywords.Replace(content, match => new string(' ', match.Length));
        var originals = new Dictionary<string, TranslationOriginal>(StringComparer.Ordinal);
        foreach (Match match in TranslatedModel.Matches(declarations))
        {
            var version = match.Groups["version"];
            var original = new TranslationOriginal(match.Groups["original"].Value, ReadString(content.Substring(version.Index, version.Length)));
            originals.TryAdd(match.Groups["model"].Value, original);
        }

        return originals;
    }

    // Null for anything but a single string that is not blank, such as a string with a comment beside it.
    private static string? ReadString(string text)
    {
        var literal = text.Trim();
        if (literal.Length < 2 || literal[0] != '"' || literal.IndexOf('"', 1) != literal.Length - 1)
        {
            return null;
        }

        var value = literal[1..^1].Trim();
        return value.Length == 0 ? null : value;
    }
}

/// <summary>
/// The model that another model translates.
/// </summary>
/// <param name="Name">The name of the original.</param>
/// <param name="Version">The version of the original that was translated, or <c>null</c> if the file does not state it.</param>
internal sealed record TranslationOriginal(string Name, string? Version);
