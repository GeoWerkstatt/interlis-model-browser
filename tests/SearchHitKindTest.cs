using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Controllers;
using ModelRepoBrowser.Models;

namespace ModelRepoBrowser;

/// <summary>
/// Tests on a small hand-written database how the search marks the models it finds through their referenced models:
/// Fruchtfolgeflaechen_LV95_V1, its translation SurfacesDAssolement_MN95_V1 and Kantonsmodell_V1, which only references
/// it. All three reference GeometryCHLV95_V1, which is not in the database.
/// </summary>
[TestClass]
public class SearchHitKindTest
{
    private const string DatabaseName = "search_hit_kinds";
    private const string Original = "Fruchtfolgeflaechen_LV95_V1";
    private const string Translation = "SurfacesDAssolement_MN95_V1";
    private const string Referencing = "Kantonsmodell_V1";

    private RepoBrowserContext context;
    private SearchController controller;

    [ClassInitialize]
    public static async Task ClassInitialize(TestContext testContext)
    {
        await using var seedContext = ContextFactory.CreateContextForDatabase(DatabaseName);
        await seedContext.UpdateSchemaAsync(NullLogger.Instance, testContext.CancellationToken);
        var repository = new Repository
        {
            HostNameId = "https://models.example.ch/",
            Uri = new Uri("https://models.example.ch/"),
            Name = "models.example.ch",
        };
        repository.Models.Add(CreateModel(Original, "ARE/Fruchtfolgeflaechen_V1.ili", null, "GeometryCHLV95_V1"));
        repository.Models.Add(CreateModel(Translation, "ARE/SurfacesDAssolement_V1.ili", Original, Original, "GeometryCHLV95_V1"));
        repository.Models.Add(CreateModel(Referencing, "Kantonsmodell_V1.ili", null, Original, "GeometryCHLV95_V1"));
        seedContext.Repositories.Add(repository);
        await seedContext.SaveChangesAsync(testContext.CancellationToken);
    }

    [TestInitialize]
    public void TestInitialize()
    {
        context = ContextFactory.CreateContextForDatabase(DatabaseName);
        controller = new SearchController(new FakeLogger<SearchController>(), context);
    }

    [TestCleanup]
    public void TestCleanup()
    {
        context.Dispose();
    }

    [TestMethod]
    [DataRow("Fruchtfolgeflaechen_LV95_V1", DisplayName = "As declared")]
    [DataRow("fruchtfolgeflaechen_lv95_v1", DisplayName = "Lower case")]
    [DataRow("Fruchtfolgeflächen_LV95_V1", DisplayName = "Umlaut")]
    public async Task SearchTellsTranslationsFromReferences(string query)
    {
        await AssertHits(query, (Original, false, false), (Translation, true, true), (Referencing, true, false));
    }

    [TestMethod]
    public async Task SearchDoesNotMarkTranslationOfAnotherModel()
    {
        // The translation references the searched model, but translates another one.
        await AssertHits("GeometryCHLV95_V1", (Original, true, false), (Translation, true, false), (Referencing, true, false));
    }

    [TestMethod]
    public async Task SearchDoesNotMarkTranslationFoundByItsOwnName()
    {
        await AssertHits("SurfacesDAssolement", (Translation, false, false));
    }

    [TestMethod]
    public async Task SearchMarksTranslationWhenOneTermMatchesOnlyTheOriginal()
    {
        await AssertHits("surfaces Fruchtfolgeflaechen_LV95_V1", (Translation, true, true));
        await AssertHits("surfaces GeometryCHLV95_V1", (Translation, true, false));
    }

    [TestMethod]
    public async Task SearchWithoutTermsMarksNothing()
    {
        await AssertHits(string.Empty, (Original, false, false), (Translation, false, false), (Referencing, false, false));
    }

    [TestMethod]
    public async Task SearchReturnsTheOriginal()
    {
        var result = await controller.Search("SurfacesDAssolement");
        Assert.IsNotNull(result);
        var translation = result.GetAllModels().Single();
        Assert.AreEqual(Original, translation.TranslationOf);
        Assert.AreEqual("2019-08-23", translation.TranslationOfVersion);
    }

    private static Model CreateModel(string name, string file, string? translationOf, params string[] dependsOnModel)
    {
        return new Model
        {
            Name = name,
            File = file,
            Version = "2019-08-23",
            SchemaLanguage = "ili2_3",
            TranslationOf = translationOf,
            TranslationOfVersion = translationOf is null ? null : "2019-08-23",
            DependsOnModel = new List<string>(dependsOnModel),
            Tags = new List<string>(),
            PublishingDate = new DateTime(2019, 8, 28, 0, 0, 0, DateTimeKind.Utc),
        };
    }

    private async Task AssertHits(string query, params (string Name, bool? IsDependOnModelResult, bool IsTranslationResult)[] expected)
    {
        var result = await controller.Search(query);
        Assert.IsNotNull(result);
        var hits = result.GetAllModels().Select(m => (m.Name, m.IsDependOnModelResult, m.IsTranslationResult)).ToArray();
        CollectionAssert.AreEquivalent(expected, hits);
    }
}
