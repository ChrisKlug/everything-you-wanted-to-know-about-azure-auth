using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Snippets;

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

        bff.MapChapter1();
        bff.MapChapter2(changes);
        bff.MapChapter3();
        bff.MapChapter4(changes);
        bff.MapChapter9(changes);

        // Only this app's cookie. Signing out of Entra too would show its account picker on stage.
        changes.MapPost("/logout", async (HttpContext context) =>
        {
            await context.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.NoContent();
        });

        // Who's signed in, and which tokens the cookie holds (the names, never the tokens).
        bff.MapGet("/user", async (HttpContext context) =>
        {
            var result = await context.AuthenticateAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            if (!result.Succeeded)
            {
                return Results.Ok(new { IsAuthenticated = false });
            }
            var user = result.Principal;
            return Results.Ok(new
            {
                IsAuthenticated = true,
                Name = user.FindFirst("name")?.Value ?? user.Identity?.Name,
                Tokens = result.Properties.GetTokens().Select(token => token.Name),
            });
        });

        bff.MapGet("/trace", (HttpTrace trace, long? after) => trace.Since(after ?? 0));
        changes.MapDelete("/trace", (HttpTrace trace) =>
        {
            trace.Clear();
            return Results.NoContent();
        });

        // What the GUIDs in a token are, for the comments next to them in the decoded view. From this app's own config.
        bff.MapGet("/names", (IConfiguration configuration) =>
        {
            var names = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            void Add(string? guid, string name)
            {
                if (!string.IsNullOrEmpty(guid))
                {
                    names[guid] = name;
                }
            }
            Add(configuration["Entra:TenantId"], "KickAssDev tenant");
            Add(configuration["Entra:ClientId"], "Kick-Ass Calendar");
            Add(configuration["CalendarApi:ClientId"], "Kick-Ass Calendar API");
            Add(configuration["Digest:ClientId"], "Kick-Ass Calendar Digest");
            Add(configuration["Digest:ManagedIdentityClientId"], "Managed Identity");
            // Microsoft's token exchange app: api://AzureADTokenExchange, as the aud of a token meant to be a credential.
            Add("fb60f99c-7a34-4190-8149-302f77469936", "AzureADTokenExchange");
            Add(configuration["CalendarApi:AppIdUri"] ?? "api://kickassdev.se/calendar", "Kick-Ass Calendar API");
            return names;
        });

        // The local services by name, so the screen can say https://<Calendar API>/calendar instead of a port number.
        bff.MapGet("/local-names", (HttpContext context, IConfiguration configuration) =>
        {
            var names = new Dictionary<string, string> { [$"{context.Request.Scheme}://{context.Request.Host}"] = "Demo app" };
            foreach (var (service, name) in new[] { ("calendar-api", "Calendar API"), ("web", "Calendar app"), ("token-service", "Token Service"), ("digest", "Digest") })
            {
                foreach (var scheme in new[] { "https", "http" })
                {
                    if (configuration[$"services:{service}:{scheme}:0"] is { Length: > 0 } address)
                    {
                        names[address.TrimEnd('/')] = name;
                    }
                }
            }
            // The token service, from where the platform's endpoint is (chapter 9 calls it), in case there's no reference.
            if (Uri.TryCreate(configuration["IDENTITY_ENDPOINT"], UriKind.Absolute, out var identityEndpoint))
            {
                names.TryAdd(identityEndpoint.GetLeftPart(UriPartial.Authority), "Token Service");
            }
            return names;
        });

        bff.MapGet("/snippets", (SnippetLibrary snippets) => snippets.Names);
        bff.MapGet("/snippets/{name}", (string name, SnippetLibrary snippets) =>
            snippets.Find(name) is { } snippet ? Results.Ok(snippet) : Results.NotFound());
    }
}
