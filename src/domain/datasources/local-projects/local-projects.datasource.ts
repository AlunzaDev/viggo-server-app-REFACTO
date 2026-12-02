export type LocalProjectSnapshotPayload = {
  projectId: string;
  from?: string;
  to?: string;
};

export type LocalDeviceBindingActionPayload = {
  projectId: string;
  moduleId: string;
  fingerprint?: string;
  resolvedByUserId?: string;
  resolvedByUserName?: string;
  notes?: string;
};

export type LocalSnapshotResult =
  | { status: "missing-project" }
  | { status: "missing-local-url" }
  | { status: "local-error"; localStatus: number; error: unknown }
  | { status: "ok"; project: unknown; snapshot: unknown };

export type LocalHeartbeatResult =
  | { status: "missing-project" }
  | { status: "ok"; data: Record<string, unknown> }
  | {
      status: "missing-local-url" | "local-error";
      snapshot: Record<string, unknown> | null;
      error: unknown;
      localStatus?: number;
    };

export type LocalDeviceBindingResult =
  | { status: "missing-project" }
  | { status: "missing-local-url" }
  | { status: "local-error"; localStatus: number; error: unknown }
  | ({ status: "ok" } & Record<string, unknown>);

export abstract class LocalProjectsDatasource {
  abstract getSnapshot(payload: LocalProjectSnapshotPayload): Promise<LocalSnapshotResult>;
  abstract getHeartbeat(projectId: string): Promise<LocalHeartbeatResult>;
  abstract approveDeviceBinding(payload: LocalDeviceBindingActionPayload): Promise<LocalDeviceBindingResult>;
  abstract rejectDeviceBinding(payload: LocalDeviceBindingActionPayload): Promise<LocalDeviceBindingResult>;
}
