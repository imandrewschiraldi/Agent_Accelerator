import {
  TOBACCO_STATUS_LABELS,
  MORTGAGE_PURCHASE_TYPE_LABELS,
  LIFE_INSURANCE_SOURCE_LABELS,
  LIFE_INSURANCE_TYPE_LABELS,
  COVERAGE_GOAL_BUCKET_LABELS,
} from "./leadType";

// A structural subset of Prisma's Lead model covering every Client
// Suitability Sheet field (see components/agent/ClientSuitabilitySheet.tsx's
// own SuitabilityLead for the canonical list) this module knows how to
// format. Shared by Book of Business's "Manage Fields" card picker and the
// Contacts table's "Customize List" column picker, so the two "which extra
// fields can I show" pickers stay in sync instead of drifting into two
// different subsets of the same data.
export type SuitabilityFieldSource = {
  occupation?: string | null;
  height?: string | null;
  weight?: string | null;
  tobaccoStatus?: string | null;
  client1Surgeries?: string | null;
  medicalNotes?: string | null;
  client1Bankruptcy?: boolean | null;
  client1DuiFelony?: boolean | null;
  healthConditions?: string[] | null;
  client2FirstName?: string | null;
  client2LastName?: string | null;
  client2Age?: number | null;
  client2Occupation?: string | null;
  client2DateOfBirth?: string | null;
  client2Smoker?: boolean | null;
  client2Height?: string | null;
  client2Weight?: string | null;
  client2Surgeries?: string | null;
  client2Medications?: string | null;
  client2Bankruptcy?: boolean | null;
  client2DuiFelony?: boolean | null;
  income?: string | null;
  significantOther?: string | null;
  additionalIncome?: string | null;
  dependents?: string | null;
  monthlyLeftover?: string | null;
  monthlyBudget?: string | null;
  beneficiary?: string | null;
  beneficiaryRelationship?: string | null;
  mortgageTerm?: string | null;
  mortgagePurchaseType?: string | null;
  homeValue?: string | null;
  homeEquity?: string | null;
  rentOrMortgagePayment?: string | null;
  isForeverHome?: boolean | null;
  howLongWillStay?: string | null;
  hasLifeInsurance?: boolean | null;
  lifeInsuranceSource?: string | null;
  lifeInsuranceType?: string | null;
  lifeInsuranceCompany?: string | null;
  lifeInsuranceFaceAmount?: string | null;
  lifeInsuranceMonthly?: string | null;
  lifeInsuranceSince?: string | null;
  liquidAssets?: string[] | null;
  existingCoverage?: string | null;
  coverageAmountRequested?: string | null;
  coverageGoalBucket?: string | null;
  coverageEffectiveDate?: string | null;
  recurringDraftDay?: string | null;
  bronzeFaceAmount?: string | null;
  bronzeMonthly?: string | null;
  silverFaceAmount?: string | null;
  silverMonthly?: string | null;
  goldFaceAmount?: string | null;
  goldMonthly?: string | null;
};

function yn(v: boolean | null | undefined): string | null {
  return v == null ? null : v ? "Yes" : "No";
}
function joinList(v: string[] | null | undefined): string | null {
  return v && v.length > 0 ? v.join(", ") : null;
}
function fmtDate(v: string | null | undefined): string | null {
  return v ? new Date(v).toLocaleDateString() : null;
}

