using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Validators;
using Zkd.Demo.Azure.Auth.Modes;
using Zkd.Demo.Azure.Auth.Web.Pages;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.AddModes();

builder.Services.AddRazorPages();
builder.Services.AddHttpClient("graph", client => client.BaseAddress = new Uri("https://graph.microsoft.com/v1.0/"));
builder.Services.AddHttpClient("calendar-api", client => client.BaseAddress = new Uri("https+http://calendar-api"));

builder.Services.AddAuthentication(options =>
    {
        options.DefaultScheme = "Cookies";
        options.DefaultChallengeScheme = "OpenIdConnect";
    })
    .AddCookie()
    .AddOpenIdConnect(options =>
    {
        options.Authority = "https://login.microsoftonline.com/organizations/v2.0";
        options.ClientId = builder.Configuration["Entra:ClientId"];
        options.ClientSecret = builder.Configuration["Entra:ClientSecret"];
        options.ResponseType = "code";
        options.Scope.Add("api://kickassdev.se/calendar/.default");
        options.Scope.Add("offline_access");
        options.SaveTokens = true;
        options.MapInboundClaims = false;
        options.TokenValidationParameters.IssuerValidator = AadIssuerValidator.GetAadIssuerValidator(options.Authority).Validate;
        // Chapter 7, demo plumbing: the Authority mode. Single tenant sends people to KickAssDev's own sign-in page, like
        // a single-tenant app would (John gets AADSTS50020). Everything else stays multi-tenant, as the snippets show.
        options.Events.OnRedirectToIdentityProvider = context =>
        {
            var mode = context.HttpContext.RequestServices.GetRequiredService<IOptionsMonitor<ModeOptions>>().CurrentValue;
            if (mode.Get(ModeCatalog.Web.Authority) == ModeCatalog.Web.Tenant)
            {
                context.ProtocolMessage.IssuerAddress = context.ProtocolMessage.IssuerAddress
                    .Replace("/organizations/", $"/{builder.Configuration["Entra:TenantId"]}/");
            }
            // Not part of the talk: /consent-lab picks the scopes and the prompt itself.
            if (context.Properties.Items.TryGetValue(ConsentLab.ScopeItem, out var labScope) && labScope is not null)
            {
                context.ProtocolMessage.Scope = labScope;
            }
            if (context.Properties.Items.TryGetValue(ConsentLab.PromptItem, out var labPrompt) && !string.IsNullOrEmpty(labPrompt))
            {
                context.ProtocolMessage.Prompt = labPrompt;
            }
            return Task.CompletedTask;
        };
        options.Events.OnTokenValidated = context =>
        {
            var tenant = context.Principal!.FindFirst("tid")!.Value;
            if (!builder.Configuration["Customers:TenantIds"]!.Split(',').Contains(tenant))
            {
                context.Response.Redirect($"/magic-word?tenant={tenant}");
                context.HandleResponse();
            }
            return Task.CompletedTask;
        };
    });

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Error");
    app.UseHsts();
}

app.UseHttpsRedirection();

app.UseRouting();

app.UseAuthentication();
app.UseAuthorization();

app.MapStaticAssets();
app.MapRazorPages()
   .WithStaticAssets();

app.MapDefaultEndpoints();

app.Run();
