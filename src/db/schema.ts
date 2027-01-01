import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, doublePrecision, index, integer, jsonb, pgEnum, pgTable, smallint, text, time,
  timestamp, uniqueIndex,
} from "drizzle-orm/pg-core";
import type { Proposed } from "@/lib/correction";
import { CORRECTION_STATUSES, DECISIONS, REASONS, REVIEW_STATUSES, type DaySchedule } from "@/lib/day";
import { LOCATION_RESULTS } from "@/lib/location";
import { ROLES } from "@/lib/roles";
import type { Halves } from "@/lib/shift";
import { MARK_KINDS } from "@/lib/workday";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();
const updatedAt = () => at("updated_at").notNull().defaultNow().$onUpdate(() => new Date());

export const roleEnum = pgEnum("role", ROLES);

// ---- Tablas de Better Auth. Los nombres exportados son los que la librería busca. ----

export const user = pgTable("user", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: roleEnum("role").notNull(),
  active: boolean("active").notNull().default(true),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  /** Cuándo leyó qué se guarda y quién lo ve. */
  noticeSeenAt: at("notice_seen_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [check("user_email_normalized", sql`${t.email} = lower(btrim(${t.email}))`)]);

export const session = pgTable("session", {
  id: id(),
  token: text("token").notNull().unique(),
  userId: text("user_id").notNull().references(() => user.id),
  expiresAt: at("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("session_user").on(t.userId)]);

export const account = pgTable("account", {
  id: id(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: at("access_token_expires_at"),
  refreshTokenExpiresAt: at("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex("account_provider").on(t.providerId, t.accountId), index("account_user").on(t.userId)]);

export const verification = pgTable("verification", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: at("expires_at").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("verification_identifier").on(t.identifier)]);

export const rateLimit = pgTable("rate_limit", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---- Organización ----

export const areas = pgTable("areas", {
  id: id(),
  name: text("name").notNull(),
  floor: text("floor").notNull(),
}, (t) => [uniqueIndex("area_name").on(sql`lower(${t.name})`)]);

export const interns = pgTable("interns", {
  userId: text("user_id").primaryKey().references(() => user.id),
  areaId: text("area_id").notNull().references(() => areas.id),
  career: text("career").notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  toleranceMinutes: integer("tolerance_minutes").notNull().default(15),
  /** Hasta qué fecha ya se guardaron sus días esperados. */
  syncedThrough: date("synced_through"),
  /** Desde qué fecha se guardan. Los anteriores solo los completa el pasante. */
  trackedFrom: date("tracked_from"),
}, (t) => [
  check("intern_dates", sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`),
  check("intern_tolerance", sql`${t.toleranceMinutes} between 0 and 120`),
]);

/** Un tramo de trabajo. Varias filas del mismo día son varios tramos. */
export const schedules = pgTable("schedules", {
  id: id(),
  internId: text("intern_id").notNull().references(() => interns.userId),
  /** 1 es lunes y 7 es domingo. */
  weekday: smallint("weekday").notNull(),
  startTime: time("start_time", { precision: 0 }).notNull(),
  endTime: time("end_time", { precision: 0 }).notNull(),
}, (t) => [
  index("schedule_intern").on(t.internId),
  check("schedule_weekday", sql`${t.weekday} between 1 and 7`),
  check("schedule_order", sql`${t.endTime} > ${t.startTime}`),
]);

export const holidays = pgTable("holidays", {
  date: date("date").primaryKey(),
  name: text("name").notNull(),
});

/** Una nota personal por día. Ninguna pantalla se la muestra a otra persona. */
export const notes = pgTable("notes", {
  id: id(),
  userId: text("user_id").notNull().references(() => user.id),
  date: date("date").notNull(),
  text: text("text").notNull(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex("note_user_date").on(t.userId, t.date)]);

/** Dónde queda la oficina. Hay una sola fila. */
export const office = pgTable("office", {
  id: integer("id").primaryKey().default(1),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  radiusMeters: integer("radius_meters").notNull(),
  /** Direcciones de internet de la oficina. */
  networks: text("networks").array().notNull(),
}, (t) => [check("office_single", sql`${t.id} = 1`)]);

/** Un supervisor u observador ve a un pasante suelto o a un área completa. */
export const assignments = pgTable("assignments", {
  id: id(),
  assigneeId: text("assignee_id").notNull().references(() => user.id),
  internId: text("intern_id").references(() => interns.userId),
  areaId: text("area_id").references(() => areas.id),
}, (t) => [
  check("assignment_one_target", sql`num_nonnulls(${t.internId}, ${t.areaId}) = 1`),
  uniqueIndex("assignment_intern").on(t.assigneeId, t.internId),
  uniqueIndex("assignment_area").on(t.assigneeId, t.areaId),
]);

// ---- Asistencia ----

export const reviewStatusEnum = pgEnum("review_status", REVIEW_STATUSES);

/** Un día con marcas o en que se esperaba al pasante. La fecha es la de La Paz. */
export const workdays = pgTable("workdays", {
  id: id(),
  internId: text("intern_id").notNull().references(() => interns.userId),
  date: date("date").notNull(),
  description: text("description"),
  status: reviewStatusEnum("status").notNull().default("pending"),
  /** Sube con cada cambio, para no decidir sobre algo que ya no es lo que se vio. */
  version: integer("version").notNull().default(1),
  /** Horario que regía ese día, o nulo si no se lo esperaba. */
  schedule: jsonb("schedule").$type<DaySchedule>(),
  /** Medios días que suma en la planilla, según el supervisor que lo aceptó. */
  halfDays: smallint("half_days").$type<Halves>(),
}, (t) => [
  uniqueIndex("workday_intern_date").on(t.internId, t.date),
  check("workday_half_days", sql`${t.halfDays} between 1 and 3`),
]);

export const markKindEnum = pgEnum("mark_kind", MARK_KINDS);
export const locationResultEnum = pgEnum("location_result", LOCATION_RESULTS);

export const correctionStatusEnum = pgEnum("correction_status", CORRECTION_STATUSES);

/** El pasante propone cómo debió quedar un día y el supervisor decide. */
export const corrections = pgTable("corrections", {
  id: id(),
  workdayId: text("workday_id").notNull().references(() => workdays.id),
  proposed: jsonb("proposed").$type<Proposed>().notNull(),
  reason: text("reason").notNull(),
  /** Qué hizo ese día, si también lo envió. Vacío si lo borró. */
  description: text("description"),
  status: correctionStatusEnum("status").notNull().default("pending"),
  createdAt: at("created_at").notNull(),
  decidedBy: text("decided_by").references(() => user.id),
  decidedAt: at("decided_at"),
  comment: text("comment"),
}, (t) => [
  index("correction_workday").on(t.workdayId, t.createdAt),
  uniqueIndex("correction_one_pending").on(t.workdayId).where(sql`${t.status} = 'pending'`),
]);

/** La hora es la del servidor. Ubicación, red y dispositivo son pistas que envía el celular. */
export const marks = pgTable("marks", {
  id: id(),
  workdayId: text("workday_id").notNull().references(() => workdays.id),
  kind: markKindEnum("kind").notNull(),
  markedAt: at("marked_at").notNull(),
  /** Nulo si la oficina no estaba configurada. */
  location: locationResultEnum("location"),
  distanceMeters: integer("distance_meters"),
  accuracyMeters: integer("accuracy_meters"),
  /** Nulo si no había cómo saberlo. */
  officeNetwork: boolean("office_network"),
  /** Nulo si la marca viene de una corrección. */
  deviceId: text("device_id"),
  /** Lo crea el celular al tocar: reenviar la misma marca no la duplica. */
  requestId: text("request_id").notNull().unique(),
  /** La corrección que agregó esta marca. */
  correctionId: text("correction_id").references(() => corrections.id),
  /** La corrección que la anuló. Nunca se borra. */
  voidedBy: text("voided_by").references(() => corrections.id),
}, (t) => [index("mark_workday").on(t.workdayId, t.markedAt)]);

/** Alguien vio al pasante después de esa marca. */
export const verifications = pgTable("verifications", {
  id: id(),
  markId: text("mark_id").notNull().references(() => marks.id),
  verifierId: text("verifier_id").notNull().references(() => user.id),
  verifiedAt: at("verified_at").notNull(),
}, (t) => [uniqueIndex("verification_once").on(t.markId, t.verifierId)]);

export const decisionEnum = pgEnum("review_decision", DECISIONS);
export const reasonEnum = pgEnum("review_reason", REASONS);

/** Cada decisión de un supervisor sobre un día, y lo que respondió el pasante. */
export const reviews = pgTable("reviews", {
  id: id(),
  workdayId: text("workday_id").notNull().references(() => workdays.id),
  supervisorId: text("supervisor_id").notNull().references(() => user.id),
  decision: decisionEnum("decision").notNull(),
  reason: reasonEnum("reason"),
  comment: text("comment"),
  createdAt: at("created_at").notNull(),
  /** Nulo con fecha significa "es correcto". */
  response: text("response"),
  respondedAt: at("responded_at"),
}, (t) => [index("review_workday").on(t.workdayId, t.createdAt)]);

/** Solo inserciones: un trigger de la migración rechaza cambios y borrados. */
export const auditLogs = pgTable("audit_logs", {
  id: id(),
  /** Nulo cuando la acción viene de la consola. */
  actorId: text("actor_id").references(() => user.id),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  createdAt: createdAt(),
}, (t) => [index("audit_entity").on(t.entity, t.entityId)]);
