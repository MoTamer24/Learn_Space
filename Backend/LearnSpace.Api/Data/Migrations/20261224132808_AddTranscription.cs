using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LearnSpace.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddTranscription : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("UPDATE \"Lectures\" SET \"VideoStatus\" = 'Uploaded' WHERE \"VideoStatus\" = 'Ready';");
            migrationBuilder.AddColumn<double>(
                name: "DurationSeconds",
                table: "Lectures",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TranscriptLanguage",
                table: "Lectures",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "TranscriptionAttempts",
                table: "Lectures",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "TranscriptionError",
                table: "Lectures",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "TranscriptSegments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    LectureId = table.Column<Guid>(type: "uuid", nullable: false),
                    Index = table.Column<int>(type: "integer", nullable: false),
                    Start = table.Column<double>(type: "double precision", nullable: false),
                    End = table.Column<double>(type: "double precision", nullable: false),
                    Text = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TranscriptSegments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TranscriptSegments_Lectures_LectureId",
                        column: x => x.LectureId,
                        principalTable: "Lectures",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TranscriptSegments_LectureId_Index",
                table: "TranscriptSegments",
                columns: new[] { "LectureId", "Index" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TranscriptSegments");

            migrationBuilder.DropColumn(
                name: "DurationSeconds",
                table: "Lectures");

            migrationBuilder.DropColumn(
                name: "TranscriptLanguage",
                table: "Lectures");

            migrationBuilder.DropColumn(
                name: "TranscriptionAttempts",
                table: "Lectures");

            migrationBuilder.DropColumn(
                name: "TranscriptionError",
                table: "Lectures");
        }
    }
}
