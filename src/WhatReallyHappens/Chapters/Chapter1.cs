using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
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
        bff.MapGet("/login", (string? returnUrl, string? responseType, bool? userRead, bool? pause) =>
        {
            var idTokenOnly = responseType == OpenIdConnectResponseType.IdToken;
            var properties = new OpenIdConnectChallengeProperties { RedirectUri = SafeReturnUrl(returnUrl) };
            properties.Scope = idTokenOnly || userRead != true ? ["openid", "profile"] : ["openid", "profile", "User.Read"];
            properties.Items[ResponseTypeKey] = idTokenOnly ? OpenIdConnectResponseType.IdToken : OpenIdConnectResponseType.Code;
            properties.Items[RecordingExtensions.PauseKey] = pause == true ? "true" : "false";
            return Results.Challenge(properties, [OpenIdConnectDefaults.AuthenticationScheme]);
        });

        #region snippet: Chapter 1: the profile picture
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
            return Results.Ok(new { TokenUsed = tokenUsed, Status = (int)response.StatusCode, Picture = picture });
        });
        #endregion
    }

    // Only back into this app, never to another site.
    private static string SafeReturnUrl(string? returnUrl) =>
        returnUrl is not null && returnUrl.StartsWith('/') && !returnUrl.StartsWith("//") && !returnUrl.StartsWith("/\\")
            ? returnUrl
            : "/";
}
