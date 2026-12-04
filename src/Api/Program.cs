using Microsoft.IdentityModel.Logging;
using Zkd.Demo.Azure.Auth.Modes;
using Microsoft.IdentityModel.Validators;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSayWhatsMissing();

builder.AddServiceDefaults();
builder.AddModes();

// Chapter 3: how the API gets a token for Graph, picked per request by the mode that's set.
builder.Services.AddModeStrategy<IGraphTokenSource>(ModeCatalog.Api.GraphToken, modes => modes
    .Use<ForwardCallersToken>(ModeCatalog.Api.ForwardToken)
    .Use<OnBehalfOfToken>(ModeCatalog.Api.OnBehalfOf));

// For the demo app: the requests the API makes, sent back when it asks.
builder.Services.AddDemoTrace();

// Token validation errors hide the values (they're personal data). Show them, but only in development.
if (builder.Environment.IsDevelopment())
{
    IdentityModelEventSource.ShowPII = true;
    AppContext.SetSwitch("Switch.Microsoft.IdentityModel.DoNotScrubExceptions", true);
}

var authorization = builder.Services.AddAuthorizationBuilder();

builder.Services.AddAuthentication()
    .AddJwtBearer(options =>
    {
        options.Authority = $"https://login.microsoftonline.com/organizations/v2.0";
        options.Audience = builder.Configuration["Entra:ClientId"];
        options.MapInboundClaims = false;
        options.TokenValidationParameters.IssuerValidator = AadIssuerValidator.GetAadIssuerValidator(options.Authority).Validate;
    });

// A user, through an app: the delegated scope. scp is one string, space separated.
authorization.AddPolicy(
    AuthPolicies.ReadCalendar,
    policy => policy.RequireAssertion(context =>
        context.User.FindFirst("scp")?.Value.Split(' ').Contains("KickAssCalendar.Read") == true
    )
);

// An app on its own, nobody signed in: the app role an admin granted it. roles is one claim per role.
authorization.AddPolicy(AuthPolicies.ReadAllCalendars, policy => policy.RequireClaim("roles", "KickAssCalendar.Read.All"));

// Only customers. In real life the list is the sign-up database. Read on every request: the dashboard's Add customer
// changes it (chapter 7).
authorization.AddPolicy(AuthPolicies.Customer, policy => policy.RequireAssertion(context =>
    builder.Configuration["Customers:TenantIds"]?.Split(',').Contains(context.User.FindFirst("tid")?.Value) == true));

builder.Services.AddHttpClient("graph", client => client.BaseAddress = new Uri("https://graph.microsoft.com/v1.0/"));

var app = builder.Build();
app.UseDemoTrace();
app.UseHttpsRedirection();

app.UseAuthentication();
app.UseAuthorization();

// Who the API thinks is calling, straight from the token. Needs the scope, like the calendar (chapter 2).
app.MapGet("/me", (HttpContext context) =>
        context.User.Claims.Select(claim => new { claim.Type, claim.Value })
    )
    .RequireAuthorization(AuthPolicies.ReadCalendar);

// The user's own day: a user, through an app.
app.MapGet("/calendar", CalendarEndpoints.GetCalendarAsync)
    .RequireAuthorization(AuthPolicies.ReadCalendar)
    .RequireAuthorization(AuthPolicies.Customer);

// Anyone's day, for the nightly digest. Nobody is signed in, so only apps an admin gave the role get in.
app.MapGet("/users/{id}/calendar", CalendarEndpoints.GetUserCalendarAsync)
    .RequireAuthorization(AuthPolicies.ReadAllCalendars)
    .RequireAuthorization(AuthPolicies.Customer);

app.MapDefaultEndpoints();

app.Run();
