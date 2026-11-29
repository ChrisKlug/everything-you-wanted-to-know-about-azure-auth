using System.Net.Http.Headers;
using Azure.Core;

// Where a subscriber's day comes from. One class per Calendar data mode.
public interface ICalendarSource
{
    Task<DigestMail.CalendarDay?> GetDayAsync(string userPrincipalName, string tenantId, DateOnly date, TokenCredential credential);
}

// Chapter 4: our own API, as the digest itself. Nobody is signed in, so it needs the app role KickAssCalendar.Read.All.
// Client credentials only take .default: everything an admin granted the app on that API, nothing to ask for now.
public sealed class ViaCalendarApi(IHttpClientFactory httpClientFactory, IConfiguration configuration,
    ILogger<ViaCalendarApi> logger) : ICalendarSource
{
    public async Task<DigestMail.CalendarDay?> GetDayAsync(string userPrincipalName, string tenantId, DateOnly date, TokenCredential credential)
    {
        var appIdUri = configuration["CalendarApi:AppIdUri"] ?? "api://kickassdev.se/calendar";
        var token = await credential.GetTokenAsync(new TokenRequestContext([$"{appIdUri}/.default"]), CancellationToken.None);

        using var request = new HttpRequestMessage(HttpMethod.Get,
            $"/users/{Uri.EscapeDataString(userPrincipalName)}/calendar?date={date:yyyy-MM-dd}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);
        using var response = await httpClientFactory.CreateClient("calendar-api").SendAsync(request);
        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning("The Calendar API said {Status} for {User}: {Body}",
                (int)response.StatusCode, userPrincipalName, await response.Content.ReadAsStringAsync());
            return null;
        }
        return await response.Content.ReadFromJsonAsync<DigestMail.CalendarDay>();
    }
}

// Chapter 7: Graph directly, in the subscriber's own tenant. The digest's own access, granted by their admin.
public sealed class GraphDirectly(IHttpClientFactory httpClientFactory, IConfiguration configuration,
    ILogger<GraphDirectly> logger) : ICalendarSource
{
    public async Task<DigestMail.CalendarDay?> GetDayAsync(string userPrincipalName, string tenantId, DateOnly date, TokenCredential credential)
    {
        var token = await credential.GetTokenAsync(
            new TokenRequestContext(["https://graph.microsoft.com/.default"], tenantId: tenantId), CancellationToken.None);
        return await CalendarGraph.GetDayAsync(userPrincipalName, date, token.Token, httpClientFactory, configuration, logger);
    }
}
