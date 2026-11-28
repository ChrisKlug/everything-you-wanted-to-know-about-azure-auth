using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Zkd.Demo.Azure.Auth.Modes;

// The current modes, from the modes file. Bound to Modes:*, so IOptionsMonitor sees a change as soon as the file changes.
public sealed class ModeOptions : Dictionary<string, Dictionary<string, string>>
{
    public ModeOptions() : base(StringComparer.OrdinalIgnoreCase) { }

    // "Api:GraphToken" is Modes:Api:GraphToken. Nothing set means the setting's default.
    public string Get(string key)
    {
        var (group, name) = Split(key);
        return TryGetValue(group, out var values) && values.TryGetValue(name, out var value) && !string.IsNullOrEmpty(value)
            ? value
            : ModeCatalog.Find(key).Default;
    }

    public static (string Group, string Name) Split(string key)
    {
        var parts = key.Split(':', 2);
        return (parts[0], parts[1]);
    }
}

public static class ModeExtensions
{
    // Reads the modes file the AppHost points at, and reloads it when the Set mode command changes it.
    public static TBuilder AddModes<TBuilder>(this TBuilder builder) where TBuilder : IHostApplicationBuilder
    {
        var file = builder.Configuration[ModeCatalog.FileVariable];
        if (!string.IsNullOrEmpty(file))
        {
            builder.Configuration.AddJsonFile(file, optional: true, reloadOnChange: true);
        }
        builder.Services.Configure<ModeOptions>(builder.Configuration.GetSection(ModeCatalog.Section));
        return builder;
    }

    // The strategy pattern, picked per request. One interface, one small class per mode:
    //
    //   services.AddModeStrategy<IGraphTokenSource>(ModeCatalog.Api.GraphToken, modes => modes
    //       .Use<ForwardCallersToken>(ModeCatalog.Api.ForwardToken)
    //       .Use<OnBehalfOfToken>(ModeCatalog.Api.OnBehalfOf));
    //
    // Then inject IGraphTokenSource as usual. Each request gets the class for the mode that's set right now.
    public static IServiceCollection AddModeStrategy<TStrategy>(this IServiceCollection services, string key,
        Action<ModeStrategyBuilder<TStrategy>> configure) where TStrategy : class
    {
        configure(new ModeStrategyBuilder<TStrategy>(services));
        services.AddScoped<TStrategy>(provider =>
        {
            var mode = provider.GetRequiredService<IOptionsMonitor<ModeOptions>>().CurrentValue.Get(key);
            return provider.GetKeyedService<TStrategy>(mode)
                ?? throw new InvalidOperationException($"No {typeof(TStrategy).Name} for mode '{mode}' of {key}.");
        });
        return services;
    }
}

public sealed class ModeStrategyBuilder<TStrategy>(IServiceCollection services) where TStrategy : class
{
    public ModeStrategyBuilder<TStrategy> Use<TImplementation>(string mode) where TImplementation : class, TStrategy
    {
        services.AddKeyedScoped<TStrategy, TImplementation>(mode);
        return this;
    }
}
