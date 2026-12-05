using System.Text;
using System.Text.Json;
using Zkd.Demo.Azure.Auth.WhatReallyHappens.Recording;

namespace Zkd.Demo.Azure.Auth.WhatReallyHappens.Chapters;

// Chapter 9: federated credentials don't chain. On the laptop the managed identity's token comes from a federated
// credential (the Google login, chapter 6). Try to use that token as the digest registration's credential anyway, the
// way chapter 8's code does in Azure, and Entra says no.
public static class Chapter9
{
    private const string DemoTraceHeader = "X-Demo-Trace";

    public static void MapChapter9(this RouteGroupBuilder bff, RouteGroupBuilder changes)
    {
        changes.MapPost("/ch9/chain", async (IConfiguration configuration, IHttpClientFactory httpClientFactory, HttpTrace trace) =>
        {
            var client = httpClientFactory.CreateClient();

            // 1. The managed identity's token for api://AzureADTokenExchange, from "the platform". X-Demo-Chain: the
            //    real one from Entra, not the token service's shortcut.
            var resource = Uri.EscapeDataString("api://AzureADTokenExchange");
            var clientId = Uri.EscapeDataString(configuration["Digest:ManagedIdentityClientId"] ?? "");
            using var identityRequest = new HttpRequestMessage(HttpMethod.Get,
                $"{configuration["IDENTITY_ENDPOINT"]}?api-version=2019-08-01&resource={resource}&client_id={clientId}");
            identityRequest.Headers.Add("X-IDENTITY-HEADER", configuration["IDENTITY_HEADER"]);
            identityRequest.Headers.Add("X-Demo-Chain", "1");
            identityRequest.Headers.Add(DemoTraceHeader, "1");
            using var identityResponse = await client.SendAsync(identityRequest);
            var identityBody = await identityResponse.Content.ReadAsStringAsync();
            RecordWhatTheTokenServiceDid(identityResponse, trace);
            if (!identityResponse.IsSuccessStatusCode)
            {
                trace.Add(TraceKinds.ChainRun, "The try", "POST", "/ch9/chain", status: (int)identityResponse.StatusCode);
                return Results.Ok(new { Status = (int)identityResponse.StatusCode, Body = identityBody });
            }
            var managedIdentityToken = JsonDocument.Parse(identityBody).RootElement.GetProperty("access_token").GetString()!;

            // 2. That token as the digest registration's credential, the way chapter 8's ClientAssertionCredential sends it.
            var tokenEndpoint = $"https://login.microsoftonline.com/{configuration["Entra:TenantId"]}/oauth2/v2.0/token";
            var form = new Dictionary<string, string>
            {
                ["grant_type"] = "client_credentials",
                ["client_id"] = configuration["Digest:ClientId"] ?? "",
                ["client_assertion_type"] = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
                ["client_assertion"] = managedIdentityToken,
                ["scope"] = "https://graph.microsoft.com/.default",
            };
            using var response = await client.PostAsync(tokenEndpoint, new FormUrlEncodedContent(form));
            var body = await response.Content.ReadAsStringAsync();
            trace.Add(TraceKinds.Chain, "The digest asks Entra for a token, with the managed identity's token as its credential",
                "POST", tokenEndpoint, requestBody: await new FormUrlEncodedContent(form).ReadAsStringAsync(),
                status: (int)response.StatusCode, responseBody: body);
            trace.Add(TraceKinds.ChainRun, "The try", "POST", "/ch9/chain", status: (int)response.StatusCode);
            return Results.Ok(new { Status = (int)response.StatusCode, Body = body });
        });
    }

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
