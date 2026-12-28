using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Controllers;
using ModelRepoBrowser.Models;
using ModelRepoBrowser.Search;

namespace ModelRepoBrowser;

/// <summary>
/// Tests the search in the text of the models on a small hand-written database. The first five models are the samples
/// of issue 289.
/// </summary>
[TestClass]
public class CodeSearchControllerTest
{
    private const string DatabaseName = "code_search";

    private static readonly DateTime Now = new(2026, 12, 28, 0, 0, 0, DateTimeKind.Utc);

    private RepoBrowserContext context;
    private CodeSearchController controller;

    [ClassInitialize]
    public static async Task ClassInitialize(TestContext testContext)
    {
        await using var seedContext = ContextFactory.CreateContextForDatabase(DatabaseName);
        await seedContext.UpdateSchemaAsync(NullLogger.Instance, testContext.CancellationToken);

        var units = CreateFile("units", "CLASS Haltestelle =\n  Kantenhoehe :  0.00 .. 999.99 [Units.cm];\nEND Haltestelle;");
        var twoModels = CreateFile("two", "MODEL Eins_V1 =\n  a : LIST OF b;\nEND Eins_V1.\nMODEL Zwei_V1 =\nEND Zwei_V1.");
        var federal = CreateRepository("https://models.example.ch/");
        federal.Models.Add(CreateModel("Katalog_V1", CreateFile("catalogue", "Art : CatalogueObjects_V1.Catalogues.MandatoryCatalogueReference;")));
        federal.Models.Add(CreateModel("Implikation_V1", CreateFile("implication", "CLASS Recht =\n    Art : TEXT*20;\n    MANDATORY CONSTRAINT C1: IstBaurecht => (Art == #Baurecht);\n    MANDATORY CONSTRAINT C2:\n      DEFINED(Art) => DEFINED(Name);\nEND Recht;"), "ili2_4"));
        federal.Models.Add(CreateModel("Existenz_V1", CreateFile("existence", "EXISTENCE CONSTRAINT Art REQUIRED IN Arten : Code; !! a => b\nx : 1 .. 2;")));
        federal.Models.Add(CreateModel("Sammlung_V1", CreateFile("bag", "Teile : BAG {1..*} OF Teil;\nTreffer : 50%_genau;")));
        federal.Models.Add(CreateModel("Haltestellen_V1", units));
        federal.Models.Add(CreateModel("Eins_V1", twoModels));
        federal.Models.Add(CreateModel("Zwei_V1", twoModels));
        federal.Models.Add(CreateModel("Alt_V1", CreateFile("obsolete", "Teile : BAG OF Teil;"), file: "obsolete/Alt_V1.ili"));
        federal.Models.Add(CreateModel("OhneDatei_V1", null));
        federal.Models.Add(CreateModel("Pfad_V1", CreateFile("backslash", @"Pfad : daten\neu;")));
        federal.Models.Add(CreateModel("Verweis_V1", CreateFile("comment", "a : REFERENCE /* x */ TO Teil;")));
        federal.Models.Add(CreateModel("Umlaut_V1", CreateFile("umlaut", "a : ÄNDERUNG;")));
        AddOrderModel(federal, "Uralt_V1", "uralt", new DateTime(2012, 1, 1, 0, 0, 0, DateTimeKind.Utc));
        AddOrderModel(federal, "Ohne_Datum_V1", "undated", null);
        AddOrderModel(federal, "Doppelt_V1", "twin-z", new DateTime(2022, 1, 1, 0, 0, 0, DateTimeKind.Utc));
        AddOrderModel(federal, "Gleich_B_V1", "equal-a", new DateTime(2024, 1, 1, 0, 0, 0, DateTimeKind.Utc));
        AddOrderModel(federal, "Gleich_A_V1", "equal-b", new DateTime(2024, 1, 1, 0, 0, 0, DateTimeKind.Utc));
        AddOrderModel(federal, "Viele_V1", "many", new DateTime(2012, 1, 1, 0, 0, 0, DateTimeKind.Utc), matchCount: 7);
        AddOrderModel(federal, "Neu_V1", "new", new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc));
        var cantonal = CreateRepository("https://models.kanton.example.ch/");
        cantonal.Models.Add(CreateModel("Haltestellen_V1", units));

