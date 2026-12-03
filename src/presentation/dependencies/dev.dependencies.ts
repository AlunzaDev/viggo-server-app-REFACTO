import { TicketLabController } from "../routes/dev/ticket-lab.controller";
import { TicketLabService } from "../../application/services/dev/ticket-lab.service";
import { buildTicketLabRepository } from "./repositories.dependencies";
import { JwtTokenSigner } from "../../infrastructure/auth/jwt-token-signer";

export const buildTicketLabController = () =>
  new TicketLabController(new TicketLabService(buildTicketLabRepository(), new JwtTokenSigner()));
