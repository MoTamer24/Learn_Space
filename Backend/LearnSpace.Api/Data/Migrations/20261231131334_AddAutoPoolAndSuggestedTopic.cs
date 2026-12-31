using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LearnSpace.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddAutoPoolAndSuggestedTopic : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SuggestedTopic",
                table: "QuizQuestions",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AutoPoolError",
                table: "Lectures",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "AutoPoolStatus",
                table: "Lectures",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SuggestedTopic",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "AutoPoolError",
                table: "Lectures");

            migrationBuilder.DropColumn(
                name: "AutoPoolStatus",
                table: "Lectures");
        }
    }
}
