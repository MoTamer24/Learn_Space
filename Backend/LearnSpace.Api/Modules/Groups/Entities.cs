namespace LearnSpace.Api.Modules.Groups;

public enum GroupStatus { Active, Paused, Archived }
public enum ClassSessionStatus { Scheduled, Done, Cancelled, Postponed }

/// <summary>A cohort/section inside a course. Course holds content; group holds schedule/capacity.</summary>
public class StudyGroup
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public Guid TeacherId { get; set; }
    public string Name { get; set; } = "";
    public int Capacity { get; set; } = 100;
    public bool IsDefault { get; set; }
    public GroupStatus Status { get; set; } = GroupStatus.Active;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class GroupSchedule
{
    public Guid Id { get; set; }
    public Guid GroupId { get; set; }
    public DayOfWeek DayOfWeek { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class ClassSession
{
    public Guid Id { get; set; }
    public Guid GroupId { get; set; }
    public Guid? LectureId { get; set; }
    public DateOnly Date { get; set; }
    public TimeOnly StartTime { get; set; }
    public int DurationMin { get; set; } = 60;
    public ClassSessionStatus Status { get; set; } = ClassSessionStatus.Scheduled;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
