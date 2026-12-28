using Microsoft.AspNetCore.Mvc;
using ModelRepoBrowser.Models;
using ModelRepoBrowser.Search;
using Swashbuckle.AspNetCore.Annotations;
using System.ComponentModel.DataAnnotations;

namespace ModelRepoBrowser.Controllers;

[ApiController]
[Route("search/code")]
[Tags("Search")]
public class CodeSearchController : ControllerBase
{
    private readonly ILogger<CodeSearchController> logger;
    private readonly RepoBrowserContext context;
    private readonly TimeProvider timeProvider;

    public CodeSearchController(ILogger<CodeSearchController> logger, RepoBrowserContext context, TimeProvider timeProvider)
    {
        this.logger = logger;
        this.context = context;
        this.timeProvider = timeProvider;
    }

    /// <summary>
    /// Search the text of the INTERLIS files, for example for models that use a language element.
    /// </summary>
    /// <param name="text" example='["CONSTRAINT =>"]'>The text to search for, 2 to 200 characters. Words separated by spaces must all occur in the same statement, in any order; text in double quotes is searched as one phrase. INTERLIS keywords in upper case match as whole words only, everything else matches parts of words regardless of upper and lower case. Comments, meta attributes and strings are not searched. With several values, up to 20, one of them is enough.</param>
    /// <param name="schemaLanguages" example='["ili2_4"]'>The schemaLanguages of the models to search. Without a value, all are searched.</param>
    /// <param name="limit" example="5">The number of files to return, 1 to 100. Without a value, all are returned.</param>
    /// <param name="snippets" example="3">The number of code snippets per file, 1 to 3.</param>
    /// <param name="cancellationToken">Cancels the search when the client disconnects.</param>
    /// <returns>The files with their models and snippets, those with many matches and new models first.</returns>
    [HttpGet]
    [SwaggerResponse(StatusCodes.Status200OK, "The files that match, possibly none.", typeof(CodeSearchResult), ContentTypes = new[] { "application/json" })]
    [SwaggerResponse(StatusCodes.Status400BadRequest, "The server cannot process the request due to invalid or malformed request.", typeof(ProblemDetails), ContentTypes = new[] { "application/json" })]
    public async Task<ActionResult<CodeSearchResult>> Search(
        [FromQuery] string[]? text,
        [FromQuery] string[]? schemaLanguages = null,
        [FromQuery, Range(1, 100)] int? limit = null,
        [FromQuery, Range(1, 3)] int snippets = 1,
        CancellationToken cancellationToken = default)
    {
        if (!CodeSearchText.TryParseAll(text, out var searchTexts))
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Detail = CodeSearchText.InvalidInputMessage });
        }

        if (logger.IsEnabled(LogLevel.Information))
        {
            logger.LogInformation("Search model texts for <{SearchTexts}>", string.Join("> <", text).EscapeNewLines());
        }

        var selectedLanguages = (schemaLanguages ?? Array.Empty<string>()).Where(language => !string.IsNullOrEmpty(language)).ToArray();
        var query = new CodeSearchQuery(searchTexts, selectedLanguages, limit, snippets);
        return await CodeSearch.SearchAsync(context, query, timeProvider.GetUtcNow().UtcDateTime, cancellationToken).ConfigureAwait(false);
    }
}
