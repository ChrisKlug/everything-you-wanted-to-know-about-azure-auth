using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Zkd.Demo.Azure.Auth.WhatReallyHappens;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Snippets;
using Zkd.Demo.Azure.Auth.Modes;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.AddModes();

#region snippet: Chapter 1: signing in
// Signing in. Entra:TenantId, ClientId and ClientSecret come from the AppHost.
builder.Services.AddAuthentication(options =>
    {
        // Signed in is a cookie. Not signed in means "go to Entra".
        options.DefaultScheme = CookieAuthenticationDefaults.AuthenticationScheme;
        options.DefaultChallengeScheme = OpenIdConnectDefaults.AuthenticationScheme;
    })
    .AddCookie()
    .AddOpenIdConnect(options =>
    {
        // Where Entra is: everything else comes from {Authority}/.well-known/openid-configuration.
        options.Authority = $"https://login.microsoftonline.com/{builder.Configuration["Entra:TenantId"]}/v2.0";
        options.ClientId = builder.Configuration["Entra:ClientId"];
        options.ClientSecret = builder.Configuration["Entra:ClientSecret"];
        // The code flow: Entra sends a code to the browser, and the backend swaps it for tokens.
        options.ResponseType = "code";
        // Keep the tokens in the cookie, to call APIs with afterwards.
        options.SaveTokens = true;
        // Keep Entra's claim names (sub, name, tid), instead of the long Microsoft ones.
        options.MapInboundClaims = false;
    });
#endregion

// Keeps the authorize request on screen to what matters: no pushed authorization request (Entra doesn't do them),
// and no x-client-SKU and x-client-ver telemetry parameters.
builder.Services.PostConfigure<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme, options =>
{
    options.PushedAuthorizationBehavior = PushedAuthorizationBehavior.Disable;
    options.DisableTelemetry = true;
});

builder.Services.AddAuthorization();

// The chapters' own bits. Registered before the recording, which wraps them, so it sees the final requests.
builder.Services.AddChapter1();

// Every request to Entra and to the APIs, as it went over the wire.
builder.Services.AddRecording();
builder.Services.AddSingleton<SnippetLibrary>();

var app = builder.Build();

app.UseHttpsRedirection();
app.UseDefaultFiles();
app.UseStaticFiles();

app.UseAuthentication();
app.UseAuthorization();

app.MapBff();
app.MapDefaultEndpoints();

// Everything else is the React app.
app.MapFallbackToFile("index.html");

app.Run();
