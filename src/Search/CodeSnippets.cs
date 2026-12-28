using ModelRepoBrowser.Models;

namespace ModelRepoBrowser.Search;

/// <summary>
/// Cuts the preview of a match out of its file.
/// </summary>
internal static class CodeSnippets
{
    private const int MaxLines = 5;
    private const int MaxLength = 500;

    /// <summary>
    /// Returns the lines from the first term of the <paramref name="match"/> to the end of its statement, at most
    /// 5 lines and 500 characters. A term that the limits cut off has no range.
    /// </summary>
    internal static CodeSnippet Create(CodeLines lines, CodeMatch match)
    {
        var firstLine = lines.LineAt(match.Start);
        var lastLine = lines.LineAt(match.End - 1);
        var shownLines = Enumerable.Range(firstLine, Math.Min(lastLine - firstLine + 1, MaxLines)).ToList();

        // A blank line has no say in the indentation that the lines share.
        var indentation = shownLines.Min(line => lines.TrimmedBoundsOf(line).Indentation);
        var codeLines = shownLines.Select(line => CodeOf(lines, line, indentation)).ToList();

        var joinedLines = string.Join('\n', codeLines);
        var code = Shorten(joinedLines);

        // The ranges end one after the other, so all behind the first one that is cut off are cut off too.
        var ranges = lines.EnumerateRangesOf(match)
            .Select(range => range with { Start = range.Start - indentation })
            .TakeWhile(IsShown)
            .ToList();
        var isTruncated = lastLine >= firstLine + codeLines.Count || code.Length < joinedLines.Length;
        return new CodeSnippet(firstLine, code, isTruncated, ranges);

        // Each line before it takes its length and a line break.
        bool IsShown(CodeLineRange range) =>
            range.Line < firstLine + codeLines.Count
            && codeLines.Take(range.Line - firstLine).Sum(text => text.Length + 1) + range.Start + range.Length <= code.Length;
    }

    // Copies at most one character more than a snippet shows, so that a longer line still counts as cut off.
    private static string CodeOf(CodeLines lines, int line, int indentation)
    {
        var length = lines.TrimmedBoundsOf(line).Length;
        var start = Math.Min(indentation, length);
        return lines.SpanOf(line).Slice(start, Math.Min(length - start, MaxLength + 1)).ToString();
    }

    // Never ends in the middle of a character that takes two UTF-16 units.
    private static string Shorten(string code)
    {
        if (code.Length <= MaxLength)
        {
            return code;
        }

        return char.IsHighSurrogate(code[MaxLength - 1]) ? code[..(MaxLength - 1)] : code[..MaxLength];
    }
}
