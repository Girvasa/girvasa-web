import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SuperAdminConsolePage from "@/app/(dashboard)/platform/admin/page";
import * as usePermissionModule from "@/lib/rbac/usePermission";
import { endpoints } from "@/lib/api/endpoints";
import {
  DEV_APP_VERSIONS,
  DEV_FEATURE_FLAGS,
  DEV_SMS_GATEWAY,
  DEV_PLATFORM_USERS,
  DEV_DELETED_USERS,
  DEV_SOCIETIES_LIFECYCLE,
  DEV_PENDING_APPROVALS,
  DEV_UNRECONCILED_TXNS,
  DEV_BACKGROUND_JOBS,
  DEV_MAINTENANCE_CONFIG,
  DEV_PAYMENT_GATEWAY,
  DEV_SOCIETY_BANK_ACCOUNTS,
  DEV_SUBSCRIPTION_RATES,
  DEV_API_KEY_INTEGRATIONS,
} from "@/lib/api/devMockData";

vi.mock("@/lib/rbac/usePermission");

describe("Super Admin Console Page", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(endpoints.platformAdmin, "getAppVersions").mockResolvedValue(DEV_APP_VERSIONS);
    vi.spyOn(endpoints.platformAdmin, "getFeatureFlags").mockResolvedValue(DEV_FEATURE_FLAGS);
    vi.spyOn(endpoints.platformAdmin, "getSmsConfig").mockResolvedValue(DEV_SMS_GATEWAY);
    vi.spyOn(endpoints.platformAdmin, "getUsers").mockResolvedValue(DEV_PLATFORM_USERS);
    vi.spyOn(endpoints.platformAdmin, "getDeletedUsers").mockResolvedValue(DEV_DELETED_USERS);
    vi.spyOn(endpoints.platformAdmin, "getSocietiesLifecycle").mockResolvedValue(DEV_SOCIETIES_LIFECYCLE);
    vi.spyOn(endpoints.platformAdmin, "getPendingApprovals").mockResolvedValue(DEV_PENDING_APPROVALS);
    vi.spyOn(endpoints.platformAdmin, "getUnreconciledTransactions").mockResolvedValue(DEV_UNRECONCILED_TXNS);
    vi.spyOn(endpoints.platformAdmin, "getBackgroundJobs").mockResolvedValue(DEV_BACKGROUND_JOBS);
    vi.spyOn(endpoints.platformAdmin, "getMaintenanceConfig").mockResolvedValue(DEV_MAINTENANCE_CONFIG);
    vi.spyOn(endpoints.platformAdmin, "getPaymentGatewayConfig").mockResolvedValue(DEV_PAYMENT_GATEWAY);
    vi.spyOn(endpoints.platformAdmin, "getBankAccounts").mockResolvedValue(DEV_SOCIETY_BANK_ACCOUNTS);
    vi.spyOn(endpoints.platformAdmin, "getSubscriptionRates").mockResolvedValue(DEV_SUBSCRIPTION_RATES);
    vi.spyOn(endpoints.platformAdmin, "getApiKeys").mockResolvedValue(DEV_API_KEY_INTEGRATIONS);
    vi.spyOn(endpoints.platformAdmin, "getSubscriptionPaymentRequests").mockResolvedValue([]);
    vi.spyOn(endpoints.platformAdmin, "getAppReleases").mockResolvedValue([]);
    vi.spyOn(endpoints.platformAdmin, "getWhatsAppStatus").mockResolvedValue({
      configured: true,
      instance: "girvasa",
      gatewayStatus: "QR_READY",
      connectedPhone: null,
      hasQr: true,
      storageMode: "postgres",
      lastError: null,
    });
    vi.spyOn(endpoints.platformAdmin, "getWhatsAppQr").mockResolvedValue({
      configured: true,
      instance: "girvasa",
      gatewayStatus: "QR_READY",
      connectedPhone: null,
      hasQr: true,
      qrDataUrl: "data:image/png;base64,MOCK_QR",
      storageMode: "postgres",
      lastError: null,
    });
    vi.spyOn(endpoints.platformAdmin, "resetWhatsAppSession").mockResolvedValue({
      configured: true,
      instance: "girvasa",
      gatewayStatus: "QR_READY",
      connectedPhone: null,
      hasQr: true,
      storageMode: "postgres",
      lastError: null,
    });
  });

  it("should deny access when user is not a Platform Super Admin", () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: false,
      isPlatformAdmin: false,
      isSocietyAdmin: true,
      isAccountant: false,
      isWebAuthorized: true,
      permissions: ["society.view"],
      roles: ["SOCIETY_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(false),
      hasRole: vi.fn().mockReturnValue(false),
      canAccessModule: vi.fn().mockReturnValue(false),
    });

    render(<SuperAdminConsolePage />);
    expect(screen.getByText(/Platform Super Admin authorization required/i)).toBeDefined();
  });

  it("should render Super Admin Control Center when user is Platform Super Admin", async () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    expect(screen.getByText(/Platform Super Admin Control Center/i)).toBeDefined();
    expect(screen.getByText(/God Mode \/ Privileged/i)).toBeDefined();

    // Verify all primary tabs exist
    expect(screen.getByRole("button", { name: /App & Feature Flags/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /SMS & Notifications/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /RBAC & Permissions/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Users & Ghost Mode/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Server Downtime/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Gateways & Banks/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Subscription Rates/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /API Keys/i })).toBeDefined();
  });

  it("should navigate to Deleted Users and provide Undo / Restore functionality", async () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    // Click Deleted Users tab
    const deletedTab = await screen.findByRole("button", { name: /Deleted Users/i });
    fireEvent.click(deletedTab);

    // Verify deleted users banner
    expect(await screen.findByText(/Soft-Deleted Users Repository with Instant Undo Functionality/i)).toBeDefined();
    
    // Verify soft-deleted items render
    expect(await screen.findByText(/Amitabh Verma/i)).toBeDefined();
    expect(screen.getAllByText(/Undo \/ Restore/i).length).toBeGreaterThan(0);
  });

  it("should render Societies Lifecycle and allow freeze/suspend and admin reassignment", async () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    const socTab = await screen.findByRole("button", { name: /Societies/i });
    fireEvent.click(socTab);

    expect(await screen.findByText(/Societies Lifecycle, Operational Freezes & Admin Reassignment/i)).toBeDefined();
    expect(await screen.findByText(/Girvasa Apex Grandeur Society/i)).toBeDefined();
    expect(screen.getAllByText(/Freeze \/ Suspend/i).length).toBeGreaterThan(0);
  });

  it("should render Maker-Checker Dual-Control Approvals and Payment Reconciliation tabs", async () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    // Test Approvals tab
    const approvalsTab = await screen.findByRole("button", { name: /Approvals/i });
    fireEvent.click(approvalsTab);
    expect(await screen.findByText(/Dual-Control \("Four-Eyes"\) Privilege Approval Queue/i)).toBeDefined();

    // Test Reconcile tab
    const reconcileTab = await screen.findByRole("button", { name: /Reconcile/i });
    fireEvent.click(reconcileTab);
    expect(await screen.findByText(/Unreconciled Payment Disputes & Webhook Fallback Reconciliation/i)).toBeDefined();

    // Test Cron Jobs tab
    const jobsTab = await screen.findByRole("button", { name: /Cron Jobs/i });
    fireEvent.click(jobsTab);
    expect(await screen.findByText(/Automated Background Cron Jobs & Scheduling Engine/i)).toBeDefined();
  });

  it("should render WhatsApp Gateway QR pairing and session reset controls in SMS & Notifications tab", async () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    const smsTab = await screen.findByRole("button", { name: /SMS & Notifications/i });
    fireEvent.click(smsTab);

    expect(await screen.findByText(/WhatsApp OTP Gateway Pairing & QR Session/i)).toBeDefined();
    expect(await screen.findByAltText(/WhatsApp Gateway Pairing QR Code/i)).toBeDefined();

    const resetBtn = await screen.findByRole("button", { name: /Reset & Generate New QR/i });
    fireEvent.click(resetBtn);
    await waitFor(() => {
      expect(endpoints.platformAdmin.resetWhatsAppSession).toHaveBeenCalledTimes(1);
    });
  });

  it("should render Maintenance tab safely with null schedule timestamps and save updated maintenance state", async () => {
    vi.spyOn(endpoints.platformAdmin, "getMaintenanceConfig").mockResolvedValue({
      isMaintenanceMode: false,
      scheduledStart: null as any,
      scheduledEnd: null as any,
      title: "Core DB Upgrade",
      bannerMessage: "Temporary maintenance window",
      allowAdminBypass: true,
      affectedServices: [],
    });
    const updateSpy = vi.spyOn(endpoints.platformAdmin, "updateMaintenanceConfig").mockResolvedValue({
      isMaintenanceMode: true,
      scheduledStart: "",
      scheduledEnd: "",
      title: "Core DB Upgrade",
      bannerMessage: "Temporary maintenance window",
      allowAdminBypass: true,
      affectedServices: [],
    });

    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    const maintTab = await screen.findByRole("button", { name: /Maintenance Mode/i });
    fireEvent.click(maintTab);

    expect(await screen.findByText(/Server Downtime & Scheduled Maintenance Window/i)).toBeDefined();
    const saveBtn = await screen.findByRole("button", { name: /Save Downtime Settings/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("should dispatch broadcast notification with PUSH and IN_APP channels and show warning when FCM is unconfigured", async () => {
    const broadcastSpy = vi.spyOn(endpoints.platformAdmin, "broadcastNotification").mockResolvedValue({
      success: true,
      deliveredCount: 15,
      inAppCount: 15,
      pushTargetedDevices: 0,
      pushDeliveredCount: 0,
      fcmConfigured: false,
    } as any);

    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    const sendTrigger = await screen.findByRole("button", { name: /Broadcast Push/i });
    fireEvent.click(sendTrigger);

    fireEvent.change(screen.getByPlaceholderText(/Critical Water Supply Maintenance Notice/i), {
      target: { value: "Scheduled App Update" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Detailed announcement displayed on mobile lock screen/i), {
      target: { value: "Update v1.2 is ready." },
    });

    expect(screen.getByText(/Mobile\/Web Push/i)).toBeDefined();
    expect(screen.getByText(/In-App Feed/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Dispatch Broadcast Now/i }));

    await waitFor(() => {
      expect(broadcastSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Scheduled App Update",
          message: "Update v1.2 is ready.",
          channels: ["PUSH", "IN_APP"],
        })
      );
    });
    expect(await screen.findByText(/Firebase FCM is not configured on backend/i)).toBeDefined();
  });

  it("should render Two-Gate App Releases tab and allow Gate 1 build approval and Gate 2 publish", async () => {
    const gate1Release: any = {
      id: "rel-gate-1",
      environment: "prod",
      versionName: "1.2.0",
      buildNumber: 105,
      gitSha: "a1b2c3d4e5f67890a1b2c3d4e5f67890a1b2c3d4",
      branchName: "main",
      repository: "Girvasa/girvasa-mobile",
      status: "AWAITING_BUILD_APPROVAL",
      updateUrgency: "RECOMMENDED",
      developerReleaseNotes: "- Faster Gate Intercom\n- Fixed UPI receipt sharing",
      releaseNotes: "- Faster Gate Intercom\n- Fixed UPI receipt sharing",
      androidEnabled: true,
      androidStatus: "PENDING",
      iosEnabled: true,
      iosStatus: "PENDING",
      targetScope: "ALL",
      targetAudience: "ALL",
      submittedByActor: "github-actions",
      submittedAt: "2026-12-29T10:00:00Z",
      outdatedDeviceCount: 12,
      createdAt: "2026-12-29T10:00:00Z",
      updatedAt: "2026-12-29T10:00:00Z",
    };
    const gate2Release: any = {
      ...gate1Release,
      id: "rel-gate-2",
      versionName: "1.1.9",
      buildNumber: 104,
      status: "AWAITING_PUBLISH_APPROVAL",
      androidStatus: "SUCCEEDED",
      iosStatus: "SUCCEEDED",
      androidSha256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      outdatedDeviceCount: 27,
    };

    vi.spyOn(endpoints.platformAdmin, "getAppReleases").mockResolvedValue([gate1Release, gate2Release]);
    const approveBuildSpy = vi
      .spyOn(endpoints.platformAdmin, "approveAppReleaseBuild")
      .mockResolvedValue({ ...gate1Release, status: "BUILDING" });
    const publishSpy = vi
      .spyOn(endpoints.platformAdmin, "publishAppRelease")
      .mockResolvedValue({
        release: { ...gate2Release, status: "PUBLISHED" },
        inAppNotificationsCreated: 27,
        pushTargetedDevices: 27,
        pushDeliveredCount: 25,
        fcmConfigured: true,
      });

    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    render(<SuperAdminConsolePage />);

    const appReleasesTab = await screen.findByRole("button", { name: /App Releases/i });
    fireEvent.click(appReleasesTab);

    expect(await screen.findByText(/Two-Gate Production App Release Pipeline/i)).toBeDefined();
    expect(screen.getByText(/v1\.2\.0 \(Build #105\)/i)).toBeDefined();
    expect(screen.getByText(/27 Outdated Device\(s\) Eligible/i)).toBeDefined();

    // Gate 1: Approve & Build
    fireEvent.click(screen.getByRole("button", { name: /Approve & Build Android \+ iOS/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Confirm & Trigger Build/i }));
    await waitFor(() => {
      expect(approveBuildSpy).toHaveBeenCalledWith("rel-gate-1", {
        androidEnabled: true,
        iosEnabled: true,
      });
    });

    // Gate 2: Publish & Notify Outdated Users
    fireEvent.click(screen.getByRole("button", { name: /Approve & Publish to Users/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Publish Release Now/i }));
    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith(
        "rel-gate-2",
        expect.objectContaining({
          notifyUsers: true,
          updateUrgency: "RECOMMENDED",
          targetScope: "ALL",
        })
      );
    });
  });
});
