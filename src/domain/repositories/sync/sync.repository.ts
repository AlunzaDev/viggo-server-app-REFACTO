import type { UserAppAccess } from "../../constants";
import type {
  HeartbeatSnapshotPayload,
  InboxEventPayload,
  InboxEventResult,
  InstallationLinkRequestPayload,
  InstallationLinkRequestResult,
  LinkTokenProject,
} from "../../datasources/sync/sync.datasource";

export abstract class SyncRepository {
  abstract getConfiguration(proyectoId: string): Promise<unknown>;

  abstract findProjectByLinkToken(token: string): Promise<LinkTokenProject | null>;

  abstract getAccessSnapshot(proyectoId: string): Promise<unknown>;

  abstract getAccessUserByCorreo(correo: string, app: UserAppAccess, proyectoId: string): Promise<unknown>;

  abstract getAccessUserByTelefono(telefono: string, app: UserAppAccess, proyectoId: string): Promise<unknown>;

  abstract requestInstallationLink(
    payload: InstallationLinkRequestPayload,
  ): Promise<InstallationLinkRequestResult>;

  abstract getInstallationRequestStatus(installationId: string, proyectoId: string): Promise<unknown>;

  abstract receiveHeartbeatSnapshot(
    payload: HeartbeatSnapshotPayload,
  ): Promise<unknown>;

  abstract receiveEvent(payload: InboxEventPayload): Promise<InboxEventResult>;
}
