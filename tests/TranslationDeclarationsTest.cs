using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Crawler;

namespace ModelRepoBrowser;

[TestClass]
public class TranslationDeclarationsTest
{
    [TestMethod]
    public void FindsOriginalOfTranslatedModel()
    {
        AssertOriginals(
            """
            INTERLIS 2.3;

            !!@ furtherInformation=https://www.are.admin.ch/mgm
            MODEL SurfacesDAssolement_MN03_V1 (fr)
            AT "https://models.geo.admin.ch/ARE/"
            VERSION "2019-08-23"
            TRANSLATION OF Fruchtfolgeflaechen_LV03_V1 ["2019-08-23"] =
              IMPORTS GeometryCHLV03_V1;
            END SurfacesDAssolement_MN03_V1.
            """,
            ("SurfacesDAssolement_MN03_V1", "Fruchtfolgeflaechen_LV03_V1", "2019-08-23"));
    }

    [TestMethod]
    [DataRow("MODEL Sol_V1 (fr) AT \"https://example.ch\" VERSION \"1\" TRANSLATION OF Boden_V1 [\"1\"] =", DisplayName = "One line")]
    [DataRow("CONTRACTED MODEL Sol_V1 (fr) AT \"https://example.ch\" VERSION \"1\" TRANSLATION OF Boden_V1 [\"1\"]=", DisplayName = "Contracted model")]
    [DataRow("MODEL Sol_V1 AT \"https://example.ch\" VERSION \"1\" TRANSLATION OF Boden_V1 [\"1\"] =", DisplayName = "No language")]
    [DataRow("MODEL Sol_V1 (fr) AT \"https://example.ch\" VERSION \"1\" TRANSLATION OF Boden_V1 =", DisplayName = "No version of the original")]
    [DataRow("MODEL Sol_V1 (fr)\r\n\tAT \"https://example.ch\"\r\n\tVERSION \"1\"\r\n\tTRANSLATION\r\n\tOF\r\n\tBoden_V1 [\"1\"] =", DisplayName = "Windows line breaks and tabs")]
    [DataRow("MODEL Sol_V1 (fr) AT \"https://example.ch/?a=b;c\" VERSION \"1\" TRANSLATION OF Boden_V1 [\"1\"] =", DisplayName = "Equals sign and semicolon in the address")]
    [DataRow("MODEL Sol_V1 (fr) !! was \"Terrain\r\nAT \"https://example.ch\" VERSION \"1\" /* a = b */ TRANSLATION OF Boden_V1 [\"1\"] =", DisplayName = "Comments with a quote and an equals sign")]
    [DataRow("MODEL Sol_V1 (fr) AT \"a \\\" b\" VERSION \"1\" // first = version // TRANSLATION OF Boden_V1 [\"1\"] =", DisplayName = "Escaped quote and explanation")]
    [DataRow("MODEL Sol_V1 (fr) AT \"a \\\nVERSION TRANSLATION OF Boden_V1 =", DisplayName = "Backslash at the end of an unterminated string")]
    public void FindsOriginalInEverySpelling(string content)
    {
        Assert.AreEqual("Boden_V1", TranslationDeclarations.FindOriginals(content).Single().Value.Name);
    }

    [TestMethod]
    [DataRow("[\"21.10.2023\"]", "21.10.2023", DisplayName = "As the reference manual writes it")]
    [DataRow("\r\n  [ \"2019-08-23\" ]", "2019-08-23", DisplayName = "White space around it")]
    [DataRow("!! the original\n[\"1\"]", "1", DisplayName = "Comment before it")]
    [DataRow("[\"1 = a; b\"]", "1 = a; b", DisplayName = "Equals sign and semicolon in it")]
    [DataRow("", null, DisplayName = "None")]
    [DataRow("[\"\"]", null, DisplayName = "Empty")]
    [DataRow("[\"1\" \"2\"]", null, DisplayName = "Two strings")]
    [DataRow("[]", null, DisplayName = "Brackets only")]
    [DataRow("[\"1", null, DisplayName = "Unterminated")]
    public void ReadsVersionOfTheOriginal(string declaredVersion, string? expected)
    {
        AssertOriginals(
            $"MODEL Sol_V1 (fr) AT \"https://example.ch\" VERSION \"7\" TRANSLATION OF Boden_V1 {declaredVersion} =\nEND Sol_V1.",
            ("Sol_V1", "Boden_V1", expected));
    }

