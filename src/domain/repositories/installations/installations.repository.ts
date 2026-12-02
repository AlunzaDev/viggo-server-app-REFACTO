import type {
  InstallationConnectivitySummary,
  InstallationUnlinkPayload,
  InstallationReviewPayload,
  InstallationsDatasource,
  LocalInstallationRecord,
} from "../../datasources/installations/installations.datasource";

export abstract class InstallationsRepository {
  abstract findByInstallationId(installationId: string): Promise<LocalInstallationRecord | null>;
  abstract findApprovedByProyectoId(proyectoId: string): Promise<LocalInstallationRecord | null>;
  abstract authenticateSyncToken(
    installationId: string,
    syncTokenHash: string,
  ): Promise<{ installationId: string; proyectoId: string; rotationRequested: boolean } | null>;
  abstract rotateSyncToken(installationId: string, usedHash: string): Promise<{ syncToken: string } | null>;
  abstract requestSyncTokenRotation(requestId: string): Promise<LocalInstallationRecord | null>;
  abstract findAdminCallToken(proyectoId: string): Promise<string>;
  abstract recordCommandPoll(installationId: string, now: number): Promise<void>;
  abstract listApprovedPresence(): Promise<Array<{ installationId: string; proyectoId: string; lastSeenAt: number | null }>>;
  abstract getConnectivitySummary(
    onlineSince: number,
    degradedSince: number,
  ): Promise<InstallationConnectivitySummary>;

  abstract getRequests(): Promise<LocalInstallationRecord[]>;
  abstract approveRequest(payload: InstallationReviewPayload): Promise<LocalInstallationRecord | { missingProject: true } | null>;
  abstract rejectRequest(
    payload: InstallationReviewPayload & { note: string },
  ): Promise<LocalInstallationRecord | null>;
  abstract unlinkTemporary(payload: InstallationUnlinkPayload): Promise<LocalInstallationRecord | null>;
  abstract unlinkPermanent(payload: InstallationUnlinkPayload): Promise<LocalInstallationRecord | null>;
}

export type InstallationsRepositoryDatasource = InstallationsDatasource;
