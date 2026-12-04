import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PaymentsPage from "@/app/(dashboard)/payments/page";
import MyDuesPage from "@/app/(dashboard)/my-dues/page";
import * as usePermissionModule from "@/lib/rbac/usePermission";
import * as TenantContextModule from "@/lib/tenant/TenantContext";
import { endpoints } from "@/lib/api/endpoints";

vi.mock("@/lib/rbac/usePermission");
vi.mock("@/lib/tenant/TenantContext");
vi.mock("@/components/subscription/SubscriptionCheckoutPanel", () => ({
  SubscriptionCheckoutPanel: () => <div data-testid="mock-subscription-panel" />,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/payments",
}));

describe("Payments & My-Dues DTO Alignment + Null-Safe Filtering", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();

    vi.spyOn(TenantContextModule, "useTenant").mockReturnValue({
      societies: [],
      currentSociety: {
        societyId: "soc-1",
        societyCode: "EMH-01",
        societyName: "Emerald Heights",
        status: "ACTIVE",
        membershipId: "mem-1",
        membershipStatus: "ACTIVE",
        roles: ["ACCOUNTANT"],
        permissions: ["billing.view", "payment.view", "payment.create", "payment.allocate", "society.configure"],
        isPlatformAdmin: false,
      },
      activeSocietyId: "soc-1",
      isLoadingTenant: false,
      switchSociety: vi.fn(),
      refreshTenant: vi.fn(),
    });

    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: false,
      isPlatformAdmin: false,
      isSocietyAdmin: false,
      isAccountant: true,
      isWebAuthorized: true,
      permissions: ["billing.view", "payment.view", "payment.create", "payment.allocate", "society.configure"],
      roles: ["ACCOUNTANT"],
      hasPermission: vi.fn(() => true),
      hasRole: vi.fn((r: string | string[]) => (Array.isArray(r) ? r.includes("ACCOUNTANT") : r === "ACCOUNTANT")),
      canAccessModule: vi.fn(() => true),
    });
  });

  it("renders PaymentsPage without crashing when live backend returns paymentReference / externalReference / paymentDate (and undefined paymentNumber)", async () => {
    const backendPayload: any[] = [
      {
        id: "pay-1",
        societyId: "soc-1",
        unitId: "unit-1",
        unitNumber: "A-402",
        unitBillingAccountId: "acc-1",
        accountNumber: "EMH-A-402",
        paymentReference: "PAY-2026-0412",
        externalReference: "433910293847",
        amount: 2450,
        allocatedAmount: 0,
        unallocatedAmount: 2450,
        currency: "INR",
        paymentMethod: "UPI",
        status: "PENDING",
        paymentDate: "2026-12-04",
        createdAt: "2026-12-04T10:00:00Z",
      },
      {
        id: "pay-2-fallback-ref",
        societyId: "soc-1",
        amount: 1000,
        unallocatedAmount: 0,
        paymentMethod: "CASH",
        status: "SUCCESS",
        createdAt: "2026-12-03T10:00:00Z",
      },
    ];

    vi.spyOn(endpoints.payments, "getPayments").mockResolvedValue(backendPayload as any);
    vi.spyOn(endpoints.structure, "getUnits").mockResolvedValue([]);
    vi.spyOn(endpoints.payments, "getSocietyGatewayConfig").mockResolvedValue({
      id: "gw-1",
      societyId: "soc-1",
      gatewayProvider: "DIRECT_UPI",
      upiId: "emerald@sbi",
      kycStatus: "VERIFIED",
      isActive: true,
    });
    const verifySpy = vi
      .spyOn(endpoints.payments, "verifyPayment")
      .mockResolvedValue({
        ...backendPayload[0],
        status: "SUCCESS",
        allocatedAmount: 2450,
        unallocatedAmount: 0,
      } as any);

    render(<PaymentsPage />);

    await waitFor(() => {
      expect(screen.getByText("PAY-2026-0412")).toBeInTheDocument();
      expect(screen.getByText("433910293847")).toBeInTheDocument();
      expect(screen.getByText("pay-2-fa")).toBeInTheDocument();
    });

    // Filtering should work without throwing even on sparse rows
    const filterInput = screen.getByPlaceholderText("Filter by voucher #, reference, flat...");
    fireEvent.change(filterInput, { target: { value: "433910293847" } });
    expect(screen.getByText("PAY-2026-0412")).toBeInTheDocument();
    expect(screen.queryByText("pay-2-fa")).not.toBeInTheDocument();

    fireEvent.change(filterInput, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify UTR/i }));
    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledWith("pay-1");
      expect(
        screen.getByText(/Verified UTR \(433910293847\)\. Payment marked SUCCESS/i)
      ).toBeInTheDocument();
    });
  });

  it("displays paymentReference, externalReference, and paymentDate on MyDuesPage payment history", async () => {
    vi.spyOn(endpoints.billing, "getMyAccount").mockResolvedValue({
      unitId: "unit-1",
      unitName: "Tower A - 402",
      accountNumber: "EMH-A-402",
      currentDue: 2450,
      advanceBalance: 0,
      invoices: [],
      units: [],
    } as any);
    vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([]);
    vi.spyOn(endpoints.payments, "getPayments").mockResolvedValue([
      {
        id: "pay-1",
        societyId: "soc-1",
        paymentReference: "PAY-2026-0500",
        externalReference: "555123999000",
        amount: 2450,
        unallocatedAmount: 2450,
        paymentMethod: "UPI",
        status: "PENDING",
        paymentDate: "2026-12-04",
        createdAt: "2026-12-04T11:00:00Z",
      } as any,
    ]);

    render(<MyDuesPage />);

    await waitFor(() => {
      expect(screen.getByText("PAY-2026-0500")).toBeInTheDocument();
      expect(screen.getByText("555123999000")).toBeInTheDocument();
    });
  });
});