// Deliberately excludes the Golden Info section (bank name/routing/account,
// SSN, driver's license) — those are sensitive e-app-only fields the
// suitability sheet itself warns to fill in only live on the call, not
// something that belongs in a glanceable card or table column. Address,
// mortgage amount and mortgage lender aren't here since the two callers
// already had their own entries for those before this module existed.
export const SUITABILITY_FIELD_OPTIONS: { key: string; label: string }[] = [
  { key: "occupation", label: "Occupation" },
  { key: "height", label: "Height" },
  { key: "weight", label: "Weight" },
  { key: "tobaccoStatus", label: "Smoker" },
  { key: "client1Surgeries", label: "Major Surgeries" },
  { key: "medicalNotes", label: "Prescription Medications" },
  { key: "client1Bankruptcy", label: "Bankruptcy (10 yrs)" },
  { key: "client1DuiFelony", label: "DUI/Felony" },
  { key: "healthConditions", label: "Health Conditions" },
  { key: "client2FirstName", label: "Spouse First Name" },
  { key: "client2LastName", label: "Spouse Last Name" },
  { key: "client2Age", label: "Spouse Age" },
  { key: "client2Occupation", label: "Spouse Occupation" },
  { key: "client2DateOfBirth", label: "Spouse Date of Birth" },
  { key: "client2Smoker", label: "Spouse Smoker" },
  { key: "client2Height", label: "Spouse Height" },
  { key: "client2Weight", label: "Spouse Weight" },
  { key: "client2Surgeries", label: "Spouse Major Surgeries" },
  { key: "client2Medications", label: "Spouse Medications" },
  { key: "client2Bankruptcy", label: "Spouse Bankruptcy (10 yrs)" },
  { key: "client2DuiFelony", label: "Spouse DUI/Felony" },
  { key: "income", label: "Estimated Monthly Income" },
  { key: "significantOther", label: "Significant Other" },
  { key: "additionalIncome", label: "Additional Income" },
  { key: "dependents", label: "Dependents / Kids" },
  { key: "monthlyLeftover", label: "Money Left at Month End" },
  { key: "monthlyBudget", label: "Monthly Budget for Coverage" },
  { key: "beneficiary", label: "Beneficiary" },
  { key: "beneficiaryRelationship", label: "Beneficiary Relationship" },
  { key: "mortgageTerm", label: "Mortgage Term" },
  { key: "mortgagePurchaseType", label: "Mortgage Purchase Type" },
  { key: "homeValue", label: "Home Value" },
  { key: "homeEquity", label: "Home Equity" },
  { key: "rentOrMortgagePayment", label: "Rent/Mortgage Payment" },
  { key: "isForeverHome", label: "Forever Home" },
  { key: "howLongWillStay", label: "How Long Will Stay" },
  { key: "hasLifeInsurance", label: "Has Life Insurance" },
  { key: "lifeInsuranceSource", label: "Life Insurance Source" },
  { key: "lifeInsuranceType", label: "Life Insurance Type" },
  { key: "lifeInsuranceCompany", label: "Life Insurance Company" },
  { key: "lifeInsuranceFaceAmount", label: "Life Insurance Face Amount" },
  { key: "lifeInsuranceMonthly", label: "Life Insurance Monthly" },
  { key: "lifeInsuranceSince", label: "Life Insurance Since" },
  { key: "liquidAssets", label: "Liquid Assets" },
  { key: "existingCoverage", label: "Existing Coverage" },
  { key: "coverageAmountRequested", label: "Coverage Requested" },
  { key: "coverageGoalBucket", label: "Coverage Goal" },
  { key: "coverageEffectiveDate", label: "Coverage Effective Date" },
  { key: "recurringDraftDay", label: "Recurring Draft Day" },
  { key: "bronzeFaceAmount", label: "Bronze Face Amount" },
  { key: "bronzeMonthly", label: "Bronze Monthly" },
  { key: "silverFaceAmount", label: "Silver Face Amount" },
  { key: "silverMonthly", label: "Silver Monthly" },
  { key: "goldFaceAmount", label: "Gold Face Amount" },
  { key: "goldMonthly", label: "Gold Monthly" },
];

export const SUITABILITY_FIELD_VALUES: Record<
  string,
  (lead: SuitabilityFieldSource) => string | null
