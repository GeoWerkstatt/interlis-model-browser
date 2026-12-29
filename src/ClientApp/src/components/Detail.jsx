import { Link as RouterLink, useNavigate, useParams, useSearchParams } from "react-router";
import { Box, Button, Card, Chip, CircularProgress, Typography } from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { useTranslation } from "react-i18next";
import { useLoadSearchResults, useModel, useModelMatches } from "../queries";
import { FileLink } from "./FileLink";
import { readFilters } from "./FilterValues";
import { ModelPreview } from "./ModelPreview";
import { OpenAtTop } from "./OpenAtTop";
import { referencedModelOf } from "./referencedModel";
import { SchemaLanguages } from "./SchemaLanguages";
import { modelSearchTextsOf, SearchParams, startSearch, withChanges } from "./SearchParams";
import { formatDate, hostnameOf, noValue } from "./Utils";

const pageLayout = { display: "flex", flexDirection: "column", gap: 6, pt: 6, pb: 16 };
const backLinkLayout = { alignSelf: "flex-start" };
const noMatches = [];
/** The search parameters for a link away from the page. The match belongs to the file that the page shows. */
const withoutMatch = (searchParams) => withChanges(searchParams, { [SearchParams.Match]: null });
// The spinner as far below the back link as the results page shows it below the search field.
const loadingLayout = { mt: 14, display: "flex", justifyContent: "center" };
// The name with its marks, and the links, which move below the name when both do not fit beside each other.
const headerLayout = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  columnGap: 2,
  rowGap: 4,
};
const titleLayout = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 3, minWidth: 0 };
const linksLayout = { display: "flex", flexWrap: "wrap", gap: 2 };
const catalogueFilesLayout = { flex: "1 1 auto", minWidth: 0, display: "grid", gap: 1, m: 0, p: 0, listStyle: "none" };

/**
 * The detail page of a model. Its query string is the search it was opened from (the result list puts it there), so
 * its way back is that search, with the filters, view and page it had. A filter by model text marks its matches in the
 * preview. The page waits for them, so that it does not scroll once it shows.
 */
export function Detail() {
  const { t } = useTranslation("common");
  const [searchParams] = useSearchParams();
  const { md5, name } = useParams();
  const { data: model, isLoading: isModelLoading } = useModel(md5, name);
  const searchTexts = modelSearchTextsOf(searchParams);
  const { matches, isLoading: areMatchesLoading, failed } = useModelMatches(md5, name, searchTexts);
  const content = model?.fileContent?.content;
  const isLoading = isModelLoading || (!!content && areMatchesLoading);
  const comesFromSearch = searchParams.has(SearchParams.Query);

  return (
    <Box sx={pageLayout}>
      {/* Anew for each model, as going from one to another keeps this page mounted. */}
      <OpenAtTop key={`top/${md5}/${name}`} />
      <Button
        component={RouterLink}
        to={{ pathname: "/", search: `?${withoutMatch(searchParams)}` }}
        startIcon={<ArrowBackRoundedIcon />}
        sx={backLinkLayout}
      >
        {comesFromSearch ? t("back-to-search") : t("to-search")}
      </Button>
      {isLoading && (
        <Box sx={loadingLayout}>
          <CircularProgress aria-label={t("loading-model")} />
        </Box>
      )}
      {!isLoading && !model && (
        <div>
          <Typography component="h1" variant="h4">
            {t("invalid-model-url")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 2, color: "text.secondary" }}>
            {t("invalid-model-url-hint")}
          </Typography>
        </div>
      )}
      {!isLoading && model && (
        <>
          <ModelHeader model={model} />
          <ModelFacts model={model} />
          <ModelPreview
            // A preview of its own per model, as each opens at a match of its own.
            key={`${md5}/${name}`}
            fileName={model.file?.split("/").at(-1)}
            content={content}
            textSearch={searchTexts.length > 0 ? { matches: matches ?? noMatches, failed } : null}
          />
        </>
      )}
    </Box>
  );
}

/**
 * The model name as the page heading, with its tags and schema language, and the links to the model's technical contact
 * and further information that it states.
 */
