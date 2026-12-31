namespace LearnSpace.Api.Modules.Catalog;

public enum CourseStatus { Draft, Published }
public enum TeachingType { SchoolTeacher, UniversityProfessor, Tutor, Other }

public class TeacherProfile
{
    public Guid UserId { get; set; }
    public string Bio { get; set; } = "";
    public TeachingType? TeachingType { get; set; }
    public string? LogoKey { get; set; }
    public string? BannerKey { get; set; }
    public string AccentColor { get; set; } = "#0F766E";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class TeacherSubject
{
    public Guid TeacherId { get; set; }
    public Guid SubjectId { get; set; }
}

public class TeacherLevel
{
    public Guid TeacherId { get; set; }
    public Guid LevelId { get; set; }
}

public class Course
{
    public Guid Id { get; set; }
    public Guid TeacherId { get; set; }
    public Guid SubjectId { get; set; }
    public Guid? LevelId { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public CourseStatus Status { get; set; } = CourseStatus.Draft;
    public string? CoverKey { get; set; }
    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public enum TopicStatus { Approved, PendingApproval, Rejected }

public class CourseTopic
{
    public Guid Id { get; set; }
    public Guid CourseId { get; set; }
    public Guid? ParentTopicId { get; set; }
    /// 1 = teacher core topic, 2 = AI-proposed subtopic (needs approval).
    /// Level 3 is a tag on the question only, never a topic row.
    public int Level { get; set; } = 1;
    public TopicStatus Status { get; set; } = TopicStatus.Approved;
    public bool ProposedByAi { get; set; }
    public string Name { get; set; } = "";
    public string Description { get; set; } = "";
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class Subject
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class Level
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class SubjectLevel
{
    public Guid Id { get; set; }
    public Guid SubjectId { get; set; }
    public Guid LevelId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
