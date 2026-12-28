using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ModelRepoBrowser.Migrations
{
    /// <inheritdoc />
    public partial class AddModelTranslationOf : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "TranslationOf",
                table: "Models",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TranslationOf",
                table: "Models");
        }
    }
}
