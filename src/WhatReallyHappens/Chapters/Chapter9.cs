using System.Text;
using System.Text.Json;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;

// Chapter 9: federated credentials don't chain. On the laptop the managed identity's token comes from a federated
// credential (the Google login, chapter 6). Two clicks, as the digest would do it in chapter 8 without the token
// service's shortcut:
//   1. The digest asks the token service for the managed identity's token for api://AzureADTokenExchange. X-Demo-Chain:
//      the real one, from Entra, not the Google token the token service normally hands back for that resource.
//   2. The digest asks Entra for a Graph token as its app registration, with that token as its client_assertion. Shown
//      before it's sent. Entra says no.
public static class Chapter9
{
    private const string DemoTraceHeader = "X-Demo-Trace";
    public const string ManagedIdentityTitle = "The digest asks the token service for the managed identity's token";
    public const string LaptopTitle = "The digest asks the token service for a token to use as a credential, on the laptop";
    public const string LaptopAssertionTitle = "The digest asks Entra for a Graph token, with the Google ID token";
    public const string AssertionTitle = "The digest asks Entra for a Graph token, with the managed identity's token as its client_assertion";

    // The managed identity's token from step 1, for step 2. One presenter, one screen.
    private static string? s_managedIdentityToken;
    // The Google ID token from "On the laptop", for its Graph token request.
    private static string? s_laptopToken;

    public static void MapChapter9(this RouteGroupBuilder bff, RouteGroupBuilder changes)
    {
        // Step 1, before it's sent: where the digest asks.
        bff.MapGet("/ch9/mi-url", (IConfiguration configuration) => Results.Ok(new { Url = ManagedIdentityUrl(configuration) }));

        // Step 1: the digest asks the token service.
        changes.MapPost("/ch9/mi-token", async (IConfiguration configuration, IHttpClientFactory httpClientFactory, HttpTrace trace) =>
        {
            var url = ManagedIdentityUrl(configuration);
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Add("X-IDENTITY-HEADER", configuration["IDENTITY_HEADER"]);
            request.Headers.Add("X-Demo-Chain", "1");
            request.Headers.Add(DemoTraceHeader, "1");
            using var response = await httpClientFactory.CreateClient().SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();

            trace.Add(TraceKinds.Chain, ManagedIdentityTitle, "GET", url,
                new Dictionary<string, string> { ["X-IDENTITY-HEADER"] = "…(hidden)" }, status: (int)response.StatusCode, responseBody: body);
            RecordWhatTheTokenServiceDid(response, trace);

            s_managedIdentityToken = response.IsSuccessStatusCode
                ? JsonDocument.Parse(body).RootElement.GetProperty("access_token").GetString()
                : null;
            return Results.Ok(new { Status = (int)response.StatusCode });
        });

        // On the laptop: the same request, without X-Demo-Chain. The token service hands back the Google ID token.
        changes.MapPost("/ch9/laptop-token", async (IConfiguration configuration, IHttpClientFactory httpClientFactory, HttpTrace trace) =>
        {
            var url = ManagedIdentityUrl(configuration);
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Add("X-IDENTITY-HEADER", configuration["IDENTITY_HEADER"]);
            using var response = await httpClientFactory.CreateClient().SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();
            trace.Add(TraceKinds.Chain, LaptopTitle, "GET", url,
                new Dictionary<string, string> { ["X-IDENTITY-HEADER"] = "…(hidden)" }, status: (int)response.StatusCode, responseBody: body);
            s_laptopToken = response.IsSuccessStatusCode
                ? JsonDocument.Parse(body).RootElement.GetProperty("access_token").GetString()
                : null;
            return Results.Ok(new { Status = (int)response.StatusCode });
        });

        // On the laptop, then: the Google ID token as the digest registration's client_assertion. It trusts Google.
        bff.MapGet("/ch9/laptop-assertion-preview", (IConfiguration configuration) =>
            s_laptopToken is null
                ? Results.NoContent()
                : Results.Ok(new { Url = TokenEndpoint(configuration), Body = FormBody(AssertionRequest(configuration, s_laptopToken)) }));

        changes.MapPost("/ch9/laptop-assertion", async (IConfiguration configuration, IHttpClientFactory httpClientFactory, HttpTrace trace) =>
        {
            if (s_laptopToken is null)
            {
                return Results.BadRequest("No Google ID token yet. Ask the token service first.");
            }
            var form = AssertionRequest(configuration, s_laptopToken);
            using var response = await httpClientFactory.CreateClient().PostAsync(TokenEndpoint(configuration), new FormUrlEncodedContent(form));
            var body = await response.Content.ReadAsStringAsync();
            trace.Add(TraceKinds.Chain, LaptopAssertionTitle, "POST", TokenEndpoint(configuration), requestBody: FormBody(form),
                status: (int)response.StatusCode, responseBody: body);
            return Results.Ok(new { Status = (int)response.StatusCode });
        });

        // Step 2, before it's sent.
        bff.MapGet("/ch9/assertion-preview", (IConfiguration configuration) =>
            s_managedIdentityToken is null
                ? Results.NoContent()
                : Results.Ok(new { Url = TokenEndpoint(configuration), Body = FormBody(AssertionRequest(configuration, s_managedIdentityToken)) }));

        // Step 2: the digest asks Entra, as its app registration.
        changes.MapPost("/ch9/assertion", async (IConfiguration configuration, IHttpClientFactory httpClientFactory, HttpTrace trace) =>
        {
            if (s_managedIdentityToken is null)
            {
                return Results.BadRequest("No managed identity token yet. Get one first.");
            }
            var form = AssertionRequest(configuration, s_managedIdentityToken);
            using var response = await httpClientFactory.CreateClient().PostAsync(TokenEndpoint(configuration), new FormUrlEncodedContent(form));
            var body = await response.Content.ReadAsStringAsync();
            trace.Add(TraceKinds.Chain, AssertionTitle, "POST", TokenEndpoint(configuration), requestBody: FormBody(form),
                status: (int)response.StatusCode, responseBody: body);
            return Results.Ok(new { Status = (int)response.StatusCode });
        });
    }

