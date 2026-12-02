import type {
  LocalDeviceBindingActionPayload,
  LocalDeviceBindingResult,
  LocalHeartbeatResult,
  LocalProjectSnapshotPayload,
  LocalSnapshotResult,
} from "../../datasources/local-projects/local-projects.datasource";

export abstract class LocalProjectsRepository {
  abstract getSnapshot(payload: LocalProjectSnapshotPayload): Promise<LocalSnapshotResult>;
  abstract getHeartbeat(projectId: string): Promise<LocalHeartbeatResult>;
  abstract approveDeviceBinding(payload: LocalDeviceBindingActionPayload): Promise<LocalDeviceBindingResult>;
  abstract rejectDeviceBinding(payload: LocalDeviceBindingActionPayload): Promise<LocalDeviceBindingResult>;
}
