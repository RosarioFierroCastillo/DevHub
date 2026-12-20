using Microsoft.EntityFrameworkCore;
using Platform.Api.Data.Entities;

namespace Platform.Api.Data;

public sealed class PlatformDbContext(DbContextOptions<PlatformDbContext> options) : DbContext(options)
{
    public DbSet<AppSetting> AppSettings => Set<AppSetting>();
    public DbSet<ToolMetadata> ToolMetadata => Set<ToolMetadata>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var isNpgsql = Database.ProviderName?.Contains("Npgsql", StringComparison.OrdinalIgnoreCase) == true;

        modelBuilder.Entity<AppSetting>(entity =>
        {
            entity.ToTable("app_settings");
            entity.HasKey(x => x.Key);

            entity.Property(x => x.Key)
                .HasColumnName("key")
                .HasMaxLength(120)
                .IsRequired();

            var valueProp = entity.Property(x => x.ValueJson)
                .HasColumnName("value_json")
                .IsRequired();

            if (isNpgsql)
            {
                valueProp.HasColumnType("jsonb");
            }

            entity.Property(x => x.Description)
                .HasColumnName("description")
                .HasMaxLength(500);

            entity.Property(x => x.UpdatedAtUtc)
                .HasColumnName("updated_at_utc")
                .IsRequired();
        });

        modelBuilder.Entity<ToolMetadata>(entity =>
        {
            entity.ToTable("tool_metadata");
            entity.HasKey(x => x.ToolId);

            entity.Property(x => x.ToolId)
                .HasColumnName("tool_id")
                .HasMaxLength(32)
                .IsRequired();

            entity.Property(x => x.Slug)
                .HasColumnName("slug")
                .HasMaxLength(80)
                .IsRequired();

            entity.Property(x => x.Phase)
                .HasColumnName("phase")
                .IsRequired();

            entity.Property(x => x.ExecutionMode)
                .HasColumnName("execution_mode")
                .HasMaxLength(16)
                .IsRequired();

            entity.Property(x => x.Version)
                .HasColumnName("version")
                .HasMaxLength(32)
                .IsRequired();

            entity.Property(x => x.MaintenanceState)
                .HasColumnName("maintenance_state")
                .HasMaxLength(32)
                .IsRequired();

            entity.Property(x => x.PublishedAtUtc)
                .HasColumnName("published_at_utc")
                .IsRequired();

            entity.Property(x => x.UpdatedAtUtc)
                .HasColumnName("updated_at_utc")
                .IsRequired();

            entity.HasIndex(x => x.Slug).IsUnique();
            entity.HasIndex(x => x.Phase);
        });
    }
}
