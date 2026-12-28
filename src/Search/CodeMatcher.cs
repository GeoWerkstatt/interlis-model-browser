namespace ModelRepoBrowser.Search;

/// <summary>
/// Finds the statements of an INTERLIS file that fulfil a search text.
/// </summary>
internal static class CodeMatcher
{
    /// <summary>
    /// Finds every statement that contains all terms of at least one of the <paramref name="searchTexts"/>. Comments and
    /// strings do not count. The time grows linearly with the length of the <paramref name="content"/>.
    /// </summary>
    /// <returns>The matches in the order of the file, each statement once.</returns>
    internal static IReadOnlyList<CodeMatch> FindMatches(string content, IReadOnlyList<CodeSearchText> searchTexts)
    {
        var code = CodeText.BlankNonCode(content);
        var rangesByStatementEnd = new SortedDictionary<int, List<TextRange>>();
        foreach (var (statementEnd, ranges) in searchTexts.SelectMany(searchText => FindStatements(code, searchText)))
        {
            if (rangesByStatementEnd.TryGetValue(statementEnd, out var knownRanges))
            {
                knownRanges.AddRange(ranges);
            }
            else
            {
                rangesByStatementEnd.Add(statementEnd, ranges);
            }
        }

        return rangesByStatementEnd.Select(statement => new CodeMatch(statement.Key, Merge(statement.Value))).ToList();
    }

    private static Dictionary<int, List<TextRange>> FindStatements(string code, CodeSearchText searchText)
    {
        var statements = FindStatements(code, searchText.Terms[0]);
        foreach (var term in searchText.Terms.Skip(1))
        {
            if (statements.Count == 0)
            {
                break;
            }

            var statementsWithTerm = FindStatements(code, term);
            statements = statements
                .Where(statement => statementsWithTerm.ContainsKey(statement.Key))
                .ToDictionary(statement => statement.Key, statement => statement.Value.Concat(statementsWithTerm[statement.Key]).ToList());
        }

        return statements;
    }

    // Statements are known by their end. The matches come in the order of the code, so each statement is measured once.
    private static Dictionary<int, List<TextRange>> FindStatements(string code, CodeTerm term)
    {
        var statements = new Dictionary<int, List<TextRange>>();
        var statementEnd = 0;
        foreach (var match in term.Pattern.EnumerateMatches(code))
        {
            if (match.Index >= statementEnd)
            {
                statementEnd = EndOfStatement(code, match.Index);
            }

            var range = new TextRange(match.Index, match.Index + match.Length);
            if (range.End > statementEnd)
            {
                continue;
            }

            if (!statements.TryGetValue(statementEnd, out var ranges))
            {
                ranges = new List<TextRange>();
                statements.Add(statementEnd, ranges);
            }

            ranges.Add(range);
        }

        return statements;
    }

    private static int EndOfStatement(string code, int position)
    {
        var semicolon = code.IndexOf(';', position);
        return semicolon >= 0 ? semicolon + 1 : code.AsSpan().TrimEnd().Length;
    }

    private static List<TextRange> Merge(List<TextRange> ranges)
    {
        var merged = new List<TextRange>();
        foreach (var range in ranges.OrderBy(range => range.Start))
        {
            if (merged.Count > 0 && range.Start < merged[^1].End)
            {
                merged[^1] = merged[^1] with { End = Math.Max(merged[^1].End, range.End) };
            }
            else
            {
                merged.Add(range);
            }
        }

        return merged;
    }
}
