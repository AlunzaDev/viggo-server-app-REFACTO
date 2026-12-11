import { PensionPassController } from "../routes/pension/pension-pass.controller";
import { PensionController } from "../routes/pension/pension.controller";
import { PensionPassService } from "../../application/services/pension/pension-pass.service";
import { PensionService } from "../../application/services/pension/pension.service";
import {
  buildPaymentRepository,
  buildPensionPassRepository,
  buildPensionRepository,
  buildProjectRepository,
  buildUserRepository,
} from "./repositories.dependencies";

export const buildPensionPassService = (): PensionPassService =>
  new PensionPassService(buildPensionPassRepository(), buildPensionRepository(), buildUserRepository());

export const buildPensionController = (): PensionController =>
  new PensionController(
    new PensionService(buildPensionRepository(), buildProjectRepository()),
  );

export const buildPensionPassController = (): PensionPassController =>
  new PensionPassController(
    buildPensionPassService(),
    buildPaymentRepository(),
    buildPensionPassRepository(),
    buildPensionRepository(),
  );
