export type PaymentStatus = "INITIATED" | "PENDING" | "SUCCESS" | "FAILED" | "REVERSED";
export type PaymentMethod = "UPI" | "NET_BANKING" | "CARD" | "CASH" | "CHEQUE" | "BANK_TRANSFER";

export interface PaymentAllocation {
  id: string;
  billId: string;
  billNumber: string;
  allocatedAmount: number;
  status: string;
  allocatedAt: string;
}

export interface PaymentSummaryResponse {
  id: string;
  societyId: string;
  paymentReference?: string;
  paymentNumber?: string;
  unitId?: string;
  unitNumber?: string;
  unitBillingAccountId?: string;
  accountNumber?: string;
  amount: number;
  allocatedAmount?: number;
  unallocatedAmount: number;
  currency?: string;
  status: PaymentStatus;
  paymentMethod: PaymentMethod;
  externalReference?: string;
  transactionReference?: string;
  receiptNumber?: string;
  paymentDate?: string;
  confirmedAt?: string;
  paidAt?: string;
  createdAt: string;
}

export interface PaymentDetailResponse extends PaymentSummaryResponse {
  allocations: PaymentAllocation[];
}

export interface PaymentCreateRequest {
  unitId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  externalReference?: string;
  transactionReference?: string;
  autoAllocate?: boolean;
  billAllocations?: {
    billId: string;
    amount: number;
  }[];
  notes?: string;
}

export interface SocietyPaymentGatewayConfigResponse {
  id: string;
  societyId: string;
  gatewayProvider: string;
  upiId?: string;
  upiPayeeName?: string;
  merchantName?: string;
  accountNumber?: string;
  accountNumberMask?: string;
  ifscCode?: string;
  bankName?: string;
  kycStatus: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface SocietyPaymentGatewayConfigUpdateRequest {
  upiId?: string;
  upiPayeeName?: string;
  merchantName?: string;
  accountNumber?: string;
  ifscCode?: string;
  bankName?: string;
  isActive?: boolean;
}

export interface PaymentOrderResult {
  orderId?: string;
  gatewayName: string;
  externalOrderId: string;
  orderReference: string;
  checkoutUrl: string;
  amount: number;
  currency: string;
  upiUri?: string;
  payeeUpiId?: string;
  payeeName?: string;
  bankName?: string;
  bankAccountNumber?: string;
  ifscCode?: string;
}

export interface SubscriptionOrderResponse {
  requestId: string;
  societyId: string;
  planCode: string;
  planName: string;
  billingMonths: number;
  orderReference: string;
  gatewayName: string;
  amount: number;
  currency: string;
  status: string;
  paymentMethod?: string;
  utrReference?: string;
  rejectionReason?: string;
  upiUri?: string;
  payeeUpiId?: string;
  payeeName?: string;
  bankName?: string;
  bankAccountNumber?: string;
  ifscCode?: string;
  submittedAt?: string;
  verifiedAt?: string;
  expiresAt?: string;
  createdAt?: string;
}

