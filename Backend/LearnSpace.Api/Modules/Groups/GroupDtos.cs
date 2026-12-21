using System.ComponentModel.DataAnnotations;

namespace LearnSpace.Api.Modules.Groups;

public record ClassSessionRequest(
    DateOnly Date,
    TimeOnly StartTime,
    [param: Range(1, 1440)] int DurationMin,
    Guid? LectureId = null,
    ClassSessionStatus Status = ClassSessionStatus.Scheduled);

public record ClassSessionDto(
    Guid Id,
    Guid GroupId,
    Guid CourseId,
    string CourseTitle,
    string GroupName,
    Guid? LectureId,
    DateOnly Date,
    TimeOnly StartTime,
    int DurationMin,
    ClassSessionStatus Status);
