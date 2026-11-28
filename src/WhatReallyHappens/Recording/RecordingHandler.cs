using System.Net.Http.Headers;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

// Sits in front of an HttpClient and writes each request and response to the trace, bodies included.
public sealed class RecordingHandler(HttpTrace trace, string kind) : DelegatingHandler
{
    // What the request is called on screen, when the caller knows better than the URL.
    public static readonly HttpRequestOptionsKey<string> Title = new("demo.title");

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var requestBody = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
        var response = await base.SendAsync(request, cancellationToken);

        // Buffer the body so the caller can still read it.
        await response.Content.LoadIntoBufferAsync(cancellationToken);
        var responseBody = await BodyAsync(response.Content, cancellationToken);

        var title = request.Options.TryGetValue(Title, out var given) ? given : TitleFor(request);
        trace.Add(kind, title, request.Method.Method, request.RequestUri!.ToString(),
            Headers(request.Headers, request.Content?.Headers), requestBody,
            (int)response.StatusCode, Headers(response.Headers, response.Content.Headers), responseBody);
        return response;
    }

    // A picture is bytes, not text. Say what it is instead.
    private static async Task<string> BodyAsync(HttpContent content, CancellationToken cancellationToken)
    {
        var type = content.Headers.ContentType?.MediaType;
        if (type is not null && (type.StartsWith("image/") || type == "application/octet-stream"))
        {
            var bytes = await content.ReadAsByteArrayAsync(cancellationToken);
            return $"({type}, {bytes.Length:N0} bytes)";
        }
        return await content.ReadAsStringAsync(cancellationToken);
    }

    private static string TitleFor(HttpRequestMessage request)
    {
        var path = request.RequestUri!.AbsolutePath;
        return path switch
        {
            _ when path.EndsWith("/oauth2/v2.0/token") => "The backend asks Entra for tokens",
            _ when path.EndsWith("/.well-known/openid-configuration") => "Where Entra keeps everything",
            _ when path.EndsWith("/discovery/v2.0/keys") => "Entra's signing keys",
            _ => $"{request.Method} {request.RequestUri.Host}{path}",
        };
    }

    // The bearer token is the point of most of these requests, so it stays. Secrets in bodies are masked by HttpTrace.
    private static Dictionary<string, string> Headers(HttpHeaders headers, HttpContentHeaders? contentHeaders) =>
        headers.Concat(contentHeaders ?? Enumerable.Empty<KeyValuePair<string, IEnumerable<string>>>())
            .ToDictionary(header => header.Key, header => string.Join(", ", header.Value));
}
