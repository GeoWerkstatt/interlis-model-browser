namespace ModelRepoBrowser.Models;

/// <summary>
/// A match with the lines of code around it.
/// </summary>
/// <param name="StartLine">The number of the first line in the file, counted from 1.</param>
/// <param name="Code">Whole lines, separated by \n, without the indentation they share.</param>
/// <param name="IsTruncated">Whether the statement goes on after the snippet.</param>
/// <param name="Ranges">Where the terms of the search text occur in the snippet.</param>
public sealed record CodeSnippet(int StartLine, string Code, bool IsTruncated, IReadOnlyList<CodeLineRange> Ranges);
