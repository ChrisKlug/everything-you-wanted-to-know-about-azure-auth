using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Microsoft.AspNetCore.Builder;

// Demo plumbing, not part of the talk: when the demo app asks (X-Demo-Trace), the digest sends back every request it
// made during the run, in a response header, so the demo app can show what the digest did. Nothing is recorded otherwise.
// The same as the Calendar API's, with the digest's titles.
public static partial class DemoTrace
{
    public const string Header = "X-Demo-Trace";
    private const string ItemsKey = "demo.trace";

    // Subscriber: whose day the digest was getting when it made the request, so the demo app can group them.
    public record Entry(string Title, string Method, string Url, string? Authorization, string? RequestBody,
        int Status, string? ResponseBody, string? Subscriber = null);

    // Set by the digest's loop: the subscriber it's working on right now.
    public static readonly AsyncLocal<string?> CurrentSubscriber = new();

    public static IServiceCollection AddDemoTrace(this IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddTransient<Handler>();
        services.ConfigureHttpClientDefaults(client => client.AddHttpMessageHandler<Handler>());
        return services;
    }

    public static WebApplication UseDemoTrace(this WebApplication app)
    {
        app.Use(async (context, next) =>
        {
            if (context.Request.Headers.ContainsKey(Header))
            {
                var entries = new List<Entry>();
                context.Items[ItemsKey] = entries;
                context.Response.OnStarting(() =>
                {
                    context.Response.Headers[Header] = Convert.ToBase64String(Encoding.UTF8.GetBytes(
                        JsonSerializer.Serialize(entries, JsonSerializerOptions.Web)));
                    return Task.CompletedTask;
                });
            }
            await next();
        });
        return app;
    }

    private sealed class Handler(IHttpContextAccessor accessor) : DelegatingHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var tracing = accessor.HttpContext?.Items[ItemsKey] is List<Entry>;
            // The Calendar API and the token service ("the platform") send back what they did too, when asked. Their
            // requests go on screen after the call.
            var callsTheApi = request.RequestUri!.AbsolutePath.Contains("/users/") || request.RequestUri.AbsolutePath.EndsWith("/msi/token");
            if (tracing && callsTheApi)
            {
                request.Headers.Add(Header, "1");
            }
            var response = await base.SendAsync(request, cancellationToken);
            if (accessor.HttpContext?.Items[ItemsKey] is List<Entry> entries)
            {
                var requestBody = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
                await response.Content.LoadIntoBufferAsync(cancellationToken);
                var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
                var path = request.RequestUri!.AbsolutePath;
                // Azure.Identity's own lookups (instance and tenant metadata) aren't part of the story.
                if (request.Method == HttpMethod.Get && request.RequestUri.Host == "login.microsoftonline.com")
                {
                    return response;
                }
                var title = path.EndsWith("/oauth2/v2.0/token") ? "The digest asks Entra for a token"
                    : path.EndsWith("/msi/token") ? "The digest asks the platform for its managed identity's token"
                    : request.RequestUri.Host == "graph.microsoft.com" ? "The digest calls Graph"
                    : path.Contains("/users/") ? "The digest calls the Calendar API"
                    : $"The digest calls {request.RequestUri.Host}";
                lock (entries)
                {
                    var subscriber = CurrentSubscriber.Value;
                    entries.Add(new Entry(title, request.Method.Method, request.RequestUri.ToString(),
                        request.Headers.Authorization?.ToString(), Mask(requestBody), (int)response.StatusCode, responseBody, subscriber));
                    if (callsTheApi && response.Headers.TryGetValues(Header, out var values))
                    {
                        entries.AddRange((JsonSerializer.Deserialize<List<Entry>>(
                            Encoding.UTF8.GetString(Convert.FromBase64String(values.First())), JsonSerializerOptions.Web) ?? [])
                            .Select(entry => entry with { Subscriber = subscriber }));
                    }
                }
            }
            return response;
        }
    }

    // A client secret on a projector is a client secret on someone's phone.
    private static string? Mask(string? body) =>
        body is null ? null : ClientSecret().Replace(body, match => $"{match.Groups[1].Value}{match.Groups[2].Value[..Math.Min(4, match.Groups[2].Value.Length)]}…(hidden)");

    [GeneratedRegex("(client_secret=)([^&]+)")]
    private static partial Regex ClientSecret();
}
