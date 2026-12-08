import { z } from "zod";
const line = z.string().trim().min(1).max(240);
const text = z.string().trim().max(4000);
const amount = z.number().positive().max(1e17);
const type = z.enum(["apartment", "house", "land", "commercial"]);
const transaction = z.enum(["sale", "rent"]);
export const photoLimit = Math.max(
  1,
  Math.min(50, Number(process.env.MAX_PHOTOS) || 20),
);
export const record = z
  .object({
    title: line,
    property_type: type,
    transaction_type: transaction,
    region_id: z.uuid(),
    city_id: z.uuid(),
    district_id: z.uuid(),
    neighborhood: line,
    street: line,
    house: line,
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    area: amount,
    price: amount,
    currency: z.enum(["USD", "UZS"]),
    rooms: z.number().int().min(0).max(999).nullable().default(null),
    floor: z.number().int().min(-10).max(200).nullable().default(null),
    condition: line,
    source_url: z
      .url({ protocol: /^https?$/ })
      .max(2000)
      .nullable()
      .default(null),
    listing_date: z.iso.date(),
    contact: text.default(""),
    extra: z
      .object({
        description: text,
        platform: line,
        collection_date: z.iso.date(),
        comments: text,
        negotiable: z.boolean(),
        price_type: z.enum(["asking", "transaction"]),
      })
      .partial()
      .default({}),
    details: z
      .object({
        living_area: amount,
        land_area: amount,
        floors: z.number().int().positive(),
        year: z.number().int().min(1500).max(2200),
        material: line,
        utilities: z.array(line).max(12),
      })
      .partial()
      .default({}),
    photos: z
      .array(
        z.object({ url: z.string().max(240), description: text.default("") }),
      )
      .max(photoLimit)
      .default([]),
  })
  .strict();
export const search = z
  .object({
    region_id: z.uuid(),
    city_id: z.uuid(),
    district_id: z.uuid(),
    latitude: record.shape.latitude,
    longitude: record.shape.longitude,
    property_type: type,
    transaction_type: transaction,
    area: amount,
    rooms: record.shape.rooms,
    floor: record.shape.floor,
    neighborhood: line.optional(),
    condition: line.optional(),
    material: line.optional(),
    max_radius: z
      .union([
        z.literal("district"),
        z.literal(500),
        z.literal(1000),
        z.literal(2000),
        z.literal(3000),
        z.literal(5000),
      ])
      .default("district"),
    max_age: z.number().int().min(0).max(3650).default(365),
    limit: z.number().int().min(1).max(50).default(3),
  })
  .strict();
export function fail(status, message) {
  throw Object.assign(Error(message), { status });
}

export const listQuery = z
  .object({
    q: z.string().max(200).optional(),
    district_id: z.uuid().optional(),
    city_id: z.uuid().optional(),
    region_id: z.uuid().optional(),
    property_type: type.optional(),
    transaction_type: transaction.optional(),
    neighborhood: line.optional(),
    condition: line.optional(),
    status: z.enum(["pending", "verified", "rejected"]).optional(),
    currency: z.enum(["USD", "UZS"]).optional(),
    min_area: z.coerce.number().nonnegative().optional(),
    max_area: z.coerce.number().nonnegative().optional(),
    min_price: z.coerce.number().nonnegative().optional(),
    max_price: z.coerce.number().nonnegative().optional(),
    rooms: z.coerce.number().int().min(0).optional(),
    floor: z.coerce.number().int().optional(),
    year: z
      .string()
      .regex(/^\d{4}$/)
      .optional(),
    min_listing_date: z.iso.date().optional(),
    max_listing_date: z.iso.date().optional(),
    mine: z.enum(["true", "false"]).optional(),
    archived: z.enum(["true", "false"]).optional(),
    sort: z.enum(["oldest", "area", "price"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    page: z.coerce.number().int().min(1).max(100000).default(1),
  })
  .strict();
