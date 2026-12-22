using LearnSpace.Api.Modules.Assessments;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Content;
using LearnSpace.Api.Modules.Enrollments;
using LearnSpace.Api.Modules.Groups;
using LearnSpace.Api.Modules.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Data.Seed;

/// <summary>Development-only demo data. Runs once on a fresh database.</summary>
public class DbSeeder(AppDbContext db, UserManager<ApplicationUser> users)
{
    public const string DevPassword = "Dev@12345";

    public async Task SeedAsync()
    {
        if (await db.Users.AnyAsync()) return;

        var programming = new Subject { Name = "Programming" };
        var mathematics = new Subject { Name = "Mathematics" };
        var physics = new Subject { Name = "Physics" };
        var english = new Subject { Name = "English" };
        var primary = new Level { Name = "Primary" };
        var preparatory = new Level { Name = "Preparatory" };
        var secondary = new Level { Name = "Secondary" };
        var university = new Level { Name = "University" };
        db.Subjects.AddRange(programming, mathematics, physics, english);
        db.Levels.AddRange(primary, preparatory, secondary, university);
        await db.SaveChangesAsync();
        foreach (var subject in new[] { programming, mathematics, physics, english })
            foreach (var level in new[] { primary, preparatory, secondary, university })
                db.SubjectLevels.Add(new SubjectLevel { SubjectId = subject.Id, LevelId = level.Id });
        await db.SaveChangesAsync();

        var admin = await CreateUserAsync("admin@learnspace.dev", "Demo Admin", AppRoles.Admin);
        var teacher = await CreateUserAsync("teacher@learnspace.dev", "Dr. Ahmed Hassan", AppRoles.Teacher);
        var teacher2 = await CreateUserAsync("sara.teacher@learnspace.dev", "Sara Mostafa", AppRoles.Teacher);
        var student = await CreateUserAsync("student@learnspace.dev", "Omar Khaled", AppRoles.Student);
        var student2 = await CreateUserAsync("student2@learnspace.dev", "Laila Ibrahim", AppRoles.Student);
        var parentUser = await CreateUserAsync("parent@learnspace.dev", "Mona Khaled", AppRoles.Parent);
        var staffUser = await CreateUserAsync("assistant@learnspace.dev", "Yara Assistant", AppRoles.Staff);
        _ = admin;

        db.TeacherProfiles.AddRange(
            new TeacherProfile
            {
                UserId = teacher.Id,
                Bio = "Software engineer and lecturer. I teach programming from first principles.",
                TeachingType = TeachingType.UniversityProfessor,
                AccentColor = "#0F766E"
            },
            new TeacherProfile
            {
                UserId = teacher2.Id,
                Bio = "Mathematics teacher with ten years of experience helping students love calculus.",
                TeachingType = TeachingType.SchoolTeacher,
                AccentColor = "#7C3AED"
            });
        db.TeacherSubjects.AddRange(
            new TeacherSubject { TeacherId = teacher.Id, SubjectId = programming.Id },
            new TeacherSubject { TeacherId = teacher2.Id, SubjectId = mathematics.Id },
            new TeacherSubject { TeacherId = teacher2.Id, SubjectId = physics.Id });
        db.TeacherLevels.AddRange(
            new TeacherLevel { TeacherId = teacher.Id, LevelId = university.Id },
            new TeacherLevel { TeacherId = teacher2.Id, LevelId = secondary.Id },
            new TeacherLevel { TeacherId = teacher2.Id, LevelId = university.Id });

        var studentProfile = new Student { UserId = student.Id, Code = "STU-1001" };
        var student2Profile = new Student { UserId = student2.Id, Code = "STU-1002" };
        var parent = new Parent { UserId = parentUser.Id };
        db.Students.AddRange(studentProfile, student2Profile);
        db.Parents.Add(parent);
        await db.SaveChangesAsync();
        db.StudentParents.Add(new StudentParent
        {
            StudentId = studentProfile.Id,
            ParentId = parent.Id,
            Relation = "Mother",
            IsPrimary = true
        });
        db.Staff.Add(new Staff { UserId = staffUser.Id, TeacherId = teacher.Id, JobTitle = "Teaching assistant" });

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var csharp = new Course
        {
            TeacherId = teacher.Id,
            SubjectId = programming.Id,
            LevelId = university.Id,
            Title = "Introduction to C# Programming",
            Description = "Variables, control flow, classes and collections. No prior experience needed.",
            Status = CourseStatus.Published,
            StartDate = today,
            EndDate = today.AddMonths(4)
        };
        var aspnet = new Course
        {
            TeacherId = teacher.Id,
            SubjectId = programming.Id,
            LevelId = university.Id,
            Title = "Advanced ASP.NET Core",
            Description = "Work in progress: middleware, authentication and performance.",
            Status = CourseStatus.Draft,
            StartDate = today.AddMonths(1),
            EndDate = today.AddMonths(5)
        };
        var calculus = new Course
        {
            TeacherId = teacher2.Id,
            SubjectId = mathematics.Id,
            LevelId = university.Id,
            Title = "Calculus I",
            Description = "Limits, derivatives and the basics of integration.",
            Status = CourseStatus.Published,
            StartDate = today,
            EndDate = today.AddMonths(4)
        };
        db.Courses.AddRange(csharp, aspnet, calculus);
        await db.SaveChangesAsync();

        var csharpGroup = new StudyGroup
        {
            CourseId = csharp.Id, TeacherId = teacher.Id, Name = "Main group",
            Capacity = 100, IsDefault = true, Status = GroupStatus.Active
        };
        var csharpEvening = new StudyGroup
        {
            CourseId = csharp.Id, TeacherId = teacher.Id, Name = "Evening group",
            Capacity = 40, IsDefault = false, Status = GroupStatus.Active
        };
        var aspnetGroup = new StudyGroup
        {
            CourseId = aspnet.Id, TeacherId = teacher.Id, Name = "Main group",
            Capacity = 100, IsDefault = true, Status = GroupStatus.Active
        };
        var calculusGroup = new StudyGroup
        {
            CourseId = calculus.Id, TeacherId = teacher2.Id, Name = "Main group",
            Capacity = 100, IsDefault = true, Status = GroupStatus.Active
        };
        db.StudyGroups.AddRange(csharpGroup, csharpEvening, aspnetGroup, calculusGroup);
        await db.SaveChangesAsync();
        db.GroupSchedules.AddRange(
            new GroupSchedule { GroupId = csharpGroup.Id, DayOfWeek = DayOfWeek.Sunday, StartTime = new TimeOnly(18, 0), EndTime = new TimeOnly(20, 0) },
            new GroupSchedule { GroupId = csharpGroup.Id, DayOfWeek = DayOfWeek.Tuesday, StartTime = new TimeOnly(18, 0), EndTime = new TimeOnly(20, 0) },
            new GroupSchedule { GroupId = csharpEvening.Id, DayOfWeek = DayOfWeek.Wednesday, StartTime = new TimeOnly(20, 0), EndTime = new TimeOnly(22, 0) },
            new GroupSchedule { GroupId = calculusGroup.Id, DayOfWeek = DayOfWeek.Monday, StartTime = new TimeOnly(17, 0), EndTime = new TimeOnly(19, 0) });

        db.Enrollments.AddRange(
            new Enrollment { CourseId = csharp.Id, GroupId = csharpGroup.Id, StudentUserId = student.Id },
            new Enrollment { CourseId = calculus.Id, GroupId = calculusGroup.Id, StudentUserId = student2.Id });

        var variablesTopic = new CourseTopic
        {
            CourseId = csharp.Id, Name = "Variables and types",
            Description = "Declaring variables and choosing basic C# types.", SortOrder = 1
        };
        var controlTopic = new CourseTopic
        {
            CourseId = csharp.Id, Name = "Control flow",
            Description = "Conditions, loops, and program flow.", SortOrder = 2
        };
        var limitsTopic = new CourseTopic
        {
            CourseId = calculus.Id, Name = "Limits",
            Description = "Intuition and formal limit ideas.", SortOrder = 1
        };
        db.CourseTopics.AddRange(variablesTopic, controlTopic, limitsTopic);
        await db.SaveChangesAsync();

        var lecture1 = new Lecture
        {
            CourseId = csharp.Id,
            Title = "Lecture 1 · Variables and types",
            Description = "Upload the recorded lecture video here. The external resource below is only an additional reference.",
            SortOrder = 1,
            ScheduledAt = DateTime.UtcNow.AddDays(-2),
            Status = LectureStatus.Published
        };
        var lecture2 = new Lecture
        {
            CourseId = csharp.Id,
            Title = "Lecture 2 · Control flow",
            Description = "Conditions and loops with small examples.",
            SortOrder = 2,
            ScheduledAt = DateTime.UtcNow.AddDays(2),
            Status = LectureStatus.Published
        };
        var calculusLecture = new Lecture
        {
            CourseId = calculus.Id,
            Title = "Lecture 1 · What is a limit?",
            Description = "Approaching a value and reading limit notation.",
            SortOrder = 1,
            ScheduledAt = DateTime.UtcNow.AddDays(-1),
            Status = LectureStatus.Published
        };
        db.Lectures.AddRange(lecture1, lecture2, calculusLecture);
        await db.SaveChangesAsync();
        db.LectureResources.AddRange(
            new LectureResource
            {
                LectureId = lecture1.Id,
                Title = "Microsoft C# documentation",
                Type = LectureResourceType.Link,
                Url = "https://learn.microsoft.com/dotnet/csharp/",
                SortOrder = 1
            },
            new LectureResource
            {
                LectureId = calculusLecture.Id,
                Title = "OpenStax Calculus",
                Type = LectureResourceType.Link,
                Url = "https://openstax.org/books/calculus-volume-1/pages/1-introduction",
                SortOrder = 1
            });

        var quiz = new Quiz
        {
            CourseId = csharp.Id,
            LectureId = lecture1.Id,
            TopicId = variablesTopic.Id,
            Title = "Quiz 1 · Variables and types",
            Instructions = "Answer both multiple-choice questions. You have one attempt.",
            Status = AssessmentStatus.Published,
            DueAt = DateTime.UtcNow.AddDays(7),
            DurationMinutes = 30
        };
        db.Quizzes.Add(quiz);
        await db.SaveChangesAsync();
        var mcq = new QuizQuestion
        {
            QuizId = quiz.Id, TopicId = variablesTopic.Id, Type = QuestionType.MultipleChoice,
            Prompt = "Which C# type is best for a whole number such as 42?",
            Points = 2, Explanation = "int stores whole numbers.", SortOrder = 1,
            Source = QuestionSource.Manual, Status = QuestionStatus.Approved
        };
        var mcq2 = new QuizQuestion
        {
            QuizId = quiz.Id, TopicId = variablesTopic.Id, Type = QuestionType.MultipleChoice,
            Prompt = "Which line declares an integer variable named age and assigns it 20?",
            Points = 5, Explanation = "int age = 20; declares the variable and assigns the value.",
            SortOrder = 2, Source = QuestionSource.Manual, Status = QuestionStatus.Approved
        };
        db.QuizQuestions.AddRange(mcq, mcq2);
        await db.SaveChangesAsync();
        db.QuizOptions.AddRange(
            new QuizOption { QuestionId = mcq.Id, Text = "string", IsCorrect = false, SortOrder = 1 },
            new QuizOption { QuestionId = mcq.Id, Text = "int", IsCorrect = true, SortOrder = 2 },
            new QuizOption { QuestionId = mcq.Id, Text = "bool", IsCorrect = false, SortOrder = 3 },
            new QuizOption { QuestionId = mcq2.Id, Text = "age int = 20;", IsCorrect = false, SortOrder = 1 },
            new QuizOption { QuestionId = mcq2.Id, Text = "int age = 20;", IsCorrect = true, SortOrder = 2 },
            new QuizOption { QuestionId = mcq2.Id, Text = "int 20 = age;", IsCorrect = false, SortOrder = 3 });

        db.Assignments.Add(new Assignment
        {
            CourseId = csharp.Id,
            Title = "Assignment 1 · First C# program",
            Instructions = "Write a small console program that prints your name and age, then upload the source file or a PDF report.",
            DueAt = DateTime.UtcNow.AddDays(10),
            MaxPoints = 20,
            Status = AssessmentStatus.Published
        });

        var nextSunday = today.AddDays((7 + (int)DayOfWeek.Sunday - (int)today.DayOfWeek) % 7);
        db.ClassSessions.Add(new ClassSession
        {
            GroupId = csharpGroup.Id,
            LectureId = lecture2.Id,
            Date = nextSunday,
            StartTime = new TimeOnly(18, 0),
            DurationMin = 120,
            Status = ClassSessionStatus.Scheduled
        });

        await db.SaveChangesAsync();
    }

    private async Task<ApplicationUser> CreateUserAsync(string email, string displayName, string role)
    {
        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            DisplayName = displayName,
            EmailConfirmed = true,
            IsActive = true
        };
        var created = await users.CreateAsync(user, DevPassword);
        if (!created.Succeeded)
            throw new InvalidOperationException($"Seeding {email} failed: " + string.Join(" ", created.Errors.Select(e => e.Description)));
        var inRole = await users.AddToRoleAsync(user, role);
        if (!inRole.Succeeded)
            throw new InvalidOperationException($"Seeding role for {email} failed: " + string.Join(" ", inRole.Errors.Select(e => e.Description)));
        return user;
    }
}
