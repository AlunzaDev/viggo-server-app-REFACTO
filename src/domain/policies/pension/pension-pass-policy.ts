import type { PensionPassFinancialOperation } from "../../datasources/pension/pension-pass.datasource";
import type { PensionPassEntity } from "../../entities/pension/pension-pass.entity";
import { CustomError } from "../../errors/custom.error";

export function isSamePrecontract(
  replay: { pensionPass: PensionPassEntity; operation: PensionPassFinancialOperation | null },
  usuarioId: string,
  pensionId: string,
  months: number,
): boolean {
  return String(replay.pensionPass.usuario ?? "") === usuarioId &&
    replay.pensionPass.pension === pensionId &&
    replay.operation?.type === "precontract" &&
    replay.operation.months === months;
}

export function ensureOwner(pass: PensionPassEntity, usuarioId: string): void {
  if (!pass.usuario || pass.usuario !== usuarioId) {
    throw CustomError.unauthorized("La pension pass no pertenece al usuario");
  }
}
