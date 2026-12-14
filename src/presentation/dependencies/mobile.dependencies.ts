import "./incidents.dependencies";
import { MobileOperationAdminController } from "../routes/mobile/mobile-operation-admin.controller";
import { MobileOperationController } from "../routes/mobile/mobile-operation.controller";
import { MobilePensionController } from "../routes/mobile/mobile-pension.controller";
import { PensionService } from "../../application/services/pension/pension.service";
import { MobileOperationService } from "../../application/services/mobile/mobile-operation.service";
import { StripePaymentProvider } from "../../infrastructure/payments/stripe-payment-provider";
import {
  buildInstallationsRepository,
  buildMobileOperationRepository,
  buildModuleRepository,
  buildPaymentRepository,
  buildPensionPassRepository,
  buildPensionRepository,
  buildProjectRepository,
  buildUserRepository,
} from "./repositories.dependencies";

export const buildMobileOperationService = (): MobileOperationService =>
  new MobileOperationService(
    buildMobileOperationRepository(),
    buildPaymentRepository(),
    buildModuleRepository(),
    buildInstallationsRepository(),
    buildUserRepository(),
    buildPensionPassRepository(),
    buildPensionRepository(),
    new StripePaymentProvider(),
  );

export const buildMobileOperationController = (): MobileOperationController =>
  new MobileOperationController(buildMobileOperationService());

export const buildMobilePensionController = (): MobilePensionController =>
  new MobilePensionController(new PensionService(buildPensionRepository(), buildProjectRepository()));

export const buildMobileOperationAdminController = (): MobileOperationAdminController =>
  new MobileOperationAdminController(buildMobileOperationRepository());
