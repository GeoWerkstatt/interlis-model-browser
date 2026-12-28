namespace ModelRepoBrowser.Models;

/// <summary>
/// A part of a line where a term of the search text occurs.
/// </summary>
/// <param name="Line">The number of the line in the file, counted from 1.</param>
/// <param name="Start">The first character, counted from 0 in UTF-16 units: in a snippet within the line of its code, otherwise within the line of the file.</param>
/// <param name="Length">The number of UTF-16 units.</param>
public sealed record CodeLineRange(int Line, int Start, int Length);
