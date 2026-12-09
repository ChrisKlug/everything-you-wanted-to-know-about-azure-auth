// Not compiled. Shown on chapter 4's Code tabs as src/Digest/Digest.cs: how the digest gets a token for the Calendar
// API with nobody signed in, written the way you'd write it yourself.

#region snippet: Chapter 4: client credentials
// Nobody is signed in: the digest asks for a token as itself. Client credentials only take .default: everything an
// admin granted the app on that API.
var tokenResponse = await http.PostAsync(
    "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
    new FormUrlEncodedContent(new Dictionary<string, string>
    {
        ["grant_type"] = "client_credentials",
        ["client_id"] = configuration["Entra:ClientId"]!,
        ["client_secret"] = configuration["Entra:ClientSecret"]!,
        ["scope"] = "api://kickassdev.se/calendar/.default",
    }));
var apiToken = (await tokenResponse.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("access_token").GetString();

// Anyone's day, so the API wants the app role KickAssCalendar.Read.All in the token.
using var request = new HttpRequestMessage(HttpMethod.Get, $"https://<Calendar API>/users/{subscriber}/calendar");
request.Headers.Authorization = new("Bearer", apiToken);
var day = await (await http.SendAsync(request)).Content.ReadFromJsonAsync<CalendarDay>();
#endregion

#region snippet: Chapter 4: client credentials, IdentityModel
// The same with Duende.IdentityModel: RequestClientCredentialsTokenAsync builds the form post.
var tokenResponse = await http.**RequestClientCredentialsTokenAsync**(new ClientCredentialsTokenRequest
{
    Address = "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
    ClientId = configuration["Entra:ClientId"]!,
    ClientSecret = configuration["Entra:ClientSecret"],
    Scope = "api://kickassdev.se/calendar/.default",
});

using var request = new HttpRequestMessage(HttpMethod.Get, $"https://<Calendar API>/users/{subscriber}/calendar");
request.Headers.Authorization = new("Bearer", tokenResponse.AccessToken);
var day = await (await http.SendAsync(request)).Content.ReadFromJsonAsync<CalendarDay>();
#endregion

#region snippet: Chapter 4: client credentials, Azure.Identity
// The same with Azure.Identity, which is what the digest uses. It caches the token until it's about to expire.
var credential = new **ClientSecretCredential**(
    configuration["Entra:TenantId"],
    configuration["Entra:ClientId"],
    configuration["Entra:ClientSecret"]
);

var apiToken = await credential.**GetTokenAsync**(new(["api://kickassdev.se/calendar/.default"]), cancellationToken);

using var request = new HttpRequestMessage(HttpMethod.Get, $"https://<Calendar API>/users/{subscriber}/calendar");
request.Headers.Authorization = new("Bearer", apiToken.Token);
var day = await (await http.SendAsync(request)).Content.ReadFromJsonAsync<CalendarDay>();
#endregion

#region snippet: Chapter 4: client credentials, Microsoft.Identity.Web
// The same with Microsoft.Identity.Web. A token "for the app" is client credentials. Needs, in Program.cs:
//
//   builder.Services.AddAuthentication()
//       .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("Entra"))
//       .**EnableTokenAcquisitionToCallDownstreamApi**()
//       .**AddInMemoryTokenCaches**();

var apiToken = await tokenAcquisition.**GetAccessTokenForAppAsync**("api://kickassdev.se/calendar/.default");

using var request = new HttpRequestMessage(HttpMethod.Get, $"https://<Calendar API>/users/{subscriber}/calendar");
request.Headers.Authorization = new("Bearer", apiToken);
var day = await (await http.SendAsync(request)).Content.ReadFromJsonAsync<CalendarDay>();
#endregion

#region snippet: Chapter 5: Azure.Identity, before
// The digest's own registration, and its secret in config.
var credential = new ClientSecretCredential(
    configuration["Entra:TenantId"], //!
    configuration["Entra:ClientId"], //!
    configuration["Entra:ClientSecret"] //!
);

var apiToken = await credential.GetTokenAsync(new(["api://kickassdev.se/calendar/.default"]), cancellationToken);
#endregion

#region snippet: Chapter 5: Azure.Identity, after
// The managed identity. Nothing secret in config, only which identity: the platform hands out its tokens.
var credential = new **ManagedIdentityCredential**(
    ManagedIdentityId.FromUserAssignedClientId(
        configuration["Entra:ManagedIdentityClientId"] //!
    )
);

var apiToken = await credential.GetTokenAsync(new(["api://kickassdev.se/calendar/.default"]), cancellationToken);
#endregion

#region snippet: Chapter 8: credential, before
// The managed identity: only ever a token in KickAssDev.
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(
        configuration["Entra:ManagedIdentityClientId"]
    )
);
#endregion

#region snippet: Chapter 8: credential, after
// The digest's own app registration, multi-tenant. Its credential is the managed identity's token: the
// registration's federated credential trusts it. No secret anywhere.
var mic = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(configuration["Entra:ManagedIdentityClientId"])
);

var credential = new **ClientAssertionCredential**(
    tenantId: configuration["Entra:TenantId"], // the default; each request picks the subscriber's tenant
    clientId: configuration["Entra:ClientId"], //!
    assertionCallback: async ct => (await mic.GetTokenAsync(new(["api://AzureADTokenExchange/.default"]), ct)).Token, //!
    options: new() { AdditionallyAllowedTenants = { "*" } } //!
);
#endregion

#region snippet: Chapter 8: the day, before
// Through the Calendar API, which reads Graph as itself: KickAssDev's calendars only.
var apiToken = await credential.GetTokenAsync(new(["api://kickassdev.se/calendar/.default"]), cancellationToken);

using var request = new HttpRequestMessage(HttpMethod.Get, $"https://<Calendar API>/users/{subscriber}/calendar");
request.Headers.Authorization = new("Bearer", apiToken.Token);
#endregion

#region snippet: Chapter 8: the day, after
// Graph directly, with a token from the subscriber's own tenant, where their admin granted Calendars.Read.
var graphToken = await credential.GetTokenAsync(
    new(["https://graph.microsoft.com/.default"], tenantId: subscriber.TenantId), //!
    cancellationToken);

using var request = new HttpRequestMessage(HttpMethod.Get,
    $"https://graph.microsoft.com/v1.0/users/{subscriber.Upn}/calendarView?..."); //!
request.Headers.Authorization = new("Bearer", graphToken.Token);
#endregion
