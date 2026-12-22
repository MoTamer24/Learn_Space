using System.ComponentModel.DataAnnotations;
using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Enrollments;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Assessments;

public record StartConversationRequest(
    Guid CourseId,
    [param: Required, StringLength(5000)] string Message,
    Guid? StudentUserId = null,
    Guid? TeacherUserId = null,
    Guid? QuizId = null,
    Guid? AssignmentId = null);

public record SendMessageRequest(
    [param: Required, StringLength(5000)] string Message);

public record ConversationDto(
    Guid Id, Guid TeacherUserId, string TeacherName,
    Guid StudentUserId, string StudentName,
    Guid CourseId, string CourseTitle,
    Guid? QuizId, Guid? AssignmentId, string ContextTitle,
    string LastMessage, DateTime LastMessageAt, int UnreadCount);

public record ConversationMessageDto(
    Guid Id, Guid SenderUserId, string SenderName, string Body, DateTime CreatedAt, bool IsMine,
    string? ContextTitle = null, Guid? CourseId = null, Guid? QuizId = null, Guid? AssignmentId = null);

public record ConversationDetailDto(ConversationDto Conversation, List<ConversationMessageDto> Messages);

public class ChatService(AppDbContext db, EnrollmentService access)
{
    public async Task<Conversation> OpenOrCreateAsync(
        Guid teacherId, Guid studentId, Guid courseId, Guid? quizId, Guid? assignmentId,
        string contextTitle, string message, bool senderIsTeacher, CancellationToken ct = default)
    {
        // One chat per teacher-student pair; context travels on each message.
        var conversation = await db.Conversations
            .Where(c => c.TeacherUserId == teacherId && c.StudentUserId == studentId)
            .OrderByDescending(c => c.LastMessageAt).FirstOrDefaultAsync(ct);
        if (conversation is null)
        {
            conversation = new Conversation
            {
                TeacherUserId = teacherId, StudentUserId = studentId, CourseId = courseId,
                QuizId = quizId, AssignmentId = assignmentId, ContextTitle = contextTitle
            };
            db.Conversations.Add(conversation);
            await db.SaveChangesAsync(ct);
        }
        conversation.CourseId = courseId;
        conversation.QuizId = quizId;
        conversation.AssignmentId = assignmentId;
        conversation.ContextTitle = contextTitle;
        await AddMessageAsync(conversation, senderIsTeacher ? teacherId : studentId, message, ct,
            courseId, quizId, assignmentId, contextTitle);
        return conversation;
    }

    public async Task<List<ConversationDto>> ListAsync(Guid userId, CancellationToken ct = default)
    {
        var conversations = await db.Conversations.AsNoTracking()
            .Where(c => c.TeacherUserId == userId || c.StudentUserId == userId)
            .OrderByDescending(c => c.LastMessageAt).ToListAsync(ct);
        conversations = conversations
            .GroupBy(c => (c.TeacherUserId, c.StudentUserId))
            .Select(g => g.First()).ToList();
        var result = new List<ConversationDto>();
        foreach (var conversation in conversations)
            result.Add(await ToDtoAsync(conversation, userId, ct));
        return result;
    }

    public async Task<ConversationDetailDto> GetAsync(Guid userId, Guid conversationId, CancellationToken ct = default)
    {
        var conversation = await RequireParticipantAsync(userId, conversationId, ct);
        var messages = await db.ConversationMessages
            .Where(m => m.ConversationId == conversationId).OrderBy(m => m.CreatedAt).ToListAsync(ct);
        var isTeacher = conversation.TeacherUserId == userId;
        foreach (var message in messages)
        {
            if (isTeacher) message.ReadByTeacher = true;
            else message.ReadByStudent = true;
        }
        await db.SaveChangesAsync(ct);
        var senderIds = messages.Select(m => m.SenderUserId).Distinct().ToList();
        var names = await db.Users.AsNoTracking().Where(u => senderIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.DisplayName, ct);
        return new ConversationDetailDto(
            await ToDtoAsync(conversation, userId, ct),
            messages.Select(m => new ConversationMessageDto(
                m.Id, m.SenderUserId, names.GetValueOrDefault(m.SenderUserId, ""),
                m.Body, m.CreatedAt, m.SenderUserId == userId,
                m.ContextTitle, m.CourseId, m.QuizId, m.AssignmentId)).ToList());
    }

