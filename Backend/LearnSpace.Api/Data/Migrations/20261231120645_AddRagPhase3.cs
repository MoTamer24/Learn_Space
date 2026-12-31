using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Pgvector;

#nullable disable

namespace LearnSpace.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddRagPhase3 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:vector", ",,");

            migrationBuilder.AlterColumn<Guid>(
                name: "QuizId",
                table: "QuizQuestions",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<Guid>(
                name: "CourseId",
                table: "QuizQuestions",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "LectureId",
                table: "QuizQuestions",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "SourceEndSeconds",
                table: "QuizQuestions",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "SourceStartSeconds",
                table: "QuizQuestions",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "IndexingError",
                table: "Lectures",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "IndexingStatus",
                table: "Lectures",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "RagChatSessions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CourseId = table.Column<Guid>(type: "uuid", nullable: false),
                    StudentUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RagChatSessions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RagChatSessions_AspNetUsers_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RagChatSessions_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TranscriptChunks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    LectureId = table.Column<Guid>(type: "uuid", nullable: false),
                    CourseId = table.Column<Guid>(type: "uuid", nullable: false),
                    Index = table.Column<int>(type: "integer", nullable: false),
                    StartSeconds = table.Column<double>(type: "double precision", nullable: false),
                    EndSeconds = table.Column<double>(type: "double precision", nullable: false),
                    Text = table.Column<string>(type: "text", nullable: false),
                    Embedding = table.Column<Vector>(type: "vector(768)", nullable: true),
                    EmbeddingStatus = table.Column<string>(type: "text", nullable: false),
                    EmbeddingError = table.Column<string>(type: "text", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TranscriptChunks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TranscriptChunks_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TranscriptChunks_Lectures_LectureId",
                        column: x => x.LectureId,
                        principalTable: "Lectures",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RagChatMessages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SessionId = table.Column<Guid>(type: "uuid", nullable: false),
                    Role = table.Column<string>(type: "text", nullable: false),
                    Text = table.Column<string>(type: "character varying(10000)", maxLength: 10000, nullable: false),
                    CitationsJson = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RagChatMessages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RagChatMessages_RagChatSessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "RagChatSessions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_QuizQuestions_CourseId_Status",
                table: "QuizQuestions",
                columns: new[] { "CourseId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_QuizQuestions_LectureId",
                table: "QuizQuestions",
                column: "LectureId");

            migrationBuilder.CreateIndex(
                name: "IX_RagChatMessages_SessionId_CreatedAt",
                table: "RagChatMessages",
                columns: new[] { "SessionId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_RagChatSessions_CourseId_StudentUserId",
                table: "RagChatSessions",
                columns: new[] { "CourseId", "StudentUserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RagChatSessions_StudentUserId",
                table: "RagChatSessions",
                column: "StudentUserId");

            migrationBuilder.CreateIndex(
                name: "IX_TranscriptChunks_CourseId_EmbeddingStatus",
                table: "TranscriptChunks",
                columns: new[] { "CourseId", "EmbeddingStatus" });

            migrationBuilder.CreateIndex(
                name: "IX_TranscriptChunks_LectureId_Index",
                table: "TranscriptChunks",
                columns: new[] { "LectureId", "Index" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_QuizQuestions_Courses_CourseId",
                table: "QuizQuestions",
                column: "CourseId",
                principalTable: "Courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_QuizQuestions_Lectures_LectureId",
                table: "QuizQuestions",
                column: "LectureId",
                principalTable: "Lectures",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_QuizQuestions_Courses_CourseId",
                table: "QuizQuestions");

            migrationBuilder.DropForeignKey(
                name: "FK_QuizQuestions_Lectures_LectureId",
                table: "QuizQuestions");

            migrationBuilder.DropTable(
                name: "RagChatMessages");

            migrationBuilder.DropTable(
                name: "TranscriptChunks");

            migrationBuilder.DropTable(
                name: "RagChatSessions");

            migrationBuilder.DropIndex(
                name: "IX_QuizQuestions_CourseId_Status",
                table: "QuizQuestions");

            migrationBuilder.DropIndex(
                name: "IX_QuizQuestions_LectureId",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "CourseId",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "LectureId",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "SourceEndSeconds",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "SourceStartSeconds",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "IndexingError",
                table: "Lectures");

            migrationBuilder.DropColumn(
                name: "IndexingStatus",
                table: "Lectures");

            migrationBuilder.AlterDatabase()
                .OldAnnotation("Npgsql:PostgresExtension:vector", ",,");

            migrationBuilder.AlterColumn<Guid>(
                name: "QuizId",
                table: "QuizQuestions",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);
        }
    }
}
