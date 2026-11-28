using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;

// Chapter 1: signing in. First with an id_token only, then with the code flow and User.Read.
public static class Chapter1
{
    private const string ResponseTypeKey = "demo.response_type";

    // The code Entra sent back, waiting for the page's "Exchange the code" button. One presenter, so one at a time.
    public sealed class PendingCodeExchange
    {
        public OpenIdConnectMessage? Request { get; set; }
    }

    // The page's toggles decide what each Login asks for. Not something a real app does: it picks once, in Program.cs.
    public static IServiceCollection AddChapter1(this IServiceCollection services)
    {
        services.AddSingleton<PendingCodeExchange>();
        services.AddOptions<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme)
            .PostConfigure<PendingCodeExchange>((options, pending) =>
            {
                // On stage, the code isn't swapped for tokens straight away: the page shows the request first, and
                // the button sends it (the exchange endpoint below). A real app lets the handler do it right here.
                options.Events.OnAuthorizationCodeReceived = context =>
                {
                    pending.Request = context.TokenEndpointRequest;
                    context.Response.Redirect(context.Properties?.RedirectUri ?? "/");
                    context.HandleResponse();
                    return Task.CompletedTask;
                };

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
        bff.MapGet("/login", (string? returnUrl, string? responseType, bool? userRead) =>
        {
            var idTokenOnly = responseType == OpenIdConnectResponseType.IdToken;
            var properties = new OpenIdConnectChallengeProperties { RedirectUri = SafeReturnUrl(returnUrl) };
            properties.Scope = idTokenOnly || userRead != true ? ["openid", "profile"] : ["openid", "profile", "User.Read"];
            properties.Items[ResponseTypeKey] = idTokenOnly ? OpenIdConnectResponseType.IdToken : OpenIdConnectResponseType.Code;
            return Results.Challenge(properties, [OpenIdConnectDefaults.AuthenticationScheme]);
        });

        // The request Login is about to send, for the page to show before anything is clicked. state, nonce and the
        // PKCE challenge are made fresh on every Login, so they're shown as what they are, not as values.
        bff.MapGet("/ch1/authorize-preview", async (HttpContext context, string? responseType, bool? userRead,
            IOptionsMonitor<OpenIdConnectOptions> monitor) =>
        {
            var options = monitor.Get(OpenIdConnectDefaults.AuthenticationScheme);
            var configuration = await options.ConfigurationManager!.GetConfigurationAsync(context.RequestAborted);
            var idTokenOnly = responseType == OpenIdConnectResponseType.IdToken;
            var parameters = new List<KeyValuePair<string, string>>
            {
                new("client_id", options.ClientId!),
                new("redirect_uri", $"{context.Request.Scheme}://{context.Request.Host}{options.CallbackPath}"),
                new("response_type", idTokenOnly ? OpenIdConnectResponseType.IdToken : OpenIdConnectResponseType.Code),
                new("scope", idTokenOnly || userRead != true ? "openid profile" : "openid profile User.Read"),
            };
            if (!idTokenOnly)
            {
                parameters.Add(new("code_challenge", "(new on every Login)"));
                parameters.Add(new("code_challenge_method", "S256"));
            }
            parameters.Add(new("response_mode", options.ResponseMode));
            parameters.Add(new("nonce", "(new on every Login)"));
            parameters.Add(new("state", "(new on every Login)"));
            return Results.Ok(new { Endpoint = configuration.AuthorizationEndpoint, Parameters = parameters });
        });

        // The token request that's waiting, as it will be sent. The secret is masked, like everywhere on screen.
        bff.MapGet("/ch1/pending-exchange", async (HttpContext context, PendingCodeExchange pending,
            IOptionsMonitor<OpenIdConnectOptions> monitor) =>
        {
            if (pending.Request is not { } request)
            {
                return Results.NoContent();
            }
            var options = monitor.Get(OpenIdConnectDefaults.AuthenticationScheme);
            var configuration = await options.ConfigurationManager!.GetConfigurationAsync(context.RequestAborted);
            var body = string.Join("&", request.Parameters.Select(parameter =>
                $"{parameter.Key}={Uri.EscapeDataString(parameter.Key == "client_secret" ? $"{parameter.Value[..4]}…(hidden)" : parameter.Value)}"));
            return Results.Ok(new { Url = configuration.TokenEndpoint, Body = body });
        });

        // "Exchange the code": the backend sends the token request, checks the id_token it gets back, and signs in.
        bff.MapPost("/ch1/exchange", async (HttpContext context, PendingCodeExchange pending,
            IOptionsMonitor<OpenIdConnectOptions> monitor) =>
        {
            if (pending.Request is not { } request)
            {
                return Results.BadRequest("No code waiting. Login first.");
            }
            pending.Request = null;

            var options = monitor.Get(OpenIdConnectDefaults.AuthenticationScheme);
            var configuration = await options.ConfigurationManager!.GetConfigurationAsync(context.RequestAborted);

            // The handler's own backchannel, so the request is recorded like every other.
            using var response = await options.Backchannel.PostAsync(configuration.TokenEndpoint,
                new FormUrlEncodedContent(request.Parameters), context.RequestAborted);
            if (!response.IsSuccessStatusCode)
            {
                return Results.Ok(new { Status = (int)response.StatusCode });
            }

            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(context.RequestAborted));
            var tokens = json.RootElement.EnumerateObject()
                .Where(property => property.Name.EndsWith("_token"))
                .Select(property => new AuthenticationToken { Name = property.Name, Value = property.Value.GetString()! })
                .ToList();
            var idToken = tokens.Single(token => token.Name == "id_token").Value;

            // The same checks the handler makes: Entra's signature, issuer and audience.
            var validation = options.TokenValidationParameters.Clone();
            validation.ValidIssuer = configuration.Issuer;
            validation.ValidAudience = options.ClientId;
            validation.IssuerSigningKeys = configuration.SigningKeys;
            var result = await new JsonWebTokenHandler().ValidateTokenAsync(idToken, validation);
            if (!result.IsValid)
            {
                return Results.Problem($"The id_token isn't valid: {result.Exception?.Message}");
            }

            var user = new ClaimsPrincipal(new ClaimsIdentity(result.ClaimsIdentity.Claims,
                CookieAuthenticationDefaults.AuthenticationScheme, "name", "roles"));
            var properties = new AuthenticationProperties();
            properties.StoreTokens(tokens);
            await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, user, properties);
            return Results.Ok(new { Status = (int)response.StatusCode });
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
            var error = response.IsSuccessStatusCode ? null : await response.Content.ReadAsStringAsync();
            return Results.Ok(new { TokenUsed = tokenUsed, Status = (int)response.StatusCode, Picture = picture, Error = error });
        });
        #endregion
    }

    // Only back into this app, never to another site.
    private static string SafeReturnUrl(string? returnUrl) =>
        returnUrl is not null && returnUrl.StartsWith('/') && !returnUrl.StartsWith("//") && !returnUrl.StartsWith("/\\")
            ? returnUrl
            : "/";
}
