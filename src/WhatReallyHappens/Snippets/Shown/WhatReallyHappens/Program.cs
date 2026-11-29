// Not compiled. Shown on the Code tabs as src/WhatReallyHappens/Program.cs: how you'd write each call yourself.
// The demo's own endpoints (Chapters/) do the same, plus recording every request for the screen.

#region snippet: Chapter 1: the profile picture, with the id_token
// The profile picture from Microsoft Graph, with the id_token Login got.
app.MapGet("/photo", async (HttpContext context, HttpClient http) =>
{
    var idToken = await context.GetTokenAsync("id_token");

    using var request = new HttpRequestMessage(HttpMethod.Get, "https://graph.microsoft.com/v1.0/me/photo/$value");
    request.Headers.Authorization = new("Bearer", idToken);

    var response = await http.SendAsync(request);
    return Results.Stream(await response.Content.ReadAsStreamAsync(), "image/jpeg");
});
#endregion

#region snippet: Chapter 1: the profile picture, with the access token
// The profile picture from Microsoft Graph, with the access token Login got.
app.MapGet("/photo", async (HttpContext context, HttpClient http) =>
{
    var accessToken = await context.GetTokenAsync("access_token");

    using var request = new HttpRequestMessage(HttpMethod.Get, "https://graph.microsoft.com/v1.0/me/photo/$value");
    request.Headers.Authorization = new("Bearer", accessToken);

    var response = await http.SendAsync(request);
    return Results.Stream(await response.Content.ReadAsStreamAsync(), "image/jpeg");
});
#endregion

#region snippet: Chapter 2: swapping the refresh token
// The refresh token, swapped for an access token for our own API: a different scope than Login asked for.
app.MapPost("/api-token", async (HttpContext context, HttpClient http) =>
{
    var refreshToken = await context.GetTokenAsync("refresh_token");

    var response = await http.PostAsync(
        "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
        new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = builder.Configuration["Entra:ClientId"]!,
            ["client_secret"] = builder.Configuration["Entra:ClientSecret"]!,
            ["grant_type"] = "refresh_token",
            ["refresh_token"] = refreshToken!,
            ["scope"] = "api://kickassdev.se/calendar/KickAssCalendar.Read",
        }));

    var tokens = await response.Content.ReadFromJsonAsync<JsonElement>();
    return tokens.GetProperty("access_token").GetString();
});
#endregion

#region snippet: Chapter 2: swapping the refresh token, IdentityModel
// The same swap with Duende.IdentityModel: RequestRefreshTokenAsync builds the form post.
app.MapPost("/api-token", async (HttpContext context, HttpClient http) =>
{
    var refreshToken = await context.GetTokenAsync("refresh_token");

    var response = await http.RequestRefreshTokenAsync(new RefreshTokenRequest
    {
        Address = "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
        ClientId = builder.Configuration["Entra:ClientId"]!,
        ClientSecret = builder.Configuration["Entra:ClientSecret"],
        RefreshToken = refreshToken!,
        Scope = "api://kickassdev.se/calendar/KickAssCalendar.Read",
    });

    return response.AccessToken;
});
#endregion

#region snippet: Chapter 2: swapping the refresh token, Microsoft.Identity.Web
// The same swap with Microsoft.Identity.Web. You never see the refresh token: MSAL keeps it in the token cache and
// uses it when you ask for a token for another scope. Needs, in Program.cs:
//
//   builder.Services.AddAuthentication(OpenIdConnectDefaults.AuthenticationScheme)
//       .AddMicrosoftIdentityWebApp(builder.Configuration.GetSection("Entra"))
//       .**EnableTokenAcquisitionToCallDownstreamApi**()
//       .**AddInMemoryTokenCaches**();

app.MapPost("/api-token", async (ITokenAcquisition tokenAcquisition) =>
    await tokenAcquisition.GetAccessTokenForUserAsync(["api://kickassdev.se/calendar/KickAssCalendar.Read"]));
#endregion

#region snippet: Chapter 2: calling the API
// Our own API, with the access token that's for it.
app.MapGet("/me", async (HttpClient http, string apiToken) =>
{
    using var request = new HttpRequestMessage(HttpMethod.Get, "https://<Calendar API>/me");
    request.Headers.Authorization = new("Bearer", apiToken);

    var response = await http.SendAsync(request);
    return await response.Content.ReadAsStringAsync();
});
#endregion

#region snippet: Chapter 3: Login with Graph's .default
// The access token is for one API: Graph. The consent is for everything: .default on any API asks for every
// permission the web's registration lists, on every API (KickAssCalendar.Read on ours), plus what those APIs need
// downstream when they list the web in knownClientApplications (Calendars.Read on Graph, for our API).
options.Scope.Add("offline_access");
options.Scope.Add("https://graph.microsoft.com/.default");

// Consent already given for some of it (User.Read)? Then Entra doesn't ask again. This asks anyway:
options.Prompt = "consent";
#endregion
