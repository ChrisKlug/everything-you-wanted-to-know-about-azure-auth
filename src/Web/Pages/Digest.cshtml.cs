using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Microsoft.Data.SqlClient;

namespace Zkd.Demo.Azure.Auth.Web.Pages;

// The nightly digest. Anyone signs up for it (chapter 8: John and Dennis), and a customer's admin turns it on for their
// organization: admin consent for the Digest registration, in their own tenant. Entra sends the admin back here.
[Authorize]
public class DigestModel(IConfiguration configuration) : PageModel
{
    public string ConsentUrl { get; private set; } = "";

    // Easier to read on screen: the path, then each query parameter on its own line, pushed in.
    public string ConsentUrlLines => ConsentUrl.Replace("?", "\n   ?").Replace("&", "\n   &");
    public string? Tenant { get; private set; }
    public bool TurnedOn { get; private set; }
    public string? Error { get; private set; }
    public bool SignedUp { get; private set; }

    public async Task OnGetAsync(string? admin_consent, string? tenant, string? error, string? error_description)
    {
        SignedUp = await IsSignedUpAsync();
        // tid, or its long name if the sign-in maps Entra's claim names.
        Tenant = User.FindFirst("tid")?.Value ?? User.FindFirst("http://schemas.microsoft.com/identity/claims/tenantid")?.Value;
        TurnedOn = admin_consent == "True";
        Error = error is null ? null : $"{error}: {error_description}";

        // .default: everything the Digest registration asks for, which is application Calendars.Read.
        ConsentUrl = $"https://login.microsoftonline.com/{Tenant}/v2.0/adminconsent" +
            $"?client_id={Uri.EscapeDataString(configuration["Digest:ClientId"]!)}" +
            $"&scope={Uri.EscapeDataString("https://graph.microsoft.com/.default")}" +
            $"&redirect_uri={Uri.EscapeDataString($"{Request.Scheme}://{Request.Host}/digest")}";
    }

    // Signs the signed-in user up: their address, name and tenant go in the Subscribers table the digest reads.
    public async Task<IActionResult> OnPostSignUpAsync()
    {
        await using var connection = new SqlConnection(ConnectionString());
        await connection.OpenAsync();
        await using var command = new SqlCommand("""
            IF NOT EXISTS (SELECT 1 FROM Subscribers WHERE UserPrincipalName = @upn)
              INSERT INTO Subscribers (UserPrincipalName, DisplayName, TenantId) VALUES (@upn, @name, @tid)
            """, connection);
        command.Parameters.AddWithValue("@upn", UserPrincipalName());
        command.Parameters.AddWithValue("@name", User.FindFirst("name")?.Value ?? UserPrincipalName());
        command.Parameters.AddWithValue("@tid", Guid.Parse(User.FindFirst("tid")!.Value));
        await command.ExecuteNonQueryAsync();
        return RedirectToPage();
    }

    private async Task<bool> IsSignedUpAsync()
    {
        await using var connection = new SqlConnection(ConnectionString());
        await connection.OpenAsync();
        await using var command = new SqlCommand("SELECT COUNT(*) FROM Subscribers WHERE UserPrincipalName = @upn", connection);
        command.Parameters.AddWithValue("@upn", UserPrincipalName());
        return (int)(await command.ExecuteScalarAsync())! > 0;
    }

    private string UserPrincipalName() => User.FindFirst("preferred_username")?.Value ?? User.FindFirst("upn")!.Value;

    // The calendar app's own access to the subscribers: the server admin, like the digest in chapter 4. Plumbing.
    private string ConnectionString() => new SqlConnectionStringBuilder
    {
        DataSource = "kickassdev-calendar.database.windows.net",
        InitialCatalog = "kickass-calendar",
        UserID = configuration["Sql:UserName"],
        Password = configuration["Sql:Password"],
    }.ConnectionString;
}
