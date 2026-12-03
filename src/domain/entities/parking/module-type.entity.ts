import {
  MODULE_TYPES,
  parseModuleType as parseContractModuleType,
  type ModuleType,
} from "@alunzadev/viggo-contracts";

// The module types and their rules live in @alunzadev/viggo-contracts, shared with OPERATIVO.
export { MODULE_TYPES, type ModuleType };

/** Accepts the type in any case and with spaces ("entrada "), as the requests send it. */
export const parseModuleType = (value: unknown): ModuleType | null =>
  parseContractModuleType(value);

export const isModuleType = (value: unknown): value is ModuleType =>
  typeof value === "string" && parseModuleType(value) !== null;
