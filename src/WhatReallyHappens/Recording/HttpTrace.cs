using System.Text.RegularExpressions;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

// One request and its answer, as it went over the wire. Kind says who sent it: the browser (front channel),
// this backend (back channel), or a call to an API.
public record TraceEntry(
    long Id,
    DateTimeOffset Time,
    string Kind,
    string Title,
    string Method,
    string Url,
    IReadOnlyDictionary<string, string> RequestHeaders,
    string? RequestBody,
    int? Status,
    IReadOnlyDictionary<string, string> ResponseHeaders,
    string? ResponseBody);

public static class TraceKinds
{
    public const string Browser = "browser";       // a redirect the browser follows, to or from Entra
    public const string Backchannel = "backchannel"; // this backend talking to Entra: tokens, metadata, keys
    public const string Api = "api";               // this backend calling an API with a token
    public const string InsideApi = "inside-api";  // what an API did while answering (sent back in X-Demo-Trace)
    public const string InsideDigest = "inside-digest"; // what the digest did during a run (sent back in X-Demo-Trace)
    public const string DigestRun = "digest-run";  // the end of a digest run, with its status
    public const string Chain = "chain";           // chapter 9: the managed identity's token, used as a credential
    public const string ChainRun = "chain-run";    // the end of a chapter 9 try, with its status
}

// Everything recorded since the last Clear. One presenter, one screen, so one list for the whole app.
public sealed partial class HttpTrace
{
    private const int MaxEntries = 200;
    private readonly List<TraceEntry> _entries = [];
    private readonly Lock _lock = new();
    private long _nextId = 1;

    public void Add(string kind, string title, string method, string url,
        IReadOnlyDictionary<string, string>? requestHeaders = null, string? requestBody = null,
        int? status = null, IReadOnlyDictionary<string, string>? responseHeaders = null, string? responseBody = null)
    {
        lock (_lock)
        {
            _entries.Add(new TraceEntry(_nextId++, DateTimeOffset.UtcNow, kind, title, method, url,
                requestHeaders ?? new Dictionary<string, string>(), Mask(requestBody),
                status, responseHeaders ?? new Dictionary<string, string>(), responseBody));
            if (_entries.Count > MaxEntries)
            {
                _entries.RemoveAt(0);
            }
        }
    }

    public IReadOnlyList<TraceEntry> Since(long afterId)
    {
        lock (_lock)
        {
            return _entries.Where(entry => entry.Id > afterId).ToList();
        }
    }

    public void Clear()
    {
        lock (_lock)
        {
            _entries.Clear();
        }
    }

    // A client secret on a projector is a client secret on someone's phone. Show that it's there, not what it is.
    private static string? Mask(string? body) =>
        body is null ? null : ClientSecret().Replace(body, match => $"{match.Groups[1].Value}{Shorten(match.Groups[2].Value)}");

    private static string Shorten(string secret) => secret.Length <= 4 ? "…" : $"{secret[..4]}…(hidden)";

    [GeneratedRegex("(client_secret=)([^&]+)")]
    private static partial Regex ClientSecret();
}
