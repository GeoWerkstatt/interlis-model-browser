namespace ModelRepoBrowser.Search;

/// <summary>
/// A part of a file.
/// </summary>
/// <param name="Start">The position of its first character.</param>
/// <param name="End">The position after its last character.</param>
internal readonly record struct TextRange(int Start, int End);
