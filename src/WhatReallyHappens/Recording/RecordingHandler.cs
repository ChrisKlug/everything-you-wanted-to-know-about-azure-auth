using System.Net.Http.Headers;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

// Sits in front of an HttpClient and writes each request and response to the trace, bodies included.
public sealed class RecordingHandler(HttpTrace trace, string kind) : DelegatingHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var requestBody = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
        var response = await base.SendAsync(request, cancellationToken);

        // Buffer the body so the caller can still read it.
        await response.Content.LoadIntoBufferAsync(cancellationToken);
        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);

        trace.Add(kind, TitleFor(request), request.Method.Method, request.RequestUri!.ToString(),
            Headers(request.Headers, request.Content?.Headers), requestBody,
            (int)response.StatusCode, Headers(response.Headers, response.Content.Headers), responseBody);
        return response;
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

    private static Dictionary<string, string> Headers(HttpHeaders headers, HttpContentHeaders? contentHeaders) =>
        headers.Concat(contentHeaders ?? Enumerable.Empty<KeyValuePair<string, IEnumerable<string>>>())
            .ToDictionary(header => header.Key, header => string.Join(", ", header.Value));
}