    [TestMethod]
    [DataRow("", DisplayName = "Empty")]
    [DataRow("MODEL Boden_V1 (de) AT \"https://example.ch\" VERSION \"1\" =\nEND Boden_V1.", DisplayName = "No declaration")]
    [DataRow("/** TRANSLATION OF-Modelle: Sol_V1.ili */\nMODEL Boden_V1 (de) AT \"https://example.ch\" VERSION \"1\" =", DisplayName = "Block comment before the model")]
    [DataRow("MODEL Boden_V1 (de) /* TRANSLATION OF Sol_V1 */ AT \"https://example.ch\" VERSION \"1\" =", DisplayName = "Block comment in the header")]
    [DataRow("MODEL Boden_V1 (de) !! TRANSLATION OF Sol_V1\nAT \"https://example.ch\" VERSION \"1\" =", DisplayName = "Line comment in the header")]
    [DataRow("MODEL Boden_V1 (de) AT \"https://example.ch\" VERSION \"TRANSLATION OF Sol_V1\" =", DisplayName = "String in the header")]
    [DataRow("MODEL Boden_V1 (de) AT \"https://example.ch\" VERSION \"1\" // TRANSLATION OF Sol_V1 // =", DisplayName = "Explanation in the header")]
    [DataRow("MODEL Boden_V1 (de) AT \"https://example.ch\" VERSION \"1\" =\n  TRANSLATION OF Sol_V1", DisplayName = "Behind the header")]
    [DataRow("MODEL Boden_V1 (de) /* TRANSLATION OF Sol_V1 =", DisplayName = "Unterminated block comment")]
    [DataRow("MODEL Boden_V1 (de) AT \"https://example.ch\" VERSION \"TRANSLATION OF Sol_V1 =", DisplayName = "Unterminated string")]
    [DataRow("MODEL Boden_V1 (de) AT \"https://example.ch\" VERSION \"1\" // TRANSLATION OF Sol_V1 =", DisplayName = "Unterminated explanation")]
    public void FindsNothingWithoutDeclaration(string content)
    {
        AssertOriginals(content);
    }

    [TestMethod]
    public void FindsOriginalOfEachModelInTheFile()
    {
        AssertOriginals(
            """
            INTERLIS 2.3;
            MODEL Sol_MN03_V1 (fr) AT "https://example.ch" VERSION "1" TRANSLATION OF Boden_LV03_V1 ["1"] =
            END Sol_MN03_V1.
            MODEL Codes_V1 (de) AT "https://example.ch" VERSION "1" =
            END Codes_V1.
            MODEL Sol_MN95_V1 (fr) AT "https://example.ch" VERSION "1" TRANSLATION OF Boden_LV95_V1 ["2"] =
            END Sol_MN95_V1.
            """,
            ("Sol_MN03_V1", "Boden_LV03_V1", "1"),
            ("Sol_MN95_V1", "Boden_LV95_V1", "2"));
    }

    // A scan whose time grows with the square of the length takes minutes on these.
    [TestMethod]
    [Timeout(10_000)]
    [DataRow("/*\"\"", DisplayName = "Block comment openers between empty strings")]
    [DataRow("/* !!\n", DisplayName = "Block comment openers before line comments")]
    [DataRow("\\\"/**/", DisplayName = "Escaped quotes between comments on one line")]
    [DataRow("MODEL A TRANSLATION OF B ", DisplayName = "Headers without an end")]
    [DataRow("MODEL A TRANSLATION OF B [ \"\" ", DisplayName = "Versions without a closing bracket")]
    [DataRow("/**/\"\"////!!\n\"\\\"\n", DisplayName = "Many short comments and strings")]
    public void ReadsLargeBrokenFileInLinearTime(string unit)
    {
        var content = string.Concat(Enumerable.Repeat(unit, 1_000_000 / unit.Length));

        TranslationDeclarations.FindOriginals(content);
    }

    private static void AssertOriginals(string content, params (string Model, string Original, string? Version)[] expected)
    {
        var originals = TranslationDeclarations.FindOriginals(content);
        CollectionAssert.AreEquivalent(expected, originals.Select(pair => (pair.Key, pair.Value.Name, pair.Value.Version)).ToArray());
    }
}
