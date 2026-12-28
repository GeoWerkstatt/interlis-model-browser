namespace ModelRepoBrowser.Models;

/// <summary>
/// The result of a search in the model texts.
/// </summary>
/// <param name="TotalCount">The number of files that match, also those left out by the limit.</param>
/// <param name="Files">The files, those with many matches and new models first.</param>
public sealed record CodeSearchResult(int TotalCount, IReadOnlyList<CodeSearchFile> Files);