    public async Task<ConversationDetailDto> StartAsync(
        Guid userId, StartConversationRequest request, CancellationToken ct = default)
    {
        var course = await access.RequireCourseAsync(request.CourseId, ct);
        Guid teacherId, studentId;
        bool senderIsTeacher;
        if (course.TeacherId == userId)
        {
            teacherId = userId;
            studentId = request.StudentUserId
                ?? throw AppException.BadRequest("Choose a student to message.");
            senderIsTeacher = true;
            if (!await db.Enrollments.AnyAsync(e => e.CourseId == course.Id
                    && e.StudentUserId == studentId && e.Status == EnrollmentStatus.Active, ct))
                throw AppException.BadRequest("That student is not enrolled in this course.");
        }
        else
        {
            await access.RequireCanViewAsync(userId, course.Id, ct);
            teacherId = course.TeacherId;
            studentId = userId;
            senderIsTeacher = false;
        }
        var contextTitle = await ContextTitleAsync(request.QuizId, request.AssignmentId, course.Title, ct);
        var conversation = await OpenOrCreateAsync(
            teacherId, studentId, course.Id, request.QuizId, request.AssignmentId,
            contextTitle, Input.Required(request.Message, "Message", 5000), senderIsTeacher, ct);
        return await GetAsync(userId, conversation.Id, ct);
    }

    public async Task<ConversationMessageDto> SendAsync(
        Guid userId, Guid conversationId, SendMessageRequest request, CancellationToken ct = default)
    {
        var conversation = await RequireParticipantAsync(userId, conversationId, ct);
        var message = await AddMessageAsync(
            conversation, userId, Input.Required(request.Message, "Message", 5000), ct);
        var name = await db.Users.AsNoTracking().Where(u => u.Id == userId)
            .Select(u => u.DisplayName).SingleOrDefaultAsync(ct) ?? "";
        return new ConversationMessageDto(message.Id, userId, name, message.Body, message.CreatedAt, true);
    }

    private async Task<ConversationMessage> AddMessageAsync(
        Conversation conversation, Guid senderId, string body, CancellationToken ct,
        Guid? courseId = null, Guid? quizId = null, Guid? assignmentId = null, string? contextTitle = null)
    {
        var message = new ConversationMessage
        {
            ConversationId = conversation.Id,
            SenderUserId = senderId,
            Body = body,
            CourseId = courseId,
            QuizId = quizId,
            AssignmentId = assignmentId,
            ContextTitle = contextTitle,
            ReadByTeacher = senderId == conversation.TeacherUserId,
            ReadByStudent = senderId == conversation.StudentUserId
        };
        db.ConversationMessages.Add(message);
        conversation.LastMessageAt = DateTime.UtcNow;
        conversation.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return message;
    }

    private async Task<Conversation> RequireParticipantAsync(Guid userId, Guid conversationId, CancellationToken ct)
    {
        var conversation = await db.Conversations.SingleOrDefaultAsync(c => c.Id == conversationId, ct)
            ?? throw AppException.NotFound("Conversation not found.");
        if (conversation.TeacherUserId != userId && conversation.StudentUserId != userId)
            throw AppException.Forbidden("This conversation belongs to other people.");
        return conversation;
    }

    private async Task<string> ContextTitleAsync(
        Guid? quizId, Guid? assignmentId, string courseTitle, CancellationToken ct)
    {
        if (quizId.HasValue)
            return await db.Quizzes.AsNoTracking().Where(q => q.Id == quizId.Value)
                .Select(q => q.Title).SingleOrDefaultAsync(ct) ?? courseTitle;
        if (assignmentId.HasValue)
            return await db.Assignments.AsNoTracking().Where(a => a.Id == assignmentId.Value)
                .Select(a => a.Title).SingleOrDefaultAsync(ct) ?? courseTitle;
        return courseTitle;
    }

    private async Task<ConversationDto> ToDtoAsync(Conversation conversation, Guid viewerId, CancellationToken ct)
    {
        var teacherName = await db.Users.AsNoTracking().Where(u => u.Id == conversation.TeacherUserId)
            .Select(u => u.DisplayName).SingleOrDefaultAsync(ct) ?? "";
        var studentName = await db.Users.AsNoTracking().Where(u => u.Id == conversation.StudentUserId)
            .Select(u => u.DisplayName).SingleOrDefaultAsync(ct) ?? "";
        var courseTitle = await db.Courses.AsNoTracking().Where(c => c.Id == conversation.CourseId)
            .Select(c => c.Title).SingleOrDefaultAsync(ct) ?? "";
        var last = await db.ConversationMessages.AsNoTracking()
            .Where(m => m.ConversationId == conversation.Id)
            .OrderByDescending(m => m.CreatedAt).Select(m => m.Body).FirstOrDefaultAsync(ct) ?? "";
        var isTeacher = conversation.TeacherUserId == viewerId;
        var unread = await db.ConversationMessages.CountAsync(m =>
            m.ConversationId == conversation.Id
            && (isTeacher ? !m.ReadByTeacher : !m.ReadByStudent), ct);
        return new ConversationDto(
            conversation.Id, conversation.TeacherUserId, teacherName,
            conversation.StudentUserId, studentName,
            conversation.CourseId, courseTitle,
            conversation.QuizId, conversation.AssignmentId, conversation.ContextTitle,
            last, conversation.LastMessageAt, unread);
    }
}
