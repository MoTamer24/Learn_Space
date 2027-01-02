using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;

namespace LearnSpace.Api.Common.Storage;

public record ExtractionResult(string? Text, bool Supported, string? Error);

/// Extracts slide/material text once at upload so question generation reads
/// stored text. Office Open XML (docx/pptx/xlsx) is a zip of XML — text nodes
/// are read directly, no extra dependency. PDF gets a best-effort literal
/// string extraction; scanned/image PDFs will yield little and are reported.
public static class TextExtractor
{
    private const int MaxChars = 200_000;

    public static ExtractionResult Extract(byte[] bytes, string fileName)
    {
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        try
        {
            return ext switch
            {
                ".txt" or ".md" => Ok(Encoding.UTF8.GetString(bytes)),
                ".docx" or ".pptx" or ".xlsx" => Ok(ExtractOfficeXml(bytes)),
                ".pdf" => Ok(ExtractPdf(bytes)),
                _ => new ExtractionResult(null, false,
                    $"Text extraction is not supported for '{ext}' files yet. Upload .pptx, .docx, .pdf or .txt slides for AI question generation.")
            };
        }
        catch (Exception ex)
        {
            return new ExtractionResult(null, true, $"Extraction failed: {ex.GetType().Name}");
        }
    }

    private static ExtractionResult Ok(string text)
    {
        // PostgreSQL text cannot contain NUL (0x00) or most control chars;
        // PDF literal extraction regularly produces them. Strip before save.
        text = Regex.Replace(text, "[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]", " ");
        text = Regex.Replace(text, @"[ \t]+", " ").Trim();
        if (text.Length > MaxChars) text = text[..MaxChars];
        return text.Length == 0
            ? new ExtractionResult(null, true, "No readable text was found in this file.")
            : new ExtractionResult(text, true, null);
    }

    private static string ExtractOfficeXml(byte[] bytes)
    {
        using var zip = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
        var sb = new StringBuilder();
        foreach (var entry in zip.Entries
                     .Where(e => e.FullName.EndsWith(".xml", StringComparison.OrdinalIgnoreCase))
                     .OrderBy(e => e.FullName))
        {
            // Slides, document body and shared strings carry the text.
            if (!entry.FullName.Contains("slides/slide") &&
                !entry.FullName.Contains("word/document") &&
                !entry.FullName.Contains("sharedStrings") &&
                !entry.FullName.Contains("notesSlide"))
                continue;
            using var stream = entry.Open();
            using var reader = new StreamReader(stream);
            var xml = reader.ReadToEnd();
            IEnumerable<string> texts;
            try
            {
                var doc = XDocument.Parse(xml);
                texts = doc.Descendants()
                    .Where(e => e.Name.LocalName == "t")
                    .Select(e => e.Value.Trim())
                    .Where(v => v.Length > 0);
            }
            catch
            {
                texts = Regex.Matches(xml, @"<(?:\w+:)?t[^>]*>(.*?)</(?:\w+:)?t>", RegexOptions.Singleline)
                    .Select(m => System.Net.WebUtility.HtmlDecode(m.Groups[1].Value).Trim())
                    .Where(v => v.Length > 0);
            }
            var joined = string.Join(" ", texts);
            if (joined.Length > 0) sb.AppendLine(joined);
        }
        return sb.ToString();
    }

    private static string ExtractPdf(byte[] bytes)
    {
        var raw = Encoding.Latin1.GetString(bytes);
        var sb = new StringBuilder();
        // Decompress Flate streams, then pull literal (text) Tj / TJ strings.
        foreach (Match streamMatch in Regex.Matches(raw, @"stream\r?\n(.*?)\r?\nendstream", RegexOptions.Singleline))
        {
            var chunk = streamMatch.Groups[1].Value;
            string content;
            try
            {
                using var input = new MemoryStream(Encoding.Latin1.GetBytes(chunk));
                using var zlib = new ZLibStream(input, CompressionMode.Decompress);
                using var reader = new StreamReader(zlib, Encoding.Latin1);
                content = reader.ReadToEnd();
            }
            catch { content = chunk; }
            foreach (Match textMatch in Regex.Matches(content, @"\((?:\\.|[^()\\])*\)\s*(?:Tj|')"))
                sb.Append(UnescapePdf(textMatch.Value)).Append(' ');
            foreach (Match arrayMatch in Regex.Matches(content, @"\[(.*?)\]\s*TJ", RegexOptions.Singleline))
                foreach (Match part in Regex.Matches(arrayMatch.Groups[1].Value, @"\((?:\\.|[^()\\])*\)"))
                    sb.Append(UnescapePdf(part.Value));
            sb.AppendLine();
        }
        return sb.ToString();
    }

    private static string UnescapePdf(string literal)
    {
        var inner = literal.Trim();
        var start = inner.IndexOf('(');
        var end = inner.LastIndexOf(')');
        if (start < 0 || end <= start) return "";
        inner = inner[(start + 1)..end];
        return inner.Replace("\\(", "(").Replace("\\)", ")").Replace("\\\\", "\\")
            .Replace("\\n", " ").Replace("\\r", " ");
    }
}
