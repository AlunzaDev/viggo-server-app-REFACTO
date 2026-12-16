import { describe, expect, it } from "vitest";
import { retentionPlan, type RetentionDays } from "../../../../src/domain/policies/system/data-retention-policy";

const days: RetentionDays = {
  financial: 1825,
  operational: 730,
  inbox: 30,
  mobileOperations: 90,
  incidents: 365,
  connectionEvents: 180,
  pushSubscriptions: 60,
  mailLogs: 120,
};

describe("retentionPlan", () => {
  it("preserves the order, retention periods and scopes of all targets", () => {
    expect(retentionPlan(days)).toEqual([
      { target: "inbox_events", days: 30, perProject: true },
      { target: "mobile_operations", days: 90, perProject: false },
      { target: "operational_incidents", days: 365, perProject: false },
      { target: "connection_events", days: 180, perProject: true },
      { target: "push_subscriptions", days: 60, perProject: false },
      { target: "mail_logs", days: 120, perProject: false },
      { target: "operational_tickets", days: 730, perProject: true },
      { target: "operational_payments", days: 730, perProject: true },
      { target: "operational_pension_moves", days: 730, perProject: true },
      { target: "operational_cash_payment_sessions", days: 730, perProject: true },
      { target: "operational_cash_register_shifts", days: 730, perProject: true },
      { target: "operational_cash_register_movements", days: 730, perProject: true },
      { target: "operational_cash_register_cuts", days: 730, perProject: true },
      { target: "external_payments", days: 1825, perProject: true, includeUnassigned: true },
      { target: "payments", days: 1825, perProject: false },
    ]);
  });

  it.each([0, -1])("excludes financial and operational targets with %s days", (disabledDays) => {
    expect(retentionPlan({ ...days, financial: disabledDays, operational: disabledDays })).toEqual([
      { target: "inbox_events", days: 30, perProject: true },
      { target: "mobile_operations", days: 90, perProject: false },
      { target: "operational_incidents", days: 365, perProject: false },
      { target: "connection_events", days: 180, perProject: true },
      { target: "push_subscriptions", days: 60, perProject: false },
      { target: "mail_logs", days: 120, perProject: false },
    ]);
  });

  it("returns an empty plan when every retention period is disabled", () => {
    expect(retentionPlan({ financial: 0, operational: 0, inbox: 0, mobileOperations: 0, incidents: 0, connectionEvents: 0, pushSubscriptions: 0, mailLogs: 0 })).toEqual([]);
  });

  it("includes a target with a positive one-day retention period", () => {
    expect(retentionPlan({ financial: 0, operational: 0, inbox: 1, mobileOperations: 0, incidents: 0, connectionEvents: 0, pushSubscriptions: 0, mailLogs: 0 })).toEqual([
      { target: "inbox_events", days: 1, perProject: true },
    ]);
  });
});
