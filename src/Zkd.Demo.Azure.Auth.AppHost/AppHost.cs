using Zkd.Demo.Azure.Auth.Modes;

// The new 60-minute talk: Damon's "What really happens" demo app, and the calendar app John and Dennis use.
// Setup (setup.sh in the talk's OneDrive folder) fills in the parameters, except the web registration, which is created live.
var builder = DistributedApplication.CreateBuilder(args);

var tenantId = builder.AddParameter("kickass-tenant-id")
    .WithDescription("The **Directory (tenant) ID** of the Kick-Ass Development tenant.", enableMarkdown: true);
// Created live in chapter 1, so no default: the dashboard asks for both, and they're set on stage.
var webClientId = builder.AddParameter("web-client-id")
    .WithDescription("The **Application (client) ID** of the *Kick-Ass Calendar* app registration, created in chapter 1.", enableMarkdown: true);
var webClientSecret = builder.AddParameter("web-client-secret", secret: true)
    .WithDescription("A **client secret** created under *Certificates & secrets* on the *Kick-Ass Calendar* app registration.", enableMarkdown: true);
var calendarApiClientId = builder.AddParameter("calendar-api-client-id")
    .WithDescription("The **Application (client) ID** of the *Kick-Ass Calendar API* app registration.", enableMarkdown: true);
var calendarApiClientSecret = builder.AddParameter("calendar-api-client-secret", secret: true)
    .WithDescription("A **client secret** on the *Kick-Ass Calendar API* app registration.", enableMarkdown: true);
var digestClientId = builder.AddParameter("digest-client-id")
    .WithDescription("The **Application (client) ID** of the *Kick-Ass Calendar Digest* app registration.", enableMarkdown: true);
var digestClientSecret = builder.AddParameter("digest-client-secret", secret: true)
    .WithDescription("A **client secret** on the *Kick-Ass Calendar Digest* app registration, for chapter 4's first mode.", enableMarkdown: true);
// Chapter 4: the digest reads its subscribers as the SQL server's admin, with a password, the way people do. Chapter 5
// swaps it for the managed identity.
var sqlPassword = builder.AddParameter("sql-password", secret: true)
    .WithDescription("The password of the **kickassadmin** server admin on *kickassdev-calendar*. Setup sets it.", enableMarkdown: true);
var digestIdentityClientId = builder.AddParameter("digest-identity-client-id")
    .WithDescription("The **Client ID** of the *kickass-calendar-digest* managed identity.", enableMarkdown: true);
var googleClientSecret = builder.AddParameter("google-client-secret", secret: true)
    .WithDescription("The **client secret** of the Google OAuth client the token service signs in with. It's in 1Password.", enableMarkdown: true);
// In real life this is the sign-up database. Setup puts KickAssDev here; InGenDino is added in chapter 6.
var customerTenants = builder.AddParameter("customer-tenants")
    .WithDescription("The **tenant IDs** of the organizations that are customers, comma separated.", enableMarkdown: true);

// The modes the Set mode commands change. Back to the defaults on every start.
var modes = new ModesFile(Path.Combine(Path.GetTempPath(), "kickass-demo", "modes.json"));

var calendarApi = builder.AddDotnetProject("calendar-api", "../Api")
    .WithEnvironment("Customers__TenantIds", customerTenants)
    .WithEnvironment("Entra__TenantId", tenantId)
    .WithEnvironment("Entra__ClientId", calendarApiClientId)
    .WithEnvironment("Entra__ClientSecret", calendarApiClientSecret)
    .WithModes(modes);

// Catches the digest's mail, so nothing leaves the laptop. Docker has to be running.
var mailpit = builder.AddContainer("mailpit", "axllent/mailpit", "v1.31.4")
    .WithHttpEndpoint(targetPort: 8025, name: "http")
    .WithEndpoint(targetPort: 1025, name: "smtp", scheme: "tcp")
    .WithUrlForEndpoint("http", url => url.DisplayText = "Inbox")
    .WithUrlForEndpoint("smtp", url => url.DisplayLocation = UrlDisplayLocation.DetailsOnly);

// Plays the Azure platform: the managed identity endpoint App Service gives an app. Chapter 5.
var identityHeader = Guid.NewGuid().ToString("N");
var tokenService = builder.AddDotnetProject("token-service", "../TokenService")
    .WithEnvironment("IDENTITY_HEADER", identityHeader)
    .WithEnvironment("Entra__TenantId", tenantId)
    .WithEnvironment("Google__ClientSecret", googleClientSecret)
    .WithUrls(context =>
    {
        foreach (var url in context.Urls.ToList())
        {
            switch (url.Endpoint?.EndpointName)
            {
                case "https":
                    url.DisplayText = "Google login";
                    url.Url = $"{url.Url.TrimEnd('/')}/google/login";
                    break;
                case "http":
                    url.DisplayLocation = UrlDisplayLocation.DetailsOnly;
                    break;
            }
        }
    });
