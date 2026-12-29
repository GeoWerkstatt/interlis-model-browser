using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Crawler;
using ModelRepoBrowser.Crawler.XmlModels;

namespace ModelRepoBrowser;

[TestClass]
public class CrawlerHelperExtensionsTest
{
    [TestMethod]
    [DataRow(new[] { "de", null }, "Title 1", DisplayName = "Title without a language first")]
    [DataRow(new[] { "de", "" }, "Title 1", DisplayName = "Empty language counts as none")]
    [DataRow(new[] { "fr", "de" }, "Title 0", DisplayName = "First title when all have a language")]
    [DataRow(new string[0], "", DisplayName = "No title")]
    public void GetTitlePrefersTheTitleWithoutLanguage(string?[] languages, string expected)
    {
        var texts = languages
            .Select((language, index) => new LocalisedText { Language = language, Text = $"Title {index}" })
            .ToArray();
        var dataset = new DatasetMetadata { title = new Title { MultilingualText = new MultilingualText { LocalisedTexts = texts } } };

        Assert.AreEqual(expected, dataset.GetTitle());
    }

    [TestMethod]
    public void GetTitleIsEmptyWithoutTitleElement()
    {
        Assert.AreEqual(string.Empty, new DatasetMetadata().GetTitle());
    }
}
