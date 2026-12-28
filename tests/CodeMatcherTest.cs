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

    // A scan whose time grows with the square of the length takes minutes on these.
    [TestMethod]
    [Timeout(10_000)]
    [DataRow("BAG OF ", DisplayName = "One statement without an end")]
    [DataRow("BAG OF;", DisplayName = "Many statements")]
    [DataRow("/* BAG ", DisplayName = "Unterminated comments")]
    public void ReadsLargeFileInLinearTime(string unit)
    {
        Find(string.Concat(Enumerable.Repeat(unit, 1_000_000 / unit.Length)), "BAG OF", "\"BAG OF\"");
    }

    private static IReadOnlyList<CodeMatch> Find(string content, params string[] texts)
    {
        Assert.IsTrue(CodeSearchText.TryParseAll(texts, out var searchTexts));
        return CodeMatcher.FindMatches(content, searchTexts);
    }

    private static string TextsOf(string content, CodeMatch match)
    {
        return string.Join('|', match.Ranges.Select(range => content[range.Start..range.End]));
    }
}
