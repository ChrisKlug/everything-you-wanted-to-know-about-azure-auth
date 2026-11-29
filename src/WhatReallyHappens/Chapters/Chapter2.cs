using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Extensions.Options;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;

// Chapter 2: one token, one audience. Login gets a refresh token, and the refresh token gets a token for our own API.
public static class Chapter2
{
    // The API's scope, as Damon creates it live: App ID URI plus the scope's name.
    public static string ApiScope(IConfiguration configuration) => $"{AppIdUri(configuration)}/KickAssCalendar.Read";

    public static string AppIdUri(IConfiguration configuration) =>
        configuration["CalendarApi:AppIdUri"] ?? "api://kickassdev.se/calendar";

    // Where the access token for the API is kept, next to the one Login got (which is for Graph).
    private const string ApiAccessToken = "api_access_token";

    // changes: the endpoints that change something, behind the BFF's CSRF check.
    public static void MapChapter2(this RouteGroupBuilder bff, RouteGroupBuilder changes)
    {
        // The refresh token request, as it will be sent. The secret is masked, like everywhere on screen.
        bff.MapGet("/ch2/refresh-preview", async (HttpContext context, IConfiguration configuration,
            IOptionsMonitor<OpenIdConnectOptions> monitor) =>
        {
            var refreshToken = await context.GetTokenAsync("refresh_token");
            if (refreshToken is null)
            {
                return Results.NoContent();
            }
            var options = monitor.Get(OpenIdConnectDefaults.AuthenticationScheme);
            var configurationDocument = await options.ConfigurationManager!.GetConfigurationAsync(context.RequestAborted);
            var body = string.Join("&", RefreshRequest(options, refreshToken, configuration).Select(parameter =>
                $"{parameter.Key}={Uri.EscapeDataString(parameter.Key == "client_secret" ? $"{parameter.Value[..4]}…(hidden)" : parameter.Value)}"));
            return Results.Ok(new { Url = configurationDocument.TokenEndpoint, Body = body });
        });

        // The refresh token, swapped for an access token for our own API. Entra lets a refresh token ask for a different
        // scope than the one it came with, as long as the user has consented to it.
        changes.MapPost("/ch2/refresh", async (HttpContext context, IConfiguration configuration,
            IOptionsMonitor<OpenIdConnectOptions> monitor) =>
        {
            var (status, _) = await SwapForApiTokenAsync(context, configuration, monitor.Get(OpenIdConnectDefaults.AuthenticationScheme));
            return status is null ? Results.BadRequest("No refresh token. Login with offline_access first.") : Results.Ok(new { Status = status });
        });

        // Our own API, with the access token that's for it.
        bff.MapGet("/ch2/api", async (HttpContext context, IConfiguration configuration, IHttpClientFactory httpClientFactory) =>
        {
            var token = await context.GetTokenAsync(ApiAccessToken);
            if (token is null)
            {
                return Results.BadRequest("No access token for the API yet. Swap the refresh token first.");
            }

            using var request = new HttpRequestMessage(HttpMethod.Get, $"{configuration["services:calendar-api:https:0"]}/me");
            request.Headers.Authorization = new("Bearer", token);
            request.Options.Set(RecordingHandler.Title, "The Calendar API, with the API's access token");

            using var response = await httpClientFactory.CreateClient(RecordingExtensions.ApiClient).SendAsync(request);
            return Results.Ok(new { Status = (int)response.StatusCode, Body = await response.Content.ReadAsStringAsync() });
        });

        // The API's address, for the request the page shows before it's sent.
        bff.MapGet("/ch2/api-url", (IConfiguration configuration) =>
            Results.Ok(new { Url = $"{configuration["services:calendar-api:https:0"]}/me" }));
    }

    // The swap itself, for chapter 2's button and for chapter 3 (where Login's token is for Graph, User.Read first).
    // The new access token is kept next to the Graph one, the new refresh token instead of the old one.
    // Status is null without a refresh token.
    public static async Task<(int? Status, string? AccessToken)> SwapForApiTokenAsync(HttpContext context,
        IConfiguration configuration, OpenIdConnectOptions options)
    {
        var signedIn = await context.AuthenticateAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        var refreshToken = signedIn.Properties?.GetTokenValue("refresh_token");
        if (!signedIn.Succeeded || refreshToken is null)
        {
            return (null, null);
        }

        var entra = await options.ConfigurationManager!.GetConfigurationAsync(context.RequestAborted);
        using var response = await options.Backchannel.PostAsync(entra.TokenEndpoint,
            new FormUrlEncodedContent(RefreshRequest(options, refreshToken, configuration)), context.RequestAborted);
        if (!response.IsSuccessStatusCode)
        {
            return ((int)response.StatusCode, null);
        }

        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(context.RequestAborted));
        var accessToken = json.RootElement.GetProperty("access_token").GetString()!;
        signedIn.Properties!.UpdateTokenValue("refresh_token", json.RootElement.GetProperty("refresh_token").GetString()!);
        var tokens = signedIn.Properties.GetTokens().Where(token => token.Name != ApiAccessToken).ToList();
        tokens.Add(new AuthenticationToken { Name = ApiAccessToken, Value = accessToken });
        signedIn.Properties.StoreTokens(tokens);
        await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, signedIn.Principal!, signedIn.Properties);
        return ((int)response.StatusCode, accessToken);
    }

    // grant_type=refresh_token, with the API's scope instead of the ones Login asked for.
    private static Dictionary<string, string> RefreshRequest(OpenIdConnectOptions options, string refreshToken,
        IConfiguration configuration) => new()
    {
        ["client_id"] = options.ClientId!,
        ["client_secret"] = options.ClientSecret!,
        ["grant_type"] = "refresh_token",
        ["refresh_token"] = refreshToken,
        ["scope"] = ApiScope(configuration),
    };
}
