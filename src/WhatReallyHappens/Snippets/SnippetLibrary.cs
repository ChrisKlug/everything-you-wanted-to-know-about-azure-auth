using System.Reflection;
using System.Text.RegularExpressions;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Snippets;

// A piece of this app's own code, for the snippet viewer. File is where it lives, so people can find it afterwards.
public record Snippet(string Name, string File, string Code);

// Reads the snippets out of the embedded source files. A snippet is everything between
// "#region snippet: <name>" and its "#endregion".
public sealed partial class SnippetLibrary
{
    private readonly Dictionary<string, Snippet> _snippets = new(StringComparer.OrdinalIgnoreCase);

    public SnippetLibrary()
    {
        var assembly = Assembly.GetExecutingAssembly();
        // This app's own code, and the hand-written snippets in Snippets/Shown, each with the file it stands for.
        var sources = new Dictionary<string, string> { ["snippets/"] = "src/WhatReallyHappens/", ["snippets-shown/"] = "src/" };
        foreach (var resource in assembly.GetManifestResourceNames())
        {
            var prefix = sources.Keys.FirstOrDefault(resource.StartsWith);
            if (prefix is null)
            {
                continue;
            }
            using var reader = new StreamReader(assembly.GetManifestResourceStream(resource)!);
            var file = $"{sources[prefix]}{resource[prefix.Length..].Replace('\\', '/')}";
            foreach (Match match in Region().Matches(reader.ReadToEnd()))
            {
                var name = match.Groups["name"].Value.Trim();
                _snippets[name] = new Snippet(name, file, Dedent(match.Groups["code"].Value));
            }
        }
    }

    public IEnumerable<string> Names => _snippets.Keys.Order();

    public Snippet? Find(string name) => _snippets.GetValueOrDefault(name);

    // Snippets are shown on their own, so the indentation they had in the file goes.
    private static string Dedent(string code)
    {
        var lines = code.Replace("\r\n", "\n").Trim('\n').Split('\n');
        var indent = lines.Where(line => line.Trim().Length > 0).Select(line => line.Length - line.TrimStart().Length).DefaultIfEmpty(0).Min();
        return string.Join('\n', lines.Select(line => line.Length >= indent ? line[indent..] : line.TrimStart()));
    }

    [GeneratedRegex(@"^[ \t]*#region snippet:(?<name>[^\r\n]+)\r?\n(?<code>.*?)^[ \t]*#endregion", RegexOptions.Multiline | RegexOptions.Singleline)]
    private static partial Regex Region();
}
