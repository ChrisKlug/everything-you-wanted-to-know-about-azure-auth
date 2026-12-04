using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

public static class AddCustomerCommand
{
    // Chapter 7: a customer signs up. The dashboard asks for their tenant ID, and it goes on the list the calendar app
    // and the API check (Customers:TenantIds, through the modes file). No restart: they read it on the next request.
    public static IResourceBuilder<T> WithAddCustomer<T>(this IResourceBuilder<T> resource, ModesFile modes,
        IResourceBuilder<ParameterResource> customerTenants) where T : IResource
    {
        return resource.WithCommand("add-customer", "Add customer", async context =>
        {
            var interaction = context.Services.GetRequiredService<IInteractionService>();
            var result = await interaction.PromptInputsAsync("Add customer",
                "The tenant ID of the organization that signed up. Its users can use the calendar app from the next request on.",
                [new InteractionInput { Name = "TenantId", Label = "Tenant ID", InputType = InputType.Text, Required = true, Placeholder = "00000000-0000-0000-0000-000000000000" }],
                cancellationToken: context.CancellationToken);
            if (result.Canceled)
            {
                return CommandResults.Canceled();
            }

            var tenantId = result.Data[0].Value?.Trim() ?? "";
            if (!Guid.TryParse(tenantId, out _))
            {
                return CommandResults.Failure($"'{tenantId}' isn't a tenant ID.");
            }

            var current = modes.Customers ?? await customerTenants.Resource.GetValueAsync(context.CancellationToken) ?? "";
            var tenants = current.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
            if (!tenants.Contains(tenantId, StringComparer.OrdinalIgnoreCase))
            {
                tenants.Add(tenantId);
            }
            modes.SetCustomers(string.Join(',', tenants));
            context.Logger.LogInformation("Customers: {Tenants}", string.Join(", ", tenants));
            return CommandResults.Success($"{tenantId} is a customer.");
        }, new CommandOptions
        {
            Description = "A new organization signs up: add its tenant ID to the customers.",
            IconName = "PersonAdd",
            IsHighlighted = true,
        });
    }
}