function ModelHeader({ model }) {
  const { t } = useTranslation("common");
  const tags = model.tags?.filter((tag) => tag.length > 0) ?? [];
  const links = [
    { href: model.technicalContact, Icon: MailOutlineRoundedIcon, label: t("technical-contact") },
    { href: model.furtherInformation, Icon: OpenInNewRoundedIcon, label: t("more-information") },
  ].filter((link) => link.href);

  return (
    <Box sx={headerLayout}>
      <Box sx={titleLayout}>
        <Typography component="h1" variant="monoXL" sx={{ overflowWrap: "anywhere" }}>
          {model.name}
        </Typography>
        {tags.map((tag) => (
          <Chip key={tag} label={tag} />
        ))}
        <Chip color="primary" label={SchemaLanguages[model.schemaLanguage]} />
      </Box>
      {links.length > 0 && (
        <Box sx={linksLayout}>
          {links.map(({ href, Icon, label }) => (
            <Button key={label} variant="outlined" href={href} target="_blank" rel="noreferrer" startIcon={<Icon />}>
              {label}
            </Button>
          ))}
        </Box>
      )}
    </Box>
  );
}

/**
 * The facts of a model as a list of terms and values; a fact the model does not state shows as noValue. Only a
 * translation has the row for its original.
 */
function ModelFacts({ model }) {
  const { t, i18n } = useTranslation("common");
  const { translationOf, translationOfVersion, schemaLanguage } = model;
  // The original of a translation has a row of its own.
  const referencedModels = model.dependsOnModel?.filter((name) => name !== translationOf) ?? [];
  const facts = [
    [t("title"), model.title],
    [t("model-repository"), model.modelRepository && <Repository repository={model.modelRepository} />],
    [t("latest-version"), model.version],
    [t("issuer"), model.issuer],
    [t("last-updated"), model.publishingDate && formatDate(model.publishingDate, i18n.language)],
    [t("file"), model.file && <FileLink path={model.file} uri={model.uri} />],
    ...(translationOf
      ? [
          [
            t("translation-of"),
            <ReferencedModels
              key="translation-of"
              names={[translationOf]}
              version={translationOfVersion}
              schemaLanguage={schemaLanguage}
            />,
          ],
        ]
      : []),
    [
      t("referenced-models"),
      referencedModels.length > 0 && <ReferencedModels names={referencedModels} schemaLanguage={schemaLanguage} />,
    ],
    [t("catalogue-files"), model.catalogueFiles?.length > 0 && <CatalogueFiles uris={model.catalogueFiles} />],
  ];

  return (
    <Card component="dl" variant="facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || noValue}</dd>
        </div>
      ))}
    </Card>
  );
}

/** A model repository by its title and host, as the result list names it; by its host alone when it has no title. */
function Repository({ repository }) {
  return (
    <>
      {repository.title && <span>{repository.title}</span>}
      <Typography variant="monoS" sx={{ color: "text.secondary" }}>
        {hostnameOf(repository.uri)}
      </Typography>
    </>
  );
}

/**
 * The models that a model in the given schema language references, as chips. `version` is the version they are referenced
 * in, when it is known. A chip opens the model of that name (referencedModel.js) that the search with the fixed
 * filters of an embedded link finds, and searches for the name when there is none.
 */
function ReferencedModels({ names, version, schemaLanguage }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const loadSearchResults = useLoadSearchResults();

  const openModelOrSearch = async (modelName) => {
    // Without a match, and when the search fails, the page stays as it is.
    const results = await loadSearchResults(modelName, readFilters(searchParams)).catch(() => null);
    if (!results?.repositoryTree) {
      return;
    }
    const modelsOfName = results.models.filter((m) => m.name === modelName);
    const referencedModel = referencedModelOf(modelsOfName, { version, schemaLanguage });
    if (referencedModel) {
      navigate({
        pathname: "/detail/" + referencedModel.mD5 + "/" + referencedModel.name,
        search: `?${withoutMatch(searchParams)}`,
      });
    } else {
      navigate({ pathname: "/", search: `?${startSearch(searchParams, modelName)}` });
    }
  };

  return names.map((modelName) => (
    <Chip key={modelName} variant="outlined" label={modelName} onClick={() => openModelOrSearch(modelName)} />
  ));
}

/** The catalogue files of a model, by folder depth and then alphabetically, each a link to the file. */
function CatalogueFiles({ uris }) {
  const sortedUris = [...uris].sort(
    (a, b) =>
      (a.match(/\//g) || []).length - (b.match(/\//g) || []).length ||
      a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
  return (
    <Box component="ul" sx={catalogueFilesLayout}>
      {sortedUris.map((uri) => (
        <li key={uri}>
          <FileLink path={uri} uri={uri} />
        </li>
      ))}
    </Box>
  );
}
