using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

public static class RecordingExtensions
{
    // The HttpClient every API call in the demo uses. Its requests and answers end up on screen.
    public const string ApiClient = "recorded-api";

    // Set by the Login button: stop before the browser goes to Entra, so the request can be shown first.
    public const string PauseKey = "demo.pause";

    public static IServiceCollection AddRecording(this IServiceCollection services)
    {
        services.AddSingleton<HttpTrace>();

        services.AddHttpClient(ApiClient)
            .AddHttpMessageHandler(provider => new RecordingHandler(provider.GetRequiredService<HttpTrace>(), TraceKinds.Api));

        // The OpenID Connect handler's own calls: discovery, signing keys, and redeeming the code. Set before the
        // handler builds its backchannel client.
        services.AddOptions<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme)
            .Configure<HttpTrace>((options, trace) =>
                options.BackchannelHttpHandler = new RecordingHandler(trace, TraceKinds.Backchannel) { InnerHandler = new HttpClientHandler() });

        // What the browser does: off to Entra, and back. Wraps whatever events are already set, so it sees the final request.
        services.AddOptions<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme)
            .PostConfigure<HttpTrace>((options, trace) =>
            {
                var redirect = options.Events.OnRedirectToIdentityProvider;
                options.Events.OnRedirectToIdentityProvider = async context =>
                {
                    await redirect(context);
                    if (context.Handled)
                    {
                        return;
                    }

                    // The handler adds state and the redirect URI for the code after this event. Done here instead, the
                    // same way, so the URL on screen is exactly the one the browser gets. (OpenIdConnectHandler,
                    // HandleChallengeAsyncInternal, .NET 10.)
                    var message = context.ProtocolMessage;
                    context.Properties.Items[OpenIdConnectDefaults.RedirectUriForCodePropertiesKey] = message.RedirectUri;
                    message.State = context.Options.StateDataFormat.Protect(context.Properties);
                    var url = message.CreateAuthenticationRequestUrl();

                    var id = trace.Add(TraceKinds.Browser, "The browser goes to Entra to sign in", "GET", url);

                    // Paused: back to the page, which shows the request and sends the browser on when asked.
                    // The nonce and correlation cookies are already on this response, so the sign-in still completes.
                    var paused = context.Properties.Items.TryGetValue(PauseKey, out var pause) && pause == "true";
                    context.Response.Redirect(paused ? $"/?authorize={id}" : url);
                    context.HandleResponse();
                };

                var received = options.Events.OnMessageReceived;
                options.Events.OnMessageReceived = async context =>
                {
                    var message = context.ProtocolMessage;
                    var title = string.IsNullOrEmpty(message.Error)
                        ? "Entra sends the browser back"
                        : $"Entra sends the browser back: {message.Error}";
                    trace.Add(TraceKinds.Browser, title, context.Request.Method,
                        $"{context.Request.Scheme}://{context.Request.Host}{context.Request.Path}{context.Request.QueryString}",
                        requestBody: FormBody(message));
                    await received(context);
                };

                // Entra said no (AADSTS700054, a declined consent...). It's on screen already: back to the page,
                // instead of an exception page.
                var failed = options.Events.OnRemoteFailure;
                options.Events.OnRemoteFailure = async context =>
                {
                    await failed(context);
                    if (!context.Result?.Handled ?? true)
                    {
                        context.Response.Redirect("/?signin=failed");
                        context.HandleResponse();
                    }
                };
            });

        return services;
    }

    // The callback as the browser posted it: code, state, and an id_token if one was asked for.
    private static string FormBody(OpenIdConnectMessage message) =>
        string.Join("&", message.Parameters.Select(parameter => $"{parameter.Key}={Uri.EscapeDataString(parameter.Value)}"));
}
