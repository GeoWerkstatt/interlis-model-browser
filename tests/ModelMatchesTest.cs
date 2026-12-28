using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Logging.Testing;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Controllers;
using ModelRepoBrowser.Models;

namespace ModelRepoBrowser;

/// <summary>
/// Tests the matches in the file of one model on a small hand-written database.
/// </summary>
[TestClass]
public class ModelMatchesTest
{
    private const string DatabaseName = "model_matches";

    private RepoBrowserContext context;
    private ModelController controller;

    [ClassInitialize]
    public static async Task ClassInitialize(TestContext testContext)
    {
        await using var seedContext = ContextFactory.CreateContextForDatabase(DatabaseName);
        await seedContext.UpdateSchemaAsync(NullLogger.Instance, testContext.CancellationToken);
        var repository = CreateRepository("https://models.example.ch/");
        repository.Models.Add(CreateModel("Recht_V1", new InterlisFile { MD5 = "FILE", Content = "CLASS A =\r\n  a : BAG OF b;\r\n  c : BAG\r\n    OF d;\r\nEND A;" }));
        repository.Models.Add(CreateModel("OhneDatei_V1", null));
        repository.Models.Add(CreateModel("Offen_V1", new InterlisFile { MD5 = "OPEN", Content = "CLASS A =\n  a : LIST\n    OF b\n\n!! Ende\n\n" }));
        repository.Models.Add(CreateModel("Doppelt_V1", new InterlisFile { MD5 = "TWIN-Z", Content = "z : LIST OF b;" }));
        seedContext.Repositories.Add(repository);
        await seedContext.SaveChangesAsync(testContext.CancellationToken);

        // Saved after its twin, so the database holds the two files in the reverse order of their MD5.
        var mirror = CreateRepository("https://models.kanton.example.ch/");
        mirror.Models.Add(CreateModel("Doppelt_V1", new InterlisFile { MD5 = "TWIN-A", Content = "\n\na : LIST OF b;" }));
        seedContext.Repositories.Add(mirror);
        await seedContext.SaveChangesAsync(testContext.CancellationToken);
    }

    [TestInitialize]
    public void TestInitialize()
    {
        context = ContextFactory.CreateContextForDatabase(DatabaseName);
        controller = new ModelController(new FakeLogger<ModelController>(), context);
    }

    [TestCleanup]
    public void TestCleanup()
    {
        context.Dispose();
    }

    [TestMethod]
    public async Task ReturnsAllMatchesWithPositionsInTheFile()
    {
        var response = await controller.ModelMatches("md5", "Recht_V1", new[] { "BAG OF" });

        var matches = response.Value;
        Assert.IsNotNull(matches);
        Assert.HasCount(2, matches);
        Assert.AreEqual((2, 2), (matches[0].StartLine, matches[0].EndLine));
        CollectionAssert.AreEqual(new[] { new CodeLineRange(2, 6, 3), new CodeLineRange(2, 10, 2) }, matches[0].Ranges.ToArray());
        Assert.AreEqual((3, 4), (matches[1].StartLine, matches[1].EndLine));
        CollectionAssert.AreEqual(new[] { new CodeLineRange(3, 6, 3), new CodeLineRange(4, 4, 2) }, matches[1].Ranges.ToArray());
    }

    [TestMethod]
    public async Task EndsALastStatementWithoutSemicolonAtItsLastCode()
    {
        var response = await controller.ModelMatches("md5", "Offen_V1", new[] { "LIST OF" });

        Assert.IsNotNull(response.Value);
        var match = response.Value.Single();
        Assert.AreEqual((2, 3), (match.StartLine, match.EndLine));
    }

    [TestMethod]
    public async Task ReturnsNoMatches()
    {
        var response = await controller.ModelMatches("md5", "Recht_V1", new[] { "LIST" });
        Assert.IsNotNull(response.Value);
        Assert.IsEmpty(response.Value);
    }

    [TestMethod]
    public async Task SearchesTheFileWithTheLowestMd5OfEqualModels()
    {
        var response = await controller.ModelMatches("md5", "Doppelt_V1", new[] { "LIST OF" });

        Assert.IsNotNull(response.Value);
        Assert.AreEqual(3, response.Value.Single().StartLine);
    }

    [TestMethod]
    [DataRow("Unbekannt_V1", DisplayName = "Unknown model")]
    [DataRow("OhneDatei_V1", DisplayName = "Model without a file")]
    public async Task ReturnsNoContentWithoutFile(string name)
    {
        var response = await controller.ModelMatches("md5", name, new[] { "BAG" });
        Assert.IsInstanceOfType<NoContentResult>(response.Result);
    }

    [TestMethod]
    public async Task RejectsInvalidText()
    {
        var response = await controller.ModelMatches("md5", "Recht_V1", null);
        Assert.IsInstanceOfType<BadRequestObjectResult>(response.Result);
    }

    private static Repository CreateRepository(string uri)
    {
        return new Repository { HostNameId = uri, Uri = new Uri(uri), Name = new Uri(uri).Host };
    }

    private static Model CreateModel(string name, InterlisFile? content)
    {
        var model = new Model
        {
            Name = name,
            MD5 = "md5",
            File = $"{name}.ili",
            Version = "2026-01-01",
            SchemaLanguage = "ili2_4",
            DependsOnModel = new List<string>(),
            Tags = new List<string>(),
        };
        if (content is not null)
        {
            model.FileContent = content;
        }

        return model;
    }
}
