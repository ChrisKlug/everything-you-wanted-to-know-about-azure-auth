using System.Net.Http.Headers;
using System.Text.Json;

namespace Microsoft.AspNetCore.Builder;

// Chapter 3: how the API gets a token for Graph, as the signed-in user. Picked per request by the mode the AppHost's
// Set mode command has set (Api:GraphToken).
public interface IGraphTokenSource
{
    Task<string?> GetTokenAsync(HttpContext context);
}

// The naive way: send Graph the token the caller sent us. Graph says 401: the token's aud is this API, not Graph.
public sealed class ForwardCallersToken : IGraphTokenSource
{
    public Task<string?> GetTokenAsync(HttpContext context) =>
        Task.FromResult(AuthenticationHeaderValue.Parse(context.Request.Headers.Authorization!).Parameter);
}

// On-Behalf-Of: trade the caller's token for one for Graph, as the same user.
public sealed class OnBehalfOfToken(IHttpClientFactory httpClientFactory, IConfiguration configuration,
    ILogger<OnBehalfOfToken> logger) : IGraphTokenSource
{
    public async Task<string?> GetTokenAsync(HttpContext context)
    {
        var incomingToken = AuthenticationHeaderValue.Parse(context.Request.Headers.Authorization!).Parameter!;

        var tokenEndpoint = $"https://login.microsoftonline.com/{context.User.FindFirst("tid")!.Value}/oauth2/v2.0/token";
        using var response = await httpClientFactory.CreateClient()
            .PostAsync(tokenEndpoint, new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "urn:ietf:params:oauth:grant-type:jwt-bearer",
                ["client_id"] = configuration["Entra:ClientId"]!,
                ["client_secret"] = configuration["Entra:ClientSecret"]!,
                ["assertion"] = incomingToken,
                ["requested_token_use"] = "on_behalf_of",
                ["scope"] = "https://graph.microsoft.com/Calendars.Read",
            }));
        var body = await response.Content.ReadAsStringAsync();
        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning("Entra said {Status} to the On-Behalf-Of request: {Body}", (int)response.StatusCode, body);
            return null;
        }

        using var json = JsonDocument.Parse(body);
        return json.RootElement.GetProperty("access_token").GetString();
    }
}
