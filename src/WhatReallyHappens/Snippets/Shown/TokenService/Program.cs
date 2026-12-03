// Not compiled. Shown on chapter 6's Code tabs as src/TokenService/Program.cs: how the token service gets the managed
// identity's token from Entra, written the way you'd write it yourself.

#region snippet: Chapter 6: federated credential, HttpClient
// Client credentials, as the managed identity. No secret: the credential is a token from someone the managed
// identity's federated credential trusts (issuer, subject and audience have to match).
var response = await http.PostAsync(
    "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
    new FormUrlEncodedContent(new Dictionary<string, string>
    {
        ["grant_type"] = "client_credentials",
        ["client_id"] = managedIdentityClientId,
        ["client_assertion_type"] = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer", //!
        ["client_assertion"] = await login.GetIdTokenAsync(), //!
        ["scope"] = $"{resource}/.default",
    }));
var accessToken = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("access_token").GetString();
#endregion

#region snippet: Chapter 6: federated credential, IdentityModel
// The same with Duende.IdentityModel: RequestClientCredentialsTokenAsync, with a ClientAssertion instead of a secret.
var response = await http.RequestClientCredentialsTokenAsync(new ClientCredentialsTokenRequest
{
    Address = "https://login.microsoftonline.com/kickassdev.se/oauth2/v2.0/token",
    ClientId = managedIdentityClientId,
    ClientAssertion = new ClientAssertion //!
    { //!
        Type = OidcConstants.ClientAssertionTypes.JwtBearer, //!
        Value = await login.GetIdTokenAsync(), //!
    }, //!
    Scope = $"{resource}/.default",
});

var accessToken = response.AccessToken;
#endregion

#region snippet: Chapter 6: federated credential, Azure.Identity
// The same with Azure.Identity: a credential whose secret is a callback that hands over the token.
var credential = new **ClientAssertionCredential**(
    tenantId,
    managedIdentityClientId,
    async cancellationToken => await login.GetIdTokenAsync() //!
);

var accessToken = await credential.GetTokenAsync(new([$"{resource}/.default"]), cancellationToken);
#endregion
