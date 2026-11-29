// Not compiled. Shown on chapter 2's Code tab as src/Api/Program.cs: how the Calendar API checks a token at this point
// in the talk, single tenant. The real one already has chapter 6's multi-tenant version, which the demo needs.

#region snippet: Chapter 2: what the API expects
// A token for this API: Entra signed it, and aud is this API's client ID.
builder.Services.AddAuthentication()
    .AddJwtBearer(options =>
    {
        options.Authority = $"https://login.microsoftonline.com/{builder.Configuration["Entra:TenantId"]}/v2.0";
        options.Audience = builder.Configuration["Entra:ClientId"];
        options.MapInboundClaims = false;
    });

// A user, through an app: the delegated scope. scp is one string, space separated.
authorization.AddPolicy(
    AuthPolicies.ReadCalendar,
    policy => policy.RequireAssertion(context =>
        context.User.FindFirst("scp")?.Value.Split(' ').Contains("KickAssCalendar.Read") == true
    )
);
#endregion
