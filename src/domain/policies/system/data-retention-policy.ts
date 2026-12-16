import type { RetentionTarget } from "../../datasources/system/data-retention.datasource";

export type RetentionDays = {
  financial: number;
  operational: number;
  inbox: number;
  mobileOperations: number;
  incidents: number;
  connectionEvents: number;
  pushSubscriptions: number;
  mailLogs: number;
};

export type RetentionRule = {
  target: RetentionTarget;
  days: number;
  /** The big tables go one parking at a time, through their (proyecto_id, ...) index. */
  perProject: boolean;
  /** Also rows without a parking (only external payment orders can lack one). */
  includeUnassigned?: boolean;
};

/** What to purge and after how many days (docs/retencion.md); a rule with 0 days is skipped. */
export const retentionPlan = (days: RetentionDays): RetentionRule[] => ([
  { target: "inbox_events", days: days.inbox, perProject: true },
  { target: "mobile_operations", days: days.mobileOperations, perProject: false },
  { target: "operational_incidents", days: days.incidents, perProject: false },
  { target: "connection_events", days: days.connectionEvents, perProject: true },
  { target: "push_subscriptions", days: days.pushSubscriptions, perProject: false },
  { target: "mail_logs", days: days.mailLogs, perProject: false },
  { target: "operational_tickets", days: days.operational, perProject: true },
  { target: "operational_payments", days: days.operational, perProject: true },
  { target: "operational_pension_moves", days: days.operational, perProject: true },
  { target: "operational_cash_payment_sessions", days: days.operational, perProject: true },
  { target: "operational_cash_register_shifts", days: days.operational, perProject: true },
  { target: "operational_cash_register_movements", days: days.operational, perProject: true },
  { target: "operational_cash_register_cuts", days: days.operational, perProject: true },
  { target: "external_payments", days: days.financial, perProject: true, includeUnassigned: true },
  { target: "payments", days: days.financial, perProject: false },
] satisfies RetentionRule[]).filter((rule) => rule.days > 0);
