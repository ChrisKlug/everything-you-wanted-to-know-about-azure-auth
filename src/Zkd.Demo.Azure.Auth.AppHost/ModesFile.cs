using System.Text.Json;
using System.Text.Json.Nodes;
using Zkd.Demo.Azure.Auth.Modes;

// The modes, as the apps read them: { "Modes": { "Api": { "GraphToken": "forward-token" }, ... } }, and the
// customer list once chapter 7 has added one: { "Customers": { "TenantIds": "..." } }.
// Every AppHost start writes the defaults, so a rehearsal doesn't change the next run.
public sealed class ModesFile
{
    private readonly Lock _lock = new();
    private readonly Dictionary<string, string> _values;

    public ModesFile(string path)
    {
        Path = path;
        _values = ModeCatalog.All.ToDictionary(setting => setting.Key, setting => setting.Default);
        Save();
    }

    public string Path { get; }

    // Chapter 7: the customer list, once the dashboard's Add customer has changed it. Until then the apps use the
    // customer-tenants parameter, as set at start.
    private string? _customers;

    public string? Customers
    {
        get
        {
            lock (_lock)
            {
                return _customers;
            }
        }
    }

    public void SetCustomers(string tenantIds)
    {
        lock (_lock)
        {
            _customers = tenantIds;
            Save();
        }
    }

    public string Get(string key)
    {
        lock (_lock)
        {
            return _values[key];
        }
    }

    public void Set(IReadOnlyDictionary<string, string> values)
    {
        lock (_lock)
        {
            foreach (var (key, value) in values)
            {
                _values[key] = value;
            }
            Save();
        }
    }

    // Written next to the file and moved over it, so an app never reads half a file.
    private void Save()
    {
        var modes = new JsonObject();
        foreach (var (key, value) in _values)
        {
            var (group, name) = ModeOptions.Split(key);
            ((modes[group] ??= new JsonObject()) as JsonObject)![name] = value;
        }
        var root = new JsonObject { [ModeCatalog.Section] = modes };
        if (_customers is not null)
        {
            root["Customers"] = new JsonObject { ["TenantIds"] = _customers };
        }
        var json = root.ToJsonString(new JsonSerializerOptions { WriteIndented = true });

        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(Path)!);
        var temporary = Path + ".tmp";
        File.WriteAllText(temporary, json);
        File.Move(temporary, Path, overwrite: true);
    }
}
