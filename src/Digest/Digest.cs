using System.Net.Mail;
using Azure.Identity;
using Microsoft.Data.SqlClient;

// The nightly "your day tomorrow" mail. Everyone who subscribed, their day, one mail each.
public static class Digest
{
    public static async Task<IResult> SendAsync(IDigestCredential digestCredential, ICalendarSource calendars,
        IConfiguration configuration, ILoggerFactory loggerFactory)
    {
        var logger = loggerFactory.CreateLogger("Digest");
        var tomorrow = DateOnly.FromDateTime(DateTime.Now).AddDays(1);

        await using var connection = digestCredential.Subscribers();
        var subscribers = await GetSubscribersAsync(connection);
        if (!digestCredential.AllTenants)
        {
            subscribers = subscribers.Where(subscriber => subscriber.TenantId == configuration["Entra:TenantId"]).ToList();
        }
        logger.LogInformation("{Count} subscriber(s) for {Date}", subscribers.Count, tomorrow);

        var credential = digestCredential.Credential;
        var sent = 0;
        string? reason = null;
        foreach (var subscriber in subscribers)
        {
            DigestMail.CalendarDay? day;
            try
            {
                day = await calendars.GetDayAsync(subscriber.UserPrincipalName, subscriber.TenantId, tomorrow, credential);
            }
            catch (AuthenticationFailedException e)
            {
                // The credential's own message ends where Entra's starts. Entra's is the one with the AADSTS code.
                reason = e.InnerException?.Message ?? e.Message;
                logger.LogWarning("No token for {User}: {Message}", subscriber.UserPrincipalName, reason);
                continue;
            }
            if (day is null)
            {
                reason = "The calendar request failed. The reason is in the log.";
                continue;
            }

            await SendMailAsync(subscriber, day, configuration);
            logger.LogInformation("Sent the digest to {User}: {Count} event(s) tomorrow", subscriber.UserPrincipalName, day.Events.Count);
            sent++;
        }

        return sent == subscribers.Count
            ? Results.Ok($"Sent {sent} of {subscribers.Count}.")
            : Results.Problem($"Sent {sent} of {subscribers.Count}. {reason}");
    }

    private static async Task<List<Subscriber>> GetSubscribersAsync(SqlConnection connection)
    {
        await connection.OpenAsync();
        await using var command = new SqlCommand("SELECT UserPrincipalName, DisplayName, TenantId FROM Subscribers", connection);
        await using var reader = await command.ExecuteReaderAsync();
        var subscribers = new List<Subscriber>();
        while (await reader.ReadAsync())
        {
            subscribers.Add(new Subscriber(reader.GetString(0), reader.GetString(1), reader.GetGuid(2).ToString()));
        }
        return subscribers;
    }

    // To Mailpit, in Aspire. Nothing leaves the laptop.
    private static async Task SendMailAsync(Subscriber subscriber, DigestMail.CalendarDay day, IConfiguration configuration)
    {
        var smtp = new Uri(configuration["Smtp:Endpoint"]!);
        using var client = new SmtpClient(smtp.Host, smtp.Port);
        var firstName = subscriber.DisplayName.Split(' ')[0];
        using var message = new MailMessage
        {
            From = new MailAddress(configuration["Digest:From"]!),
            Subject = $"Your day tomorrow, {firstName}",
            Body = DigestMail.Render(firstName, day),
            IsBodyHtml = true,
        };
        message.To.Add(new MailAddress(subscriber.UserPrincipalName, subscriber.DisplayName));
        await client.SendMailAsync(message);
    }

    // TenantId: which Entra tenant they belong to. Saved when they subscribe.
    private record Subscriber(string UserPrincipalName, string DisplayName, string TenantId);
}
