// Not compiled. Shown on chapters 2, 4 and 7's Code tabs as src/Api/Program.cs: how the Calendar API checks a token at this point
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

#region snippet: Chapter 4: what the API expects
// An app on its own, nobody signed in: the app role an admin granted it. roles is a list, one per role.
authorization.AddPolicy(
    AuthPolicies.ReadAllCalendars,
    policy => policy.RequireClaim("roles", "KickAssCalendar.Read.All")
);

// Anyone's day, for the nightly digest. Only apps with the role get in.
app.MapGet("/users/{id}/calendar", CalendarEndpoints.GetUserCalendarAsync)
    .RequireAuthorization(AuthPolicies.ReadAllCalendars);
#endregion

#region snippet: Chapter 7: only customers, the API
// The API checks it too: a valid token from any tenant isn't enough, the tid has to be a customer's.
authorization.AddPolicy(
    "Customer",
    policy => policy.RequireAssertion(context =>
        customers.Contains(context.User.FindFirst("tid")?.Value) //!
    )
);

app.MapGet("/calendar", CalendarEndpoints.GetCalendarAsync)
    .RequireAuthorization("ReadCalendar")
    .RequireAuthorization("Customer"); //!
#endregion
