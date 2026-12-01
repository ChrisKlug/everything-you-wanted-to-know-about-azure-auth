// Not compiled. Shown on chapter 5's Code tabs as src/Digest/Program.cs: how the digest connects to SQL, written the
// way you'd write it yourself.

#region snippet: Chapter 5: SQL without a password
// Chapter 4: the digest's registration, with its client secret. A secret in config, again.
//
//   Authentication = SqlAuthenticationMethod.ActiveDirectoryServicePrincipal,
//   UserID = configuration["Entra:ClientId"],
//   Password = configuration["Entra:ClientSecret"],

// The managed identity: no password. SqlClient gets the token from the platform, like Azure.Identity does.
builder.Services.AddScoped(_ => new SqlConnection(new SqlConnectionStringBuilder
{
    DataSource = "kickassdev-calendar.database.windows.net",
    InitialCatalog = "kickass-calendar",
    Authentication = SqlAuthenticationMethod.**ActiveDirectoryManagedIdentity**,
    UserID = builder.Configuration["Entra:ManagedIdentityClientId"],
}.ConnectionString));

// In the database, once, as an Entra admin (setup has already run it). The name is the managed identity's:
//
//   CREATE USER [kickass-calendar-digest] **FROM EXTERNAL PROVIDER**;
//   ALTER ROLE db_datareader ADD MEMBER [kickass-calendar-digest];
#endregion
