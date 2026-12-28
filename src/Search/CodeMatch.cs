namespace ModelRepoBrowser.Search;

/// <summary>
/// A statement that fulfils a search text.
/// </summary>
/// <param name="End">The position after the statement, its semicolon included.</param>
/// <param name="Ranges">Where the terms occur, at least one range, in the order of the file and without overlaps.</param>
internal sealed record CodeMatch(int End, IReadOnlyList<TextRange> Ranges)
{
    /// <summary>
    /// Gets the position of the first term in the statement.
    /// </summary>
    internal int Start => Ranges[0].Start;
}
