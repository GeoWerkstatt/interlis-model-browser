using ModelRepoBrowser.Crawler;
using System.ComponentModel.DataAnnotations.Schema;

namespace ModelRepoBrowser.Models;

public class Model
{
    public int Id { get; set; }

    /// <summary>
    /// The MD5 Hash of the INTERLIS file that contains this model.
    /// </summary>
    public string? MD5 { get; set; }

    public string Name { get; set; }

    public string SchemaLanguage { get; set; }

    public string File { get; set; }

    public string Version { get; set; }

    public DateTime? PublishingDate { get; set; }

    public string? Title { get; set; }

    public List<string> DependsOnModel { get; set; }

    /// <summary>
    /// The name of the model that this model translates (<c>TRANSLATION OF</c>), or <c>null</c> if it is no translation
    /// or its file could not be read.
    /// </summary>
    public string? TranslationOf { get; set; }

    /// <summary>
    /// The version of the original that was translated, as the file of this model states it. <c>null</c> if it states none
    /// or <see cref="TranslationOf"/> is <c>null</c>. Several models can have the name of the original, and the version tells
    /// which one is meant. The repositories may no longer have that version.
    /// </summary>
    public string? TranslationOfVersion { get; set; }

    public List<string> Tags { get; set; }

    public string? ShortDescription { get; set; }

    public string? Issuer { get; set; }

    public string? TechnicalContact { get; set; }

    public string? FurtherInformation { get; set; }

    /// <summary>
    /// The actual content of the INTERLIS file.
    /// </summary>
    public InterlisFile FileContent { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether the model was found only because one of its referenced models matched the search.
    /// </summary>
    [NotMapped]
    public bool? IsDependOnModelResult { get; set; } = false;

    /// <summary>
    /// Gets or sets a value indicating whether the model was found only because the search contains the full name of the model it translates.
    /// A search for a part of that name, or for the title of that model, does not find the translation this way.
    /// <see cref="IsDependOnModelResult"/> is <c>true</c> for these models too.
    /// </summary>
    [NotMapped]
    public bool IsTranslationResult { get; set; }

    [NotMapped]
    public List<string> CatalogueFiles { get; set; }

    public Repository ModelRepository { get; set; }

    public Uri? Uri => string.IsNullOrEmpty(File) ? null : ModelRepository.Uri.Append(File);
}
