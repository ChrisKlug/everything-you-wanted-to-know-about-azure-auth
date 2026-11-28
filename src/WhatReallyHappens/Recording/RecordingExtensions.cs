using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Identity.Client;
using Microsoft.Identity.Web;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

public static class RecordingExtensions
{
    // The HttpClient every API call in the demo uses. Its requests and answers end up on screen.
    public const string ApiClient = "recorded-api";
    private const string EntraClient = "recorded-entra";

    public static IServiceCollection AddRecording(this IServiceCollection services)
    {
        services.AddSingleton<HttpTrace>();

        services.AddHttpClient(EntraClient)
            .AddHttpMessageHandler(provider => new RecordingHandler(provider.GetRequiredService<HttpTrace>(), TraceKinds.Backchannel));
        services.AddHttpClient(ApiClient)
            .AddHttpMessageHandler(provider => new RecordingHandler(provider.GetRequiredService<HttpTrace>(), TraceKinds.Api));

        // Microsoft.Identity.Web redeems the code and gets tokens through MSAL. MSAL asks for its HttpClient here.
        // Registered after AddMicrosoftIdentityWebApp, so this one wins.
        services.AddSingleton<IMsalHttpClientFactory, RecordingMsalHttpClientFactory>();

        // The OpenID Connect handler's own calls: discovery and signing keys. Set before the handler builds its client.
        services.AddOptions<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme)
            .Configure<HttpTrace>((options, trace) =>
                options.BackchannelHttpHandler = new RecordingHandler(trace, TraceKinds.Backchannel) { InnerHandler = new HttpClientHandler() });

        // What the browser does: off to Entra, and back. After Microsoft.Identity.Web has set its own events.
        services.AddOptions<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme)
            .PostConfigure<HttpTrace>((options, trace) =>
            {
                var redirect = options.Events.OnRedirectToIdentityProvider;
                options.Events.OnRedirectToIdentityProvider = async context =>
                {
                    await redirect(context);
                    trace.Add(TraceKinds.Browser, "The browser goes to Entra to sign in", "GET",
                        context.ProtocolMessage.CreateAuthenticationRequestUrl());
                };

                var received = options.Events.OnMessageReceived;
                options.Events.OnMessageReceived = async context =>
                {
                    trace.Add(TraceKinds.Browser, "Entra sends the browser back", context.Request.Method,
                        $"{context.Request.Scheme}://{context.Request.Host}{context.Request.Path}{context.Request.QueryString}",
                        requestBody: FormBody(context.ProtocolMessage));
                    await received(context);
                };
            });

        return services;
    }

    // The callback as the browser posted it: code, state, and an id_token if one was asked for.
    private static string FormBody(OpenIdConnectMessage message) =>
        string.Join("&", message.Parameters.Select(parameter => $"{parameter.Key}={Uri.EscapeDataString(parameter.Value)}"));

    private sealed class RecordingMsalHttpClientFactory(IHttpClientFactory factory) : IMsalHttpClientFactory
    {
        public HttpClient GetHttpClient() => factory.CreateClient(EntraClient);
    }
}
