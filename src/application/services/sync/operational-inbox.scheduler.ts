import { logger } from "../../../config";
export type PendingInboxProcessor = {
  processPending(): Promise<void>;
};

export class OperationalInboxScheduler {
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;
  constructor(private readonly processor: PendingInboxProcessor) {}
  start() {
    const tick = () => {
      if (this.active) return;
      this.active = this.processor.processPending().catch(error => logger.error("[ADMIN inbox]", error))
        .finally(() => { this.active = undefined; });
    };
    tick();
    this.timer = setInterval(tick, 5_000);
    this.timer.unref();
  }
  async stop() {
    if (this.timer) clearInterval(this.timer);
    await this.active;
  }
}