    private static string ManagedIdentityUrl(IConfiguration configuration) =>
        $"{configuration["IDENTITY_ENDPOINT"]}?api-version=2019-08-01&resource={Uri.EscapeDataString("api://AzureADTokenExchange")}" +
        $"&client_id={Uri.EscapeDataString(configuration["Digest:ManagedIdentityClientId"] ?? "")}";

    private static string TokenEndpoint(IConfiguration configuration) =>
        $"https://login.microsoftonline.com/{configuration["Entra:TenantId"]}/oauth2/v2.0/token";

    // What chapter 8's ClientAssertionCredential sends, with the managed identity's token as the assertion.
    private static Dictionary<string, string> AssertionRequest(IConfiguration configuration, string assertion) => new()
    {
        ["grant_type"] = "client_credentials",
        ["client_id"] = configuration["Digest:ClientId"] ?? "",
        ["client_assertion_type"] = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
        ["client_assertion"] = assertion,
        ["scope"] = "https://graph.microsoft.com/.default",
    };

    private static string FormBody(Dictionary<string, string> form) =>
        string.Join("&", form.Select(parameter => $"{parameter.Key}={Uri.EscapeDataString(parameter.Value)}"));

    private record TokenServiceEntry(string Title, string Method, string Url, string? Authorization, string? RequestBody,
        int Status, string? ResponseBody);

    private static void RecordWhatTheTokenServiceDid(HttpResponseMessage response, HttpTrace trace)
    {
        if (!response.Headers.TryGetValues(DemoTraceHeader, out var values))
        {
            return;
        }
        var entries = JsonSerializer.Deserialize<List<TokenServiceEntry>>(
            Encoding.UTF8.GetString(Convert.FromBase64String(values.First())), JsonSerializerOptions.Web) ?? [];
        foreach (var entry in entries)
        {
            trace.Add(TraceKinds.Chain, entry.Title, entry.Method, entry.Url, requestBody: entry.RequestBody,
                status: entry.Status, responseBody: entry.ResponseBody);
        }
    }
}