        seedContext.Repositories.AddRange(federal, cantonal);
        await seedContext.SaveChangesAsync(testContext.CancellationToken);

        // Saved after its twin, so the database holds the two in the reverse order of their MD5.
        AddOrderModel(federal, "Doppelt_V1", "twin-a", new DateTime(2022, 1, 1, 0, 0, 0, DateTimeKind.Utc));
        await seedContext.SaveChangesAsync(testContext.CancellationToken);
    }

    [TestInitialize]
    public void TestInitialize()
    {
        context = ContextFactory.CreateContextForDatabase(DatabaseName);
        controller = new CodeSearchController(new FakeLogger<CodeSearchController>(), context, new FixedTimeProvider(Now));
    }

    [TestCleanup]
    public void TestCleanup()
    {
        context.Dispose();
    }

    [TestMethod]
    [DataRow("CatalogueObjects", "Katalog_V1", DisplayName = "Sample 1, external catalogue")]
    [DataRow("CONSTRAINT =>", "Implikation_V1", DisplayName = "Sample 2, implication")]
    [DataRow("EXISTENCE", "Existenz_V1", DisplayName = "Sample 3, existence constraint")]
    [DataRow("BAG", "Sammlung_V1", DisplayName = "Sample 4, bag, without the obsolete model")]
    [DataRow("[Units", "Haltestellen_V1,Haltestellen_V1", DisplayName = "Sample 5, units, one file in two repositories")]
    [DataRow("\"LIST OF\"", "Eins_V1,Zwei_V1", DisplayName = "File with two models")]
    [DataRow("50%_", "Sammlung_V1", DisplayName = "LIKE wildcards are literal")]
    [DataRow(@"daten\neu", "Pfad_V1", DisplayName = "Backslash is literal")]
    [DataRow("\"REFERENCE TO\"", "Verweis_V1", DisplayName = "Comment between the words of a phrase")]
    [DataRow("änderung", "Umlaut_V1", DisplayName = "Lower-case umlaut finds upper case")]
    public async Task FindsFile(string text, string expectedModels)
    {
        var result = await Search(text);

        Assert.AreEqual(1, result.TotalCount);
        Assert.AreEqual(expectedModels, string.Join(',', result.Files.Single().Models.Select(model => model.Name)));
    }

    [TestMethod]
    [DataRow("5%0", DisplayName = "Percent sign is no wildcard")]
    [DataRow("BAGGER", DisplayName = "Unknown text")]
    public async Task FindsNothing(string text)
    {
        var result = await Search(text);

        Assert.AreEqual(0, result.TotalCount);
        Assert.IsEmpty(result.Files);
    }

    [TestMethod]
    public async Task OrdersByWeightThenNameThenFile()
    {
        var result = await Search("sortierprobe");

        var files = result.Files.Select(file => file.Models.Single().Uri?.Segments[^1]);
        Assert.AreEqual(
            "new.ili,many.ili,equal-b.ili,equal-a.ili,twin-a.ili,twin-z.ili,undated.ili,uralt.ili",
            string.Join(',', files));
    }

    [TestMethod]
    public async Task ReturnsModelAndSnippets()
    {
        var file = (await Search(new[] { "CONSTRAINT =>" }, snippets: 3)).Files.Single();

        Assert.AreEqual(2, file.MatchCount);
        Assert.HasCount(2, file.Snippets);
        Assert.AreEqual(3, file.Snippets[0].StartLine);
        Assert.AreEqual("MANDATORY CONSTRAINT C1: IstBaurecht => (Art == #Baurecht);", file.Snippets[0].Code);
        CollectionAssert.AreEqual(new[] { new CodeLineRange(3, 10, 10), new CodeLineRange(3, 37, 2) }, file.Snippets[0].Ranges.ToArray());
        var model = file.Models.Single();
        Assert.AreEqual("model-md5-Implikation_V1", model.Md5);
        Assert.AreEqual("ili2_4", model.SchemaLanguage);
        Assert.AreEqual(new Uri("https://models.example.ch/Implikation_V1.ili"), model.Uri);
    }

    [TestMethod]
    public async Task ReturnsOneSnippetPerFileByDefault()
    {
        Assert.HasCount(1, (await Search("CONSTRAINT =>")).Files.Single().Snippets);
    }

    [TestMethod]
    public async Task OneOfSeveralTextsIsEnough()
    {
        Assert.AreEqual(2, (await Search(new[] { "BAG", "EXISTENCE" })).TotalCount);
    }

    [TestMethod]
    public async Task FiltersBySchemaLanguage()
    {
        Assert.AreEqual(1, (await Search(new[] { "CONSTRAINT" }, schemaLanguages: new[] { "ili2_4" })).TotalCount);
        Assert.AreEqual(2, (await Search(new[] { "CONSTRAINT" }, schemaLanguages: new[] { string.Empty })).TotalCount);
    }

    [TestMethod]
    public async Task LimitsFilesButCountsAll()
    {
        var result = await Search(new[] { "CONSTRAINT" }, limit: 1);

        Assert.AreEqual(2, result.TotalCount);
        Assert.AreEqual("Implikation_V1", result.Files.Single().Models.Single().Name, "Two matches come before one.");
    }

    [TestMethod]
    public async Task RejectsInvalidText()
    {
        var response = await controller.Search(new[] { "a" });
        Assert.IsInstanceOfType<BadRequestObjectResult>(response.Result);
    }

    [TestMethod]
    public void WeighsMatchesAndAge()
    {
        Assert.AreEqual(1, CodeSearch.WeightOf(1, Now, Now), 0.001);
        Assert.AreEqual(1, CodeSearch.WeightOf(1, Now.AddYears(1), Now), 0.001, "A date in the future counts as today.");
        Assert.AreEqual(0.5, CodeSearch.WeightOf(1, Now.AddYears(-5), Now), 0.001);
        Assert.AreEqual(1.0 / 3, CodeSearch.WeightOf(1, null, Now), 0.001, "No date counts as ten years.");
        Assert.IsLessThan(CodeSearch.WeightOf(2, Now, Now), CodeSearch.WeightOf(158, Now.AddYears(-20), Now));
    }

    // A file of its own, named like its MD5, with as many statements to find as matchCount says.
    private static void AddOrderModel(Repository repository, string name, string md5, DateTime? publishingDate, int matchCount = 1)
    {
        var content = string.Concat(Enumerable.Repeat("sortierprobe;\n", matchCount));
        var model = CreateModel(name, CreateFile(md5, content), file: $"{md5}.ili");
        model.PublishingDate = publishingDate;
        repository.Models.Add(model);
    }

    private static Repository CreateRepository(string uri)
    {
        return new Repository { HostNameId = uri, Uri = new Uri(uri), Name = new Uri(uri).Host };
    }

    private static InterlisFile CreateFile(string md5, string content)
    {
        return new InterlisFile { MD5 = md5, Content = content };
    }

    private static Model CreateModel(string name, InterlisFile? content, string schemaLanguage = "ili2_3", string? file = null)
    {
        var model = new Model
        {
            Name = name,
            MD5 = $"model-md5-{name}",
            File = file ?? $"{name}.ili",
            Version = "2026-01-01",
            SchemaLanguage = schemaLanguage,
            DependsOnModel = new List<string>(),
            Tags = new List<string>(),
            PublishingDate = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc),
        };
        if (content is not null)
        {
            model.FileContent = content;
        }

        return model;
    }

    private Task<CodeSearchResult> Search(string text) => Search(new[] { text });

    private async Task<CodeSearchResult> Search(string[] texts, string[]? schemaLanguages = null, int? limit = null, int snippets = 1)
    {
        var response = await controller.Search(texts, schemaLanguages, limit, snippets);
        Assert.IsNotNull(response.Value);
        return response.Value;
    }

    private sealed class FixedTimeProvider(DateTime utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(utcNow);
    }
}
