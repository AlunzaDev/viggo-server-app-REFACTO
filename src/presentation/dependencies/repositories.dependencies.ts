// Repository builders shared by controllers, services and middlewares: the single place
// that decides which database implementation the API uses.
// Only infrastructure imports here, so any module can use them without import cycles.
import { AuthPostgresDatasource } from "../../infrastructure/datasources/auth/auth.datasource.postgres";
import { PermissionProfilePostgresDatasource } from "../../infrastructure/datasources/auth/permission-profile.datasource.postgres";
import { UserPostgresDatasource } from "../../infrastructure/datasources/auth/user.datasource.postgres";
import { OperationalIncidentPostgresDatasource } from "../../infrastructure/datasources/incidents/operational-incident.datasource.postgres";
import { HeartbeatOverviewPostgresDatasource } from "../../infrastructure/datasources/heartbeat/heartbeat-overview.datasource.postgres";
import { ConnectionHistoryPostgresDatasource } from "../../infrastructure/datasources/heartbeat/connection-history.datasource.postgres";
import { OccupancyOverviewPostgresDatasource } from "../../infrastructure/datasources/occupancy/occupancy-overview.datasource.postgres";
import { PushPostgresDatasource } from "../../infrastructure/datasources/push/push.datasource.postgres";
import { DataRetentionPostgresDatasource } from "../../infrastructure/datasources/system/data-retention.datasource.postgres";
import { ReleasesPostgresDatasource } from "../../infrastructure/datasources/releases/releases.datasource.postgres";
import { InstallationsPostgresDatasource } from "../../infrastructure/datasources/installations/installations.datasource.postgres";
import { LocalProjectsPostgresDatasource } from "../../infrastructure/datasources/local-projects/local-projects.datasource.postgres";
import { MobileOperationPostgresDatasource } from "../../infrastructure/datasources/mobile/mobile-operation.datasource.postgres";
import { ModulePostgresDatasource } from "../../infrastructure/datasources/parking/module.datasource.postgres";
import { ProjectPostgresDatasource } from "../../infrastructure/datasources/parking/project.datasource.postgres";
import { PaymentProviderPostgresDatasource } from "../../infrastructure/datasources/parking/payment-provider.datasource.postgres";
import { PaymentPostgresDatasource } from "../../infrastructure/datasources/payments/payment.datasource.postgres";
import { StripePaymentPostgresDatasource } from "../../infrastructure/datasources/payments/stripe-payment.datasource.postgres";
import { PensionPassPostgresDatasource } from "../../infrastructure/datasources/pension/pension-pass.datasource.postgres";
import { PensionPostgresDatasource } from "../../infrastructure/datasources/pension/pension.datasource.postgres";
import { SyncPostgresDatasource } from "../../infrastructure/datasources/sync/sync.datasource.postgres";
import { JobLockPostgresDatasource } from "../../infrastructure/datasources/system/job-lock.datasource.postgres";
import { AuthRepositoryImpl } from "../../infrastructure/repositories/auth/auth.repository.impl";
import { PermissionProfileRepositoryImpl } from "../../infrastructure/repositories/auth/permission-profile.repository.impl";
import { UserRepositoryImpl } from "../../infrastructure/repositories/auth/user.repository.impl";
import { OperationalIncidentRepositoryImpl } from "../../infrastructure/repositories/incidents/operational-incident.repository.impl";
import { HeartbeatOverviewRepositoryImpl } from "../../infrastructure/repositories/heartbeat/heartbeat-overview.repository.impl";
import { ConnectionHistoryRepositoryImpl } from "../../infrastructure/repositories/heartbeat/connection-history.repository.impl";
import { OccupancyOverviewRepositoryImpl } from "../../infrastructure/repositories/occupancy/occupancy-overview.repository.impl";
import { PushRepositoryImpl } from "../../infrastructure/repositories/push/push.repository.impl";
import { DataRetentionRepositoryImpl } from "../../infrastructure/repositories/system/data-retention.repository.impl";
import { ReleasesRepositoryImpl } from "../../infrastructure/repositories/releases/releases.repository.impl";
import { InstallationsRepositoryImpl } from "../../infrastructure/repositories/installations/installations.repository.impl";
import { LocalProjectsRepositoryImpl } from "../../infrastructure/repositories/local-projects/local-projects.repository.impl";
import { MobileOperationRepositoryImpl } from "../../infrastructure/repositories/mobile/mobile-operation.repository.impl";
import { ModuleRepositoryImpl } from "../../infrastructure/repositories/parking/module.repository.impl";
import { ProjectRepositoryImpl } from "../../infrastructure/repositories/parking/project.repository.impl";
import { PaymentProviderRepositoryImpl } from "../../infrastructure/repositories/parking/payment-provider.repository.impl";
import { PaymentRepositoryImpl } from "../../infrastructure/repositories/payments/payment.repository.impl";
import { StripePaymentRepositoryImpl } from "../../infrastructure/repositories/payments/stripe-payment.repository.impl";
import { PensionPassRepositoryImpl } from "../../infrastructure/repositories/pension/pension-pass.repository.impl";
import { PensionRepositoryImpl } from "../../infrastructure/repositories/pension/pension.repository.impl";
import { SyncRepositoryImpl } from "../../infrastructure/repositories/sync/sync.repository.impl";
import { JobLockRepositoryImpl } from "../../infrastructure/repositories/system/job-lock.repository.impl";
import { TicketLabPostgresDatasource } from "../../infrastructure/datasources/dev/ticket-lab.datasource.postgres";
import { TicketLabRepositoryImpl } from "../../infrastructure/repositories/dev/ticket-lab.repository.impl";
import { HourlyTotalsPostgres } from "../../infrastructure/statistics/hourly-totals.postgres";
import { PostgresMetricsReader } from "../../infrastructure/statistics/metrics-reader.postgres";

