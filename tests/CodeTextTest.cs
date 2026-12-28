using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace ModelRepoBrowser;

[TestClass]
public class CodeTextTest
{
    [TestMethod]
    [DataRow("A \"b;c\" D", "A       D", DisplayName = "String")]
    [DataRow("A \"b\\\"c\" D", "A        D", DisplayName = "Escaped quote")]
    [DataRow("A !! b;\r\nC", "A      \r\nC", DisplayName = "Line comment, Windows line break")]
    [DataRow("A !!@ b=c\nD", "A        \nD", DisplayName = "Meta attribute")]
    [DataRow("A /* b\n ; */ C", "A     \n      C", DisplayName = "Block comment across lines")]
    [DataRow("A // b // C", "A         C", DisplayName = "Explanation")]
    [DataRow("A \"https://b\" C", "A             C", DisplayName = "Slashes in a string")]
    [DataRow("A !! \"b\nC", "A      \nC", DisplayName = "Quote in a comment")]
    [DataRow("A /* b", "A     ", DisplayName = "Unterminated block comment")]
    [DataRow("A \"b\nC", "A   \nC", DisplayName = "Unterminated string ends with its line")]
    [DataRow("A // b\nC", "A     \n ", DisplayName = "Unterminated explanation")]
    [DataRow("A => B;", "A => B;", DisplayName = "Code only")]
    [DataRow("", "", DisplayName = "Empty")]
    public void BlanksOutWhatIsNotCode(string content, string expected)
    {
        Assert.AreEqual(expected, CodeText.BlankNonCode(content));
    }
}
