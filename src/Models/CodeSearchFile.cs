namespace ModelRepoBrowser.Models;

/// <summary>
/// A file found by the search in the model texts. Repositories that hold the identical file share one entry.
/// </summary>
/// <param name="Models">The models of the file, from every repository that holds it.</param>
/// <param name="MatchCount">The number of statements that match.</param>
/// <param name="Snippets">The first matches of the file.</param>
public sealed record CodeSearchFile(IReadOnlyList<CodeSearchModel> Models, int MatchCount, IReadOnlyList<CodeSnippet> Snippets);
