import { ModuleController } from "../routes/parking/module.controller";
import { ParkingRateCopyPostgresDatasource } from "../../infrastructure/datasources/parking/parking-rate-copy.datasource.postgres";
import { ProjectController } from "../routes/parking/project.controller";
import { ModuleCrudService } from "../../application/services/parking/module-crud.service";
import { ProjectService } from "../../application/services/parking/project.service";
import { buildModuleRepository, buildProjectRepository } from "./repositories.dependencies";
import { buildPaymentProviderRepository } from "./repositories.dependencies";
import { PaymentProviderController } from "../routes/parking/payment-provider.controller";
import { PaymentProviderService } from "../../application/services/parking/payment-provider.service";
import { PostgresExternalProviderDirectory } from "../../infrastructure/external-payments/provider-directory.postgres";


export const buildModuleController = (): ModuleController => {
  const service = new ModuleCrudService(
    buildModuleRepository(),
    buildProjectRepository(),
  );
  return new ModuleController(service);
};

export const buildProjectController = (): ProjectController => {
  return new ProjectController(new ProjectService(buildProjectRepository(), new ParkingRateCopyPostgresDatasource()));
};

export const buildPaymentProviderController = () =>
  new PaymentProviderController(new PaymentProviderService(buildPaymentProviderRepository(), new PostgresExternalProviderDirectory()));
