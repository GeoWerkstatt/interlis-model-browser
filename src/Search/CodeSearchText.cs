using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;

namespace ModelRepoBrowser.Search;

/// <summary>
/// A text to search for in the code of INTERLIS files. All its terms must occur in the same statement.
/// </summary>
internal sealed partial class CodeSearchText
{
    /// <summary>
    /// The number of search texts one request uses at most.
    /// </summary>
    internal const int MaxCount = 20;

    /// <summary>
    /// What a request with invalid search texts gets to read.
    /// </summary>
    internal const string InvalidInputMessage = "Give 1 to 20 values of text, each with 2 to 200 characters and at least one word or sign.";

    private const int MinLength = 2;
    private const int MaxLength = 200;
    private const int MaxTerms = 10;

    private CodeSearchText(IReadOnlyList<CodeTerm> terms)
    {
        Terms = terms;
    }

    /// <summary>
    /// Gets the terms, at least one and at most ten.
    /// </summary>
    internal IReadOnlyList<CodeTerm> Terms { get; }

    /// <summary>
    /// Parses the <paramref name="inputs"/> of one request. Whitespace separates terms, double quotes keep words
    /// together, and terms after the tenth are dropped.
    /// </summary>
    /// <returns><c>false</c> if an input is invalid or their number is (<see cref="InvalidInputMessage"/>).</returns>
    internal static bool TryParseAll([NotNullWhen(true)] IReadOnlyList<string?>? inputs, out IReadOnlyList<CodeSearchText> searchTexts)
    {
        searchTexts = Array.Empty<CodeSearchText>();
        if (inputs is null || inputs.Count is 0 or > MaxCount)
        {
            return false;
        }

        var parsed = new List<CodeSearchText>();
        foreach (var input in inputs)
        {
            var text = input?.Trim() ?? string.Empty;
            if (text.Length is < MinLength or > MaxLength || text.Contains('\0', StringComparison.Ordinal))
            {
                return false;
            }

            var terms = TermsOf(text);
            if (terms.Count == 0)
            {
                return false;
            }

            parsed.Add(new CodeSearchText(terms));
        }

        searchTexts = parsed;
        return true;
    }

    [GeneratedRegex("\"(?<phrase>[^\"]*)\"|(?<word>[^\\s\"]+)")]
    private static partial Regex TermRegex();

    // Splits a term into whitespace, words and the signs between them. A letter that starts no word, as in _SET, is a part of its own.
    [GeneratedRegex(@"(?<space>\s+)|(?<word>\b[A-Za-z]\w*)|[^\sA-Za-z]+|.")]
    private static partial Regex PartRegex();

    private static List<CodeTerm> TermsOf(string text)
    {
        return TermRegex().Matches(text)
            .Select(match => match.Groups["phrase"].Success ? match.Groups["phrase"].Value : match.Groups["word"].Value)
            .Select(term => term.Trim())
            .Where(term => term.Length > 0)
            .Distinct(StringComparer.Ordinal)
            .Take(MaxTerms)
            .Select(term => new CodeTerm(term, PatternOf(term)))
            .ToList();
    }

    // Matches the same text with case ignored, so terms that differ only in such letters share one pattern. Character by
    // character, as case is not ignored beyond the basic multilingual plane.
    private static string LowerCased(string literal) => string.Concat(literal.Select(char.ToLowerInvariant));

    // .NET expects trusted patterns. The input only adds escaped literals here, and its length is limited. A pattern
    // consists of literals, \b and atomic whitespace, so the default engine matches in at most term length times code
    // length: whitespace is never given back. RegexOptions.NonBacktracking would need seconds and gigabytes to build
    // the patterns of one request with many different non-ASCII characters.
    private static Regex PatternOf(string term)
    {
        var pattern = PartRegex().Replace(term, part =>
        {
            if (part.Groups["space"].Success)
            {
                return @"(?>\s+)";
            }

            return part.Groups["word"].Success && InterlisKeywords.Contains(part.Value)
                ? $@"\b{part.Value}\b"
                : $"(?i:{Regex.Escape(LowerCased(part.Value))})";
        });

        return new Regex(pattern, RegexOptions.CultureInvariant);
    }
}
