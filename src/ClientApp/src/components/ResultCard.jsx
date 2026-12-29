import { Link as RouterLink } from "react-router";
import { Card, CardActions, CardContent, CardHeader, Chip, Link, Stack, Typography } from "@mui/material";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { useTranslation } from "react-i18next";
import { CodeSnippet } from "./CodeSnippet";
import { FileLink } from "./FileLink";
import { ModelMarks } from "./ModelMarks";
import { SchemaLanguages } from "./SchemaLanguages";
import { formatDate, noValue } from "./Utils";

const titleRowLayout = { alignItems: "center", flexWrap: "wrap", columnGap: 3, rowGap: 1 };
// The 22 px badge centered on the 24 px first line of the name.
const badgeLayout = { mt: "1px" };
const furtherInformationLayout = { display: "inline-flex", alignItems: "center", gap: 1, ml: "auto", flexShrink: 0 };

/**
 * A model in the result list, an item of an <ol>. `detailLocationOf` gives the location of the detail page, with the
 * number of a match in the model text for the page that opens at it. The model name links to the page, and the
 * whole card opens it like a click on the name, also with Ctrl or the middle button. While the filter by model text is
 * active, the card shows the first match. The model file, the further information and the match are links of their own.
 */
export function ResultCard({ model, detailLocationOf }) {
  const { t, i18n } = useTranslation("common");
  const tags = model.tags?.filter((tag) => tag.length > 0) ?? [];
  const facts = [
    [t("model-repository"), model.repositoryLabel],
    [t("latest-version"), model.version],
    [t("issuer"), model.issuer],
    [t("last-updated"), model.publishingDate && formatDate(model.publishingDate, i18n.language)],
  ];

  return (
    <Card component="li" variant="result">
      <CardHeader
        disableTypography
        title={
          <Stack direction="row" sx={titleRowLayout}>
            <Typography component="h2" variant="monoL" sx={{ overflowWrap: "anywhere" }}>
              <Link component={RouterLink} to={detailLocationOf()} color="inherit" underline="none" data-card-link>
                {model.name}
              </Link>
            </Typography>
            <ModelMarks model={model} focusable />
            {tags.map((tag) => (
              <Chip key={tag} label={tag} />
            ))}
          </Stack>
        }
        subheader={
          model.title && (
            <Typography variant="body2" sx={{ mt: 1, color: "text.secondary" }}>
              {model.title}
            </Typography>
          )
        }
        action={<Chip color="primary" label={SchemaLanguages[model.schemaLanguage]} sx={badgeLayout} />}
      />
      <CardContent component="dl">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || noValue}</dd>
          </div>
        ))}
      </CardContent>
      {model.codeFile && <CodeSnippet file={model.codeFile} detailLocationOf={detailLocationOf} />}
      <CardActions>
        <FileLink path={model.file} uri={model.uri} />
        {model.furtherInformation && (
          <Link
            href={model.furtherInformation}
            target="_blank"
            rel="noreferrer"
            variant="body2"
            underline="hover"
            sx={furtherInformationLayout}
          >
            {t("more-information")}
            <OpenInNewRoundedIcon sx={{ fontSize: 14 }} />
          </Link>
        )}
      </CardActions>
    </Card>
  );
}
