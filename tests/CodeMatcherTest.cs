using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Search;

namespace ModelRepoBrowser;

[TestClass]
public class CodeMatcherTest
{
    [TestMethod]
    [DataRow("CONSTRAINT a => b;", "CONSTRAINT|=>", DisplayName = "One line")]
    [DataRow("CONSTRAINT\r\n  a\r\n  => b;", "CONSTRAINT|=>", DisplayName = "Several lines")]
    [DataRow("x => CONSTRAINT;", "=>|CONSTRAINT", DisplayName = "Other order")]
    [DataRow("CONSTRAINT a == \"b;c\" => d;", "CONSTRAINT|=>", DisplayName = "Semicolon in a string")]
    [DataRow("CONSTRAINT a !! b;\n => d;", "CONSTRAINT|=>", DisplayName = "Semicolon in a comment")]
    [DataRow("CONSTRAINT a => b", "CONSTRAINT|=>", DisplayName = "Last statement without a semicolon")]
    public void FindsTermsInTheSameStatement(string content, string expected)
    {
        var match = Find(content, "CONSTRAINT =>").Single();
        Assert.AreEqual(expected, TextsOf(content, match));
    }

    [TestMethod]
    [DataRow("CONSTRAINT a; b => c;", DisplayName = "Different statements")]
    [DataRow("CONSTRAINT a; !! => b", DisplayName = "Line comment")]
    [DataRow("CONSTRAINT a /* => */;", DisplayName = "Block comment")]
    [DataRow("!!@ CONSTRAINT => b\nx;", DisplayName = "Meta attribute")]
    [DataRow("CONSTRAINT a == \"=>\";", DisplayName = "String")]
    [DataRow("", DisplayName = "Empty")]
    public void FindsNothing(string content)
    {
        Assert.IsEmpty(Find(content, "CONSTRAINT =>"));
    }

    [TestMethod]
    public void ReturnsEachStatementOnceInTheOrderOfTheFile()
    {
        const string content = "a : BAG OF b; c : 1 .. 2 [Units.m]; d : BAG OF e [Units.m]; f;";

        var matches = Find(content, "[Units", "BAG OF");

        CollectionAssert.AreEqual(
            new[] { "BAG|OF", "[Units", "BAG|OF|[Units" },
            matches.Select(match => TextsOf(content, match)).ToArray());
    }

    [TestMethod]
    public void MergesOverlappingRanges()
    {
        const string content = "SET CONSTRAINT a;";
        Assert.AreEqual("SET CONSTRAINT", TextsOf(content, Find(content, "\"SET CONSTRAINT\"", "CONSTRAINT").Single()));
    }

    [TestMethod]
    public void EndsWithTheStatement()
    {
        Assert.AreEqual("a : BAG;".Length, Find("a : BAG; b;", "BAG").Single().End);
        Assert.AreEqual("a : BAG".Length, Find("a : BAG \n !! b", "BAG").Single().End);
    }

    [TestMethod]
    public void TermMayIncludeTheSemicolon()
    {
        Assert.HasCount(1, Find("a : 1 [Units.m]; b;", "[Units.m];"));
    }

    [TestMethod]
    public void TermDoesNotCrossASemicolon()
    {
        Assert.IsEmpty(Find("a; b", "\"a; b\""));
    }

    // A scan whose time grows with the square of the length takes minutes on these.
    [TestMethod]
    [Timeout(10_000)]
    [DataRow("BAG OF ", 2, DisplayName = "One statement without an end")]
    [DataRow("BAG OF;", 142_858, DisplayName = "Many statements")]
    [DataRow("/* BAG ", 1, DisplayName = "Unterminated comments")]
    public void ReadsLargeFileInLinearTime(string unit, int expectedCount)
    {
        var content = "BAG OF;" + string.Concat(Enumerable.Repeat(unit, 1_000_000 / unit.Length));

        Assert.HasCount(expectedCount, Find(content, "BAG OF", "\"BAG OF\""));
    }

    // Keeping the occurrences of every term of every search text takes hundreds of megabytes on this.
    [TestMethod]
    [Timeout(10_000)]
    public void ReadsManyTermsAtTheSamePlacesWithoutKeepingThemApart()
    {
        var statement = string.Concat(Enumerable.Repeat("bags ", 199)) + "bag;";
        var content = string.Concat(Enumerable.Repeat(statement, 1_000_000 / statement.Length));
        var texts = Enumerable.Repeat("bags bag ags ba ag gs b a g s", CodeSearchText.MaxCount).ToArray();

        var matches = Find(content, texts);

        Assert.HasCount(1_000_000 / statement.Length, matches);
        Assert.HasCount(200, matches[0].Ranges);
    }

    [TestMethod]
    public void StopsWhenCancelled()
    {
        Assert.IsTrue(CodeSearchText.TryParseAll(new[] { "BAG" }, out var searchTexts));

        Assert.ThrowsExactly<OperationCanceledException>(() => CodeMatcher.FindMatches("a : BAG;", searchTexts, new CancellationToken(canceled: true)));
    }

    private static IReadOnlyList<CodeMatch> Find(string content, params string[] texts)
    {
        Assert.IsTrue(CodeSearchText.TryParseAll(texts, out var searchTexts));
        return CodeMatcher.FindMatches(content, searchTexts, CancellationToken.None);
    }

    private static string TextsOf(string content, CodeMatch match)
    {
        return string.Join('|', match.Ranges.Select(range => content[range.Start..range.End]));
    }
}
