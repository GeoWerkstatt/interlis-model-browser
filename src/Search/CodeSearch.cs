using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Query;
using ModelRepoBrowser.Crawler;
using ModelRepoBrowser.Models;
using System.Linq.Expressions;

namespace ModelRepoBrowser.Search;

/// <summary>
/// Searches the text of the INTERLIS files. The database only preselects files that may match, as it cannot tell code
/// from comments or one statement from the next; <see cref="CodeMatcher"/> decides.
/// </summary>
internal static class CodeSearch
{
    private const string EscapeCharacter = @"\";
    private const double DaysPerYear = 365.25;
    private const double YearsToHalveWeight = 5;
    private const double YearsWithoutDate = 10;

    /// <summary>
    /// Finds the files that match the <paramref name="query"/>. Models under obsolete/ are left out.
    /// </summary>
    /// <param name="context">The database.</param>
    /// <param name="query">What to search for.</param>
    /// <param name="now">The current time in UTC, from which the age of the models counts.</param>
    /// <param name="cancellationToken">Cancels the search.</param>
    internal static async Task<CodeSearchResult> SearchAsync(RepoBrowserContext context, CodeSearchQuery query, DateTime now, CancellationToken cancellationToken)
    {
        var schemaLanguages = query.SchemaLanguages;
        var models = context.Models
            .Where(m => !EF.Functions.ILike(m.File, "obsolete/%"))
            .Where(m => schemaLanguages.Length == 0 || schemaLanguages.Any(s => m.SchemaLanguage == s));

        var matchingFiles = await FindMatchingFilesAsync(context, models, query, cancellationToken).ConfigureAwait(false);
        var modelsByFile = await LoadModelsAsync(models, matchingFiles.Keys.ToArray(), cancellationToken).ConfigureAwait(false);

        // The MD5 of the file comes last, so that the limit cuts the same files off every time.
        var files = matchingFiles
            .Where(file => modelsByFile.Contains(file.Key))
            .Select(file => (Md5: file.Key, Found: new CodeSearchFile(modelsByFile[file.Key].ToList(), file.Value.MatchCount, file.Value.Snippets)))
            .OrderByDescending(file => WeightOf(file.Found.MatchCount, file.Found.Models.Max(model => model.PublishingDate), now))
            .ThenBy(file => file.Found.Models[0].Name, StringComparer.Ordinal)
            .ThenBy(file => file.Md5, StringComparer.Ordinal)
            .Select(file => file.Found)
            .ToList();
        return new CodeSearchResult(files.Count, query.Limit is { } limit ? files.Take(limit).ToList() : files);
    }

    /// <summary>
    /// The weight of a file in the order of the results. Many matches help, but less and less, and a file loses half
    /// its weight in five years. Without a date it counts as ten years old, with one in the future as new.
    /// </summary>
    internal static double WeightOf(int matchCount, DateTime? publishingDate, DateTime now)
    {
        var age = publishingDate is { } date ? Math.Max(0, (now - date).TotalDays / DaysPerYear) : YearsWithoutDate;
        return Math.Log2(1 + matchCount) / (1 + (age / YearsToHalveWeight));
    }

    // Reads one file at a time, as the candidates of a frequent text together take many megabytes. The app splits
    // queries by default, and EF Core then buffers every result, also that of a single query; hence AsSingleQuery.
    private static async Task<Dictionary<string, FileMatches>> FindMatchingFilesAsync(RepoBrowserContext context, IQueryable<Model> models, CodeSearchQuery query, CancellationToken cancellationToken)
    {
        var candidates = context.InterlisFiles
            .Where(MayMatchAny(query.SearchTexts))
            .Where(f => models.Any(m => m.FileContent.MD5 == f.MD5))
            .Select(f => new { f.MD5, f.Content })
            .AsSingleQuery()
            .AsAsyncEnumerable();

        var matchingFiles = new Dictionary<string, FileMatches>(StringComparer.Ordinal);
        await foreach (var file in candidates.WithCancellation(cancellationToken).ConfigureAwait(false))
        {
            var matches = CodeMatcher.FindMatches(file.Content, query.SearchTexts, cancellationToken);
            if (matches.Count > 0)
            {
                var lines = new CodeLines(file.Content);
                var snippets = matches.Take(query.SnippetsPerFile).Select(match => CodeSnippets.Create(lines, match)).ToList();
                matchingFiles.Add(file.MD5, new FileMatches(matches.Count, snippets));
            }
        }

        return matchingFiles;
    }

    private static async Task<ILookup<string, CodeSearchModel>> LoadModelsAsync(IQueryable<Model> models, string[] fileIds, CancellationToken cancellationToken)
    {
        var foundModels = await models
            .Where(m => fileIds.Contains(m.FileContent.MD5))
            .OrderBy(m => m.Name)
            .ThenBy(m => m.Id)
            .Select(m => new { FileId = m.FileContent.MD5, Model = m, m.ModelRepository })
            .AsNoTracking()
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);

        return foundModels.ToLookup(
            found => found.FileId,
            found => new CodeSearchModel(
                found.Model.Name,
                found.Model.MD5,
                found.Model.Version,
                found.Model.SchemaLanguage,
                found.Model.PublishingDate,
                string.IsNullOrEmpty(found.Model.File) ? null : found.ModelRepository.Uri.Append(found.Model.File)),
            StringComparer.Ordinal);
    }

    // One condition for all search texts, so the database reads each file once.
    private static Expression<Func<InterlisFile, bool>> MayMatchAny(IReadOnlyList<CodeSearchText> searchTexts)
    {
        var conditions = searchTexts.Select(MayMatch).ToList();
        var file = conditions[0].Parameters[0];
        var anyCondition = conditions
            .Select(condition => ReplacingExpressionVisitor.Replace(condition.Parameters[0], file, condition.Body))
            .Aggregate(Expression.OrElse);
        return Expression.Lambda<Func<InterlisFile, bool>>(anyCondition, file);
    }

    // The words of a phrase are checked one by one, as any whitespace may separate them in the file.
    private static Expression<Func<InterlisFile, bool>> MayMatch(CodeSearchText searchText)
    {
        var words = searchText.Terms
            .SelectMany(term => term.Text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
            .Distinct(StringComparer.Ordinal)
            .ToLookup(InterlisKeywords.Contains, word => $"%{ModelSearch.EscapeLikePattern(word)}%");
        var keywordPatterns = words[true].ToArray();
        var otherPatterns = words[false].ToArray();

        return f => keywordPatterns.All(p => EF.Functions.Like(f.Content, p, EscapeCharacter))
            && otherPatterns.All(p => EF.Functions.ILike(f.Content, p, EscapeCharacter));
    }

    /// <summary>
    /// The matches of one file.
    /// </summary>
    private sealed record FileMatches(int MatchCount, IReadOnlyList<CodeSnippet> Snippets);
}
