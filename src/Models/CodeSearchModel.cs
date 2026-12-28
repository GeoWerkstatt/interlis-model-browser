namespace ModelRepoBrowser.Models;

/// <summary>
/// A model in a file found by the search in the model texts.
/// </summary>
/// <param name="Name">The name of the model.</param>
/// <param name="Md5">The MD5 hash that identifies the model together with its name, as in <c>GET /model/{md5}/{name}</c>.</param>
/// <param name="Version">The version of the model.</param>
/// <param name="SchemaLanguage">The INTERLIS version of the model, for example ili2_4.</param>
/// <param name="PublishingDate">The date of the last update, if known.</param>
/// <param name="Uri">The address of the file in its repository.</param>
public sealed record CodeSearchModel(string Name, string? Md5, string Version, string SchemaLanguage, DateTime? PublishingDate, Uri? Uri);
