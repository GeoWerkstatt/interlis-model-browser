using System.Text.RegularExpressions;

namespace ModelRepoBrowser;

/// <summary>
/// Separates the code of an INTERLIS file from its comments and strings.
/// </summary>
internal static class CodeText
{
    // The files come from outside, so the time to read one has to grow linearly with its length. Running without
    // backtracking makes a single match linear, but not a scan over many matches: an opener that fails to match for
    // lack of its end can read to the end of the input each time. So every opener matches and consumes what it read,
    // a string up to the end of its line, a block comment or an explanation up to the end of the file.
    // Strings, line comments, block comments and explanations in one alternation: the one that starts first wins, so
    // the // in "https://..." starts no explanation and a quote in a comment starts no string.
    private static readonly Regex NonCode = new(
        """
        "(?:[^"\\\r\n]|\\[^\r\n])*"?|!![^\r\n]*|/\*.*?(?:\*/|\z)|//.*?(?://|\z)
        """,
        RegexOptions.NonBacktracking | RegexOptions.Singleline);

    /// <summary>
    /// Replaces strings, comments (meta attributes included) and explanations with spaces. Line breaks and the
    /// length stay the same, so a position in the result is the same position in <paramref name="content"/>.
    /// </summary>
    internal static string BlankNonCode(string content)
    {
        return NonCode.Replace(content, match => string.Create(match.Length, match, (blank, source) =>
        {
            source.ValueSpan.CopyTo(blank);
            foreach (ref var character in blank)
            {
                if (character is not ('\r' or '\n'))
                {
                    character = ' ';
                }
            }
        }));
    }
}
