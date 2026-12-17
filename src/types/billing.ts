export type BillStatus =
  | "DRAFT"
  | "GENERATED"
  | "APPROVED"
  | "PUBLISHED"
  | "PENDING"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "CANCELLED";

export type BillingPeriodStatus = "UPCOMING" | "OPEN" | "CLOSED";
export type ChargeCalculationType = "FIXED_AMOUNT" | "PER_SQFT" | "PER_UNIT";
export type BillingRunStatus =
  | "REQUESTED"
  | "RUNNING"
  | "COMPLETED"
  | "COMPLETED_WITH_ERRORS"
  | "FAILED";

export interface BillLineItem {
  id: string;
  chargeHeadId?: string;
  chargeHeadName: string;
  amount: number;
  rate?: number;
  quantity?: number;
  taxAmount?: number;
}

export interface BillSummaryResponse {
  id: string;
  societyId: string;
  unitId: string;
  unitNumber: string;
  buildingName: string;
  billNumber: string;
  billingPeriodId: string;
  periodName?: string;
  billingPeriodName?: string;
  subtotal: number;
  taxAmount?: number;
  lateFee?: number;
  lateFeeRateApplied?: number | null;
  lateFeeAppliedAt?: string | null;
  lateFeeWaived?: boolean;
  overdue?: boolean;
  daysOverdue?: number;
  adjustmentAmount?: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  dueDate: string;
  status: BillStatus;
  createdAt: string;
}

export interface BillDetailResponse extends BillSummaryResponse {
  lineItems: BillLineItem[];
}

export interface BillingPeriodResponse {
  id: string;
  societyId: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  status: BillingPeriodStatus;
  version: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateBillingPeriodRequest {
  name: string;
  periodStart: string;
  periodEnd: string;
  dueDate?: string;
}

export interface UpdateBillingPeriodRequest {
  name?: string;
  periodStart?: string;
  periodEnd?: string;
  dueDate?: string;
  status?: BillingPeriodStatus;
  version?: number;
}

export interface ChargeHeadResponse {
  id: string;
  societyId?: string;
  code: string;
  name: string;
  description?: string;
  calculationType: ChargeCalculationType;
  rate: number;
  status: "ACTIVE" | "INACTIVE";
  displayOrder?: number;
  isMandatory?: boolean;
  applicableUnitType?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  version?: number;
}

export interface BillingLineItemPreview {
  chargeHeadId: string;
  chargeHeadCode: string;
  chargeHeadName: string;
  calculationType: ChargeCalculationType;
  quantity: number;
  unitRate: number;
  amount: number;
}

export interface BillingPreviewResponse {
  unitId: string;
  unitNumber: string;
  buildingName: string;
  areaSqft: number | null;
  currency: string;
  lineItems: BillingLineItemPreview[];
  totalAmount: number;
}

export interface BillingRunResponse {
  id: string;
  societyId: string;
  billingPeriodId: string;
  billingPeriodName: string;
  runNumber: string;
  status: BillingRunStatus;
  requestedBy?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  totalUnits: number;
  eligibleUnits: number;
  generatedBills: number;
  skippedUnits: number;
  failedUnits: number;
  totalAmount: number;
  errorSummary?: string | null;
  createdAt: string;
}

export interface MyUnitSummary {
  unitId: string;
  unitNumber: string;
  unitName: string;
  accountNumber: string;
  currentDue: number;
  advanceBalance: number;
}

export interface MyAccountInvoiceLineItem {
  title: string;
  amount: number;
}

export interface MyAccountInvoice {
  id: string;
  invoiceNumber: string;
  billingPeriod?: string;
  billDate?: string | null;
  dueDate?: string | null;
  subtotal?: number;
  lateFee?: number;
  lateFeeRateApplied?: number | null;
  lateFeeWaived?: boolean;
  overdue?: boolean;
  daysOverdue?: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount?: number;
  status: string;
  lineItems?: MyAccountInvoiceLineItem[];
}

export interface LateFeePolicyDto {
  enabled: boolean;
  percentage: number;
  graceDays: number;
}

export interface SocietyConfigurationItem {
  key: string;
  value: string;
  valueType: "STRING" | "INTEGER" | "DECIMAL" | "BOOLEAN" | "ENUM" | string;
  category: string;
  description?: string;
  isEditable: boolean;
  isOverridden: boolean;
  version?: number;
}

export interface OverdueAssessmentSummaryResponse {
  societyId: string;
  assessedBillsCount: number;
  totalLateFeesApplied: number;
}

export interface MyBillingAccountResponse {
  unitId: string;
  unitName: string;
  accountNumber?: string;
  currentDue: number;
  advanceBalance: number;
  invoices: MyAccountInvoice[];
  units?: MyUnitSummary[];
  lateFeePolicy?: LateFeePolicyDto;
}
