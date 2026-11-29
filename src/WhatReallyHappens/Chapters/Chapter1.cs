using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;

// Chapter 1: signing in. First with an id_token only, then with the code flow and User.Read.
public static class Chapter1
{
    private const string ResponseTypeKey = "demo.response_type";

    // The page's toggles decide what each Login asks for. Not something a real app does: it picks once, in Program.cs.
    public static IServiceCollection AddChapter1(this IServiceCollection services)
    {
        services.AddOptions<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme)
            .PostConfigure(options =>
            {
                var redirect = options.Events.OnRedirectToIdentityProvider;
                options.Events.OnRedirectToIdentityProvider = async context =>
                {
                    await redirect(context);
                    if (context.Properties.Items.TryGetValue(ResponseTypeKey, out var responseType)
                        && responseType == OpenIdConnectResponseType.IdToken)
                    {
                        context.ProtocolMessage.ResponseType = OpenIdConnectResponseType.IdToken;
                        // PKCE belongs to the code flow. Without a code there's nothing to protect.
                        context.ProtocolMessage.Parameters.Remove("code_challenge");
                        context.ProtocolMessage.Parameters.Remove("code_challenge_method");
                    }
                };
            });
        return services;
    }

    public static void MapChapter1(this RouteGroupBuilder bff)
    {
        // The Login button. response_type is id_token or code, and User.Read is only there in the code flow.
        bff.MapGet("/login", (string? returnUrl, string? responseType, bool? userRead, bool? offlineAccess, bool? apiScope,
            bool? apiDefault, bool? graphDefault, bool? promptConsent, IConfiguration configuration) =>
        {
            var idTokenOnly = responseType == OpenIdConnectResponseType.IdToken;
            var properties = new OpenIdConnectChallengeProperties { RedirectUri = SafeReturnUrl(returnUrl) };
            properties.Scope = Scopes(idTokenOnly, userRead, offlineAccess, apiScope, configuration, apiDefault, graphDefault);
            // Ask for consent even if it's been given before (chapter 3).
            if (promptConsent == true) properties.Prompt = "consent";
            properties.Items[ResponseTypeKey] = idTokenOnly ? OpenIdConnectResponseType.IdToken : OpenIdConnectResponseType.Code;
            return Results.Challenge(properties, [OpenIdConnectDefaults.AuthenticationScheme]);
        });

        // The request Login is about to send, for the page to show before anything is clicked. state, nonce and the
        // PKCE challenge are made fresh on every Login, so they're shown as what they are, not as values.
        bff.MapGet("/ch1/authorize-preview", async (HttpContext context, string? responseType, bool? userRead,
            bool? offlineAccess, bool? apiScope, bool? apiDefault, bool? graphDefault, bool? promptConsent,
            IConfiguration appConfiguration, IOptionsMonitor<OpenIdConnectOptions> monitor) =>
        {
            var options = monitor.Get(OpenIdConnectDefaults.AuthenticationScheme);
            var configuration = await options.ConfigurationManager!.GetConfigurationAsync(context.RequestAborted);
            var idTokenOnly = responseType == OpenIdConnectResponseType.IdToken;
            var parameters = new List<KeyValuePair<string, string>>
            {
                new("client_id", options.ClientId!),
                new("redirect_uri", $"{context.Request.Scheme}://{context.Request.Host}{options.CallbackPath}"),
                new("response_type", idTokenOnly ? OpenIdConnectResponseType.IdToken : OpenIdConnectResponseType.Code),
                new("scope", string.Join(" ", Scopes(idTokenOnly, userRead, offlineAccess, apiScope, appConfiguration, apiDefault, graphDefault))),
            };
            if (!idTokenOnly)
            {
                parameters.Add(new("code_challenge", "(new on every Login)"));
                parameters.Add(new("code_challenge_method", "S256"));
            }
            if (promptConsent == true) parameters.Add(new("prompt", "consent"));
            parameters.Add(new("response_mode", options.ResponseMode));
            parameters.Add(new("nonce", "(new on every Login)"));
            parameters.Add(new("state", "(new on every Login)"));
            return Results.Ok(new { Endpoint = configuration.AuthorizationEndpoint, Parameters = parameters });
        });

        // The profile picture, from Microsoft Graph. With the access token if there is one, otherwise the id_token.
        bff.MapGet("/ch1/photo", async (HttpContext context, IHttpClientFactory httpClientFactory) =>
        {
            var accessToken = await context.GetTokenAsync("access_token");
            var idToken = await context.GetTokenAsync("id_token");
            var (tokenUsed, token) = accessToken is not null ? ("access_token", accessToken) : ("id_token", idToken);
            if (token is null)
            {
                return Results.Unauthorized();
            }

            using var request = new HttpRequestMessage(HttpMethod.Get, "https://graph.microsoft.com/v1.0/me/photo/$value");
            request.Headers.Authorization = new("Bearer", token);
            request.Options.Set(RecordingHandler.Title, $"The profile picture, with the {tokenUsed}");

            using var response = await httpClientFactory.CreateClient(RecordingExtensions.ApiClient).SendAsync(request);
            var picture = response.IsSuccessStatusCode
                ? $"data:{response.Content.Headers.ContentType?.MediaType};base64,{Convert.ToBase64String(await response.Content.ReadAsByteArrayAsync())}"
                : null;
            var error = response.IsSuccessStatusCode ? null : await response.Content.ReadAsStringAsync();
            return Results.Ok(new { TokenUsed = tokenUsed, Status = (int)response.StatusCode, Picture = picture, Error = error });
        });
    }

    // What Login asks for. The id_token-only flow gets nothing to call APIs with. Otherwise User.Read comes first:
    // with scopes for two APIs, Entra's access token is for the first one (chapter 2).
    // apiDefault (chapter 3): the API's .default, everything the API's registration has been given.
    // graphDefault (chapter 3): Graph's .default. The token is for Graph, but the consent is for everything the web's
    // registration lists, on every API, and what those APIs need downstream (knownClientApplications).
    public static List<string> Scopes(bool idTokenOnly, bool? userRead, bool? offlineAccess, bool? apiScope, IConfiguration configuration,
        bool? apiDefault = false, bool? graphDefault = false)
    {
        var scopes = new List<string> { "openid", "profile" };
        if (idTokenOnly)
        {
            return scopes;
        }
        if (userRead == true) scopes.Add("User.Read");
        if (offlineAccess == true) scopes.Add("offline_access");
        if (apiScope == true) scopes.Add(Chapter2.ApiScope(configuration));
        if (apiDefault == true) scopes.Add($"{Chapter2.AppIdUri(configuration)}/.default");
        if (graphDefault == true) scopes.Add("https://graph.microsoft.com/.default");
        return scopes;
    }

    // Only back into this app, never to another site.
    private static string SafeReturnUrl(string? returnUrl) =>
        returnUrl is not null && returnUrl.StartsWith('/') && !returnUrl.StartsWith("//") && !returnUrl.StartsWith("/\\")
            ? returnUrl
            : "/";
}
