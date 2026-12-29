import { useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Link as RouterLink, useSearchParams } from "react-router";
import {
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Drawer,
  Link,
  Pagination,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from "@mui/material";
import FilterAltRoundedIcon from "@mui/icons-material/FilterAltRounded";
import MailIcon from "@mui/icons-material/Mail";
import TableRowsRoundedIcon from "@mui/icons-material/TableRowsRounded";
import ViewListRoundedIcon from "@mui/icons-material/ViewListRounded";
import ViewColumnRoundedIcon from "@mui/icons-material/ViewColumnRounded";
import { useTranslation } from "react-i18next";
import { useCodeSearch } from "../queries";
import { withCodeFiles } from "./codeFiles";
import { Filter } from "./filter/Filter";
import { FilterChips } from "./filter/FilterChips";
import { activeFilterCountOf, filterModels } from "./filter/ResultFilter";
import { useResultFilter } from "./filter/useResultFilter";
import { hitKindOrder } from "./hitKinds";
import { byCodeFile, byRelevanceTo } from "./relevance";
import { ModelMarks } from "./ModelMarks";
import { ResultCard } from "./ResultCard";
import { SchemaLanguages, SchemaLanguageVersions } from "./SchemaLanguages";
import {
  LIST_PAGE_SIZE,
  SearchParams,
  TABLE_PAGE_SIZES,
  TABLE_VIEW,
  modelSearchTextsOf,
  readPage,
  readTablePageSize,
  tablePageSizeParam,
  withChanges,
} from "./SearchParams";
import { formatDate, noValue } from "./Utils";
import { readPreference, storePreference } from "./storedPreference";
import { useScrollUpForFewModels } from "./useScrollUpForFewModels";
import { ColumnsPanelTrigger, DataGrid, Toolbar, useGridRootProps } from "@mui/x-data-grid";

/** The table's toolbar: the button that opens the column chooser. */
function ColumnsToolbar() {
  const { localeText } = useGridRootProps();
  return (
    <Toolbar>
      <ColumnsPanelTrigger startIcon={<ViewColumnRoundedIcon />}>{localeText.toolbarColumns}</ColumnsPanelTrigger>
    </Toolbar>
  );
}

const FILTER_TITLE_ID = "result-filter-title";
// Whether the reader folded the filter sidebar away, kept by the browser rather than in the URL: it changes no result.
const filterFoldedKey = "filter.folded";
const noModels = [];
const spinnerLayout = { mt: 20, display: "flex", justifyContent: "center" };
const tableLayout = { mt: 6 };
// A table without models to show stays mounted, as its columns and its sorting live in it: invisible, out of reach and
// without height. The box inside keeps the size of the table, which the grid asks of its container.
const hiddenTableLayout = { visibility: "hidden", height: 0, overflow: "hidden" };
// While the model texts are searched, the models of before keep their place, invisible: a page that got shorter would
// scroll and push the filter sidebar up. The spinner takes no room of its own then and stays in view.
const heldLayout = { visibility: "hidden", opacity: 0 };
const heldTableLayout = { ...tableLayout, ...heldLayout };
const heldSpinnerLayout = { position: "sticky", top: "25vh", height: 0 };

// From md on, the filter is a sidebar beside the results, 296 px wide and 32 px from them. Where the search band sticks,
// it sticks 8 px below the band and scrolls on its own when taller than the window, 24 px short of its lower edge.
// Narrower windows show the filter in a drawer instead.
const sidebarWidth = 296;
const pageLayout = { display: "flex", alignItems: "flex-start", gap: 8 };
const contentLayout = { flex: 1, minWidth: 0 };
const sidebarLayout = ({ spacing, stickySearch: { media, scrollMargin } }) => ({
  flex: `0 0 ${sidebarWidth}px`,
  minWidth: 0,
  [media]: {
    position: "sticky",
    top: scrollMargin.sm,
    maxHeight: `calc(100vh - ${scrollMargin.sm}px - ${spacing(6)})`,
    overflowY: "auto",
    overscrollBehavior: "contain",
  },
});
const drawerLayout = ({ spacing }) => ({
  width: `min(360px, calc(100vw - ${spacing(8)}))`,
  display: "flex",
  flexDirection: "column",
});

// The header row: the heading and the view tools, which move below it when both do not fit beside each other. It is at
// least as tall as the tools are designed, 42 px, so the heading sits centered on a whole pixel.
const headerLayout = {
  minHeight: 42,
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 3,
};
const headingLayout = (theme) => ({ "&:focus-visible": theme.focusVisible });
const toolsLayout = { display: "flex", flexWrap: "wrap", gap: 3 };
const listLayout = { display: "flex", flexDirection: "column", gap: 3, listStyle: "none", m: 0, mt: 6, p: 0 };
const chipsLayout = { display: "flex", alignItems: "center", gap: 1, height: "100%" };

/**
 * A table column as wide as designed for the full content width. The grid widens and narrows the columns in proportion,
 * each down to `minWidth`, below which the table scrolls sideways: 136 px fit the schema badge and a header on two
 * lines.
 */
const sized = (designedWidth, minWidth = 136) => ({ flex: designedWidth, minWidth });
const valueOrNoValue = (value) => value || noValue;

/**
 * Where the detail page of a model is. It carries the current search, which is the detail page's way back. `match` is
 * the number of the match in the model text that it opens at; without it, it opens at the facts.
 */
const detailLocation = (model, searchParams, match = null) => ({
  pathname: `/detail/${model.mD5}/${model.name}`,
  search: `?${withChanges(searchParams, { [SearchParams.Match]: match })}`,
});

/** Links to the detail page of a model; the name is set in the monospace of model names. */
function DetailLink({ model }) {
  const [searchParams] = useSearchParams();
  return (
    <Link component={RouterLink} to={detailLocation(model, searchParams)} variant="monoM" underline="hover">
      {model.name}
    </Link>
  );
}

/** Model names such as tags or referenced models, as chips in a row. */
function ModelChips({ names }) {
  return (
    <Box sx={chipsLayout}>
      {names
        .filter((name) => name.length > 0)
        .map((name) => (
          <Chip key={name} label={name} />
        ))}
    </Box>
  );
}

/**
 * The results of a search: their number, the view tools, the filter beside them or in a drawer, and the models as a list
 * of cards or as a table, one page at a time. `models` is null while the search loads, `failed` tells that it failed.
 * `modelsQuery` is the term that the models were loaded for, which is still the previous one while another search loads.
 * A filter by model text runs a search of its own (useCodeSearch), whose loading and failure show in place of the
 * models. What a screen reader should hear without moving its focus, that a search runs, the number of models and any
 * hint, goes into `announcer`, the element of a status region that stays on the page.
 */
export function Results({ models, modelsQuery, repositoryTree, failed, announcer }) {
  const { t, i18n } = useTranslation("common");
  const [searchParams, setSearchParams] = useSearchParams();
  const isLoading = models === null && !failed;
  const hidesFilter = searchParams.get(SearchParams.HideFilter) === "true";
  // The filter lists the repositories of the tree, which a search without matches does not have.
  const canFilter = !hidesFilter && !!repositoryTree;
  const isWide = useMediaQuery((theme) => theme.breakpoints.up("md"), { noSsr: true });
  const [isFilterFolded, setIsFilterFolded] = useState(() => readPreference(filterFoldedKey, false) === true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const heading = useRef(null);
  const filterButton = useRef(null);
  const filterTitle = useRef(null);
  const pageBox = useRef(null);
  const sidebar = useRef(null);
  const { filter, resetFilter } = useResultFilter();
  // Does not wait for the models, so both requests of a shared link run side by side.
  const codeSearch = useCodeSearch(modelSearchTextsOf(searchParams));
  const isCodeSearchLoading = canFilter && codeSearch.isLoading;
  const codeSearchFailed = canFilter && codeSearch.failed;
  const { filesByModel } = codeSearch;
  const foundModels = useMemo(() => models && withCodeFiles(models, filesByModel), [models, filesByModel]);
  // The filter keeps some of its state out of the URL, such as a date the reader is still typing. Counting the resets
  // tells it to drop that too, whichever button resets it.
  const [resetCount, setResetCount] = useState(0);
  // Without the filter nothing could show or remove its filters, so they do not apply.
  const filteredModels = useMemo(() => {
    if (!foundModels || codeSearchFailed) {
      return noModels;
    }
    if (!canFilter) {
      return foundModels;
    }
    const passingModels = filterModels(foundModels, filter);
    return filesByModel ? passingModels.sort(byRelevanceTo(modelsQuery, byCodeFile)) : passingModels;
  }, [canFilter, codeSearchFailed, foundModels, filesByModel, filter, modelsQuery]);
  const activeFilterCount = canFilter ? activeFilterCountOf(filter) : 0;
  const isFilteredOut =
    canFilter && !isCodeSearchLoading && !codeSearchFailed && models?.length > 0 && filteredModels.length === 0;
  const showsModels = !isCodeSearchLoading && filteredModels.length > 0;
  const holdsModels = isCodeSearchLoading && filteredModels.length > 0;

  const rememberControl = useScrollUpForFewModels({
    page: pageBox,
    sidebar,
    models: filteredModels,
    isSettled: !isLoading && !isCodeSearchLoading,
  });

  const showsTable = searchParams.get(SearchParams.View) === TABLE_VIEW;
  const pageSize = showsTable ? readTablePageSize(searchParams) : LIST_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(filteredModels.length / pageSize));
  const page = Math.min(readPage(searchParams), pageCount);

  // View and page change no result, so they replace the history entry instead of adding one.
  const changeSearchParams = (changes) => setSearchParams(withChanges(searchParams, changes), { replace: true });

  const showTable = (table) => {
    if (table !== showsTable) {
      changeSearchParams({ [SearchParams.View]: table ? TABLE_VIEW : null, [SearchParams.Page]: null });
    }
  };

  // Another page starts at the top of the results: the heading comes into view below the search band and takes the
  // focus, so the next Tab reaches the page's first model.
  const showPage = (newPage, newPageSize = pageSize) => {
    if (newPage !== page || newPageSize !== pageSize) {
      changeSearchParams({
        [SearchParams.Page]: newPage > 1 ? newPage : null,
        ...(showsTable && { [SearchParams.PageSize]: tablePageSizeParam(newPageSize) }),
      });
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    }
  };

  const changeTablePagination = (paginationModel) =>
    paginationModel.pageSize === pageSize ? showPage(paginationModel.page + 1) : showPage(1, paginationModel.pageSize);

  // The visible columns take the Figma widths, except that the name gives 8 px to the schema language and the version:
  // browsers set their labels a few pixels wider than Figma does.
  const resultTableColumns = useMemo(
    () => [
      {
        field: "name",
        headerName: t("model-name"),
        hideable: false,
        ...sized(348, 200),
        renderCell: (params) => <DetailLink model={params.row} />,
      },
      {
        field: "hitKind",
        headerName: t("filter-chip-hits"),
        // Sorts from direct hits to referencing models, and within a kind the translations last. So models with the same
        // marks stand together, also without a search term, when every model is a direct hit.
        valueGetter: (value, model) => 2 * hitKindOrder.indexOf(value) + (model.translationOf ? 1 : 0),
        ...sized(120, 120),
        initVisible: false,
        renderCell: (params) => (
          <Box sx={chipsLayout}>
            <ModelMarks model={params.row} />
          </Box>
        ),
      },
      {
        field: "tags",
        headerName: t("model-tags"),
        ...sized(180),
        initVisible: false,
        renderCell: (params) => <ModelChips names={params.value} />,
      },
      { field: "title", headerName: t("title"), ...sized(180), initVisible: false, valueFormatter: valueOrNoValue },
      {
        field: "schemaLanguage",
        headerName: t("schema-language"),
        // Sorts by the version of the language.
        valueGetter: (value) => SchemaLanguageVersions[value],
        ...sized(136),
        renderCell: (params) => (
          <Chip color="primary" label={SchemaLanguages[params.row.schemaLanguage]} sx={{ verticalAlign: "middle" }} />
        ),
      },
      {
        field: "repositoryLabel",
        headerName: t("model-repository"),
        ...sized(180),
        valueFormatter: valueOrNoValue,
      },
      { field: "version", headerName: t("latest-version"), ...sized(136), valueFormatter: valueOrNoValue },
      { field: "issuer", headerName: t("issuer"), ...sized(198), valueFormatter: valueOrNoValue },
      {
        field: "publishingDate",
        headerName: t("last-updated"),
        type: "date",
        valueGetter: (value) => (value == null ? null : new Date(value)),
        valueFormatter: (value) => (value ? formatDate(value, i18n.language) : noValue),
        ...sized(152),
      },
      {
        field: "file",
        headerName: t("file"),
        ...sized(360),
        initVisible: false,
        renderCell: (params) =>
          params.row.uri ? (
            <a href={params.row.uri} target="_blank" rel="noreferrer">
              {params.value}
            </a>
          ) : (
            params.value
          ),
      },
      {
        field: "dependsOnModel",
        headerName: t("referenced-models"),
        ...sized(360),
        initVisible: false,
        renderCell: (params) => <ModelChips names={params.value} />,
      },
      {
        field: "furtherInformation",
        headerName: t("more-information"),
        ...sized(180),
        initVisible: false,
        renderCell: (params) => (
          <a href={params.value} target="_blank" rel="noreferrer">
            {params.value}
          </a>
        ),
      },
      {
        field: "technicalContact",
        headerName: t("technical-contact"),
        ...sized(90),
        initVisible: false,
        renderCell: (params) =>
          params.value && (
            <a href={params.value} target="_blank" rel="noreferrer">
              <MailIcon />
            </a>
          ),
      },
    ],
    [t, i18n.language],
  );

  // Folding takes the sidebar and its button away, so the focus moves on to the button that brings it back, and from
  // there to the sidebar's title. flushSync renders the change first, so the element to focus is there.
  const foldFilter = (folded) => {
    flushSync(() => setIsFilterFolded(folded));
    storePreference(filterFoldedKey, folded);
    (folded ? filterButton : filterTitle).current?.focus();
  };

  const resetFilterAndCount = () => {
    setResetCount((count) => count + 1);
    resetFilter();
  };

  const showsSidebar = canFilter && isWide && !isFilterFolded;
  const showsFilterButton = canFilter && (!isWide || isFilterFolded);
  const openFilter = () => (isWide ? foldFilter(false) : setIsDrawerOpen(true));
  const filterPanel = (variant) => (
    <Filter
      variant={variant}
      titleId={FILTER_TITLE_ID}
      titleRef={filterTitle}
      models={foundModels ?? noModels}
      repositoryTree={repositoryTree}
      announcement={announcement}
      resetCount={resetCount}
      onReset={resetFilterAndCount}
      onFold={() => foldFilter(true)}
      onClose={() => setIsDrawerOpen(false)}
    />
  );

  // The shown view stays chosen when clicked again, which gives null.
  const changeView = (event, view) => {
    if (view) {
      showTable(view === TABLE_VIEW);
    }
  };

  const titleOf = () => {
    if (failed) {
      return t("search-failed");
    }
    if (codeSearchFailed) {
      return t("model-text-search-failed");
    }
    return isCodeSearchLoading
      ? t("searching")
      : `${filteredModels.length} ${t("models-found", { count: filteredModels.length })}`;
  };
  const tableBoxLayout = (showsModels && tableLayout) || (holdsModels && heldTableLayout) || hiddenTableLayout;
  const title = titleOf();
  const hint = isCodeSearchLoading ? "" : hintOf(models, filteredModels, { failed, codeSearchFailed }, t);
  const spinner = (
    <Box sx={spinnerLayout}>
      <CircularProgress aria-label={t("searching")} />
    </Box>
  );

  // Chips and buttons that remove the last filter go away with it, so the heading takes the focus.
  const focusHeading = () => heading.current?.focus({ preventScroll: true });
  const resetFromResults = () => {
    focusHeading();
    resetFilterAndCount();
  };
  // Changes with the number of models, for example when a filter changes, but not with the page or the view.
  const announcement = isLoading ? t("searching") : [title, hint].filter(Boolean).join(". ");

  return (
    <Box ref={pageBox} sx={{ pb: 16, ...(showsSidebar && pageLayout) }}>
      {announcer && createPortal(announcement, announcer)}
      {showsSidebar && (
        <Card
          ref={sidebar}
          component="aside"
          variant="filter"
          aria-labelledby={FILTER_TITLE_ID}
          onChangeCapture={rememberControl}
          sx={sidebarLayout}
        >
          {filterPanel("sidebar")}
        </Card>
      )}
      {canFilter && !isWide && (
        <Drawer
          anchor="left"
          open={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          slotProps={{
            paper: { role: "dialog", "aria-modal": true, "aria-labelledby": FILTER_TITLE_ID, sx: drawerLayout },
          }}
        >
          {filterPanel("drawer")}
        </Drawer>
      )}
      <Box sx={contentLayout}>
        {isLoading ? (
          spinner
        ) : (
          <Box sx={headerLayout}>
            <Box sx={{ flex: "1 1 auto" }}>
              <Typography ref={heading} component="h1" variant="h4" tabIndex={-1} sx={headingLayout}>
                {title}
              </Typography>
            </Box>
            {models && (
              <Box sx={toolsLayout}>
                <ToggleButtonGroup
                  exclusive
                  aria-label={t("results-view")}
                  value={showsTable ? TABLE_VIEW : "list"}
                  onChange={changeView}
                >
                  <ToggleButton value="list">
                    <ViewListRoundedIcon />
                    {t("list-view")}
                  </ToggleButton>
                  <ToggleButton value={TABLE_VIEW}>
                    <TableRowsRoundedIcon />
                    {t("grid-view")}
                  </ToggleButton>
                </ToggleButtonGroup>
                {showsFilterButton && (
                  <Button
                    ref={filterButton}
                    variant="outlined"
                    startIcon={<FilterAltRoundedIcon />}
                    aria-expanded={isWide ? !isFilterFolded : isDrawerOpen}
                    aria-haspopup={isWide ? undefined : "dialog"}
                    onClick={openFilter}
                  >
                    {activeFilterCount > 0 ? t("filter-count", { count: activeFilterCount }) : t("filter")}
                  </Button>
                )}
              </Box>
            )}
          </Box>
        )}
        {canFilter && models?.length > 0 && (
          <FilterChips
            models={models}
            repositoryTree={repositoryTree}
            onCleared={focusHeading}
            onReset={resetFromResults}
          />
        )}
        {isCodeSearchLoading && <Box sx={holdsModels ? heldSpinnerLayout : undefined}>{spinner}</Box>}
        {hint && <Typography sx={{ mt: 6, color: "text.secondary" }}>{hint}</Typography>}
        {isFilteredOut && (
          <Button variant="contained" onClick={resetFromResults} sx={{ mt: 4 }}>
            {t("reset-all-filters")}
          </Button>
        )}
        {showsTable && models?.length > 0 && (
          <Box sx={tableBoxLayout} inert={!showsModels}>
            <div>
              <DataGrid
                rows={filteredModels}
                columns={resultTableColumns}
                paginationModel={{ page: page - 1, pageSize }}
                onPaginationModelChange={changeTablePagination}
                pageSizeOptions={TABLE_PAGE_SIZES}
                disableColumnMenu
                disableColumnFilter
                disableDensitySelector
                disableRowSelectionOnClick
                initialState={{
                  columns: {
                    columnVisibilityModel: Object.assign(
                      {},
                      ...resultTableColumns.map((c) => ({ [c.field]: c.initVisible ?? true })),
                    ),
                  },
                }}
                showToolbar
                slots={{ toolbar: ColumnsToolbar }}
              />
            </div>
          </Box>
        )}
        {(showsModels || holdsModels) && !showsTable && (
          <Box sx={holdsModels ? heldLayout : undefined} inert={holdsModels}>
            <Box component="ol" sx={listLayout}>
              {filteredModels.slice((page - 1) * pageSize, page * pageSize).map((model) => (
                <ResultCard
                  key={model.id}
                  model={model}
                  detailLocationOf={(match) => detailLocation(model, searchParams, match)}
                />
              ))}
            </Box>
            {pageCount > 1 && (
              <Pagination
                aria-label={t("result-pages")}
                sx={{ mt: 6 }}
                page={page}
                count={pageCount}
                onChange={(event, newPage) => showPage(newPage)}
              />
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}

/**
 * What the results say besides their number: why they show no model, if so, and how many the search found when the
 * filter hides them all. Nothing while the search loads.
 */
function hintOf(models, filteredModels, { failed, codeSearchFailed }, t) {
  if (failed) {
    return t("search-failed-hint");
  }
  if (codeSearchFailed) {
    return t("model-text-search-failed-hint");
  }
  if (models === null) {
    return "";
  }
  if (models.length === 0) {
    return t("no-models-hint");
  }
  return filteredModels.length === 0 ? t("filtered-out-hint", { count: models.length }) : "";
}
