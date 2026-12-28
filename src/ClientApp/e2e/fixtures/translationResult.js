import { model, repositories, repositoryNode } from "./searchResult.js";

const issuer = "https://www.interlis.ch/models";

/**
 * The response of `GET /search` for "Boden_V1", with every kind of hit: the model itself, its translation, a model that
 * only references it, and a model that references it but is the translation of another one. The newest models are the
 * least relevant ones, so their order shows that the kind of hit counts before the date.
 */
export const translationResult = repositoryNode(repositories.interlis, [
  model(repositories.interlis, {
    id: 24,
    name: "Catasto_V1",
    schemaLanguage: "ili2_4",
    issuer,
    published: "2025-01-01",
    isDependOnModelResult: true,
    dependsOnModel: ["Kataster_V1", "Boden_V1"],
    translationOf: "Kataster_V1",
  }),
  model(repositories.interlis, {
    id: 23,
    name: "Kataster_V1",
    schemaLanguage: "ili2_4",
    issuer,
    published: "2024-01-01",
    isDependOnModelResult: true,
    dependsOnModel: ["Boden_V1"],
  }),
  model(repositories.interlis, {
    id: 22,
    name: "CouvertureDuSol_V1",
    schemaLanguage: "ili2_3",
    issuer,
    published: "2019-01-01",
    isDependOnModelResult: true,
    isTranslationResult: true,
    dependsOnModel: ["Boden_V1", "Units"],
    translationOf: "Boden_V1",
  }),
  model(repositories.interlis, {
    id: 21,
    name: "Boden_V1",
    schemaLanguage: "ili2_4",
    issuer,
    published: "2020-01-01",
    dependsOnModel: ["Units"],
  }),
]);
