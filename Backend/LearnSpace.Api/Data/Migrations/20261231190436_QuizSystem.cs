using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LearnSpace.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class QuizSystem : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ClosesAt",
                table: "Quizzes",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "OpensAt",
                table: "Quizzes",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PublishedAt",
                table: "Quizzes",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DetailTag",
                table: "QuizQuestions",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Difficulty",
                table: "QuizQuestions",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<Guid>(
                name: "PoolItemId",
                table: "QuizQuestions",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SourceReference",
                table: "QuizQuestions",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<Guid>(
                name: "SubtopicId",
                table: "QuizQuestions",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "CorrectOptionId",
                table: "QuizAnswers",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OptionsSnapshotJson",
                table: "QuizAnswers",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "SortOrder",
                table: "QuizAnswers",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "ExtractedAt",
                table: "LectureResources",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ExtractedText",
                table: "LectureResources",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ExtractionError",
                table: "LectureResources",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ExtractionStatus",
                table: "LectureResources",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "Level",
                table: "CourseTopics",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "ParentTopicId",
                table: "CourseTopics",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ProposedByAi",
                table: "CourseTopics",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "CourseTopics",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "PoolQuestions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CourseId = table.Column<Guid>(type: "uuid", nullable: false),
                    LectureId = table.Column<Guid>(type: "uuid", nullable: true),
                    TopicId = table.Column<Guid>(type: "uuid", nullable: true),
                    SubtopicId = table.Column<Guid>(type: "uuid", nullable: true),
                    Prompt = table.Column<string>(type: "character varying(5000)", maxLength: 5000, nullable: false),
                    Points = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    Explanation = table.Column<string>(type: "character varying(5000)", maxLength: 5000, nullable: false),
                    SourceReference = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    DetailTag = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Difficulty = table.Column<string>(type: "text", nullable: false),
                    Source = table.Column<string>(type: "text", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    IsFake = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PoolQuestions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PoolQuestions_CourseTopics_SubtopicId",
                        column: x => x.SubtopicId,
                        principalTable: "CourseTopics",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_PoolQuestions_CourseTopics_TopicId",
                        column: x => x.TopicId,
                        principalTable: "CourseTopics",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_PoolQuestions_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_PoolQuestions_Lectures_LectureId",
                        column: x => x.LectureId,
                        principalTable: "Lectures",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "PoolOptions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PoolQuestionId = table.Column<Guid>(type: "uuid", nullable: false),
                    Text = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    IsCorrect = table.Column<bool>(type: "boolean", nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PoolOptions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PoolOptions_PoolQuestions_PoolQuestionId",
                        column: x => x.PoolQuestionId,
                        principalTable: "PoolQuestions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CourseTopics_ParentTopicId",
                table: "CourseTopics",
                column: "ParentTopicId");

            migrationBuilder.CreateIndex(
                name: "IX_PoolOptions_PoolQuestionId",
                table: "PoolOptions",
                column: "PoolQuestionId");

            migrationBuilder.CreateIndex(
                name: "IX_PoolQuestions_CourseId_Status",
                table: "PoolQuestions",
                columns: new[] { "CourseId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_PoolQuestions_LectureId",
                table: "PoolQuestions",
                column: "LectureId");

            migrationBuilder.CreateIndex(
                name: "IX_PoolQuestions_SubtopicId",
                table: "PoolQuestions",
                column: "SubtopicId");

            migrationBuilder.CreateIndex(
                name: "IX_PoolQuestions_TopicId",
                table: "PoolQuestions",
                column: "TopicId");

            migrationBuilder.AddForeignKey(
                name: "FK_CourseTopics_CourseTopics_ParentTopicId",
                table: "CourseTopics",
                column: "ParentTopicId",
                principalTable: "CourseTopics",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CourseTopics_CourseTopics_ParentTopicId",
                table: "CourseTopics");

            migrationBuilder.DropTable(
                name: "PoolOptions");

            migrationBuilder.DropTable(
                name: "PoolQuestions");

            migrationBuilder.DropIndex(
                name: "IX_CourseTopics_ParentTopicId",
                table: "CourseTopics");

            migrationBuilder.DropColumn(
                name: "ClosesAt",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "OpensAt",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "PublishedAt",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "DetailTag",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "Difficulty",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "PoolItemId",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "SourceReference",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "SubtopicId",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "CorrectOptionId",
                table: "QuizAnswers");

            migrationBuilder.DropColumn(
                name: "OptionsSnapshotJson",
                table: "QuizAnswers");

            migrationBuilder.DropColumn(
                name: "SortOrder",
                table: "QuizAnswers");

            migrationBuilder.DropColumn(
                name: "ExtractedAt",
                table: "LectureResources");

            migrationBuilder.DropColumn(
                name: "ExtractedText",
                table: "LectureResources");

            migrationBuilder.DropColumn(
                name: "ExtractionError",
                table: "LectureResources");

            migrationBuilder.DropColumn(
                name: "ExtractionStatus",
                table: "LectureResources");

            migrationBuilder.DropColumn(
                name: "Level",
                table: "CourseTopics");

            migrationBuilder.DropColumn(
                name: "ParentTopicId",
                table: "CourseTopics");

            migrationBuilder.DropColumn(
                name: "ProposedByAi",
                table: "CourseTopics");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "CourseTopics");
        }
    }
}
