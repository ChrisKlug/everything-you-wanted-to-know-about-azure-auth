using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Microsoft.AspNetCore.Builder;

// Demo plumbing, not part of the talk: when the demo app asks (X-Demo-Trace), the API sends back every request it made
// while answering, in a response header, so the demo app can show what the API did. Nothing is recorded otherwise.
public static partial class DemoTrace
{
    public const string Header = "X-Demo-Trace";
    private const string ItemsKey = "demo.trace";

    public record Entry(string Title, string Method, string Url, string? Authorization, string? RequestBody,
        int Status, string? ResponseBody);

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
            var response = await base.SendAsync(request, cancellationToken);
            if (accessor.HttpContext?.Items[ItemsKey] is List<Entry> entries)
            {
                var requestBody = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
                await response.Content.LoadIntoBufferAsync(cancellationToken);
                var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
                var path = request.RequestUri!.AbsolutePath;
                var title = path.EndsWith("/oauth2/v2.0/token") ? "The API asks Entra for a token for Graph"
                    : request.RequestUri.Host == "graph.microsoft.com" ? "The API calls Graph"
                    : $"The API calls {request.RequestUri.Host}";
                lock (entries)
                {
                    entries.Add(new Entry(title, request.Method.Method, request.RequestUri.ToString(),
                        request.Headers.Authorization?.ToString(), Mask(requestBody), (int)response.StatusCode, responseBody));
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
