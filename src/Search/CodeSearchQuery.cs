namespace ModelRepoBrowser.Search;

/// <summary>
/// What to search for in the model texts and how much of it to return.
/// </summary>
/// <param name="SearchTexts">The search texts, of which one is enough.</param>
/// <param name="SchemaLanguages">The schema languages of the models to search, empty for all.</param>
/// <param name="Limit">The number of files to return, <c>null</c> for all.</param>
/// <param name="SnippetsPerFile">The number of snippets per file.</param>
internal sealed record CodeSearchQuery(IReadOnlyList<CodeSearchText> SearchTexts, string[] SchemaLanguages, int? Limit, int SnippetsPerFile);
