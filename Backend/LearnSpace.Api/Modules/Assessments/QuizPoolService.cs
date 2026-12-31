using System.Net.Http.Json;
using System.Text.Json;
using LearnSpace.Api.Common;
using LearnSpace.Api.Common.Errors;
using LearnSpace.Api.Data;
using LearnSpace.Api.Modules.Catalog;
using LearnSpace.Api.Modules.Content;
using LearnSpace.Api.Modules.Enrollments;
using Microsoft.EntityFrameworkCore;

namespace LearnSpace.Api.Modules.Assessments;

/// Approved question pool + quiz builder (design decided 2026-12-31).
/// Hard rule: only Approved pool items may enter a graded quiz.
public class QuizPoolService(
    AppDbContext db, EnrollmentService access,
    IHttpClientFactory httpFactory, IConfiguration config, ILogger<QuizPoolService> log)
{
    private static readonly string[] BannedOptions =
        ["all of the above", "none of the above", "both a and b", "كل ما سبق", "جميع ما سبق", "لا شيء مما سبق"];

    public static void ValidateOptions(IReadOnlyList<QuizOptionRequest> options)
    {
        if (options.Count != 4) throw AppException.BadRequest("A question needs exactly four options.");
        if (options.Count(o => o.IsCorrect) != 1)
            throw AppException.BadRequest("A question needs exactly one correct option.");
        foreach (var option in options)
        {
            var text = Input.Required(option.Text, "Option text", 2000);
            if (BannedOptions.Contains(text.Trim().ToLowerInvariant()))
                throw AppException.BadRequest(
                    $"'{text}' options are not allowed because options are shuffled per student.");
        }
    }

    public async Task<PoolSummaryDto> SummaryAsync(Guid teacherId, Guid courseId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var counts = await db.PoolQuestions.AsNoTracking().Where(q => q.CourseId == courseId)
            .GroupBy(q => q.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
        var pending = await db.CourseTopics.CountAsync(
            t => t.CourseId == courseId && t.Level == 2 && t.Status == TopicStatus.PendingApproval, ct);
        int Get(QuestionStatus s) => counts.SingleOrDefault(c => c.Key == s)?.Count ?? 0;
        return new PoolSummaryDto(Get(QuestionStatus.Approved), Get(QuestionStatus.Draft),
            Get(QuestionStatus.Rejected), pending);
    }

    public async Task<List<PoolQuestionDto>> ListAsync(
        Guid teacherId, Guid courseId, QuestionStatus? status, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var query = db.PoolQuestions.AsNoTracking().Where(q => q.CourseId == courseId);
        if (status.HasValue) query = query.Where(q => q.Status == status.Value);
        var items = await query.OrderByDescending(q => q.CreatedAt).Take(300).ToListAsync(ct);
        return await ToDtosAsync(items, ct);
    }

    public async Task<GeneratePoolResultDto> GenerateAsync(
        Guid teacherId, Guid courseId, GeneratePoolRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var lecture = await db.Lectures.AsNoTracking()
            .SingleOrDefaultAsync(l => l.Id == request.LectureId && l.CourseId == courseId, ct)
            ?? throw AppException.NotFound("Lecture not found in this course.");
        var resources = await db.LectureResources.AsNoTracking()
            .Where(r => r.LectureId == lecture.Id && r.ExtractedText != null)
            .OrderBy(r => r.SortOrder).ToListAsync(ct);
        var slideText = string.Join("\n\n", resources.Select(r => $"[{r.Title}]\n{r.ExtractedText}"));
        var transcript = await db.TranscriptSegments.AsNoTracking()
            .Where(t => t.LectureId == lecture.Id).OrderBy(t => t.Index)
            .Select(t => t.Text).ToListAsync(ct);
        if (slideText.Length == 0 && transcript.Count > 0)
            slideText = string.Join(" ", transcript);
        if (slideText.Length == 0 && string.IsNullOrWhiteSpace(request.Objectives))
            throw AppException.BadRequest(
                "No extracted slide text for this lecture and no objectives given. " +
                "Upload slides (.pptx/.docx/.pdf/.txt) to the lecture or write the objectives first.");

        var topics = await db.CourseTopics.AsNoTracking()
            .Where(t => t.CourseId == courseId && t.Status == TopicStatus.Approved)
            .OrderBy(t => t.Level).ThenBy(t => t.SortOrder).ToListAsync(ct);

        var (drafts, isFake, provider) = await CallGeneratorAsync(
            slideText, request, lecture.Title, topics, ct);

        var created = new List<PoolQuestion>();
        foreach (var draft in drafts.Take(request.Count))
        {
            var options = draft.Options
                .Where(o => !BannedOptions.Contains(o.Text.Trim().ToLowerInvariant())).ToList();
            if (options.Count != 4 || options.Count(o => o.IsCorrect) != 1) continue;
            var topic = MatchTopic(topics, draft.TopicName, request.TopicId);
            var subtopic = await ResolveSubtopicAsync(courseId, topic, draft.SubtopicName, ct);
            var item = new PoolQuestion
            {
                CourseId = courseId,
                LectureId = lecture.Id,
                TopicId = topic?.Id,
                SubtopicId = subtopic?.Id,
                Prompt = Input.Required(draft.Prompt, "Question prompt", 5000),
                Points = 1,
                Explanation = Input.Optional(draft.Explanation, 5000),
                SourceReference = Input.Optional(draft.SourceReference, 1000),
                DetailTag = Input.Optional(draft.DetailTag, 160),
                Difficulty = draft.Difficulty,
                Source = QuestionSource.Ai,
                Status = QuestionStatus.Draft,
                IsFake = isFake
            };
            db.PoolQuestions.Add(item);
            await db.SaveChangesAsync(ct);
            db.PoolOptions.AddRange(options.Select((o, i) => new PoolOption
            {
                PoolQuestionId = item.Id, Text = Input.Required(o.Text, "Option text", 2000),
                IsCorrect = o.IsCorrect, SortOrder = i
            }));
            await db.SaveChangesAsync(ct);
            created.Add(item);
        }
        if (created.Count == 0)
            throw AppException.BadRequest("The generator returned no usable questions. Try again or add objectives.");
        return new GeneratePoolResultDto(await ToDtosAsync(created, ct), isFake, provider,
            isFake
                ? "Fake mode: no real model was called. Drafts are placeholders for review-flow testing."
                : $"Generated by {provider}. Review each draft before it can enter a quiz.");
    }

    public async Task<PoolQuestionDto> CreateManualAsync(
        Guid teacherId, Guid courseId, PoolQuestionRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        ValidateOptions(request.Options ?? []);
        var item = new PoolQuestion { CourseId = courseId, Source = QuestionSource.Manual, Status = QuestionStatus.Approved };
        ApplyRequest(item, request);
        db.PoolQuestions.Add(item);
        await db.SaveChangesAsync(ct);
        await ReplaceOptionsAsync(item.Id, request.Options ?? [], ct);
        return (await ToDtosAsync([item], ct))[0];
    }

    public async Task<PoolQuestionDto> UpdateAsync(
        Guid teacherId, Guid poolId, PoolQuestionRequest request, CancellationToken ct = default)
    {
        var item = await RequirePoolAsync(teacherId, poolId, ct);
        ValidateOptions(request.Options ?? []);
        ApplyRequest(item, request);
        await ReplaceOptionsAsync(item.Id, request.Options ?? [], ct);
        await db.SaveChangesAsync(ct);
        return (await ToDtosAsync([item], ct))[0];
    }

    public async Task<PoolQuestionDto> SetStatusAsync(
        Guid teacherId, Guid poolId, QuestionStatus status, CancellationToken ct = default)
    {
        var item = await RequirePoolAsync(teacherId, poolId, ct);
        item.Status = status;
        await db.SaveChangesAsync(ct);
        return (await ToDtosAsync([item], ct))[0];
    }

    // ---- Topics depth 3: L2 proposals ----
    public async Task<List<SubtopicProposalDto>> SubtopicProposalsAsync(
        Guid teacherId, Guid courseId, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var pending = await db.CourseTopics.AsNoTracking()
            .Where(t => t.CourseId == courseId && t.Level == 2 && t.Status == TopicStatus.PendingApproval)
            .OrderBy(t => t.CreatedAt).ToListAsync(ct);
        var parents = await db.CourseTopics.AsNoTracking()
            .Where(t => pending.Select(p => p.ParentTopicId).Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.Name, ct);
        return pending.Select(t => new SubtopicProposalDto(t.Id, t.ParentTopicId!.Value,
            parents.GetValueOrDefault(t.ParentTopicId.Value, ""), t.Name, t.ProposedByAi, t.CreatedAt)).ToList();
    }

    public async Task<TopicDto> CreateSubtopicAsync(
        Guid teacherId, Guid courseId, Guid parentId, CreateSubtopicRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var parent = await db.CourseTopics.SingleOrDefaultAsync(
            t => t.Id == parentId && t.CourseId == courseId && t.Level == 1, ct)
            ?? throw AppException.NotFound("Core topic not found.");
        var name = Input.Required(request.Name, "Subtopic name", 160);
        var existing = await FindSimilarTopicAsync(courseId, name, ct);
        if (existing is not null) return ToTopicDto(existing);
        var topic = new CourseTopic
        {
            CourseId = courseId, ParentTopicId = parent.Id, Level = 2,
            Status = TopicStatus.Approved, Name = name,
            Description = Input.Optional(request.Description, 1000)
        };
        db.CourseTopics.Add(topic);
        await db.SaveChangesAsync(ct);
        return ToTopicDto(topic);
    }

    public async Task<TopicDto> ApproveSubtopicAsync(
        Guid teacherId, Guid topicId, ApproveSubtopicRequest request, CancellationToken ct = default)
    {
        var topic = await db.CourseTopics.SingleOrDefaultAsync(t => t.Id == topicId && t.Level == 2, ct)
            ?? throw AppException.NotFound("Subtopic not found.");
        await access.RequireOwnerAsync(teacherId, topic.CourseId, ct);
        if (request.MergeIntoId.HasValue && request.MergeIntoId.Value != topic.Id)
        {
            var target = await db.CourseTopics.SingleOrDefaultAsync(
                t => t.Id == request.MergeIntoId.Value && t.CourseId == topic.CourseId && t.Level == 2, ct)
                ?? throw AppException.NotFound("Merge target subtopic not found.");
            await db.PoolQuestions.Where(q => q.SubtopicId == topic.Id)
                .ExecuteUpdateAsync(s => s.SetProperty(q => q.SubtopicId, target.Id), ct);
            await db.QuizQuestions.Where(q => q.SubtopicId == topic.Id)
                .ExecuteUpdateAsync(s => s.SetProperty(q => q.SubtopicId, target.Id), ct);
            topic.Status = TopicStatus.Rejected;
            await db.SaveChangesAsync(ct);
            return ToTopicDto(target);
        }
        topic.Status = TopicStatus.Approved;
        await db.SaveChangesAsync(ct);
        return ToTopicDto(topic);
    }

    public async Task RejectSubtopicAsync(Guid teacherId, Guid topicId, CancellationToken ct = default)
    {
        var topic = await db.CourseTopics.SingleOrDefaultAsync(t => t.Id == topicId && t.Level == 2, ct)
            ?? throw AppException.NotFound("Subtopic not found.");
        await access.RequireOwnerAsync(teacherId, topic.CourseId, ct);
        topic.Status = TopicStatus.Rejected;
        await db.SaveChangesAsync(ct);
    }

    // ---- Quiz builder ----
    public async Task<QuizBuilderPreviewDto> PreviewAsync(
        Guid teacherId, Guid courseId, QuizBuilderPreviewRequest request, CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var approved = await ApprovedQuery(courseId, request).ToListAsync(ct);
        var keywords = (request.Prompt ?? "").ToLowerInvariant()
            .Split([' ', ',', '،'], StringSplitOptions.RemoveEmptyEntries)
            .Where(w => w.Length > 3).ToHashSet();
        var ranked = approved
            .OrderByDescending(q => keywords.Count(k =>
                q.Prompt.ToLowerInvariant().Contains(k) || q.DetailTag.ToLowerInvariant().Contains(k)))
            .ThenBy(q => q.CreatedAt)
            .Take(request.Count).ToList();
        return new QuizBuilderPreviewDto(await ToDtosAsync(ranked, ct), approved.Count,
            ranked.Count < request.Count
                ? $"Only {ranked.Count} approved questions match; approve more drafts or widen the specs."
                : "Auto-filled from the approved pool only. Replace any question before publishing.");
    }

    public async Task<QuizDto> CreateFromPoolAsync(
        Guid teacherId, Guid courseId, QuizBuilderCreateRequest request, QuizService quizzes,
        CancellationToken ct = default)
    {
        await access.RequireOwnerAsync(teacherId, courseId, ct);
        var ids = (request.PoolItemIds ?? []).Distinct().ToList();
        if (ids.Count == 0) throw AppException.BadRequest("Pick at least one approved pool question.");
        var items = await db.PoolQuestions.AsNoTracking()
            .Where(q => q.CourseId == courseId && ids.Contains(q.Id)).ToListAsync(ct);
        if (items.Count != ids.Count) throw AppException.NotFound("One or more pool questions were not found.");
        if (items.Any(q => q.Status != QuestionStatus.Approved))
            throw AppException.BadRequest("Only approved pool questions may enter a graded quiz.");
        var options = await db.PoolOptions.AsNoTracking()
            .Where(o => ids.Contains(o.PoolQuestionId)).OrderBy(o => o.SortOrder).ToListAsync(ct);
        var closes = Input.Utc(request.ClosesAt);
        var quizRequest = new QuizRequest(
            request.LectureId, null, request.Title, request.Instructions, closes,
            request.DurationMinutes,
            request.Publish ? AssessmentStatus.Published : AssessmentStatus.Draft,
            ids.Select(id =>
            {
                var item = items.Single(q => q.Id == id);
                return new QuizQuestionRequest(item.TopicId, QuestionType.MultipleChoice, item.Prompt,
                    item.Points, item.Explanation,
                    options.Where(o => o.PoolQuestionId == id)
                        .Select(o => new QuizOptionRequest(o.Text, o.IsCorrect)).ToList());
            }).ToList(),
            Input.Utc(request.OpensAt), closes);
        var quiz = await quizzes.CreateAsync(teacherId, courseId, quizRequest, ct);
        // Link snapshot questions back to their pool items + topic detail.
        var snapshot = await db.QuizQuestions.Where(q => q.QuizId == quiz.Id)
            .OrderBy(q => q.SortOrder).ToListAsync(ct);
        for (var i = 0; i < snapshot.Count && i < ids.Count; i++)
        {
            var item = items.Single(q => q.Id == ids[i]);
            snapshot[i].PoolItemId = item.Id;
            snapshot[i].SubtopicId = item.SubtopicId;
            snapshot[i].Difficulty = item.Difficulty;
            snapshot[i].SourceReference = item.SourceReference;
            snapshot[i].DetailTag = item.DetailTag;
            snapshot[i].Source = item.Source;
        }
        await db.SaveChangesAsync(ct);
        return await quizzes.GetAsync(teacherId, quiz.Id, ct);
    }

    private IQueryable<PoolQuestion> ApprovedQuery(Guid courseId, QuizBuilderPreviewRequest request)
    {
        var query = db.PoolQuestions.AsNoTracking()
            .Where(q => q.CourseId == courseId && q.Status == QuestionStatus.Approved);
        if (request.LectureId.HasValue) query = query.Where(q => q.LectureId == request.LectureId.Value);
        if (request.TopicIds is { Count: > 0 }) query = query.Where(q => q.TopicId.HasValue && request.TopicIds.Contains(q.TopicId.Value));
        if (request.SubtopicIds is { Count: > 0 }) query = query.Where(q => q.SubtopicId.HasValue && request.SubtopicIds.Contains(q.SubtopicId.Value));
        if (request.Difficulty.HasValue) query = query.Where(q => q.Difficulty == request.Difficulty.Value);
        if (request.ExcludeIds is { Count: > 0 }) query = query.Where(q => !request.ExcludeIds.Contains(q.Id));
        return query;
    }

    private async Task<PoolQuestion> RequirePoolAsync(Guid teacherId, Guid poolId, CancellationToken ct)
    {
        var item = await db.PoolQuestions.SingleOrDefaultAsync(q => q.Id == poolId, ct)
            ?? throw AppException.NotFound("Pool question not found.");
        await access.RequireOwnerAsync(teacherId, item.CourseId, ct);
        return item;
    }

    private static void ApplyRequest(PoolQuestion item, PoolQuestionRequest request)
    {
        item.LectureId = request.LectureId;
        item.TopicId = request.TopicId;
        item.SubtopicId = request.SubtopicId;
        item.Prompt = Input.Required(request.Prompt, "Question prompt", 5000);
        item.Points = request.Points;
        item.Explanation = Input.Optional(request.Explanation, 5000);
        item.SourceReference = Input.Optional(request.SourceReference, 1000);
        item.DetailTag = Input.Optional(request.DetailTag, 160);
        item.Difficulty = request.Difficulty;
    }

    private async Task ReplaceOptionsAsync(Guid poolId, List<QuizOptionRequest> options, CancellationToken ct)
    {
        var old = await db.PoolOptions.Where(o => o.PoolQuestionId == poolId).ToListAsync(ct);
        db.PoolOptions.RemoveRange(old);
        db.PoolOptions.AddRange(options.Select((o, i) => new PoolOption
        {
            PoolQuestionId = poolId, Text = Input.Required(o.Text, "Option text", 2000),
            IsCorrect = o.IsCorrect, SortOrder = i
        }));
        await db.SaveChangesAsync(ct);
    }

    private static CourseTopic? MatchTopic(List<CourseTopic> topics, string? name, Guid? fallbackId)
    {
        if (!string.IsNullOrWhiteSpace(name))
        {
            var match = topics.FirstOrDefault(t => t.Level == 1 &&
                string.Equals(t.Name, name.Trim(), StringComparison.OrdinalIgnoreCase));
            if (match is not null) return match;
        }
        return fallbackId.HasValue ? topics.FirstOrDefault(t => t.Id == fallbackId.Value && t.Level == 1) : null;
    }

    private async Task<CourseTopic?> ResolveSubtopicAsync(
        Guid courseId, CourseTopic? parent, string? name, CancellationToken ct)
    {
        if (parent is null || string.IsNullOrWhiteSpace(name)) return null;
        var clean = Input.Optional(name, 160);
        var similar = await FindSimilarTopicAsync(courseId, clean, ct);
        if (similar is not null && similar.Level == 2) return similar;
        if (similar is not null) return null; // same name as a core topic: no subtopic
        var topic = new CourseTopic
        {
            CourseId = courseId, ParentTopicId = parent.Id, Level = 2,
            Status = TopicStatus.PendingApproval, ProposedByAi = true, Name = clean
        };
        db.CourseTopics.Add(topic);
        await db.SaveChangesAsync(ct);
        return topic;
    }

    private async Task<CourseTopic?> FindSimilarTopicAsync(Guid courseId, string name, CancellationToken ct)
    {
        var normalized = Normalize(name);
        var topics = await db.CourseTopics.Where(t => t.CourseId == courseId && t.Status != TopicStatus.Rejected)
            .ToListAsync(ct);
        return topics.FirstOrDefault(t => Normalize(t.Name) == normalized);
    }

    private static string Normalize(string value) =>
        new(value.ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());

    private static TopicDto ToTopicDto(CourseTopic t) =>
        new(t.Id, t.CourseId, t.Name, t.Description, t.SortOrder, t.ParentTopicId, t.Level, t.Status, t.ProposedByAi);

    private async Task<List<PoolQuestionDto>> ToDtosAsync(List<PoolQuestion> items, CancellationToken ct)
    {
        if (items.Count == 0) return [];
        var ids = items.Select(q => q.Id).ToList();
        var options = await db.PoolOptions.AsNoTracking().Where(o => ids.Contains(o.PoolQuestionId))
            .OrderBy(o => o.SortOrder).ToListAsync(ct);
        var topicIds = items.Where(q => q.TopicId.HasValue).Select(q => q.TopicId!.Value)
            .Concat(items.Where(q => q.SubtopicId.HasValue).Select(q => q.SubtopicId!.Value)).Distinct().ToList();
        var topics = await db.CourseTopics.AsNoTracking().Where(t => topicIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.Name, ct);
        return items.Select(q => new PoolQuestionDto(
            q.Id, q.CourseId, q.LectureId, q.TopicId,
            q.TopicId.HasValue ? topics.GetValueOrDefault(q.TopicId.Value) : null,
            q.SubtopicId, q.SubtopicId.HasValue ? topics.GetValueOrDefault(q.SubtopicId.Value) : null,
            q.Prompt, q.Points, q.Explanation, q.SourceReference, q.DetailTag,
            q.Difficulty, q.Source, q.Status, q.IsFake,
            options.Where(o => o.PoolQuestionId == q.Id)
                .Select(o => new PoolOptionDto(o.Id, o.Text, o.IsCorrect, o.SortOrder)).ToList(),
            q.CreatedAt)).ToList();
    }

    private record DraftOption(string Text, bool IsCorrect);
    private record Draft(string Prompt, List<DraftOption> Options, string Explanation,
        string SourceReference, string? TopicName, string? SubtopicName,
        string DetailTag, QuestionDifficulty Difficulty);

    private async Task<(List<Draft> Drafts, bool IsFake, string Provider)> CallGeneratorAsync(
        string slideText, GeneratePoolRequest request, string lectureTitle,
        List<CourseTopic> topics, CancellationToken ct)
    {
        var baseUrl = (config["Ai:TranscriptionBaseUrl"] ?? "http://127.0.0.1:8000").TrimEnd('/');
        try
        {
            var client = httpFactory.CreateClient("ai-transcription");
            client.Timeout = TimeSpan.FromMinutes(5);
            using var response = await client.PostAsJsonAsync($"{baseUrl}/generate-questions", new
            {
                lectureTitle,
                slideText = slideText.Length > 60_000 ? slideText[..60_000] : slideText,
                objectives = request.Objectives ?? "",
                prompt = request.Prompt ?? "",
                count = request.Count,
                topics = topics.Where(t => t.Level == 1).Select(t => t.Name).ToList()
            }, ct);
            if (response.IsSuccessStatusCode)
            {
                var payload = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
                var drafts = ParseDrafts(payload);
                if (drafts.Count > 0)
                    return (drafts,
                        payload.TryGetProperty("fake", out var fake) && fake.GetBoolean(),
                        payload.TryGetProperty("provider", out var p) ? p.GetString() ?? "ai" : "ai");
            }
            log.LogWarning("Question generator returned {Status}; using labeled fake drafts.", response.StatusCode);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            log.LogWarning("Question generator unreachable ({Error}); using labeled fake drafts.", ex.GetType().Name);
        }
        return (FakeDrafts(slideText, request), true, "fake-local");
    }

    private static List<Draft> ParseDrafts(JsonElement payload)
    {
        var drafts = new List<Draft>();
        if (!payload.TryGetProperty("questions", out var questions)) return drafts;
        foreach (var q in questions.EnumerateArray())
        {
            string Get(string name) => q.TryGetProperty(name, out var v) ? v.GetString() ?? "" : "";
            var options = new List<DraftOption>();
            if (q.TryGetProperty("options", out var opts))
                foreach (var o in opts.EnumerateArray())
                    options.Add(new DraftOption(
                        o.TryGetProperty("text", out var t) ? t.GetString() ?? "" : "",
                        o.TryGetProperty("isCorrect", out var c) && c.GetBoolean()));
            var difficulty = Enum.TryParse<QuestionDifficulty>(Get("difficulty"), true, out var d)
                ? d : QuestionDifficulty.Medium;
            drafts.Add(new Draft(Get("prompt"), options, Get("explanation"), Get("sourceReference"),
                Get("topic"), Get("subtopic"), Get("detailTag"), difficulty));
        }
        return drafts;
    }

    private static List<Draft> FakeDrafts(string slideText, GeneratePoolRequest request)
    {
        var sentences = slideText.Split(['.', '؟', '\n'], StringSplitOptions.RemoveEmptyEntries)
            .Select(s => s.Trim()).Where(s => s.Length > 25).Take(request.Count).ToList();
        if (sentences.Count == 0)
            sentences = [request.Objectives ?? "the lecture objectives"];
        return sentences.Select((sentence, i) => new Draft(
            $"[Fake draft] Which statement is correct about: {Truncate(sentence, 140)}?",
            [
                new DraftOption(Truncate(sentence, 200), true),
                new DraftOption("The opposite of what the slides state.", false),
                new DraftOption("This topic was not covered in the lecture.", false),
                new DraftOption("It only applies outside this course.", false)
            ],
            "Fake mode placeholder — replace with a real generated question before approving.",
            $"Slides: \"{Truncate(sentence, 120)}\"",
            null, null, "fake-draft",
            i % 3 == 0 ? QuestionDifficulty.Easy : QuestionDifficulty.Medium)).ToList();
    }

    private static string Truncate(string value, int max) =>
        value.Length <= max ? value : value[..max] + "…";
}
