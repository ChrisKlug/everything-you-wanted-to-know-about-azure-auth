// Not compiled. Shown on chapter 5's Code tabs as src/Digest/Program.cs: how the digest connects to SQL, written the
// way you'd write it yourself.

#region snippet: Chapter 5: SQL, before
// The server admin, and its password, right there in the code.
// You shouldn't! But you know you do...
var connectionString = new SqlConnectionStringBuilder
{
    DataSource = "kickassdev-calendar.database.windows.net",
    InitialCatalog = "kickass-calendar",
    UserID = "sa", //!
    Password = "P@ssw0rd!", //!
}.ConnectionString;
#endregion

#region snippet: Chapter 5: SQL, after
// The managed identity. No password: SqlClient gets a token from the platform.
var connectionString = new SqlConnectionStringBuilder
{
    DataSource = "kickassdev-calendar.database.windows.net",
    InitialCatalog = "kickass-calendar",
    Authentication = SqlAuthenticationMethod.**ActiveDirectoryManagedIdentity**,
    UserID = builder.Configuration["Entra:ManagedIdentityClientId"], //!
}.ConnectionString;

// In the database, once, as an Entra admin (setup has already run it):
//
//   CREATE USER [kickass-calendar-digest] **FROM EXTERNAL PROVIDER**;
//   ALTER ROLE db_datareader ADD MEMBER [kickass-calendar-digest];
#endregion
