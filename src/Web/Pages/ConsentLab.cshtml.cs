using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Microsoft.IdentityModel.JsonWebTokens;

namespace Zkd.Demo.Azure.Auth.Web.Pages;

// Not part of the talk: a scratch page to try out how consent behaves. Pick scopes and a prompt, sign in, and see what
// the access token came back with. /consent-lab
public class ConsentLabModel : PageModel
{
    public static readonly (string Value, string Label)[] Scopes =
    [
        ("User.Read", "User.Read (short form, Graph)"),
        ("https://graph.microsoft.com/.default", "Graph .default"),
        ("https://graph.microsoft.com/User.Read", "Graph User.Read (full form)"),
        ("api://kickassdev.se/calendar/KickAssCalendar.Read", "KickAssCalendar KickAssCalendar.Read"),
        ("api://kickassdev.se/calendar/.default", "KickAssCalendar .default"),
        ("offline_access", "offline_access"),
    ];

    public string? LastScope { get; private set; }
    public string? LastPrompt { get; private set; }
    public IReadOnlyList<(string Claim, string Value)> AccessToken { get; private set; } = [];
    public string? Who { get; private set; }

    public async Task OnGetAsync()
    {
        var result = await HttpContext.AuthenticateAsync("Cookies");
        if (!result.Succeeded) return;
        Who = result.Principal?.FindFirst("preferred_username")?.Value;
        LastScope = (result.Properties?.Items.TryGetValue(ConsentLab.ScopeItem, out var scope) == true ? scope : null);
        LastPrompt = (result.Properties?.Items.TryGetValue(ConsentLab.PromptItem, out var prompt) == true ? prompt : null);
        var token = result.Properties?.GetTokenValue("access_token");
        if (token is null) return;
        try
        {
            var jwt = new JsonWebToken(token);
            AccessToken = new[] { "aud", "scp", "roles", "tid", "ver" }
                .Select(name => (name, string.Join(" ", jwt.Claims.Where(claim => claim.Type == name).Select(claim => claim.Value))))
                .Where(pair => pair.Item2.Length > 0)
                .ToList();
        }
        catch (ArgumentException)
        {
            AccessToken = [("(not a JWT)", token[..Math.Min(20, token.Length)] + "…")];
        }
    }

    // Signs out of the app first, so the sign-in really goes to Entra with these scopes.
    // scope: the whole string, in the order it's sent (the first resource is the token's).
    public async Task<IActionResult> OnPostAsync(string scope, string? prompt)
    {
        await HttpContext.SignOutAsync("Cookies");
        var properties = new AuthenticationProperties { RedirectUri = "/consent-lab" };
        properties.Items[ConsentLab.ScopeItem] = string.Join(" ", scope.Split(' ', StringSplitOptions.RemoveEmptyEntries));
        properties.Items[ConsentLab.PromptItem] = prompt ?? "";
        return Challenge(properties, "OpenIdConnect");
    }
}

public static class ConsentLab
{
    public const string ScopeItem = "consent-lab.scope";
    public const string PromptItem = "consent-lab.prompt";
}
