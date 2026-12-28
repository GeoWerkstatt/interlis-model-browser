using ModelRepoBrowser.Models;

namespace ModelRepoBrowser.Search;

/// <summary>
/// The lines of a file, numbered from 1. A line ends at \n or \r\n, as in the model preview.
/// </summary>
internal sealed class CodeLines
{
    private readonly string content;
    private readonly List<int> lineStarts = new() { 0 };
    private readonly Dictionary<int, (int Indentation, int Length)> trimmedLines = new();

    internal CodeLines(string content)
    {
        this.content = content;
        for (var lineBreak = content.IndexOf('\n', StringComparison.Ordinal); lineBreak >= 0; lineBreak = content.IndexOf('\n', lineBreak + 1))
        {
            lineStarts.Add(lineBreak + 1);
        }
    }

    /// <summary>
    /// Returns the number of the line that holds the character at <paramref name="position"/>.
    /// </summary>
    internal int LineAt(int position)
    {
        var index = lineStarts.BinarySearch(position);
        return index >= 0 ? index + 1 : ~index;
    }

    /// <summary>
    /// Returns the text of a line without its line break.
    /// </summary>
    internal string TextOf(int line) => SpanOf(line).ToString();

    /// <summary>
    /// Returns the text of a line without its line break and without copying it, as a line can be as long as the file.
    /// </summary>
    internal ReadOnlySpan<char> SpanOf(int line)
    {
        var start = lineStarts[line - 1];
        var end = line < lineStarts.Count ? lineStarts[line] - 1 : content.Length;
        return content.AsSpan(start, (end > start && content[end - 1] == '\r' ? end - 1 : end) - start);
    }

    /// <summary>
    /// Returns where the text of a line starts after its indentation and ends before the whitespace at its end. The
    /// indentation of a blank line is <see cref="int.MaxValue"/> and its length 0.
    /// </summary>
    internal (int Indentation, int Length) TrimmedBoundsOf(int line)
    {
        // Read once per line, as many matches can share a line with very long whitespace.
        if (!trimmedLines.TryGetValue(line, out var bounds))
        {
            var text = SpanOf(line);
            var length = text.TrimEnd().Length;
            bounds = (length == 0 ? int.MaxValue : length - text[..length].TrimStart().Length, length);
            trimmedLines.Add(line, bounds);
        }

        return bounds;
    }

    /// <summary>
    /// Returns the ranges of a match by line. A phrase that spans lines gives a range on each, without the indentation
    /// and the whitespace at the end of the line.
    /// </summary>
    internal IReadOnlyList<CodeLineRange> RangesOf(CodeMatch match) => EnumerateRangesOf(match).ToList();

    /// <summary>
    /// Returns the ranges of <see cref="RangesOf(CodeMatch)"/> one by one, in the order of the file, for a caller that
    /// needs only the first ones.
    /// </summary>
    internal IEnumerable<CodeLineRange> EnumerateRangesOf(CodeMatch match) => match.Ranges.SelectMany(LineRangesOf);

    private IEnumerable<CodeLineRange> LineRangesOf(TextRange range)
    {
        var lastLine = LineAt(range.End - 1);
        for (var line = LineAt(range.Start); line <= lastLine; line++)
        {
            if (LineRangeOf(range, line) is { } lineRange)
            {
                yield return lineRange;
            }
        }
    }

    // Null if the range holds only whitespace on the line.
    private CodeLineRange? LineRangeOf(TextRange range, int line)
    {
        var lineStart = lineStarts[line - 1];
        var text = SpanOf(line);
        var start = Math.Max(range.Start - lineStart, 0);
        var end = Math.Min(range.End - lineStart, text.Length);
        while (start < end && char.IsWhiteSpace(text[start]))
        {
            start++;
        }

        while (start < end && char.IsWhiteSpace(text[end - 1]))
        {
            end--;
        }

        return start < end ? new CodeLineRange(line, start, end - start) : null;
    }
}
