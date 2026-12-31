using LearnSpace.Api.Modules.Assessments;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Content;
using LearnSpace.Api.Modules.Enrollments;
using LearnSpace.Api.Modules.Groups;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Data;

/// <summary>One shared context for the modular monolith. Foreign keys use Restrict unless a child is purely owned content.</summary>
public class AppDbContext(DbContextOptions<AppDbContext> options)
    : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>(options)
{
    public DbSet<TeacherProfile> TeacherProfiles => Set<TeacherProfile>();
    public DbSet<TeacherSubject> TeacherSubjects => Set<TeacherSubject>();
    public DbSet<TeacherLevel> TeacherLevels => Set<TeacherLevel>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<CourseTopic> CourseTopics => Set<CourseTopic>();
    public DbSet<Subject> Subjects => Set<Subject>();
    public DbSet<Level> Levels => Set<Level>();
    public DbSet<SubjectLevel> SubjectLevels => Set<SubjectLevel>();

    public DbSet<Student> Students => Set<Student>();
    public DbSet<Parent> Parents => Set<Parent>();
    public DbSet<StudentParent> StudentParents => Set<StudentParent>();
    public DbSet<Staff> Staff => Set<Staff>();

    public DbSet<StudyGroup> StudyGroups => Set<StudyGroup>();
    public DbSet<GroupSchedule> GroupSchedules => Set<GroupSchedule>();
    public DbSet<ClassSession> ClassSessions => Set<ClassSession>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();

    public DbSet<Lecture> Lectures => Set<Lecture>();
    public DbSet<LectureResource> LectureResources => Set<LectureResource>();
    public DbSet<LectureProgress> LectureProgress => Set<LectureProgress>();
    public DbSet<TranscriptSegment> TranscriptSegments => Set<TranscriptSegment>();
    public DbSet<TranscriptChunk> TranscriptChunks => Set<TranscriptChunk>();
    public DbSet<RagChatSession> RagChatSessions => Set<RagChatSession>();
    public DbSet<RagChatMessage> RagChatMessages => Set<RagChatMessage>();

    public DbSet<Quiz> Quizzes => Set<Quiz>();
    public DbSet<QuizQuestion> QuizQuestions => Set<QuizQuestion>();
    public DbSet<QuizOption> QuizOptions => Set<QuizOption>();
    public DbSet<QuizAttempt> QuizAttempts => Set<QuizAttempt>();
    public DbSet<QuizAnswer> QuizAnswers => Set<QuizAnswer>();
    public DbSet<Assignment> Assignments => Set<Assignment>();
    public DbSet<AssignmentSubmission> AssignmentSubmissions => Set<AssignmentSubmission>();
    public DbSet<TeacherInboxItem> TeacherInboxItems => Set<TeacherInboxItem>();
    public DbSet<Conversation> Conversations => Set<Conversation>();
    public DbSet<ConversationMessage> ConversationMessages => Set<ConversationMessage>();
    public DbSet<AssignmentAttachment> AssignmentAttachments => Set<AssignmentAttachment>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        base.ConfigureConventions(configurationBuilder);
        configurationBuilder.Properties<CourseStatus>().HaveConversion<string>();
        configurationBuilder.Properties<TeachingType>().HaveConversion<string>();
        configurationBuilder.Properties<GroupStatus>().HaveConversion<string>();
        configurationBuilder.Properties<ClassSessionStatus>().HaveConversion<string>();
        configurationBuilder.Properties<EnrollmentStatus>().HaveConversion<string>();
        configurationBuilder.Properties<LectureStatus>().HaveConversion<string>();
        configurationBuilder.Properties<LectureVideoStatus>().HaveConversion<string>();
        configurationBuilder.Properties<LectureResourceType>().HaveConversion<string>();
        configurationBuilder.Properties<LectureIndexingStatus>().HaveConversion<string>();
        configurationBuilder.Properties<ChunkEmbeddingStatus>().HaveConversion<string>();
        configurationBuilder.Properties<RagChatRole>().HaveConversion<string>();
        configurationBuilder.Properties<AssessmentStatus>().HaveConversion<string>();
        configurationBuilder.Properties<QuestionType>().HaveConversion<string>();
        configurationBuilder.Properties<QuestionSource>().HaveConversion<string>();
        configurationBuilder.Properties<QuestionStatus>().HaveConversion<string>();
        configurationBuilder.Properties<AttemptStatus>().HaveConversion<string>();
        configurationBuilder.Properties<SubmissionStatus>().HaveConversion<string>();
        configurationBuilder.Properties<InboxItemType>().HaveConversion<string>();
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);

        b.Entity<ApplicationUser>(e =>
        {
            e.Property(u => u.DisplayName).HasMaxLength(100);
            e.HasIndex(u => u.NormalizedEmail).IsUnique();
            e.HasIndex(u => u.PhoneNumber).IsUnique().HasFilter("\"PhoneNumber\" IS NOT NULL");
        });

        b.Entity<TeacherProfile>(e =>
        {
            e.HasKey(p => p.UserId);
            e.Property(p => p.UserId).ValueGeneratedNever();
            e.Property(p => p.Bio).HasMaxLength(2000);
            e.Property(p => p.LogoKey).HasMaxLength(200);
            e.Property(p => p.BannerKey).HasMaxLength(200);
            e.Property(p => p.AccentColor).HasMaxLength(7);
            e.HasOne<ApplicationUser>().WithOne().HasForeignKey<TeacherProfile>(p => p.UserId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<TeacherSubject>(e =>
        {
            e.HasKey(x => new { x.TeacherId, x.SubjectId });
            e.HasOne<TeacherProfile>().WithMany().HasForeignKey(x => x.TeacherId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Subject>().WithMany().HasForeignKey(x => x.SubjectId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<TeacherLevel>(e =>
        {
            e.HasKey(x => new { x.TeacherId, x.LevelId });
            e.HasOne<TeacherProfile>().WithMany().HasForeignKey(x => x.TeacherId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Level>().WithMany().HasForeignKey(x => x.LevelId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Subject>().HasIndex(x => x.Name).IsUnique();
        b.Entity<Level>().HasIndex(x => x.Name).IsUnique();
        b.Entity<SubjectLevel>(e =>
        {
            e.HasIndex(x => new { x.SubjectId, x.LevelId }).IsUnique();
            e.HasOne<Subject>().WithMany().HasForeignKey(x => x.SubjectId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Level>().WithMany().HasForeignKey(x => x.LevelId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Course>(e =>
        {
            e.Property(c => c.Title).HasMaxLength(200);
            e.Property(c => c.Description).HasMaxLength(5000);
            e.Property(c => c.CoverKey).HasMaxLength(200);
            e.HasIndex(c => c.Status);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(c => c.TeacherId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Subject>().WithMany().HasForeignKey(c => c.SubjectId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Level>().WithMany().HasForeignKey(c => c.LevelId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<CourseTopic>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(160);
            e.Property(x => x.Description).HasMaxLength(1000);
            e.HasIndex(x => new { x.CourseId, x.Name }).IsUnique();
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Student>(e => { e.HasIndex(x => x.UserId).IsUnique(); e.HasIndex(x => x.Code).IsUnique(); e.HasQueryFilter(x => !x.IsDeleted); e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Parent>(e => { e.HasIndex(x => x.UserId).IsUnique(); e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<StudentParent>(e => { e.HasKey(x => new { x.StudentId, x.ParentId }); e.HasOne<Student>().WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict); e.HasOne<Parent>().WithMany().HasForeignKey(x => x.ParentId).OnDelete(DeleteBehavior.Restrict); });
        b.Entity<Staff>(e => { e.HasIndex(x => x.UserId).IsUnique(); e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict); e.HasOne<TeacherProfile>().WithMany().HasForeignKey(x => x.TeacherId).OnDelete(DeleteBehavior.Restrict); });

        b.Entity<StudyGroup>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(160);
            e.HasIndex(x => new { x.CourseId, x.IsDefault });
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.TeacherId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<GroupSchedule>(e => e.HasOne<StudyGroup>().WithMany().HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Cascade));
        b.Entity<ClassSession>(e =>
        {
            e.HasOne<StudyGroup>().WithMany().HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Lecture>().WithMany().HasForeignKey(x => x.LectureId).OnDelete(DeleteBehavior.SetNull);
        });
        b.Entity<Enrollment>(e =>
        {
            e.HasIndex(x => new { x.CourseId, x.StudentUserId }).IsUnique();
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<StudyGroup>().WithMany().HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Lecture>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Description).HasMaxLength(5000);
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<TranscriptSegment>(e =>
        {
            e.HasIndex(x => new { x.LectureId, x.Index }).IsUnique();
            e.HasOne<Lecture>().WithMany().HasForeignKey(x => x.LectureId).OnDelete(DeleteBehavior.Cascade);
        });
        b.HasPostgresExtension("vector");
        b.Entity<TranscriptChunk>(e =>
        {
            e.HasIndex(x => new { x.LectureId, x.Index }).IsUnique();
            e.HasIndex(x => new { x.CourseId, x.EmbeddingStatus });
            e.Property(x => x.Embedding).HasColumnType($"vector({RagConstants.EmbeddingDimension})");
            e.HasOne<Lecture>().WithMany().HasForeignKey(x => x.LectureId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<RagChatSession>(e =>
        {
            e.HasIndex(x => new { x.CourseId, x.StudentUserId }).IsUnique();
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<RagChatMessage>(e =>
        {
            e.HasIndex(x => new { x.SessionId, x.CreatedAt });
            e.Property(x => x.Text).HasMaxLength(10000);
            e.HasOne<RagChatSession>().WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<LectureResource>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Url).HasMaxLength(2048);
            e.HasOne<Lecture>().WithMany().HasForeignKey(x => x.LectureId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<LectureProgress>(e =>
        {
            e.HasIndex(x => new { x.LectureId, x.StudentUserId }).IsUnique();
            e.HasOne<Lecture>().WithMany().HasForeignKey(x => x.LectureId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Quiz>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Instructions).HasMaxLength(5000);
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Lecture>().WithMany().HasForeignKey(x => x.LectureId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne<CourseTopic>().WithMany().HasForeignKey(x => x.TopicId).OnDelete(DeleteBehavior.SetNull);
        });
        b.Entity<QuizQuestion>(e =>
        {
            e.Property(x => x.Prompt).HasMaxLength(5000);
            e.Property(x => x.Explanation).HasMaxLength(5000);
            e.Property(x => x.SuggestedTopic).HasMaxLength(200);
            e.Property(x => x.Points).HasPrecision(10, 2);
            e.HasOne<Quiz>().WithMany().HasForeignKey(x => x.QuizId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Lecture>().WithMany().HasForeignKey(x => x.LectureId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => new { x.CourseId, x.Status });
            e.HasOne<CourseTopic>().WithMany().HasForeignKey(x => x.TopicId).OnDelete(DeleteBehavior.SetNull);
        });
        b.Entity<QuizOption>(e =>
        {
            e.Property(x => x.Text).HasMaxLength(2000);
            e.HasOne<QuizQuestion>().WithMany().HasForeignKey(x => x.QuestionId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<QuizAttempt>(e =>
        {
            e.HasIndex(x => new { x.QuizId, x.StudentUserId }).IsUnique();
            e.Property(x => x.Score).HasPrecision(10, 2);
            e.Property(x => x.Feedback).HasMaxLength(5000);
            e.HasOne<Quiz>().WithMany().HasForeignKey(x => x.QuizId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<QuizAnswer>(e =>
        {
            e.Property(x => x.QuestionPrompt).HasMaxLength(5000);
            e.Property(x => x.Points).HasPrecision(10, 2);
            e.Property(x => x.AwardedPoints).HasPrecision(10, 2);
            e.HasOne<QuizAttempt>().WithMany().HasForeignKey(x => x.AttemptId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<QuizQuestion>().WithMany().HasForeignKey(x => x.QuestionId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne<CourseTopic>().WithMany().HasForeignKey(x => x.TopicId).OnDelete(DeleteBehavior.SetNull);
        });
        b.Entity<Assignment>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Instructions).HasMaxLength(5000);
            e.Property(x => x.MaxPoints).HasPrecision(10, 2);
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<AssignmentSubmission>(e =>
        {
            e.HasIndex(x => new { x.AssignmentId, x.StudentUserId }).IsUnique();
            e.Property(x => x.Score).HasPrecision(10, 2);
            e.Property(x => x.Feedback).HasMaxLength(5000);
            e.HasOne<Assignment>().WithMany().HasForeignKey(x => x.AssignmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<TeacherInboxItem>(e =>
        {
            e.HasIndex(x => new { x.TeacherUserId, x.IsRead, x.CreatedAt });
            e.Property(x => x.Title).HasMaxLength(300);
            e.Property(x => x.Message).HasMaxLength(5000);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.TeacherUserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<Conversation>(e =>
        {
            e.HasIndex(x => new { x.TeacherUserId, x.StudentUserId, x.CourseId, x.QuizId, x.AssignmentId });
            e.Property(x => x.ContextTitle).HasMaxLength(300);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.TeacherUserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<ConversationMessage>(e =>
        {
            e.HasIndex(x => new { x.ConversationId, x.CreatedAt });
            e.Property(x => x.Body).HasMaxLength(5000);
            e.HasOne<Conversation>().WithMany().HasForeignKey(x => x.ConversationId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.SenderUserId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<AssignmentAttachment>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(300);
            e.HasOne<Assignment>().WithMany().HasForeignKey(x => x.AssignmentId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        StampUpdatedAt();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        StampUpdatedAt();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    private void StampUpdatedAt()
    {
        var now = DateTime.UtcNow;
        foreach (var entry in ChangeTracker.Entries().Where(x => x.State == EntityState.Modified && x.Metadata.FindProperty("UpdatedAt") is not null))
            entry.Property("UpdatedAt").CurrentValue = now;
    }
}