export const buildAuthRepository = () =>
  new AuthRepositoryImpl(new AuthPostgresDatasource());

export const buildUserRepository = () =>
  new UserRepositoryImpl(new UserPostgresDatasource());

export const buildPermissionProfileRepository = () =>
  new PermissionProfileRepositoryImpl(new PermissionProfilePostgresDatasource());

export const buildProjectRepository = () =>
  new ProjectRepositoryImpl(new ProjectPostgresDatasource());

export const buildPaymentProviderRepository = () =>
  new PaymentProviderRepositoryImpl(new PaymentProviderPostgresDatasource());

export const buildModuleRepository = () =>
  new ModuleRepositoryImpl(new ModulePostgresDatasource());

export const buildPensionRepository = () =>
  new PensionRepositoryImpl(new PensionPostgresDatasource());

export const buildPensionPassRepository = () =>
  new PensionPassRepositoryImpl(new PensionPassPostgresDatasource());

export const buildPaymentRepository = () =>
  new PaymentRepositoryImpl(new PaymentPostgresDatasource());

export const buildStripePaymentRepository = () =>
  new StripePaymentRepositoryImpl(new StripePaymentPostgresDatasource());

export const buildInstallationsRepository = () =>
  new InstallationsRepositoryImpl(new InstallationsPostgresDatasource());

export const buildLocalProjectsRepository = () =>
  new LocalProjectsRepositoryImpl(new LocalProjectsPostgresDatasource());

export const buildSyncRepository = () =>
  new SyncRepositoryImpl(new SyncPostgresDatasource());

export const buildMobileOperationRepository = () =>
  new MobileOperationRepositoryImpl(new MobileOperationPostgresDatasource());

export const buildOperationalIncidentRepository = () =>
  new OperationalIncidentRepositoryImpl(new OperationalIncidentPostgresDatasource());

export const buildHeartbeatOverviewRepository = () =>
  new HeartbeatOverviewRepositoryImpl(new HeartbeatOverviewPostgresDatasource());

export const buildConnectionHistoryRepository = () =>
  new ConnectionHistoryRepositoryImpl(new ConnectionHistoryPostgresDatasource());

export const buildOccupancyOverviewRepository = () =>
  new OccupancyOverviewRepositoryImpl(new OccupancyOverviewPostgresDatasource());

export const buildPushRepository = () =>
  new PushRepositoryImpl(new PushPostgresDatasource());

export const buildDataRetentionRepository = () =>
  new DataRetentionRepositoryImpl(new DataRetentionPostgresDatasource());

export const buildReleasesRepository = () =>
  new ReleasesRepositoryImpl(new ReleasesPostgresDatasource());

export const buildJobLockRepository = () =>
  new JobLockRepositoryImpl(new JobLockPostgresDatasource());

/** Statistics read their metrics straight from PostgreSQL (docs/estadisticas.md §2). */
export const buildMetricsReader = () => new PostgresMetricsReader();

/** Totals per parking and hour the metrics read (docs/estadisticas-carga.md §5). */
export const buildHourlyTotalsStore = () => new HourlyTotalsPostgres();

/** Development ticket laboratory (PROD=false). */
export const buildTicketLabRepository = () =>
  new TicketLabRepositoryImpl(new TicketLabPostgresDatasource());
