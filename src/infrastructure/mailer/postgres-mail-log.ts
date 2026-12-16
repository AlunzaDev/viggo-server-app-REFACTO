import { PostgresDatabase } from "../../data/postgres";
import type { MailLog, MailLogEntry } from "./mail.types";

/** One mail_logs row per delivery; the retention job purges the old ones. */
export class PostgresMailLog implements MailLog {
  async record(entry: MailLogEntry): Promise<void> {
    await PostgresDatabase.client.mailLog.create({ data: entry });
  }
}
