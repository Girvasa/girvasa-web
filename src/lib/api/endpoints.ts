import { api } from "./client";
import { tokenStorage } from "../auth/tokenStorage";
import {
  AuthTokensResponse,
  OtpIntent,
  OtpResponseDto,
  UserCheckResponseDto,
  UserResponse,
} from "@/types/auth";
import {
  CancelEmergencyAlertRequest,
  CreateEmergencyAlertRequest,
  EmergencyAlert,
  EmergencyAlertSummary,
  EmergencySafetyAcknowledgment,
  EmergencySafetyStatusRequest,
  EmergencyStatus,
  ResolveEmergencyAlertRequest,
  SafetyStatus,
} from "@/types/emergency";
import { CurrentSocietyContext, UserSocietyMembership } from "@/types/tenant";
import { BuildingResponse, UnitResponse, WingResponse } from "@/types/structure";
import { MemberResponse, CreateMemberRequest } from "@/types/member";
import {
  BillDetailResponse,
  BillingPeriodResponse,
  BillingPeriodStatus,
  BillingPreviewResponse,
  BillingRunResponse,
  BillSummaryResponse,
  OverdueAssessmentSummaryResponse,
  SocietyConfigurationItem,
  ChargeHeadResponse,
  CreateBillingPeriodRequest,
  MyBillingAccountResponse,
  UpdateBillingPeriodRequest,
} from "@/types/billing";
import {
  PaymentCreateRequest,
  PaymentDetailResponse,
  PaymentSummaryResponse,
  SocietyPaymentGatewayConfigResponse,
  SocietyPaymentGatewayConfigUpdateRequest,
  PaymentOrderResult,
  SubscriptionOrderResponse,
} from "@/types/payment";
import { ComplaintResponse } from "@/types/complaint";
import { VisitResponse } from "@/types/visitor";
import { NoticeResponse, CreateNoticeRequest } from "@/types/notice";
import {
  AmenityBookingResponse,
  AmenityResponse,
  AuditLogResponse,
  DocumentResponse,
  EventResponse,
  ParkingAreaResponse,
  ParkingSlotResponse,
  PollResponse,
  StaffResponse,
  VendorResponse,
} from "@/types/operation";
import { ExecutiveDashboardResponse } from "@/types/report";
import {
  SubscriptionPlanDto,
  SelfServeRegistrationRequest,
  SelfServeRegistrationResponse,
  OnboardingProgressResponse,
  SocietySubscriptionDetailResponse,
  RenewSubscriptionRequest,
} from "@/types/subscription";
import { PlatformWatchMetricsResponse } from "@/types/platform";
import {
  AppDistributionMetadata,
  AppReleaseItem,
  AppReleasePublishResult,
} from "@/types/appDistribution";
import {
  AppVersionConfig,
  FeatureFlagItem,
  SmsGatewayConfig,
  BroadcastNotificationRequest,
  PlatformUserItem,
  DeletedUserItem,
  MaintenanceConfig,
  PaymentGatewayConfig,
  SocietyBankAccountItem,
  SubscriptionRateItem,
  ApiKeyIntegrationItem,
  ImpersonationSession,
  SocietyLifecycleItem,
  PendingApprovalItem,
  UnreconciledTransactionItem,
  BackgroundJobItem,
  WhatsAppGatewayStatus,
  WhatsAppGatewayQrResponse,
} from "@/types/platformAdmin";



