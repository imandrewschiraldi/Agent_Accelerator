import type { ScriptType } from "../types";
import { MORTGAGE_PROTECTION_SCRIPT } from "./mortgageProtection";
import { VETERANS_FINAL_EXPENSE_SCRIPT } from "./veteransFinalExpense";
import { IUL_SCRIPT } from "./iul";
import { FIA_ANNUITY_SCRIPT } from "./fiaAnnuity";

/** Selector order matches the original tool's button order. */
export const SCRIPT_TYPES: ScriptType[] = [
  MORTGAGE_PROTECTION_SCRIPT,
  VETERANS_FINAL_EXPENSE_SCRIPT,
  IUL_SCRIPT,
  FIA_ANNUITY_SCRIPT,
];