var identityEndpoint = ReferenceExpression.Create($"{tokenService.GetEndpoint("http")}/msi/token");

var digest = builder.AddDotnetProject("digest", "../Digest")
    .WithReference(calendarApi)
    .WithEnvironment("Smtp__Endpoint", mailpit.GetEndpoint("smtp"))
    .WithEnvironment("Entra__TenantId", tenantId)
    .WithEnvironment("Entra__ClientId", digestClientId)
    .WithEnvironment("Entra__ClientSecret", digestClientSecret)
    .WithEnvironment("IDENTITY_ENDPOINT", identityEndpoint)
    .WithEnvironment("IDENTITY_HEADER", identityHeader)
    .WithEnvironment("Entra__ManagedIdentityClientId", digestIdentityClientId)
    .WithEnvironment("Sql__UserName", "kickassadmin")
    .WithEnvironment("Sql__Password", sqlPassword)
    .WithModes(modes)
    .WithHttpCommand("/send", "Send digest", commandOptions: new()
    {
        Method = HttpMethod.Post,
        Description = "Runs the nightly digest now.",
        IconName = "Mail",
    });

// The calendar app, for John Hammond and Dennis Nedry in their own browser profiles.
builder.AddDotnetProject("web", "../Web")
    .WithReference(calendarApi)
    // Chapter 7: single tenant or /organizations, from the dashboard.
    .WithModes(modes)
    // Chapter 7: InGen Dino signs up.
    .WithAddCustomer(modes, customerTenants)
    // Chapter 8: signing up for the digest writes to SQL, as the server admin.
    .WithEnvironment("Sql__UserName", "kickassadmin")
    .WithEnvironment("Sql__Password", sqlPassword)
    .WithEnvironment("Digest__ClientId", digestClientId)
    .WithEnvironment("Customers__TenantIds", customerTenants)
    .WithEnvironment("Entra__TenantId", tenantId)
    .WithEnvironment("Entra__ClientId", webClientId)
    .WithEnvironment("Entra__ClientSecret", webClientSecret)
    .WithUrls(context =>
    {
        foreach (var url in context.Urls.ToList())
        {
            switch (url.Endpoint?.EndpointName)
            {
                case "https":
                    url.DisplayText = "Calendar app";
                    break;
                case "http":
                    url.DisplayLocation = UrlDisplayLocation.DetailsOnly;
                    break;
            }
        }
    });

// Damon's screen, part one: the React front end, as a Vite dev server, so changes show up without a restart.
// Nobody opens it directly: the backend below proxies it, so the browser sees one origin.
var whatReallyHappensUi = builder.AddViteApp("what-really-happens-ui", "../WhatReallyHappens/ClientApp")
    .WithUrls(context =>
    {
        foreach (var url in context.Urls)
        {
            url.DisplayLocation = UrlDisplayLocation.DetailsOnly;
        }
    });

// Damon's screen, part two: the backend. Signs in with the same web registration as the calendar app.
var whatReallyHappens = builder.AddDotnetProject("what-really-happens", "../WhatReallyHappens")
    .WithReference(whatReallyHappensUi)
    .WaitFor(whatReallyHappensUi)
    .WithReference(calendarApi)
    // Chapter 4's Run the digest.
    .WithReference(digest)
    .WithEnvironment(ModeCatalog.FileVariable, modes.Path)
    .WithEnvironment("Entra__TenantId", tenantId)
    .WithEnvironment("Entra__ClientId", webClientId)
    .WithEnvironment("Entra__ClientSecret", webClientSecret)
    .WithEnvironment("CalendarApi__ClientId", calendarApiClientId)
    .WithEnvironment("Digest__ClientId", digestClientId)
    .WithEnvironment("Digest__ManagedIdentityClientId", digestIdentityClientId)
    // Chapter 9: the managed identity's token, as the digest would get it. The reference also names it on screen.
    .WithReference(tokenService)
    .WithEnvironment("IDENTITY_ENDPOINT", identityEndpoint)
    .WithEnvironment("IDENTITY_HEADER", identityHeader)
    .WithUrls(context =>
    {
        foreach (var url in context.Urls.ToList())
        {
            switch (url.Endpoint?.EndpointName)
            {
                case "https":
                    url.DisplayText = "What really happens";
                    break;
                case "http":
                    url.DisplayLocation = UrlDisplayLocation.DetailsOnly;
                    break;
            }
        }
    });

// In the dashboard, the front end sits under the backend that serves it.
whatReallyHappensUi.WithParentRelationship(whatReallyHappens);

builder.Build().Run();
