import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SettingsPage from "@/app/(dashboard)/settings/page";
import BillingPage from "@/app/(dashboard)/billing/page";
import { endpoints } from "@/lib/api/endpoints";

const mockUseTenant = vi.fn();
const mockUsePermission = vi.fn();

vi.mock("@/lib/tenant/TenantContext", () => ({
  useTenant: () => mockUseTenant(),
}));

vi.mock("@/lib/rbac/usePermission", () => ({
  usePermission: () => mockUsePermission(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/settings",
  useSearchParams: () => new URLSearchParams(),
}));

describe("Admin Overdue Late Fee Policy & Billing Display", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseTenant.mockReturnValue({
      activeSocietyId: "soc-1",
      currentSociety: {
        societyId: "soc-1",
        societyName: "Sunrise Residency",
        societyCode: "SUN01",
        roles: ["SOCIETY_ADMIN"],
        permissions: ["society.config.edit", "billing.view", "billing.create", "billing.edit"],
      },
    });
  });

  it("loads and allows Society Admin to update overdue late-fee percentage & grace days", async () => {
    mockUsePermission.mockReturnValue({
      canAccessModule: () => true,
      hasPermission: (p: string) => p === "society.config.edit",
      isPlatformSuperAdmin: false,
    });

    vi.spyOn(endpoints.billing, "getChargeHeads").mockResolvedValue([
      {
        id: "ch-1",
        societyId: "soc-1",
        code: "BASE_MAINTENANCE",
        name: "Monthly Flat Maintenance",
        calculationType: "FIXED_AMOUNT",
        rate: 2000,
        status: "ACTIVE",
        effectiveFrom: "2026-01-01",
        isMandatory: true,
      },
    ]);
    vi.spyOn(endpoints.billing, "updateChargeHead").mockResolvedValue({} as any);
    vi.spyOn(endpoints.subscription, "getCurrentSubscription").mockResolvedValue({ status: "ACTIVE" } as any);
    vi.spyOn(endpoints.subscription, "getPublicPlans").mockResolvedValue([]);
    vi.spyOn(endpoints.settings, "listByCategory").mockResolvedValue([
      { key: "billing.late_fee_enabled", value: "true", valueType: "BOOLEAN", category: "BILLING", isEditable: true, isOverridden: false },
      { key: "billing.late_fee_percentage", value: "10.00", valueType: "DECIMAL", category: "BILLING", isEditable: true, isOverridden: false },
      { key: "billing.late_fee_grace_days", value: "0", valueType: "INTEGER", category: "BILLING", isEditable: true, isOverridden: false },
      { key: "billing.overdue_reminder_enabled", value: "true", valueType: "BOOLEAN", category: "BILLING", isEditable: true, isOverridden: false },
    ]);
    const updateSpy = vi.spyOn(endpoints.settings, "updateConfiguration").mockResolvedValue({
      key: "billing.late_fee_percentage",
      value: "12.50",
      valueType: "DECIMAL",
      category: "BILLING",
      isEditable: true,
      isOverridden: true,
    });

    render(<SettingsPage />);

    const billingTab = screen.getByRole("button", { name: /Billing & Reserve Formulas/i });
    fireEvent.click(billingTab);

    const pctInput = (await screen.findByPlaceholderText("10.00")) as HTMLInputElement;
    await waitFor(() => expect(pctInput.value).toBe("10.00"));

    fireEvent.change(pctInput, { target: { value: "12.50" } });
    fireEvent.click(screen.getByRole("button", { name: /Commit Settings/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith("billing.late_fee_percentage", "12.50");
      expect(updateSpy).toHaveBeenCalledWith("billing.late_fee_grace_days", "0");
    });
  });

  it("locks overdue percentage field when user lacks society.config.edit permission", async () => {
    mockUsePermission.mockReturnValue({
      canAccessModule: () => true,
      hasPermission: () => false,
      isPlatformSuperAdmin: false,
    });

    vi.spyOn(endpoints.billing, "getChargeHeads").mockResolvedValue([]);
    vi.spyOn(endpoints.subscription, "getCurrentSubscription").mockResolvedValue({ status: "ACTIVE" } as any);
    vi.spyOn(endpoints.subscription, "getPublicPlans").mockResolvedValue([]);
    vi.spyOn(endpoints.settings, "listByCategory").mockResolvedValue([]);

    render(<SettingsPage />);
    fireEvent.click(screen.getByRole("button", { name: /Billing & Reserve Formulas/i }));

    const pctInput = (await screen.findByPlaceholderText("10.00")) as HTMLInputElement;
    expect(pctInput.disabled).toBe(true);
    expect(screen.getByText(/Only Society Admin can update overdue penalty rates/i)).toBeDefined();
  });

  it("displays OVERDUE late fee row and allows Admin/Accountant waiver on Billing page", async () => {
    mockUsePermission.mockReturnValue({
      canAccessModule: () => true,
      hasPermission: (p: string) => ["billing.view", "billing.edit"].includes(p),
      isPlatformSuperAdmin: false,
    });

    vi.spyOn(endpoints.billing, "getBills").mockResolvedValue([
      {
        id: "bill-1",
        societyId: "soc-1",
        unitId: "u-1",
        unitNumber: "A-101",
        buildingName: "Wing A",
        billNumber: "SOC-2026-001",
        billingPeriodId: "bp-1",
        billingPeriodName: "December 2026",
        subtotal: 3500,
        lateFee: 350,
        lateFeeRateApplied: 10,
        totalAmount: 3850,
        paidAmount: 0,
        outstandingAmount: 3850,
        dueDate: "2026-12-10",
        status: "OVERDUE",
        overdue: true,
        daysOverdue: 7,
        createdAt: "2026-12-01T00:00:00Z",
      },
    ]);
    vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([]);
    vi.spyOn(endpoints.billing, "getChargeHeads").mockResolvedValue([]);
    vi.spyOn(endpoints.billing, "getBillingRuns").mockResolvedValue([]);
    vi.spyOn(endpoints.settings, "listByCategory").mockResolvedValue([
      { key: "billing.late_fee_percentage", value: "10.00", valueType: "DECIMAL", category: "BILLING", isEditable: true, isOverridden: false },
      { key: "billing.late_fee_grace_days", value: "0", valueType: "INTEGER", category: "BILLING", isEditable: true, isOverridden: false },
    ]);

    render(<BillingPage />);

    expect(await screen.findByText(/\+ Late Fee ₹350/i)).toBeDefined();
    expect(screen.getByText(/10\.00% Overdue Policy/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /Waive Fee/i })).toBeDefined();
  });
});
