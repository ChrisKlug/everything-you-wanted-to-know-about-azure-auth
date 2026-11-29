using Azure.Core;
using Azure.Core.Pipeline;
using Azure.Identity;
using Microsoft.Data.SqlClient;

// Who the digest is to Entra, for its tokens and for SQL. One class per Credential mode.
public interface IDigestCredential
{
    TokenCredential Credential { get; }

    SqlConnection Subscribers();

    // A single-tenant registration, or a managed identity, only gets tokens in its own tenant. Customers in other
    // tenants need the digest's registration to be multi-tenant (chapter 7).
    bool AllTenants { get; }
}

// Created per run, so every run asks Entra again and the request is on screen. In real life: one, and its cache.
// The requests go through the HttpClient factory, so the demo trace sees them.
static class DigestCredentialDefaults
{
    public static T Options<T>(IHttpClientFactory httpClientFactory, T options) where T : TokenCredentialOptions
    {
        options.Transport = new HttpClientTransport(httpClientFactory.CreateClient("entra"));
        return options;
    }

    public static SqlConnectionStringBuilder Database() => new()
    {
        DataSource = "kickassdev-calendar.database.windows.net",
        InitialCatalog = "kickass-calendar",
    };
}

// Chapter 4: the digest's own app registration, with a client secret.
public sealed class ClientSecretDigestCredential(IConfiguration configuration, IHttpClientFactory httpClientFactory) : IDigestCredential
{
    public TokenCredential Credential { get; } = new ClientSecretCredential(
        configuration["Entra:TenantId"], configuration["Entra:ClientId"], configuration["Entra:ClientSecret"],
        DigestCredentialDefaults.Options(httpClientFactory, new ClientSecretCredentialOptions { DisableInstanceDiscovery = true }));

    // The same secret for SQL. The registration is a database user (CREATE USER ... FROM EXTERNAL PROVIDER).
    public SqlConnection Subscribers()
    {
        var connection = DigestCredentialDefaults.Database();
        connection.Authentication = SqlAuthenticationMethod.ActiveDirectoryServicePrincipal;
        connection.UserID = configuration["Entra:ClientId"];
        connection.Password = configuration["Entra:ClientSecret"];
        return new SqlConnection(connection.ConnectionString);
    }

    public bool AllTenants => false;
}

// Chapter 4's end: the managed identity. No secret anywhere: the platform hands out its tokens (the token service, locally).
public sealed class ManagedIdentityDigestCredential(IConfiguration configuration, IHttpClientFactory httpClientFactory) : IDigestCredential
{
    public TokenCredential Credential { get; } = new ManagedIdentityCredential(
        DigestCredentialDefaults.Options(httpClientFactory,
            new ManagedIdentityCredentialOptions(ManagedIdentityId.FromUserAssignedClientId(configuration["Entra:ManagedIdentityClientId"]))));

    public SqlConnection Subscribers()
    {
        var connection = DigestCredentialDefaults.Database();
        connection.Authentication = SqlAuthenticationMethod.ActiveDirectoryManagedIdentity;
        connection.UserID = configuration["Entra:ManagedIdentityClientId"];
        return new SqlConnection(connection.ConnectionString);
    }

    public bool AllTenants => false;
}

// Chapter 7: the digest's own registration, in whichever tenant asks, with the managed identity's token as its
// credential. The registration's federated credential trusts it.
public sealed class FederatedDigestCredential(IConfiguration configuration, IHttpClientFactory httpClientFactory) : IDigestCredential
{
    private readonly ManagedIdentityCredential managedIdentity = new(
        DigestCredentialDefaults.Options(httpClientFactory,
            new ManagedIdentityCredentialOptions(ManagedIdentityId.FromUserAssignedClientId(configuration["Entra:ManagedIdentityClientId"]))));

    public TokenCredential Credential => new ClientAssertionCredential(
        configuration["Entra:TenantId"],
        configuration["Entra:ClientId"],
        async cancellationToken => (await managedIdentity.GetTokenAsync(new(["api://AzureADTokenExchange/.default"]), cancellationToken)).Token,
        DigestCredentialDefaults.Options(httpClientFactory,
            new ClientAssertionCredentialOptions { AdditionallyAllowedTenants = { "*" }, DisableInstanceDiscovery = true }));

    // Who wants a digest: the managed identity is the database user.
    public SqlConnection Subscribers()
    {
        var connection = DigestCredentialDefaults.Database();
        connection.Authentication = SqlAuthenticationMethod.ActiveDirectoryManagedIdentity;
        connection.UserID = configuration["Entra:ManagedIdentityClientId"];
        return new SqlConnection(connection.ConnectionString);
    }

    public bool AllTenants => true;
}
