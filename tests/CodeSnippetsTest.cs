using Microsoft.VisualStudio.TestTools.UnitTesting;
using ModelRepoBrowser.Models;
using ModelRepoBrowser.Search;

namespace ModelRepoBrowser;

[TestClass]
public class CodeSnippetsTest
{
    [TestMethod]
    [DataRow("\n", DisplayName = "Unix line breaks")]
    [DataRow("\r\n", DisplayName = "Windows line breaks")]
    public void ShowsTheStatementFromItsFirstTerm(string lineBreak)
    {
        var content = string.Join(lineBreak, "CLASS A =", "    MANDATORY CONSTRAINT C1:", "      a => b;", "END A;");

        var snippet = SnippetOf(content, "CONSTRAINT =>");

        Assert.AreEqual(2, snippet.StartLine);
        Assert.AreEqual("MANDATORY CONSTRAINT C1:\n  a => b;", snippet.Code);
        Assert.IsFalse(snippet.IsTruncated);
        AssertRanges(snippet, new CodeLineRange(2, 10, 10), new CodeLineRange(3, 4, 2));
    }

    [TestMethod]
    public void KeepsCommentsAndStringsInTheCode()
    {
        Assert.AreEqual("a : BAG /* b */ OF \"c\"; !! d", SnippetOf("a : BAG /* b */ OF \"c\"; !! d", "BAG").Code);
    }

    [TestMethod]
    public void ShowsAtMostFiveLines()
    {
        var snippet = SnippetOf("BAG\n1\n2\n3\n4\nOF;", "BAG OF");

        Assert.AreEqual("BAG\n1\n2\n3\n4", snippet.Code);
        Assert.IsTrue(snippet.IsTruncated);
        AssertRanges(snippet, new CodeLineRange(1, 0, 3));
    }

    [TestMethod]
    public void ShowsAtMostFiveHundredCharacters()
    {
        var snippet = SnippetOf($"BAG {new string('a', 600)} OF;", "BAG OF");

        Assert.AreEqual(500, snippet.Code.Length);
        Assert.IsTrue(snippet.IsTruncated);
        AssertRanges(snippet, new CodeLineRange(1, 0, 3));
    }

    [TestMethod]
    public void SplitsPhraseAcrossLinesIntoOneRangePerLine()
    {
        AssertRanges(SnippetOf("SET\n  CONSTRAINT a;", "\"SET CONSTRAINT\""), new CodeLineRange(1, 0, 3), new CodeLineRange(2, 2, 10));
    }

    [TestMethod]
    public void EndsTheRangesOfAPhraseWithTheirLines()
    {
        AssertRanges(SnippetOf("SET  \r\n  CONSTRAINT a;", "\"SET CONSTRAINT\""), new CodeLineRange(1, 0, 3), new CodeLineRange(2, 2, 10));
    }

    // Copying the line for every range or every match takes minutes on these.
    [TestMethod]
    [Timeout(10_000)]
    public void ReadsVeryManyRangesOnOneVeryLongLine()
    {
        var content = string.Concat(Enumerable.Repeat("BAG ", 250_000)) + "\n";
        var match = MatchesOf(content, "BAG")[0];
        var lines = new CodeLines(content);

        var snippet = CodeSnippets.Create(lines, match);
        var ranges = lines.RangesOf(match);

        Assert.AreEqual(500, snippet.Code.Length);
        Assert.IsTrue(snippet.IsTruncated);
        Assert.AreEqual(125, snippet.Ranges.Count);
        Assert.AreEqual(250_000, ranges.Count);
        Assert.AreEqual(new CodeLineRange(1, 999_996, 3), ranges[^1]);
    }

    [TestMethod]
    [Timeout(10_000)]
    public void CutsVeryManySnippetsOutOfOneVeryLongLine()
    {
        var content = string.Concat(Enumerable.Repeat("BAG;", 100_000)) + "\n";
        var lines = new CodeLines(content);

        var snippets = MatchesOf(content, "BAG").Select(match => CodeSnippets.Create(lines, match)).ToList();

        Assert.AreEqual(100_000, snippets.Count);
    }

    [TestMethod]
    [Timeout(10_000)]
    public void CutsVeryManySnippetsOutOfOneLineWithVeryLongWhitespace()
    {
        var whitespace = new string(' ', 500_000);
        var content = whitespace + string.Concat(Enumerable.Repeat("BAG;", 100_000)) + whitespace + "\n";
        var lines = new CodeLines(content);

        var snippets = MatchesOf(content, "BAG").Select(match => CodeSnippets.Create(lines, match)).ToList();

        Assert.AreEqual(100_000, snippets.Count);
    }

    private static CodeSnippet SnippetOf(string content, string text)
    {
        return CodeSnippets.Create(new CodeLines(content), MatchesOf(content, text)[0]);
    }

    private static IReadOnlyList<CodeMatch> MatchesOf(string content, string text)
    {
        Assert.IsTrue(CodeSearchText.TryParseAll(new[] { text }, out var searchTexts));
        return CodeMatcher.FindMatches(content, searchTexts);
    }

    private static void AssertRanges(CodeSnippet snippet, params CodeLineRange[] expected)
    {
        CollectionAssert.AreEqual(expected, snippet.Ranges.ToArray());
    }
}
