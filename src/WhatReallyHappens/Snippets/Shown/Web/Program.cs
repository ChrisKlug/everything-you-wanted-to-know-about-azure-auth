// Not compiled. Shown on chapter 7's Code tabs as src/Web/Program.cs: how the calendar app signs people in, single
// tenant and multi-tenant, written the way you'd write it yourself.

#region snippet: Chapter 7: authority, before
// Single tenant: only KickAssDev's own users. Anyone else gets AADSTS50020.
.AddOpenIdConnect(options =>
{
    options.Authority = $"https://login.microsoftonline.com/{builder.Configuration["Entra:TenantId"]}/v2.0"; //!
    options.ClientId = builder.Configuration["Entra:ClientId"];
    options.ClientSecret = builder.Configuration["Entra:ClientSecret"];
    options.ResponseType = "code";
});
#endregion

#region snippet: Chapter 7: authority, after
// Multi-tenant: any organization's users. The same in the calendar app and the API.
.AddOpenIdConnect(options =>
{
    options.Authority = "https://login.microsoftonline.com/organizations/v2.0"; //!
    options.ClientId = builder.Configuration["Entra:ClientId"];
    options.ClientSecret = builder.Configuration["Entra:ClientSecret"];
    options.ResponseType = "code";

    // Every tenant has its own issuer (https://login.microsoftonline.com/{tid}/v2.0), so "is it the issuer I
    // expect?" becomes "is it Entra, and does the issuer match the token's tid?".
    options.TokenValidationParameters.IssuerValidator = //!
        AadIssuerValidator.GetAadIssuerValidator(options.Authority).Validate; //!
});
#endregion

#region snippet: Chapter 7: only customers, the calendar app
// Multi-tenant means anyone with a work account can sign in. Not everyone is a customer: the tid says which
// organization they're from. In real life the list is the sign-up database.
options.Events.OnTokenValidated = context =>
{
    var tenant = context.Principal!.FindFirst("tid")!.Value; //!
    if (!customers.Contains(tenant)) //!
    {
        context.Response.Redirect(notACustomerPage);
        context.HandleResponse();
    }
    return Task.CompletedTask;
};
#endregion
