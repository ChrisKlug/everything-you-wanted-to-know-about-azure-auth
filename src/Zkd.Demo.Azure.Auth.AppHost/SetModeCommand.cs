using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Zkd.Demo.Azure.Auth.Modes;

public static class SetModeCommand
{
    // Points the resource at the modes file, and gives it a "Set mode" command in the dashboard: a dropdown per
    // setting, with what's set now preselected. The app picks the change up on its next request, no restart.
    public static IResourceBuilder<T> WithModes<T>(this IResourceBuilder<T> resource, ModesFile modes)
        where T : IResourceWithEnvironment
    {
        var settings = ModeCatalog.ByResource[resource.Resource.Name];

        return resource
            .WithEnvironment(ModeCatalog.FileVariable, modes.Path)
            .WithCommand("set-mode", "Set mode", async context =>
            {
                var interaction = context.Services.GetRequiredService<IInteractionService>();
                var inputs = settings.Select(setting => new InteractionInput
                {
                    Name = setting.Key,
                    Label = setting.Label,
                    Description = setting.Description,
                    InputType = InputType.Choice,
                    Required = true,
                    Options = setting.Options.Select(option => KeyValuePair.Create(option.Value, option.Label)).ToList(),
                    Value = modes.Get(setting.Key),
                }).ToList();

                var result = await interaction.PromptInputsAsync("Set mode", $"How {resource.Resource.Name} behaves from its next request on.",
                    inputs, cancellationToken: context.CancellationToken);
                if (result.Canceled)
                {
                    return CommandResults.Canceled();
                }

                var chosen = result.Data.ToDictionary(input => input.Name, input => input.Value ?? modes.Get(input.Name));
                modes.Set(chosen);

                var summary = string.Join(", ", settings.Select(setting =>
                    $"{setting.Label}: {setting.Options.Single(option => option.Value == chosen[setting.Key]).Label}"));
                context.Logger.LogInformation("{Resource} mode set. {Summary}", resource.Resource.Name, summary);
                return CommandResults.Success(summary);
            }, new CommandOptions
            {
                Description = "Switch how this resource behaves, without a code change.",
                IconName = "Options",
                IsHighlighted = true,
            });
    }
}
