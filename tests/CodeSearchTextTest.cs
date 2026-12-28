using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Search;

namespace ModelRepoBrowser;

[TestClass]
public class CodeSearchTextTest
{
    [TestMethod]
    [DataRow("CONSTRAINT =>", new[] { "CONSTRAINT", "=>" }, DisplayName = "Words")]
    [DataRow("  BAG \t OF ", new[] { "BAG", "OF" }, DisplayName = "Extra whitespace")]
    [DataRow("\"BAG OF\" Art", new[] { "BAG OF", "Art" }, DisplayName = "Phrase")]
    [DataRow("BAG \"OF", new[] { "BAG", "OF" }, DisplayName = "Quote without a partner")]
    [DataRow("OF OF", new[] { "OF" }, DisplayName = "Repeated term")]
    [DataRow("Set SET", new[] { "Set", "SET" }, DisplayName = "Case matters for keywords")]
    [DataRow("a1 a2 a3 a4 a5 a6 a7 a8 a9 b1 b2", new[] { "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "b1" }, DisplayName = "At most ten terms")]
    public void SplitsIntoTerms(string input, string[] expected)
    {
        CollectionAssert.AreEqual(expected, Parse(input).Terms.Select(term => term.Text).ToArray());
    }

    [TestMethod]
    [DataRow("BAG", "x : BAG OF y;", true, DisplayName = "Keyword as a whole word")]
    [DataRow("BAG", "x : BAGGER;", false, DisplayName = "Keyword as a part of a word")]
    [DataRow("BAG", "x : bag;", false, DisplayName = "Keyword in lower case")]
    [DataRow("UNIT", "x : 1 .. 2 [Units.m];", false, DisplayName = "Keyword in another word")]
    [DataRow("unit", "x : 1 .. 2 [Units.m];", true, DisplayName = "Lower case input ignores case")]
    [DataRow("catalogueobjects", "x : CatalogueObjects_V1.Item;", true, DisplayName = "Part of a name")]
    [DataRow("[Units", "x : 1 .. 2 [Units.m];", true, DisplayName = "Bracket")]
    [DataRow("x.y", "xay", false, DisplayName = "Dot is literal")]
    [DataRow("50%", "CONSTRAINT >= 50% a;", true, DisplayName = "Percent sign")]
    [DataRow("TEXT*20", "x : TEXT*20;", true, DisplayName = "Keyword next to a sign")]
    [DataRow("TEXT*20", "x : MTEXT*20;", false, DisplayName = "Keyword boundary next to a sign")]
    [DataRow("\"SET CONSTRAINT\"", "SET\r\n  CONSTRAINT a;", true, DisplayName = "Phrase across lines")]
    [DataRow("\"SET CONSTRAINT\"", "CONSTRAINT SET", false, DisplayName = "Phrase keeps its order")]
    public void TermMatchesCode(string input, string code, bool expected)
    {
        Assert.AreEqual(expected, Parse(input).Terms.Single().Pattern.IsMatch(code));
    }

    [TestMethod]
    public void GivesTermsThatDifferOnlyInIgnoredCaseTheSamePattern()
    {
        Assert.AreEqual(PatternOf("catalogueobjects"), PatternOf("CatalogueObjects"));
        Assert.AreNotEqual(PatternOf("set"), PatternOf("SET"));

        static string PatternOf(string input) => Parse(input).Terms.Single().Pattern.ToString();
    }

    [TestMethod]
    [DataRow(null, DisplayName = "Null")]
    [DataRow("", DisplayName = "Empty")]
    [DataRow(" a ", DisplayName = "One character")]
    [DataRow("\"\"", DisplayName = "Quotes only")]
    [DataRow("a\0b", DisplayName = "Null character, which PostgreSQL rejects")]
    public void RejectsInvalidText(string? input)
    {
        Assert.IsFalse(CodeSearchText.TryParseAll(new[] { "BAG", input }, out _));
    }

    [TestMethod]
    public void ChecksLengthAndCount()
    {
        Assert.IsFalse(CodeSearchText.TryParseAll(null, out _));
        Assert.IsFalse(CodeSearchText.TryParseAll(Array.Empty<string>(), out _));
        Assert.IsTrue(CodeSearchText.TryParseAll(new[] { new string('a', 200) }, out _));
        Assert.IsFalse(CodeSearchText.TryParseAll(new[] { new string('a', 201) }, out _));
        Assert.IsFalse(CodeSearchText.TryParseAll(new[] { new string('a', 100_000) }, out _));
        Assert.IsTrue(CodeSearchText.TryParseAll(Enumerable.Repeat("BAG", 20).ToArray(), out _));
        Assert.IsFalse(CodeSearchText.TryParseAll(Enumerable.Repeat("BAG", 21).ToArray(), out _));
    }

    [TestMethod]
    [Timeout(10_000)]
    public void ParsesTheCostliestInputQuickly()
    {
        var inputs = Enumerable.Range(0, CodeSearchText.MaxCount)
            .Select(text => string.Concat(Enumerable.Range(0x4E00 + (text * 200), 200).Select(code => (char)code)))
            .ToArray();

        Assert.IsTrue(CodeSearchText.TryParseAll(inputs, out _));
    }

    [TestMethod]
    [Timeout(10_000)]
    public void MatchesRepeatedWordsAcrossWhitespaceInLinearTime()
    {
        var pattern = Parse("\"a a a a a a a a a a b\"").Terms.Single().Pattern;
        var code = string.Concat(Enumerable.Repeat("a" + new string(' ', 999), 1_000));

        Assert.IsFalse(pattern.IsMatch(code));
    }

    private static CodeSearchText Parse(string input)
    {
        Assert.IsTrue(CodeSearchText.TryParseAll(new[] { input }, out var searchTexts));
        return searchTexts.Single();
    }
}
