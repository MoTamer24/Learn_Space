namespace LearnSpace.Api.Modules.Enrollments;

public enum EnrollmentStatus { Active, Paused, Completed }

/// <summary>The single enrollment record: student user + course + group cohort.</summary>
public class Enrollment
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public Guid GroupId { get; set; }
    public Guid StudentUserId { get; set; }
    public EnrollmentStatus Status { get; set; } = EnrollmentStatus.Active;
    public DateTime EnrolledAt { get; set; } = DateTime.UtcNow;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
