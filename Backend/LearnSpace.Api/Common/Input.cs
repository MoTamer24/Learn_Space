using LearnSpace.Api.Common.Errors;

namespace LearnSpace.Api.Common;

/// <summary>One normalization/validation style for every request DTO entering a service.</summary>
public static class Input
{
    public static string Required(string? value, string field, int maxLength)
    {
        var normalized = value?.Trim() ?? "";
        if (normalized.Length == 0) throw AppException.BadRequest($"{field} is required.");
        if (normalized.Length > maxLength) throw AppException.BadRequest($"{field} must be {maxLength} characters or fewer.");
        return normalized;
    }

    public static string Optional(string? value, int maxLength)
    {
        var normalized = value?.Trim() ?? "";
        if (normalized.Length > maxLength) throw AppException.BadRequest($"Text must be {maxLength} characters or fewer.");
        return normalized;
    }

    public static string? OptionalNullable(string? value, int maxLength)
    {
        var normalized = Optional(value, maxLength);
        return normalized.Length == 0 ? null : normalized;
    }

    public static Guid RequiredId(Guid value, string field)
        => value == Guid.Empty ? throw AppException.BadRequest($"{field} is required.") : value;

    public static List<Guid> Ids(IEnumerable<Guid>? values)
        => (values ?? []).Where(x => x != Guid.Empty).Distinct().ToList();

    public static void DateRange(DateOnly? start, DateOnly? end)
    {
        if (start.HasValue && end.HasValue && end.Value < start.Value)
            throw AppException.BadRequest("End date cannot be before start date.");
    }

    public static DateTime? Utc(DateTime? value)
        => value.HasValue ? DateTime.SpecifyKind(value.Value, DateTimeKind.Utc) : null;

    public static string Url(string? value, string field = "URL")
    {
        var normalized = Required(value, field, 2048);
        if (!Uri.TryCreate(normalized, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https"))
            throw AppException.BadRequest($"{field} must be an http or https URL.");
        return normalized;
    }
}
