import { sqliteTable, integer, text, unique } from "drizzle-orm/sqlite-core";

export const studyState = sqliteTable("study_state", {
  id: integer("id").primaryKey(),
  activeSplit: text("active_split"),
  nextNumber: integer("next_number").notNull().default(0),
  closed: integer("closed").notNull().default(0),
});

export const participants = sqliteTable("participants", {
  id: text("id").primaryKey(),
  session: text("session").unique(),
  withdrawalCode: text("withdrawal_code").unique(),
  consentVersion: text("consent_version").notNull(),
  consentAt: integer("consent_at"),
  practiceResponse: text("practice_response"),
});

export const assignments = sqliteTable("assignments", {
  participant: text("participant").notNull().references(() => participants.id, {onDelete: "cascade"}),
  position: integer("position").notNull(),
  caseId: text("case_id").notNull(),
  condition: text("condition").notNull(),
  snapshot: text("snapshot").notNull(),
  evidenceHash: text("evidence_hash").notNull(),
  origin: text("origin").notNull(),
  truth: integer("truth").notNull(),
  split: text("split").notNull(),
  checkerResponse: text("checker_response").notNull(),
  status: text("status").notNull().default("assigned"),
  firstDisplayAt: integer("first_display_at"),
  decidedAt: integer("decided_at"),
  response: text("response"),
  confidence: integer("confidence"),
  elapsedMs: integer("elapsed_ms"),
}, (t) => [
  unique().on(t.participant, t.caseId),
  unique().on(t.participant, t.position),
]);
