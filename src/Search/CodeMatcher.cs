using System.Text.RegularExpressions;

namespace ModelRepoBrowser.Search;

/// <summary>
/// Finds the statements of an INTERLIS file that fulfil a search text.
/// </summary>
internal static class CodeMatcher
{
    /// <summary>
    /// Finds every statement that contains all terms of at least one of the <paramref name="searchTexts"/>. Comments and
    /// strings do not count. Each distinct pattern reads the <paramref name="content"/> once, so the time grows
    /// linearly with its length.
    /// </summary>
    /// <returns>The matches in the order of the file, each statement once.</returns>
    internal static IReadOnlyList<CodeMatch> FindMatches(string content, IReadOnlyList<CodeSearchText> searchTexts)
    {
        var code = CodeText.BlankNonCode(content);
        var statementsByPattern = new Dictionary<string, IReadOnlyList<CodeMatch>>(StringComparer.Ordinal);

        IReadOnlyList<CodeMatch> StatementsWith(CodeTerm term)
        {
            var pattern = term.Pattern.ToString();
            if (!statementsByPattern.TryGetValue(pattern, out var statements))
            {
                statements = FindStatements(code, term.Pattern);
                statementsByPattern.Add(pattern, statements);
            }

            return statements;
        }

        IReadOnlyList<CodeMatch> matches = Array.Empty<CodeMatch>();
        foreach (var searchText in searchTexts)
        {
            var statements = StatementsWith(searchText.Terms[0]);
            foreach (var term in searchText.Terms.Skip(1))
            {
                if (statements.Count == 0)
                {
                    break;
                }

                statements = InBoth(statements, StatementsWith(term));
            }

            matches = InEither(matches, statements);
        }

        return matches;
    }

    // The matches come in the order of the code and do not overlap, so each statement is measured once.
    private static List<CodeMatch> FindStatements(string code, Regex pattern)
    {
        var statements = new List<CodeMatch>();
        var ranges = new List<TextRange>();
        var statementEnd = 0;
        foreach (var match in pattern.EnumerateMatches(code))
        {
            if (match.Index >= statementEnd)
            {
                AddStatement(statements, statementEnd, ranges);
                ranges = new List<TextRange>();
                statementEnd = EndOfStatement(code, match.Index);
            }

            var range = new TextRange(match.Index, match.Index + match.Length);
            if (range.End <= statementEnd)
            {
                ranges.Add(range);
            }
        }

        AddStatement(statements, statementEnd, ranges);
        return statements;
    }

    private static void AddStatement(List<CodeMatch> statements, int statementEnd, List<TextRange> ranges)
    {
        if (ranges.Count > 0)
        {
            statements.Add(new CodeMatch(statementEnd, ranges));
        }
    }

    private static int EndOfStatement(string code, int position)
    {
        var semicolon = code.IndexOf(';', position);
        return semicolon >= 0 ? semicolon + 1 : code.AsSpan().TrimEnd().Length;
    }

    // Both lists are in the order of the file, and so is the result. Neither list changes, as they are reused.
    private static List<CodeMatch> InBoth(IReadOnlyList<CodeMatch> first, IReadOnlyList<CodeMatch> second)
    {
        var statements = new List<CodeMatch>();
        for (int i = 0, j = 0; i < first.Count && j < second.Count;)
        {
            if (first[i].End < second[j].End)
            {
                i++;
            }
            else if (first[i].End > second[j].End)
            {
                j++;
            }
            else
            {
                statements.Add(new CodeMatch(first[i].End, Unite(first[i++].Ranges, second[j++].Ranges)));
            }
        }

        return statements;
    }

    private static IReadOnlyList<CodeMatch> InEither(IReadOnlyList<CodeMatch> first, IReadOnlyList<CodeMatch> second)
    {
        if (first.Count == 0)
        {
            return second;
        }

        var statements = new List<CodeMatch>(Math.Max(first.Count, second.Count));
        int i = 0, j = 0;
        while (i < first.Count && j < second.Count)
        {
            if (first[i].End < second[j].End)
            {
                statements.Add(first[i++]);
            }
            else if (first[i].End > second[j].End)
            {
                statements.Add(second[j++]);
            }
            else
            {
                statements.Add(new CodeMatch(first[i].End, Unite(first[i++].Ranges, second[j++].Ranges)));
            }
        }

        statements.AddRange(first.Skip(i));
        statements.AddRange(second.Skip(j));
        return statements;
    }

    // Each list is sorted and free of overlaps, and so is the result. Overlapping ranges become one.
    private static IReadOnlyList<TextRange> Unite(IReadOnlyList<TextRange> first, IReadOnlyList<TextRange> second)
    {
        if (ReferenceEquals(first, second))
        {
            return first;
        }

        var united = new List<TextRange>(Math.Max(first.Count, second.Count));
        int i = 0, j = 0;
        while (i < first.Count || j < second.Count)
        {
            var range = j >= second.Count || (i < first.Count && first[i].Start <= second[j].Start) ? first[i++] : second[j++];
            if (united.Count > 0 && range.Start < united[^1].End)
            {
                united[^1] = united[^1] with { End = Math.Max(united[^1].End, range.End) };
            }
            else
            {
                united.Add(range);
            }
        }

        return united;
    }
}
