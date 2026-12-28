using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ModelRepoBrowser.Models;
using ModelRepoBrowser.Search;
using Swashbuckle.AspNetCore.Annotations;

namespace ModelRepoBrowser.Controllers;

[ApiController]
[Route("[controller]")]
public class ModelController : Controller
{
    private readonly ILogger<ModelController> logger;
    private readonly RepoBrowserContext context;

    public ModelController(ILogger<ModelController> logger, RepoBrowserContext context)
    {
        this.logger = logger;
        this.context = context;
    }

    /// <summary>
    /// Retrieve the INTERLIS-Model with the specified <paramref name="md5"/> and <paramref name="name"/>.
    /// </summary>
    /// <param name="md5" example="1fd8e69771af1a3b3177413d5e2f09de">The md5 hash of the model file.</param>
    /// <param name="name" example="SZ_Schutzbauten_Wasser_V1">The name of the model.</param>
    /// <returns>The <see cref="Model"/> with the specified <paramref name="md5"/> and <paramref name="name"/> or <c>null</c> if it does not exist.</returns>
    [HttpGet("{md5}/{name}")]
    [SwaggerResponse(StatusCodes.Status200OK, "The INTERLIS model.", typeof(Model), ContentTypes = new[] { "application/json" })]
    [SwaggerResponse(StatusCodes.Status204NoContent, "The INTERLIS model for the requested md5 and name combination does not exist. No content returned.", ContentTypes = new[] { "application/json" })]
    public Model? ModelDetails(string md5, string name)
    {
        if (logger.IsEnabled(LogLevel.Debug))
        {
            logger.LogDebug("Get details for Model with hash <{MD5}> and name <{Name}>.", md5.EscapeNewLines(), name.EscapeNewLines());
        }

        var model = context.Models
            .Include(m => m.ModelRepository)
            .Include(m => m.FileContent)
            .Where(m => m.MD5 == md5 && m.Name == name)
            .AsNoTracking()
            .SingleOrDefault();

        if (model != null)
        {
            model.CatalogueFiles = context.Catalogs.Where(c => c.ReferencedModels.Contains(model.Name)).ToList().SelectMany(c => c.File).ToList();
        }

        return model;
    }

    /// <summary>
    /// Find the statements in the file of a model that match a search text.
    /// </summary>
    /// <param name="md5" example="1fd8e69771af1a3b3177413d5e2f09de">The md5 hash of the model file.</param>
    /// <param name="name" example="SZ_Schutzbauten_Wasser_V1">The name of the model.</param>
    /// <param name="text" example='["CONSTRAINT"]'>The text to search for, with the rules of <c>GET /search/code</c>. With several values, up to 20, one of them is enough.</param>
    /// <param name="cancellationToken">Cancels the request when the client disconnects.</param>
    /// <returns>The matches in the order of the file.</returns>
    [HttpGet("{md5}/{name}/matches")]
    [SwaggerResponse(StatusCodes.Status200OK, "The matches in the file, possibly none.", typeof(IReadOnlyList<CodeLineMatch>), ContentTypes = new[] { "application/json" })]
    [SwaggerResponse(StatusCodes.Status204NoContent, "The INTERLIS model for the requested md5 and name combination does not exist or has no file content. No content returned.", ContentTypes = new[] { "application/json" })]
    [SwaggerResponse(StatusCodes.Status400BadRequest, "The server cannot process the request due to invalid or malformed request.", typeof(ProblemDetails), ContentTypes = new[] { "application/json" })]
    public async Task<ActionResult<IReadOnlyList<CodeLineMatch>>> ModelMatches(string md5, string name, [FromQuery] string[]? text, CancellationToken cancellationToken = default)
    {
        if (logger.IsEnabled(LogLevel.Debug))
        {
            var texts = string.Join(", ", text ?? Array.Empty<string>());
            logger.LogDebug("Find matches of <{Texts}> in Model with hash <{MD5}> and name <{Name}>.", texts.EscapeNewLines(), md5.EscapeNewLines(), name.EscapeNewLines());
        }

        if (!CodeSearchText.TryParseAll(text, out var searchTexts))
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Detail = CodeSearchText.InvalidInputMessage });
        }

        // Repositories can declare the same md5 and name for files that differ, so the order fixes which one is searched.
        var content = await context.Models
            .Where(m => m.MD5 == md5 && m.Name == name && m.FileContent != null)
            .OrderBy(m => m.FileContent.MD5)
            .Select(m => m.FileContent.Content)
            .FirstOrDefaultAsync(cancellationToken)
            .ConfigureAwait(false);
        if (content is null)
        {
            return NoContent();
        }

        var lines = new CodeLines(content);
        return CodeMatcher.FindMatches(content, searchTexts, cancellationToken)
            .Select(match => new CodeLineMatch(lines.LineAt(match.Start), lines.LineAt(match.End - 1), lines.RangesOf(match).ToList()))
            .ToList();
    }
}