export const endpoints = {
  // Auth
  auth: {
    checkUser: (mobileNumber: string) =>
      api.post<UserCheckResponseDto>(
        "/auth/check",
        {
          mobileNumber,
          deviceId: tokenStorage.getOrCreateDeviceId(),
          clientType: "WEB",
        },
        { skipAuth: true, skipTenant: true }
      ),
    requestOtp: (mobileNumber: string, channel: "SMS" | "WHATSAPP" = "SMS", intent?: OtpIntent) =>
      api.post<OtpResponseDto>(
        "/auth/otp/request",
        intent ? { mobileNumber, channel, intent } : { mobileNumber, channel },
        { skipAuth: true, skipTenant: true }
      ),
    verifyOtp: (mobileNumber: string, otpCode: string, requestId?: string) =>
      api.post<AuthTokensResponse>(
        "/auth/otp/verify",
        {
          mobileNumber,
          otp: otpCode,
          clientType: "WEB",
          deviceId: tokenStorage.getOrCreateDeviceId(),
          deviceName: "Web Browser",
          ...(requestId ? { requestId } : {}),
        },
        { skipAuth: true, skipTenant: true }
      ),
    setupPin: (pin: string) =>
      api.post<{ hasPinConfigured: boolean; deviceTrusted: boolean; message: string }>(
        "/auth/pin/setup",
        {
          pin,
          deviceId: tokenStorage.getOrCreateDeviceId(),
          deviceName: "Web Browser",
          clientType: "WEB",
        },
        { skipTenant: true }
      ),
    loginWithPin: (mobileNumber: string, pin: string) =>
      api.post<AuthTokensResponse>(
        "/auth/pin/login",
        {
          mobileNumber,
          pin,
          deviceId: tokenStorage.getOrCreateDeviceId(),
          clientType: "WEB",
        },
        { skipAuth: true, skipTenant: true }
      ),
    resetPin: (mobileNumber: string, otp: string, newPin: string) =>
      api.post<AuthTokensResponse>(
        "/auth/pin/reset",
        {
          mobileNumber,
          otp,
          newPin,
          deviceId: tokenStorage.getOrCreateDeviceId(),
          deviceName: "Web Browser",
          clientType: "WEB",
        },
        { skipAuth: true, skipTenant: true }
      ),
    changePin: (currentPin: string, otp: string, newPin: string) =>
      api.post<AuthTokensResponse>(
        "/auth/pin/change",
        { currentPin, otp, newPin },
        { skipTenant: true }
      ),
    logout: (refreshToken?: string) => {
      const token = refreshToken || tokenStorage.getRefreshToken();
      return api.post<{ message: string }>("/auth/logout", {
        refreshToken: token || undefined,
        clientType: "WEB",
      });
    },
    getCurrentUser: () => api.get<UserResponse>("/auth/me", { skipTenant: true }),
    updateProfile: (data: { fullName?: string; email?: string; profileImageKey?: string }) =>
      api.patch<UserResponse>("/auth/me", data, { skipTenant: true }),
    uploadProfilePhoto: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return api.postFormData<UserResponse>("/auth/me/photo", formData, { skipTenant: true });
    },
    getProfilePhotoBlob: () => api.getBlob("/auth/me/photo", { skipTenant: true }),
    deleteProfilePhoto: () => api.delete<UserResponse>("/auth/me/photo", { skipTenant: true }),
  },

  // Tenant / Societies
  tenant: {
    getUserSocieties: () =>
      api.get<UserSocietyMembership[]>("/auth/societies", { skipTenant: true }),
    getCurrentSocietyContext: () =>
      api.get<CurrentSocietyContext>("/societies/current"),
    createSociety: (data: {
      name: string;
      code: string;
      legalName?: string;
      city?: string;
      state?: string;
      countryCode?: string;
      pincode?: string;
    }) => api.post<any>("/societies", data, { skipTenant: true }),
    updateSociety: (societyId: string, data: any) =>
      api.patch<any>(`/societies/${societyId}`, data, { skipTenant: true }),
    deleteSociety: (societyId: string) =>
      api.delete<any>(`/societies/${societyId}`, { skipTenant: true }),
  },

  // Executive Dashboard & Reporting
  dashboard: {
    getExecutiveSummary: () =>
      api.get<ExecutiveDashboardResponse>("/reports/analytics/dashboard"),
    getAdminOverview: () =>
      api.get<any>("/dashboard/admin-overview"),
  },
  reports: {
    getAccountingSummary: (params?: any) =>
      api.get<any>("/reports/accounting/summary", { params }),
    getCategorySummary: (params?: any) =>
      api.get<any>("/reports/accounting/category-summary", { params }),
  },

  // Structure: Buildings, Wings, Units
  structure: {
    getBuildings: (includeInactive = false) =>
      api.get<BuildingResponse[]>("/buildings", { params: { includeInactive } }),
    createBuilding: (data: any) =>
      api.post<BuildingResponse>("/buildings", data),
    getWings: (buildingId: string) =>
      api.get<WingResponse[]>(`/buildings/${buildingId}/wings`),
    getUnits: (params?: {
      buildingId?: string;
      floorNumber?: number;
      unitType?: string;
      status?: string;
      search?: string;
      includeInactive?: boolean;
    }) => api.get<UnitResponse[]>("/units", { params }),
    getUnit: (unitId: string) =>
      api.get<UnitResponse>(`/units/${unitId}`),
    createUnit: (data: any) =>
      api.post<UnitResponse>("/units", data),
    createUnitOccupant: (
      unitId: string,
      data: {
        userId: string;
        relationshipType: "OWNER" | "CO_OWNER" | "TENANT" | "RESIDENT";
        isPrimary?: boolean;
      }
    ) => api.post<any>(`/units/${unitId}/occupants`, data),
  },

  // Residents / Members
  members: {
    getMembers: (params?: {
      status?: string;
      role?: string;
      search?: string;
      page?: number;
      limit?: number;
    }) => api.get<MemberResponse[]>("/members", { params }),
    getMember: (memberId: string) =>
      api.get<MemberResponse>(`/members/${memberId}`),
    createMember: (data: CreateMemberRequest) =>
      api.post<MemberResponse>("/members", data),
    approveMember: (memberId: string) =>
      api.post<MemberResponse>(`/members/${memberId}/approve`),
    suspendMember: (memberId: string, reason?: string) =>
      api.post<MemberResponse>(`/members/${memberId}/suspend`, { reason }),
    terminateMember: (memberId: string, reason?: string) =>
      api.post<MemberResponse>(`/members/${memberId}/terminate`, { reason }),
    updateMember: (memberId: string, data: { status?: string; roleCodes?: string[] }) =>
      api.patch<MemberResponse>(`/members/${memberId}`, data),
  },

  // Billing
  billing: {
    getMyAccount: (unitId?: string) =>
      api.get<MyBillingAccountResponse>("/billing/my-account", {
        params: unitId ? { unitId } : undefined,
      }),
    getBills: (params?: {
      billingPeriodId?: string;
      unitId?: string;
      status?: string;
      ownOnly?: boolean;
    }) => api.get<BillSummaryResponse[]>("/billing/bills", { params }),
    getBill: (billId: string) =>
      api.get<BillDetailResponse>(`/billing/bills/${billId}`),
    getBillingPeriods: (status?: BillingPeriodStatus) =>
      api.get<BillingPeriodResponse[]>("/billing/periods", {
        params: status ? { status } : undefined,
      }),
    createBillingPeriod: (data: CreateBillingPeriodRequest) =>
      api.post<BillingPeriodResponse>("/billing/periods", data),
    updateBillingPeriod: (periodId: string, data: UpdateBillingPeriodRequest) =>
      api.patch<BillingPeriodResponse>(`/billing/periods/${periodId}`, data),
    previewCalculation: (unitId: string, chargeHeadIds?: string[]) =>
      api.post<BillingPreviewResponse>(
        "/billing/preview-calculation",
        chargeHeadIds && chargeHeadIds.length > 0 ? { unitId, chargeHeadIds } : { unitId }
      ),
    generateBills: (billingPeriodId: string) =>
      api.post<BillingRunResponse>(`/billing/periods/${billingPeriodId}/generate-bills`, {}),
    getBillingRuns: (billingPeriodId?: string) =>
      api.get<BillingRunResponse[]>("/billing/runs", {
        params: billingPeriodId ? { billingPeriodId } : undefined,
      }),
    getChargeHeads: (params?: { includeInactive?: boolean }) =>
      api.get<ChargeHeadResponse[]>("/billing/charge-heads", { params }),
    createChargeHead: (data: any) =>
      api.post<ChargeHeadResponse>("/billing/charge-heads", data),
    assessOverdue: () =>
      api.post<OverdueAssessmentSummaryResponse>("/billing/overdue/assess", {}),
    waiveLateFee: (billId: string, reason: string) =>
      api.post<BillDetailResponse>(`/billing/bills/${billId}/waive-late-fee`, { reason }),
    updateChargeHead: (chargeHeadId: string, data: any) =>
      api.patch<ChargeHeadResponse>(`/billing/charge-heads/${chargeHeadId}`, data),
  },

  // Payments
  payments: {
    getPayments: (params?: {
      unitId?: string;
      status?: string;
      method?: string;
      fromDate?: string;
      toDate?: string;
      ownOnly?: boolean;
    }) => api.get<PaymentSummaryResponse[]>("/payments", { params }),
    getPayment: (paymentId: string) =>
      api.get<PaymentDetailResponse>(`/payments/${paymentId}`),
    createPayment: (data: PaymentCreateRequest, idempotencyKey?: string) =>
      api.post<PaymentDetailResponse>("/payments", data, {
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      }),
    reversePayment: (paymentId: string, reason: string) =>
      api.post<PaymentDetailResponse>(`/payments/${paymentId}/reverse`, { reason }),
    verifyPayment: (paymentId: string) =>
      api.post<PaymentDetailResponse>(`/payments/${paymentId}/verify`, {}),
    rejectPayment: (paymentId: string, reason: string) =>
      api.post<PaymentDetailResponse>(`/payments/${paymentId}/reject`, { reason }),
    getSocietyGatewayConfig: (societyId: string) =>
      api.get<SocietyPaymentGatewayConfigResponse>(`/societies/${societyId}/payment-gateway-config`),
    updateSocietyGatewayConfig: (societyId: string, data: SocietyPaymentGatewayConfigUpdateRequest) =>
      api.put<SocietyPaymentGatewayConfigResponse>(`/societies/${societyId}/payment-gateway-config`, data),
    createOrder: (data: { unitId: string; amount: number; currency?: string; gatewayName?: string; description?: string }) =>
      api.post<PaymentOrderResult>("/payments/orders", data),
    submitOrderUtr: (orderId: string, data: { utrNumber: string; paymentMethod?: string; notes?: string }) =>
      api.post<PaymentDetailResponse>(`/payments/orders/${orderId}/submit-utr`, data),
  },

  // Platform SaaS Subscriptions (Zero-Fee Direct UPI / Bank Transfer + UTR)
  subscriptions: {
    createCheckoutOrder: (data: { planCode: string; billingMonths?: number }) =>
      api.post<SubscriptionOrderResponse>("/subscriptions/checkout-order", data),
    submitUtr: (requestId: string, data: { utrReference: string; paymentMethod?: string }) =>
      api.post<SubscriptionOrderResponse>(`/subscriptions/checkout-order/${requestId}/submit-utr`, data),
    listMyRequests: () =>
      api.get<SubscriptionOrderResponse[]>("/subscriptions/checkout-orders"),
  },

  // Complaints
  complaints: {
    getComplaints: (params?: {
      status?: string;
      priority?: string;
      categoryId?: string;
      unitId?: string;
      reportedByUserId?: string;
      assignedToUserId?: string;
      fromDate?: string;
      toDate?: string;
    }) => api.get<ComplaintResponse[]>("/complaints", { params }),
    getComplaint: (id: string) =>
      api.get<ComplaintResponse>(`/complaints/${id}`),
    createComplaint: (data: any, idempotencyKey?: string) =>
      api.post<ComplaintResponse>("/complaints", data, {
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      }),
    updateStatus: (id: string, status: string, notes?: string) =>
      api.patch<ComplaintResponse>(`/complaints/${id}/status`, { status, notes }),
    assign: (id: string, assignedToUserId: string) =>
      api.patch<ComplaintResponse>(`/complaints/${id}/assign`, { assignedToUserId }),
  },

  // Visitors
  visitors: {
    getVisits: (params?: {
      status?: string;
      unitId?: string;
      date?: string;
    }) => api.get<VisitResponse[]>("/visits", { params }),
    createVisit: (data: any, idempotencyKey?: string) =>
      api.post<VisitResponse>("/visits", data, {
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      }),
    checkIn: (visitId: string) =>
      api.post<VisitResponse>(`/visits/${visitId}/check-in`),
    checkOut: (visitId: string) =>
      api.post<VisitResponse>(`/visits/${visitId}/check-out`),
  },

  // Notices
  notices: {
    getNotices: (params?: { status?: string }) =>
      api.get<NoticeResponse[]>("/notices", { params }),
    getNotice: (id: string) =>
      api.get<NoticeResponse>(`/notices/${id}`),
    createNotice: (data: CreateNoticeRequest) =>
      api.post<NoticeResponse>("/notices", data),
    publishNotice: (id: string) =>
      api.post<NoticeResponse>(`/notices/${id}/publish`),
    archiveNotice: (id: string) =>
      api.post<NoticeResponse>(`/notices/${id}/archive`),
    cancelNotice: (id: string) =>
      api.post<NoticeResponse>(`/notices/${id}/cancel`),
  },

  // Amenities
  amenities: {
    getAmenities: async () => {
      const res = await api.get<any>("/amenities");
      return Array.isArray(res) ? res : res?.content || [];
    },
    createAmenity: (data: any) =>
      api.post<AmenityResponse>("/amenities", data),
    getBookings: async (params?: { status?: string; amenityId?: string }) => {
      const res = await api.get<any>("/amenity-bookings", { params });
      return Array.isArray(res) ? res : res?.content || [];
    },
    approveBooking: (id: string) =>
      api.post<AmenityBookingResponse>(`/amenity-bookings/${id}/approve`),
    cancelBooking: (id: string, reason?: string) =>
      api.post<AmenityBookingResponse>(`/amenity-bookings/${id}/cancel`, { reason }),
  },

  // Events & Polls
  events: {
    getEvents: async (params?: any) => {
      const res = await api.get<any>("/events", { params });
      return Array.isArray(res) ? res : res?.content || [];
    },
    createEvent: (data: any) => api.post<EventResponse>("/events", data),
  },
  polls: {
    getPolls: async (params?: any) => {
      const res = await api.get<any>("/polls", { params });
      return Array.isArray(res) ? res : res?.content || [];
    },
    getPoll: (id: string) => api.get<PollResponse>(`/polls/${id}`),
    createPoll: (data: any) => api.post<PollResponse>("/polls", data),
    vote: (id: string, optionIds: string[]) => api.post(`/polls/${id}/votes`, { optionIds }),
  },

  // Documents
  documents: {
    getDocuments: (params?: { category?: string; search?: string }) =>
      api.get<DocumentResponse[]>("/documents", { params }),
    uploadDocument: (formData: FormData) =>
      api.post<DocumentResponse>("/documents", formData),
    getCategories: async () => {
      const res = await api.get<any>("/document-categories");
      return Array.isArray(res) ? res : res?.content || [];
    },
  },

  // Staff & Vendors
  staff: {
    getStaff: async (params?: any) => {
      const res = await api.get<any>("/staff", { params });
      return Array.isArray(res) ? res : res?.content || [];
    },
    getCategories: async () => {
      const res = await api.get<any>("/staff-categories");
      return Array.isArray(res) ? res : res?.content || [];
    },
    createStaff: (data: any) => api.post<StaffResponse>("/staff", data),
  },
  vendors: {
    getVendors: async (params?: any) => {
      const res = await api.get<any>("/vendors", { params });
      return Array.isArray(res) ? res : res?.content || [];
    },
    createVendor: (data: any) => api.post<VendorResponse>("/vendors", data),
  },

  // Parking
  parking: {
    getAreas: async () => {
      const res = await api.get<any>("/parking-areas");
      return Array.isArray(res) ? res : res?.content || [];
    },
    getSlots: async (areaId?: string) => {
      const res = await api.get<any>("/parking-slots", { params: { areaId } });
      return Array.isArray(res) ? res : res?.content || [];
    },
  },

  // Audit
  audit: {
    getLogs: async (params?: {
      eventType?: string;
      action?: string;
      resourceType?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      size?: number;
    }) => {
      const res = await api.get<any>("/audit/events", { params });
      return res;
    },
    exportLogs: async (filters?: {
      dateFrom?: string;
      dateTo?: string;
      action?: string;
      resourceType?: string;
      eventType?: string;
    }) => {
      const baseUrl = api.getBaseUrl();
      const token = tokenStorage.getAccessToken();
      const societyId = tokenStorage.getActiveSocietyId();
      const response = await fetch(`${baseUrl}/audit/exports`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/csv, */*",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(societyId ? { "X-Society-Id": societyId } : {}),
        },
        body: JSON.stringify(filters || {}),
      });
      if (!response.ok) {
        throw new Error(`Audit export failed with HTTP ${response.status}`);
      }
      return await response.blob();
    },
  },

  // Public App Distribution (APK / Store Metadata)
  appDistribution: {
    getLatest: (env: "dev" | "prod" = "dev") =>
      api.get<AppDistributionMetadata>(`/public/app-distribution/latest?env=${env}`, {
        skipAuth: true,
        skipTenant: true,
      }),
  },

  // Subscription & Self-Serve Onboarding
  subscription: {
    getPublicPlans: () =>
      api.get<SubscriptionPlanDto[]>("/public/plans", { skipAuth: true, skipTenant: true }),
    registerSocietyWithTrial: (payload: SelfServeRegistrationRequest) =>
      api.post<SelfServeRegistrationResponse>("/public/onboarding/register", payload, { skipAuth: true, skipTenant: true }),
    getOnboardingProgress: () =>
      api.get<OnboardingProgressResponse>("/societies/current/onboarding"),
    updateOnboardingStep: (targetStep: string) =>
      api.patch<OnboardingProgressResponse>("/societies/current/onboarding/step", { targetStep }),
    getCurrentSubscription: () =>
      api.get<SocietySubscriptionDetailResponse>("/societies/current/subscription"),
    renewSubscription: (data: RenewSubscriptionRequest) =>
      api.post<SocietySubscriptionDetailResponse>("/societies/current/subscription/renew", data),
    simulateSubscription: (daysRemaining: number) =>
      api.post<SocietySubscriptionDetailResponse>(`/societies/current/subscription/simulate?daysRemaining=${daysRemaining}`, {}),
  },

  // Platform Live Watch & Telemetry
  platform: {
    getWatchMetrics: () =>
      api.get<PlatformWatchMetricsResponse>("/platform/metrics", { skipAuth: false, skipTenant: true }),
  },

  // Platform Super Admin Master Administration & Overrides
  platformAdmin: {
    getAppVersions: () =>
      api.get<AppVersionConfig>("/platform/admin/app-versions", { skipTenant: true }),
    updateAppVersions: (data: Partial<AppVersionConfig>) =>
      api.patch<AppVersionConfig>("/platform/admin/app-versions", data, { skipTenant: true }),
    getAppReleases: (params?: { env?: string; status?: string }) =>
      api.get<AppReleaseItem[]>("/platform/admin/app-releases", { params, skipTenant: true }),
    approveAppReleaseBuild: (
      id: string,
      data?: { androidEnabled?: boolean; iosEnabled?: boolean; comment?: string }
    ) => api.post<AppReleaseItem>(`/platform/admin/app-releases/${id}/approve-build`, data ?? {}, { skipTenant: true }),
    rejectAppReleaseBuild: (id: string, reason: string) =>
      api.post<AppReleaseItem>(`/platform/admin/app-releases/${id}/reject-build`, { reason }, { skipTenant: true }),
    publishAppRelease: (id: string, data: Record<string, any>) =>
      api.post<AppReleasePublishResult>(`/platform/admin/app-releases/${id}/publish`, data, { skipTenant: true }),
    rejectAppReleasePublish: (id: string, reason: string) =>
      api.post<AppReleaseItem>(`/platform/admin/app-releases/${id}/reject-publish`, { reason }, { skipTenant: true }),
    rollbackAppRelease: (id: string, reason: string) =>
      api.post<AppReleaseItem>(`/platform/admin/app-releases/${id}/rollback`, { reason }, { skipTenant: true }),
    getFeatureFlags: () =>
      api.get<FeatureFlagItem[]>("/platform/admin/feature-flags", { skipTenant: true }),
    toggleFeatureFlag: (key: string, enabled: boolean) =>
      api.patch<FeatureFlagItem>(`/platform/admin/feature-flags/${key}`, { enabled }, { skipTenant: true }),
    getSmsConfig: () =>
      api.get<SmsGatewayConfig>("/platform/admin/sms-gateway", { skipTenant: true }),
    getWhatsAppStatus: () =>
      api.get<WhatsAppGatewayStatus>("/platform/admin/whatsapp/status", { skipTenant: true }),
    getWhatsAppQr: () =>
      api.get<WhatsAppGatewayQrResponse>("/platform/admin/whatsapp/qr", { skipTenant: true }),
    resetWhatsAppSession: () =>
      api.post<WhatsAppGatewayStatus>("/platform/admin/whatsapp/reset", {}, { skipTenant: true }),
    updateSmsConfig: (data: Partial<SmsGatewayConfig>) =>
      api.patch<SmsGatewayConfig>("/platform/admin/sms-gateway", data, { skipTenant: true }),
    broadcastNotification: (data: BroadcastNotificationRequest) =>
      api.post<{ success: boolean; deliveredCount: number }>("/platform/admin/broadcast-notification", data, { skipTenant: true }),
    getUsers: (params?: { search?: string; status?: string; role?: string }) =>
      api.get<PlatformUserItem[]>("/platform/admin/users", { params, skipTenant: true }),
    updateUserProfile: (id: string, data: any) =>
      api.patch<PlatformUserItem>(`/platform/admin/users/${id}/update`, data, { skipTenant: true }),
    revokeUserSessions: (id: string) =>
      api.post<{ success: boolean; message: string }>(`/platform/admin/users/${id}/revoke-sessions`, {}, { skipTenant: true }),
    getDeletedUsers: () =>
      api.get<DeletedUserItem[]>("/platform/admin/users/deleted", { skipTenant: true }),
    restoreDeletedUser: (id: string, reason?: string) =>
      api.post<{ success: boolean; message: string }>(`/platform/admin/users/${id}/restore`, { reason }, { skipTenant: true }),
    getMaintenanceConfig: () =>
      api.get<MaintenanceConfig>("/platform/admin/maintenance", { skipTenant: true }),
    updateMaintenanceConfig: (data: Partial<MaintenanceConfig>) =>
      api.patch<MaintenanceConfig>("/platform/admin/maintenance", data, { skipTenant: true }),
    getPaymentGatewayConfig: () =>
      api.get<PaymentGatewayConfig>("/platform/admin/payment-gateway", { skipTenant: true }),
    updatePaymentGatewayConfig: (data: Partial<PaymentGatewayConfig>) =>
      api.patch<PaymentGatewayConfig>("/platform/admin/payment-gateway", data, { skipTenant: true }),
    getBankAccounts: () =>
      api.get<SocietyBankAccountItem[]>("/platform/admin/bank-accounts", { skipTenant: true }),
    overrideBankAccountVerification: (societyId: string, status: string, reason?: string) =>
      api.post<SocietyBankAccountItem>(`/platform/admin/bank-accounts/${societyId}/override`, { status, reason }, { skipTenant: true }),
    getSubscriptionRates: () =>
      api.get<SubscriptionRateItem[]>("/platform/admin/subscription-rates", { skipTenant: true }),
    updateSubscriptionRate: (planCode: string, data: Partial<SubscriptionRateItem>) =>
      api.patch<SubscriptionRateItem>(`/platform/admin/subscription-rates/${planCode}`, data, { skipTenant: true }),
    getApiKeys: () =>
      api.get<ApiKeyIntegrationItem[]>("/platform/admin/api-keys", { skipTenant: true }),
    rotateApiKey: (keyName: string) =>
      api.post<ApiKeyIntegrationItem>(`/platform/admin/api-keys/${keyName}/rotate`, {}, { skipTenant: true }),
    getSocietiesLifecycle: () =>
      api.get<SocietyLifecycleItem[]>("/platform/admin/societies/lifecycle", { skipTenant: true }),
    updateSociety: (societyId: string, data: any) =>
      api.patch<any>(`/societies/${societyId}`, data, { skipTenant: true }),
    updateSocietyStatus: (societyId: string, status: string, reason?: string) =>
      api.patch<{ success: boolean }>(`/platform/admin/societies/${societyId}/status`, { status, reason }, { skipTenant: true }),
    deleteSociety: (societyId: string) =>
      api.delete<{ success: boolean; message: string }>(`/platform/admin/societies/${societyId}`, { skipTenant: true }),
    reassignSocietyAdmin: (societyId: string, newAdminUserId: string, reason?: string) =>
      api.post<{ success: boolean }>(`/platform/admin/societies/${societyId}/reassign-admin`, { newAdminUserId, reason }, { skipTenant: true }),
    getPendingApprovals: () =>
      api.get<PendingApprovalItem[]>("/platform/admin/approvals", { skipTenant: true }),
    approveRequest: (approvalId: string, comment?: string) =>
      api.post<{ success: boolean }>(`/platform/admin/approvals/${approvalId}/approve`, { comment }, { skipTenant: true }),
    rejectRequest: (approvalId: string, reason: string) =>
      api.post<{ success: boolean }>(`/platform/admin/approvals/${approvalId}/reject`, { reason }, { skipTenant: true }),
    getUnreconciledTransactions: () =>
      api.get<UnreconciledTransactionItem[]>("/platform/admin/reconcile", { skipTenant: true }),
    forceReconcileTransaction: (id: string, utr: string, note?: string) =>
      api.post<{ success: boolean }>(`/platform/admin/reconcile/${id}/force`, { utr, note }, { skipTenant: true }),
    getBackgroundJobs: () =>
      api.get<BackgroundJobItem[]>("/platform/admin/jobs", { skipTenant: true }),
    triggerBackgroundJob: (jobId: string) =>
      api.post<{ success: boolean }>(`/platform/admin/jobs/${jobId}/trigger`, {}, { skipTenant: true }),
    impersonateUser: (userId: string) =>
      api.post<{ success: boolean; impersonationToken: string }>(`/platform/admin/impersonate/${userId}`, {}, { skipTenant: true }),
    exitImpersonation: () =>
      api.post<{ success: boolean }>("/platform/admin/impersonate/exit", {}, { skipTenant: true }),
    getSubscriptionPaymentRequests: (status?: string) =>
      api.get<SubscriptionOrderResponse[]>("/platform/subscription-payments", {
        params: status ? { status } : undefined,
        skipTenant: true,
      }),
    approveSubscriptionPayment: (requestId: string) =>
      api.post<SubscriptionOrderResponse>(`/platform/subscription-payments/${requestId}/approve`, {}, { skipTenant: true }),
    rejectSubscriptionPayment: (requestId: string, reason: string) =>
      api.post<SubscriptionOrderResponse>(`/platform/subscription-payments/${requestId}/reject`, { reason }, { skipTenant: true }),
  },

  // Society Join Requests (Resident Self-Onboarding & Committee Approval)
  joinRequests: {
    getJoinRequests: (params?: {
      status?: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
      search?: string;
      page?: number;
      limit?: number;
    }) => api.get<any[]>("/join-requests", { params }),
    getJoinRequest: (id: string) =>
      api.get<any>(`/join-requests/${id}`),
    approveJoinRequest: (id: string) =>
      api.post<any>(`/join-requests/${id}/approve`),
    rejectJoinRequest: (id: string, reason?: string) =>
      api.post<any>(`/join-requests/${id}/reject`, { rejectionReason: reason }),
  },

  // Emergency Alerts & Safety Muster Roll (Step 27B)
  emergencies: {
    getAlerts: async (params?: {
      status?: EmergencyStatus;
      page?: number;
      size?: number;
    }): Promise<EmergencyAlert[]> => {
      const res = await api.get<any>("/emergencies/alerts", { params });
      return Array.isArray(res) ? res : res?.content || [];
    },
    getActiveAlert: () =>
      api.get<EmergencyAlert | null>("/emergencies/alerts/active"),
    getAlert: (id: string) =>
      api.get<EmergencyAlert>(`/emergencies/alerts/${id}`),
    triggerAlert: (data: CreateEmergencyAlertRequest) =>
      api.post<EmergencyAlert>("/emergencies/alerts", data),
    resolveAlert: (id: string, data?: ResolveEmergencyAlertRequest) =>
      api.post<EmergencyAlert>(`/emergencies/alerts/${id}/resolve`, data || {}),
    cancelAlert: (id: string, data: CancelEmergencyAlertRequest) =>
      api.post<EmergencyAlert>(`/emergencies/alerts/${id}/cancel`, data),
    submitSafetyStatus: (id: string, data: EmergencySafetyStatusRequest) =>
      api.post<EmergencySafetyAcknowledgment>(
        `/emergencies/alerts/${id}/safety-status`,
        data
      ),
    getMySafetyStatus: (id: string) =>
      api.get<EmergencySafetyAcknowledgment | null>(
        `/emergencies/alerts/${id}/safety-status/me`
      ),
    getSummary: (id: string) =>
      api.get<EmergencyAlertSummary>(`/emergencies/alerts/${id}/summary`),
    getAcknowledgments: async (
      id: string,
      params?: { safetyStatus?: SafetyStatus; page?: number; size?: number }
    ): Promise<EmergencySafetyAcknowledgment[]> => {
      const res = await api.get<any>(
        `/emergencies/alerts/${id}/acknowledgments`,
        { params }
      );
      return Array.isArray(res) ? res : res?.content || [];
    },
  },

  // Society Configuration & Public Settings
  settings: {
    getSetting: (key: string) =>
      api.get<{ key: string; value: string | null }>(`/settings/${encodeURIComponent(key)}`),
    listByCategory: async (category?: string): Promise<SocietyConfigurationItem[]> => {
      const res = await api.get<SocietyConfigurationItem[] | { data?: SocietyConfigurationItem[] }>(
        "/societies/current/configuration",
        { params: category ? { category } : undefined }
      );
      return Array.isArray(res) ? res : res?.data || [];
    },
    getConfiguration: (key: string) =>
      api.get<SocietyConfigurationItem>(`/societies/current/configuration/${encodeURIComponent(key)}`),
    updateConfiguration: (key: string, value: string, expectedVersion?: number) =>
      api.put<SocietyConfigurationItem>(
        `/societies/current/configuration/${encodeURIComponent(key)}`,
        expectedVersion !== undefined ? { value, expectedVersion } : { value }
      ),
  },

  // Public Platform Operational Status
  publicStatus: {
    getMaintenance: () =>
      api.get<{
        isMaintenanceMode: boolean;
        scheduledStart?: string | null;
        scheduledEnd?: string | null;
        title?: string | null;
        bannerMessage?: string | null;
        affectedServices?: string[];
      }>("/public/maintenance", { skipAuth: true, skipTenant: true }),
  },
};
