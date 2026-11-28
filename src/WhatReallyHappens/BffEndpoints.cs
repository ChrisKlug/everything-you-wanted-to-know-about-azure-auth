using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Extensions.Options;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Snippets;
using Zkd.Demo.Azure.Auth.Modes;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens;

// What the React front end can call. Each chapter's steps get their own endpoints here, one per step.
public static class BffEndpoints
{
    public static void MapBff(this WebApplication app)
    {
        var bff = app.MapGroup("/bff");

        // Changes need a custom header. A cross-site form can't send one, so this is the BFF's CSRF protection.
        var changes = bff.MapGroup("").AddEndpointFilter(async (context, next) =>
            context.HttpContext.Request.Headers.ContainsKey("X-Bff")
                ? await next(context)
                : Results.BadRequest("Missing the X-Bff header."));

        #region snippet: login
        // The Login button. The browser goes to Entra, and comes back signed in.
        bff.MapGet("/login", (string? returnUrl) =>
            Results.Challenge(
                new AuthenticationProperties { RedirectUri = SafeReturnUrl(returnUrl) },
                [OpenIdConnectDefaults.AuthenticationScheme]));
        #endregion

        // Only this app's cookie. Signing out of Entra too would show its account picker on stage.
        changes.MapPost("/logout", async (HttpContext context) =>
        {
            await context.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.NoContent();
        });

        bff.MapGet("/user", (ClaimsPrincipal user) => user.Identity?.IsAuthenticated == true
            ? Results.Ok(new
            {
                IsAuthenticated = true,
                Name = user.FindFirst("name")?.Value ?? user.Identity.Name,
                Claims = user.Claims.Select(claim => new { claim.Type, claim.Value }),
            })
            : Results.Ok(new { IsAuthenticated = false }));

        bff.MapGet("/trace", (HttpTrace trace, long? after) => trace.Since(after ?? 0));
        changes.MapDelete("/trace", (HttpTrace trace) =>
        {
            trace.Clear();
            return Results.NoContent();
        });

        bff.MapGet("/snippets", (SnippetLibrary snippets) => snippets.Names);
        bff.MapGet("/snippets/{name}", (string name, SnippetLibrary snippets) =>
            snippets.Find(name) is { } snippet ? Results.Ok(snippet) : Results.NotFound());

        // What the AppHost's Set mode command has set, so the screen can show it.
        bff.MapGet("/modes", (IOptionsMonitor<ModeOptions> modes) =>
            ModeCatalog.All.Select(setting => new
            {
                setting.Key,
                setting.Label,
                Value = modes.CurrentValue.Get(setting.Key),
                ValueLabel = setting.Options.Single(option => option.Value == modes.CurrentValue.Get(setting.Key)).Label,
            }));
    }

    // Only back into this app, never to another site.
    private static string SafeReturnUrl(string? returnUrl) =>
        returnUrl is not null && returnUrl.StartsWith('/') && !returnUrl.StartsWith("//") && !returnUrl.StartsWith("/\\")
            ? returnUrl
            : "/";
}
