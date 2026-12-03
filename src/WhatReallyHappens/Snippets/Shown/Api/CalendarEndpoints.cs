// Not compiled. Shown on chapter 3's Code tabs as src/Api/CalendarEndpoints.cs: how the Calendar API gets a token for
// Graph, written the way you'd write it yourself.

#region snippet: Chapter 3: forwarding the token
// The user's day from Graph, with the token the caller sent us. Graph says 401: that token's aud is this API.
app.MapGet("/calendar", async (HttpContext context, HttpClient http) =>
{
    var callersToken = AuthenticationHeaderValue.Parse(context.Request.Headers.Authorization!).Parameter;

    using var request = new HttpRequestMessage(HttpMethod.Get, "https://graph.microsoft.com/v1.0/me/calendarView?...");
    request.Headers.Authorization = new("Bearer", callersToken);

    var response = await http.SendAsync(request);
    return await response.Content.ReadAsStringAsync();
}).RequireAuthorization("ReadCalendar");
#endregion

#region snippet: Chapter 3: On-Behalf-Of
// The caller's token, traded for a token for Graph, as the same user. Then the user's day from Graph.
app.MapGet("/calendar", async (HttpContext context, HttpClient http) =>
{
    var callersToken = AuthenticationHeaderValue.Parse(context.Request.Headers.Authorization!).Parameter;

    var tokenResponse = await http.PostAsync(
        "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
        new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "urn:ietf:params:oauth:grant-type:jwt-bearer",
            ["client_id"] = builder.Configuration["Entra:ClientId"]!,
            ["client_secret"] = builder.Configuration["Entra:ClientSecret"]!,
            ["assertion"] = callersToken!,
            ["requested_token_use"] = "on_behalf_of",
            ["scope"] = "https://graph.microsoft.com/Calendars.Read",
        }));
    var graphToken = (await tokenResponse.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("access_token").GetString();

    using var request = new HttpRequestMessage(HttpMethod.Get, "https://graph.microsoft.com/v1.0/me/calendarView?...");
    request.Headers.Authorization = new("Bearer", graphToken);

    var response = await http.SendAsync(request);
    return await response.Content.ReadAsStringAsync();
}).RequireAuthorization("ReadCalendar");
#endregion

#region snippet: Chapter 3: On-Behalf-Of, IdentityModel
// The same with Duende.IdentityModel. It has no On-Behalf-Of helper, so it's the generic token request with the
// jwt-bearer grant and Entra's own parameters.
app.MapGet("/calendar", async (HttpContext context, HttpClient http) =>
{
    var callersToken = AuthenticationHeaderValue.Parse(context.Request.Headers.Authorization!).Parameter;

    var tokenResponse = await http.**RequestTokenAsync**(new TokenRequest
    {
        Address = "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
        GrantType = OidcConstants.GrantTypes.JwtBearer,
        ClientId = builder.Configuration["Entra:ClientId"]!,
        ClientSecret = builder.Configuration["Entra:ClientSecret"],
        Parameters =
        {
            { "assertion", callersToken! },
            { "requested_token_use", "on_behalf_of" },
            { "scope", "https://graph.microsoft.com/Calendars.Read" },
        },
    });

    using var request = new HttpRequestMessage(HttpMethod.Get, "https://graph.microsoft.com/v1.0/me/calendarView?...");
    request.Headers.Authorization = new("Bearer", tokenResponse.AccessToken);

    var response = await http.SendAsync(request);
    return await response.Content.ReadAsStringAsync();
}).RequireAuthorization("ReadCalendar");
#endregion

#region snippet: Chapter 3: On-Behalf-Of, Microsoft.Identity.Web
// The same with Microsoft.Identity.Web. In an API, a token "for the user" is On-Behalf-Of the caller. Needs, in
// Program.cs:
//
//   builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
//       .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("Entra"))
//       .**EnableTokenAcquisitionToCallDownstreamApi**()
//       .**AddInMemoryTokenCaches**();

app.MapGet("/calendar", async (ITokenAcquisition tokenAcquisition, HttpClient http) =>
{
    var graphToken = await tokenAcquisition.GetAccessTokenForUserAsync(["https://graph.microsoft.com/Calendars.Read"]);

    using var request = new HttpRequestMessage(HttpMethod.Get, "https://graph.microsoft.com/v1.0/me/calendarView?...");
    request.Headers.Authorization = new("Bearer", graphToken);

    var response = await http.SendAsync(request);
    return await response.Content.ReadAsStringAsync();
}).RequireAuthorization("ReadCalendar");
#endregion
