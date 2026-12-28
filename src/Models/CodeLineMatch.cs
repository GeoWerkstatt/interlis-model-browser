namespace ModelRepoBrowser.Models;

/// <summary>
/// A statement in the file of a model that matches a search text.
/// </summary>
/// <param name="StartLine">The line with the first term, counted from 1.</param>
/// <param name="EndLine">The line where the statement ends.</param>
/// <param name="Ranges">Where the terms occur in the lines of the file.</param>
public sealed record CodeLineMatch(int StartLine, int EndLine, IReadOnlyList<CodeLineRange> Ranges);