> = {
  occupation: (l) => l.occupation ?? null,
  height: (l) => l.height ?? null,
  weight: (l) => l.weight ?? null,
  tobaccoStatus: (l) =>
    l.tobaccoStatus
      ? ((TOBACCO_STATUS_LABELS as Record<string, string>)[l.tobaccoStatus] ?? l.tobaccoStatus)
      : null,
  client1Surgeries: (l) => l.client1Surgeries ?? null,
  medicalNotes: (l) => l.medicalNotes ?? null,
  client1Bankruptcy: (l) => yn(l.client1Bankruptcy),
  client1DuiFelony: (l) => yn(l.client1DuiFelony),
  healthConditions: (l) => joinList(l.healthConditions),
  client2FirstName: (l) => l.client2FirstName ?? null,
  client2LastName: (l) => l.client2LastName ?? null,
  client2Age: (l) => (l.client2Age != null ? String(l.client2Age) : null),
  client2Occupation: (l) => l.client2Occupation ?? null,
  client2DateOfBirth: (l) => fmtDate(l.client2DateOfBirth),
  client2Smoker: (l) => yn(l.client2Smoker),
  client2Height: (l) => l.client2Height ?? null,
  client2Weight: (l) => l.client2Weight ?? null,
  client2Surgeries: (l) => l.client2Surgeries ?? null,
  client2Medications: (l) => l.client2Medications ?? null,
  client2Bankruptcy: (l) => yn(l.client2Bankruptcy),
  client2DuiFelony: (l) => yn(l.client2DuiFelony),
  income: (l) => l.income ?? null,
  significantOther: (l) => l.significantOther ?? null,
  additionalIncome: (l) => l.additionalIncome ?? null,
  dependents: (l) => l.dependents ?? null,
  monthlyLeftover: (l) => l.monthlyLeftover ?? null,
  monthlyBudget: (l) => l.monthlyBudget ?? null,
  beneficiary: (l) => l.beneficiary ?? null,
  beneficiaryRelationship: (l) => l.beneficiaryRelationship ?? null,
  mortgageTerm: (l) => (l.mortgageTerm ? `${l.mortgageTerm} years` : null),
  mortgagePurchaseType: (l) =>
    l.mortgagePurchaseType
      ? ((MORTGAGE_PURCHASE_TYPE_LABELS as Record<string, string>)[l.mortgagePurchaseType] ?? l.mortgagePurchaseType)
      : null,
  homeValue: (l) => l.homeValue ?? null,
  homeEquity: (l) => l.homeEquity ?? null,
  rentOrMortgagePayment: (l) => l.rentOrMortgagePayment ?? null,
  isForeverHome: (l) => yn(l.isForeverHome),
  howLongWillStay: (l) => l.howLongWillStay ?? null,
  hasLifeInsurance: (l) => yn(l.hasLifeInsurance),
  lifeInsuranceSource: (l) =>
    l.lifeInsuranceSource
      ? ((LIFE_INSURANCE_SOURCE_LABELS as Record<string, string>)[l.lifeInsuranceSource] ?? l.lifeInsuranceSource)
      : null,
  lifeInsuranceType: (l) =>
    l.lifeInsuranceType
      ? ((LIFE_INSURANCE_TYPE_LABELS as Record<string, string>)[l.lifeInsuranceType] ?? l.lifeInsuranceType)
      : null,
  lifeInsuranceCompany: (l) => l.lifeInsuranceCompany ?? null,
  lifeInsuranceFaceAmount: (l) => l.lifeInsuranceFaceAmount ?? null,
  lifeInsuranceMonthly: (l) => l.lifeInsuranceMonthly ?? null,
  lifeInsuranceSince: (l) => l.lifeInsuranceSince ?? null,
  liquidAssets: (l) => joinList(l.liquidAssets),
  existingCoverage: (l) => l.existingCoverage ?? null,
  coverageAmountRequested: (l) => l.coverageAmountRequested ?? null,
  coverageGoalBucket: (l) =>
    l.coverageGoalBucket
      ? ((COVERAGE_GOAL_BUCKET_LABELS as Record<string, string>)[l.coverageGoalBucket] ?? l.coverageGoalBucket)
      : null,
  coverageEffectiveDate: (l) => fmtDate(l.coverageEffectiveDate),
  recurringDraftDay: (l) => l.recurringDraftDay ?? null,
  bronzeFaceAmount: (l) => l.bronzeFaceAmount ?? null,
  bronzeMonthly: (l) => l.bronzeMonthly ?? null,
  silverFaceAmount: (l) => l.silverFaceAmount ?? null,
  silverMonthly: (l) => l.silverMonthly ?? null,
  goldFaceAmount: (l) => l.goldFaceAmount ?? null,
  goldMonthly: (l) => l.goldMonthly ?? null,
};
