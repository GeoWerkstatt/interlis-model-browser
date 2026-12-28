namespace ModelRepoBrowser.Models;

/// <summary>
/// The lines of a match, from its first term to the end of the statement.
/// </summary>
/// <param name="StartLine">The number of the first line in the file, counted from 1.</param>
/// <param name="Code">Whole lines, separated by \n, without the indentation they share.</param>
/// <param name="IsTruncated">Whether the limits of 5 lines and 500 characters cut something off.</param>
/// <param name="Ranges">Where the terms of the search text occur in the snippet. A term that the limits cut off has no range, so the list can be empty.</param>
public sealed record CodeSnippet(int StartLine, string Code, bool IsTruncated, IReadOnlyList<CodeLineRange> Ranges);
