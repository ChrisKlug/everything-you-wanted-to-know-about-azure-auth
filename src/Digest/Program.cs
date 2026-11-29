using Zkd.Demo.Azure.Auth.Modes;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.AddModes();

// Who the digest is to Entra, picked per run by the Credential mode (chapters 4, 5 and 7).
builder.Services.AddModeStrategy<IDigestCredential>(ModeCatalog.Digest.Credential, modes => modes
    .Use<ClientSecretDigestCredential>(ModeCatalog.Digest.ClientSecret)
    .Use<ManagedIdentityDigestCredential>(ModeCatalog.Digest.ManagedIdentity)
    .Use<FederatedDigestCredential>(ModeCatalog.Digest.ManagedIdentityAsFederatedCredential));

// Where each subscriber's day comes from, picked per run by the Calendar data mode (chapters 4 and 7).
builder.Services.AddModeStrategy<ICalendarSource>(ModeCatalog.Digest.Data, modes => modes
    .Use<ViaCalendarApi>(ModeCatalog.Digest.ViaApi)
    .Use<GraphDirectly>(ModeCatalog.Digest.GraphDirectly));

// For the demo app: the requests the digest makes, sent back when it asks.
builder.Services.AddDemoTrace();

builder.Services.AddHttpClient("calendar-api", client => client.BaseAddress = new Uri("https+http://calendar-api"));

var app = builder.Build();
app.UseDemoTrace();

// The nightly job. Aspire's Send digest command, or the demo app's Run the digest, runs it now.
app.MapPost("/send", Digest.SendAsync);
app.MapDefaultEndpoints();

app.Run();
