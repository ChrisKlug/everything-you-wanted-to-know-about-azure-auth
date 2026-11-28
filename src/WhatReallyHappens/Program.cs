using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Identity.Web;
using Zkd.Demo.Azure.Auth.WhatReallyHappens;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Snippets;
using Zkd.Demo.Azure.Auth.Modes;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.AddModes();

#region snippet: sign-in
// Signing in, and the tokens to call APIs with afterwards. Entra:TenantId, ClientId and ClientSecret come from the AppHost.
builder.Services.AddAuthentication(OpenIdConnectDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApp(builder.Configuration.GetSection("Entra"))
    .EnableTokenAcquisitionToCallDownstreamApi()
    .AddInMemoryTokenCaches();

// The same, without Microsoft.Identity.Web:
//
// builder.Services.AddAuthentication(options =>
//     {
//         options.DefaultScheme = CookieAuthenticationDefaults.AuthenticationScheme;
//         options.DefaultChallengeScheme = OpenIdConnectDefaults.AuthenticationScheme;
//     })
//     .AddCookie()
//     .AddOpenIdConnect(options =>
//     {
//         options.Authority = $"https://login.microsoftonline.com/{builder.Configuration["Entra:TenantId"]}/v2.0";
//         options.ClientId = builder.Configuration["Entra:ClientId"];
//         options.ClientSecret = builder.Configuration["Entra:ClientSecret"];
//         options.ResponseType = "code";
//         options.SaveTokens = true;
//         options.MapInboundClaims = false;
//     });
#endregion

builder.Services.AddAuthorization();

// Everything the right-hand side of the old demo showed: each request to Entra and to the APIs, as it went over the wire.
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
