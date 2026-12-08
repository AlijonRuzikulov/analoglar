import { z } from "zod";
import fs from "node:fs/promises";
import { record, search } from "../server/schema.js";
const ref = (k) => ({ $ref: "#/components/schemas/" + k });
const uuid = { type: "string", format: "uuid" },
  num = { type: "number" },
  int = { type: "integer" },
  str = { type: "string" };
const arr = (items) => ({ type: "array", items }),
  obj = (properties) => ({ type: "object", properties });
const photo = obj({ url: str, description: str });
const responseRecord = {
  ...obj({
    ...z.toJSONSchema(record).properties,
    id: uuid,
    number: int,
    version: int,
    status: { enum: ["verified", "pending", "rejected"] },
    demo: { type: "boolean" },
    archived: { type: "boolean" },
    address: str,
    region: str,
    city: str,
    district: str,
    price_m2: num,
    main_photo_url: { type: ["string", "null"] },
    created_at: str,
    updated_at: str,
    owner_id: uuid,
  }),
  description:
    "Seller contact is restricted to the owner or a moderator/administrator. Photo paths resolve relative to the provider origin and require the same bearer token.",
};
delete responseRecord.properties.contact;
const op = (summary, response, opts = {}) => ({
  summary,
  ...(opts.public ? { security: [] } : {}),
  ...(opts.params ? { parameters: opts.params } : {}),
  ...(opts.body
    ? {
        requestBody: {
          required: true,
          content: { "application/json": { schema: opts.body } },
        },
      }
    : {}),
  responses: {
    [opts.created ? "201" : "200"]: {
      description: "Success",
      content: { "application/json": { schema: response } },
    },
    default: {
      description: "Structured request or access error",
      content: {
        "application/json": {
          schema: obj({ error: obj({ code: int, message: str }) }),
        },
      },
    },
  },
});
const id = { in: "path", name: "id", required: true, schema: uuid };
const query = (name, schema = str) => ({ in: "query", name, schema });
const version = query("version", int);
const paths = {
  "/health": {
    get: op("Read database readiness", obj({ status: str }), { public: true }),
  },
  "/locations": {
    get: op(
      "Administrative hierarchy",
      obj(
        Object.fromEntries(
          ["regions", "districts", "cities", "neighborhoods"].map((k) => [
            k,
            arr(
              obj({ id: uuid, name: str, region_id: uuid, district_id: uuid }),
            ),
          ]),
        ),
      ),
    ),
  },
  "/analogs": {
    get: op(
      "List authorized records",
      obj({ total: int, page: int, limit: int, data: arr(ref("Analog")) }),
      {
        params: [
          ...[
            "q",
            "region_id",
            "city_id",
            "district_id",
            "neighborhood",
            "property_type",
            "transaction_type",
            "status",
            "condition",
            "currency",
            "min_listing_date",
            "max_listing_date",
            "sort",
          ].map((k) => query(k)),
          ...[
            "min_price",
            "max_price",
            "min_area",
            "max_area",
            "rooms",
            "floor",
            "year",
            "page",
            "limit",
          ].map((k) => query(k, num)),
        ],
      },
    ),
    post: op("Create an analog (user)", ref("Analog"), {
      created: true,
      body: ref("CreateAnalog"),
    }),
  },
  "/analogs/{id}": {
    get: op("Read current or immutable historical record", ref("Analog"), {
      params: [id, version],
    }),
    patch: op(
      "Update a record with optimistic version checking",
      ref("Analog"),
      {
        params: [id],
        body: {
          type: "object",
          required: ["version"],
          properties: {
            ...z.toJSONSchema(record).properties,
            version: int,
            status: { enum: ["verified", "pending", "rejected"] },
            archived: { type: "boolean" },
          },
        },
      },
    ),
  },
  "/analogs/{id}/photos": {
    get: op("Read ordered photographs for a version", arr(photo), {
      params: [id, version],
    }),
  },
  "/analogs/search": {
    post: op(
      "Rank verified comparable properties within the requested district",
      obj({
        data: arr({
          allOf: [
            ref("Analog"),
            obj({ distance_m: int, similarity: int, reasons: arr(str) }),
          ],
        }),
        radius: { oneOf: [int, { const: "district" }] },
        expanded: { type: "boolean" },
        boundary: str,
        requested: int,
      }),
      { body: ref("Search") },
    ),
  },
  "/analogs/export": {
    post: op(
      "Snapshot three selected versions",
      obj({
        id: uuid,
        data: obj({ api_version: str, records: arr(ref("Analog")) }),
        created_at: str,
        mode: { enum: ["snapshot", "simulation", "delivered"] },
      }),
      {
        created: true,
        body: {
          type: "object",
          required: ["records"],
          properties: {
            records: {
              ...arr({
                type: "object",
                required: ["id", "version"],
                properties: { id: uuid, version: int },
              }),
              minItems: 3,
              maxItems: 3,
            },
            send: { type: "boolean", default: false },
          },
        },
      },
    ),
  },
};
const doc = {
  openapi: "3.1.0",
  info: {
    title: "Fair Value Analog Registry",
    version: "1.0.0",
    description:
      "Integration clients may browse verified production records, search and export. Mutations of analogs require Supabase user authentication.",
  },
  servers: [{ url: "/api/v1" }],
  security: [{ bearer: [] }],
  paths,
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
    schemas: {
      CreateAnalog: z.toJSONSchema(record),
      Search: z.toJSONSchema(search),
      Analog: responseRecord,
    },
  },
};
await fs.writeFile("public/openapi.json", JSON.stringify(doc, null, 2) + "\n");
