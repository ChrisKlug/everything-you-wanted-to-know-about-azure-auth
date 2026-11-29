using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;

// Chapter 3: On-Behalf-Of. The demo app asks the Calendar API for the user's day, and shows what the API did to get it.
public static class Chapter3
{
    public static void MapChapter3(this RouteGroupBuilder bff)
    {
        bff.MapGet("/ch3/calendar-url", (IConfiguration configuration) =>
            Results.Ok(new { Url = $"{configuration["services:calendar-api:https:0"]}/calendar" }));

        // The user's day from the Calendar API, with a token for the API. The API sends back what it did (X-Demo-Trace),
        // and that goes on screen too.
        bff.MapGet("/ch3/calendar", async (HttpContext context, IConfiguration configuration,
            IHttpClientFactory httpClientFactory, HttpTrace trace, IOptionsMonitor<OpenIdConnectOptions> monitor) =>
        {
            var token = await ApiTokenAsync(context, configuration, monitor.Get(OpenIdConnectDefaults.AuthenticationScheme));
            if (token is null)
            {
                return Results.BadRequest("No access token for the API. Do chapter 2 first, or Login with the API's .default.");
            }

            using var request = new HttpRequestMessage(HttpMethod.Get, $"{configuration["services:calendar-api:https:0"]}/calendar");
            request.Headers.Authorization = new("Bearer", token);
            request.Headers.Add(DemoTraceHeader, "1");
            request.Options.Set(RecordingHandler.Title, "The calendar, from the Calendar API");

            using var response = await httpClientFactory.CreateClient(RecordingExtensions.ApiClient).SendAsync(request);
            RecordWhatTheApiDid(response, trace);
            return Results.Ok(new { Status = (int)response.StatusCode, Body = await response.Content.ReadAsStringAsync() });
        });
    }

    private const string DemoTraceHeader = "X-Demo-Trace";

    // A token for the API. Login's is for Graph (Graph's .default in chapter 3, User.Read in chapter 2), so a fresh one
    // from the refresh token, as in chapter 2: issued after the latest consent. Login's if it ever is for the API, and
    // chapter 2's as a last resort.
    private static async Task<string?> ApiTokenAsync(HttpContext context, IConfiguration configuration, OpenIdConnectOptions options)
    {
        var accessToken = await context.GetTokenAsync("access_token");
        if (accessToken is not null && IsForTheApi(accessToken, configuration))
        {
            return accessToken;
        }
        var (_, swapped) = await Chapter2.SwapForApiTokenAsync(context, configuration, options);
        return swapped ?? await context.GetTokenAsync("api_access_token");
    }

    private static bool IsForTheApi(string token, IConfiguration configuration)
    {
        try
        {
            var audiences = new JsonWebToken(token).Audiences;
            return audiences.Any(audience => audience == configuration["CalendarApi:ClientId"] || audience == Chapter2.AppIdUri(configuration));
        }
        catch (ArgumentException)
        {
            return false;
        }
    }

    private record ApiTraceEntry(string Title, string Method, string Url, string? Authorization, string? RequestBody,
        int Status, string? ResponseBody);

    private static void RecordWhatTheApiDid(HttpResponseMessage response, HttpTrace trace)
    {
        if (!response.Headers.TryGetValues(DemoTraceHeader, out var values))
        {
            return;
        }
        var entries = JsonSerializer.Deserialize<List<ApiTraceEntry>>(
            Encoding.UTF8.GetString(Convert.FromBase64String(values.First())), JsonSerializerOptions.Web) ?? [];
        foreach (var entry in entries)
        {
            var headers = entry.Authorization is null
                ? new Dictionary<string, string>()
                : new Dictionary<string, string> { ["Authorization"] = entry.Authorization };
            trace.Add(TraceKinds.InsideApi, entry.Title, entry.Method, entry.Url, headers, entry.RequestBody,
                entry.Status, responseBody: entry.ResponseBody);
        }
    }
}
