using System.Text;
using System.Text.Json;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;

// Chapter 4: an app with no user. The demo app runs the digest now, instead of waiting for the night, and shows what
// the digest did: its client credentials request, and its call to the Calendar API.
public static class Chapter4
{
    private const string DemoTraceHeader = "X-Demo-Trace";

    // changes: the endpoints that change something, behind the BFF's CSRF check.
    public static void MapChapter4(this RouteGroupBuilder bff, RouteGroupBuilder changes)
    {
        // The same as the dashboard's Send digest command, plus "send back what you did". The call itself isn't
        // recorded: it's not part of the story, the digest runs at night on its own.
        changes.MapPost("/ch4/digest", async (IConfiguration configuration, IHttpClientFactory httpClientFactory, HttpTrace trace) =>
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{configuration["services:digest:https:0"]}/send");
            request.Headers.Add(DemoTraceHeader, "1");

            using var response = await httpClientFactory.CreateClient().SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();
            RecordWhatTheDigestDid(response, trace);
            return Results.Ok(new { Status = (int)response.StatusCode, Body = body });
        });
    }

    private record DigestTraceEntry(string Title, string Method, string Url, string? Authorization, string? RequestBody,
        int Status, string? ResponseBody, string? Subscriber);

    private static void RecordWhatTheDigestDid(HttpResponseMessage response, HttpTrace trace)
    {
        if (!response.Headers.TryGetValues(DemoTraceHeader, out var values))
        {
            return;
        }
        var entries = JsonSerializer.Deserialize<List<DigestTraceEntry>>(
            Encoding.UTF8.GetString(Convert.FromBase64String(values.First())), JsonSerializerOptions.Web) ?? [];
        foreach (var entry in entries)
        {
            var headers = entry.Authorization is null
                ? new Dictionary<string, string>()
                : new Dictionary<string, string> { ["Authorization"] = entry.Authorization };
            // Whose day it was for: chapter 8 groups the requests by it. Not a real header, never shown.
            if (entry.Subscriber is not null)
            {
                headers["Subscriber"] = entry.Subscriber;
            }
            trace.Add(TraceKinds.InsideDigest, entry.Title, entry.Method, entry.Url, headers, entry.RequestBody,
                entry.Status, responseBody: entry.ResponseBody);
        }
        // Where the run ends: the digest's own answer, so the page knows which requests belong to which run.
        trace.Add(TraceKinds.DigestRun, "The digest's run", "POST", "/send", status: (int)response.StatusCode);
    }
}
