// The backend names the hash mD5 in GET /search and md5 in GET /search/code.
const keyOf = (md5, name) => `${md5}/${name}`;

/**
 * The files of a response of `GET /search/code` by the models they hold, each as { rank, matchCount, snippet }: its
 * place in the order of the response, the number of its matches and the first of them. Repositories can declare the
 * same hash and name for files that differ; then the first file counts.
 */
export function codeFilesByModel(files) {
  const filesByModel = new Map();
  files.forEach(({ models, matchCount, snippets }, rank) => {
    const file = { rank, matchCount, snippet: snippets[0] };
    models
      .map(({ md5, name }) => keyOf(md5, name))
      .filter((key) => !filesByModel.has(key))
      .forEach((key) => filesByModel.set(key, file));
  });
  return filesByModel;
}

/**
 * The models with their file of the text search as `codeFile`, null for a model whose file does not match. Without a
 * text search, `filesByModel` null, the models stay as they are and have no `codeFile`.
 */
export const withCodeFiles = (models, filesByModel) =>
  filesByModel
    ? models.map((model) => ({ ...model, codeFile: filesByModel.get(keyOf(model.mD5, model.name)) ?? null }))
    : models;
