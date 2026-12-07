namespace Zkd.Demo.Azure.Auth.Modes;

// One choice in a mode's dropdown. Value goes in the modes file, Label is what the dashboard shows.
public record ModeOption(string Value, string Label);

// One thing that can be switched, like "how the API gets its Graph token". The first option is the default.
public record ModeSetting(string Key, string Label, string Description, IReadOnlyList<ModeOption> Options)
{
    public string Default => Options[0].Value;
}

// Every mode in the demo, by the Aspire resource it belongs to. The AppHost builds its Set mode dropdowns from this,
// the apps pick their strategies with the same keys.
public static class ModeCatalog
{
    // Where the modes file is. The AppHost sets it on every resource that has modes.
    public const string FileVariable = "MODES_FILE";

    // The configuration section the modes file fills: Modes:<Key>.
    public const string Section = "Modes";

    public static class Api
    {
        // Chapter 3: how the Calendar API gets a token for Graph, as the user.
        public const string GraphToken = "Api:GraphToken";
        public const string ForwardToken = "forward-token";
        public const string OnBehalfOf = "on-behalf-of";
    }

    public static class Web
    {
        // Chapter 7: where the calendar app sends people to sign in. Its own tenant, or any organization.
        public const string Authority = "Web:Authority";
        public const string Tenant = "tenant";
        public const string Organizations = "organizations";
    }

    public static class Digest
    {
        // Chapters 4, 5 and 7: who the digest is to Entra.
        public const string Credential = "Digest:Credential";
        public const string ClientSecret = "client-secret";
        public const string ManagedIdentity = "managed-identity";
        public const string ManagedIdentityAsFederatedCredential = "managed-identity-federated";

        // Chapters 4 and 7: where the digest gets each subscriber's day.
        public const string Data = "Digest:Data";
        public const string ViaApi = "via-api";
        public const string GraphDirectly = "graph-directly";
    }

    public static readonly IReadOnlyDictionary<string, IReadOnlyList<ModeSetting>> ByResource =
        new Dictionary<string, IReadOnlyList<ModeSetting>>
        {
            ["calendar-api"] =
            [
                new(Api.GraphToken, "Graph token", "How the API gets a token for Graph, as the signed-in user.",
                [
                    // On-Behalf-Of is the default: chapter 3 only explains forwarding, it doesn't show it.
                    new(Api.OnBehalfOf, "On-Behalf-Of"),
                    new(Api.ForwardToken, "Forward the caller's token"),
                ]),
            ],
            ["web"] =
            [
                new(Web.Authority, "Authority", "Where the calendar app sends people to sign in.",
                [
                    new(Web.Tenant, "KickAssDev's tenant (single tenant)"),
                    new(Web.Organizations, "/organizations (multi-tenant)"),
                ]),
            ],
            ["digest"] =
            [
                new(Digest.Credential, "Credential", "Who the digest is to Entra.",
                [
                    new(Digest.ClientSecret, "Client secret"),
                    new(Digest.ManagedIdentity, "Managed identity"),
                    new(Digest.ManagedIdentityAsFederatedCredential, "Digest registration, managed identity as credential"),
                ]),
                new(Digest.Data, "Calendar data", "Where the digest gets each subscriber's day.",
                [
                    new(Digest.ViaApi, "Through the Calendar API"),
                    new(Digest.GraphDirectly, "Graph directly"),
                ]),
            ],
        };

    public static ModeSetting Find(string key) =>
        ByResource.Values.SelectMany(settings => settings).Single(setting => setting.Key == key);

    public static IEnumerable<ModeSetting> All => ByResource.Values.SelectMany(settings => settings);
}
