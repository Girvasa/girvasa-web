import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import MyDuesPage from "@/app/(dashboard)/my-dues/page";
import { Sidebar } from "@/components/layout/Sidebar";
import * as usePermissionModule from "@/lib/rbac/usePermission";
import * as TenantContextModule from "@/lib/tenant/TenantContext";
import { endpoints } from "@/lib/api/endpoints";
import { MyBillingAccountResponse } from "@/types/billing";
import { PaymentOrderResult, PaymentSummaryResponse } from "@/types/payment";

vi.mock("@/lib/rbac/usePermission");
vi.mock("@/lib/tenant/TenantContext");
vi.mock("next/navigation", () => ({
  usePathname: () => "/my-dues",
}));

function mockSingleRoleOfficer(role: "ACCOUNTANT" | "SOCIETY_ADMIN") {
  vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
    isPlatformSuperAdmin: false,
    isPlatformAdmin: false,
    isSocietyAdmin: role === "SOCIETY_ADMIN",
    isAccountant: role === "ACCOUNTANT",
    isWebAuthorized: true,
    permissions: ["billing.view", "payment.view", "payment.create", "payment.initiate"],
    roles: [role],
    hasPermission: vi.fn((perm: string) =>
      ["billing.view", "payment.view", "payment.create", "payment.initiate"].includes(perm)
    ),
    hasRole: vi.fn((r: string | string[]) =>
      Array.isArray(r) ? r.includes(role) : r === role
    ),
    canAccessModule: vi.fn((mod: string) =>
      ["dashboard", "my_dues", "billing", "payments", "residents"].includes(mod)
    ),
  });
}

describe("Web My Flat & Dues (Single-Role Admin & Accountant)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();

    vi.spyOn(TenantContextModule, "useTenant").mockReturnValue({
      societies: [],
      currentSociety: {
        societyId: "soc-1",
        societyCode: "EMR-001",
        societyName: "Emerald Heights",
        status: "ACTIVE",
        membershipId: "mem-acc",
        membershipStatus: "ACTIVE",
        roles: ["ACCOUNTANT"],
        permissions: ["billing.view", "payment.view", "payment.create", "payment.initiate"],
        isPlatformAdmin: false,
      },
      activeSocietyId: "soc-1",
      isLoadingTenant: false,
      switchSociety: vi.fn(),
      refreshTenant: vi.fn(),
    });
  });

  it("shows My Flat & Dues in Sidebar and lets single-role ACCOUNTANT view & pay own flat A-301", async () => {
    mockSingleRoleOfficer("ACCOUNTANT");

    const accountResp: MyBillingAccountResponse = {
      unitId: "unit-a301",
      unitName: "Tower A - A-301",
      accountNumber: "ACC-TOWERA-A301",
      currentDue: 3500,
      advanceBalance: 0,
      invoices: [
        {
          id: "inv-301",
          invoiceNumber: "EMR-2026-0003",
          billingPeriod: "November 2026",
          dueDate: "2026-12-15",
          totalAmount: 3500,
          paidAmount: 0,
          outstandingAmount: 3500,
          status: "GENERATED",
          lineItems: [{ title: "Standard Maintenance Charge", amount: 3500 }],
        },
      ],
      units: [
        {
          unitId: "unit-a301",
          unitNumber: "A-301",
          unitName: "Tower A - A-301",
          accountNumber: "ACC-TOWERA-A301",
          currentDue: 3500,
          advanceBalance: 0,
        },
      ],
    };

    const getMyAccountSpy = vi
      .spyOn(endpoints.billing, "getMyAccount")
      .mockResolvedValue(accountResp);
    vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([
      {
        id: "bp-nov",
        societyId: "soc-1",
        name: "November 2026",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        dueDate: "2026-12-15",
        status: "OPEN",
        version: 1,
      },
    ]);
    const getOwnPaymentsSpy = vi
      .spyOn(endpoints.payments, "getPayments")
      .mockResolvedValue([]);

    const orderResult: PaymentOrderResult = {
      orderId: "ord-301",
      gatewayName: "DIRECT_UPI",
      externalOrderId: "ext-301",
      orderReference: "ORD-2026-0301",
      checkoutUrl: "",
      amount: 3500,
      currency: "INR",
      payeeUpiId: "emerald@sbi",
      payeeName: "Emerald Heights CHS",
      bankName: "HDFC Bank",
      bankAccountNumber: "50100998879012",
      ifscCode: "HDFC0001122",
    };

    const createOrderSpy = vi
      .spyOn(endpoints.payments, "createOrder")
      .mockResolvedValue(orderResult);

    const submittedPayment: PaymentSummaryResponse = {
      id: "pay-301",
      societyId: "soc-1",
      paymentNumber: "PAY-2026-0301",
      unitId: "unit-a301",
      unitNumber: "A-301",
      amount: 3500,
      unallocatedAmount: 3500,
      status: "PENDING",
      paymentMethod: "UPI",
      transactionReference: "601234567890",
      paidAt: "2026-12-03",
      createdAt: "2026-12-03T12:00:00Z",
    };

    const submitUtrSpy = vi
      .spyOn(endpoints.payments, "submitOrderUtr")
      .mockResolvedValue({ ...submittedPayment, allocations: [] });

    render(
      <>
        <Sidebar isOpen={true} onClose={vi.fn()} />
        <MyDuesPage />
      </>
    );

    expect(screen.getByRole("link", { name: /My Flat & Dues/i })).toBeDefined();

    await waitFor(() => {
      expect(getMyAccountSpy).toHaveBeenCalledWith(undefined);
      expect(getOwnPaymentsSpy).toHaveBeenCalledWith({ ownOnly: true });
      expect(screen.getByText("Tower A - A-301")).toBeDefined();
      expect(screen.getByText("EMR-2026-0003")).toBeDefined();
      expect(screen.getByText(/December 2026 \(For November 2026\)/i)).toBeDefined();
    });

    // Click Pay Maintenance CTA
    fireEvent.click(screen.getByRole("button", { name: /Pay Maintenance/i }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText(/Amount to Pay/i)).toBeDefined();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /Get Society UPI \/ Bank Details/i })
    );

    await waitFor(() => {
      expect(createOrderSpy).toHaveBeenCalledWith({
        unitId: "unit-a301",
        amount: 3500,
        gatewayName: "DIRECT_UPI",
        description: "Monthly Maintenance - Tower A - A-301",
      });
      expect(within(dialog).getByText("emerald@sbi")).toBeDefined();
    });

    fireEvent.change(within(dialog).getByLabelText(/12-Digit UPI RRN/i), {
      target: { value: "601234567890" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: /Submit UTR for Verification/i }));

    await waitFor(() => {
      expect(submitUtrSpy).toHaveBeenCalledWith("ord-301", {
        utrNumber: "601234567890",
        paymentMethod: "UPI",
        notes: "Own flat payment (Tower A - A-301)",
      });
      expect(screen.getByText(/UTR 601234567890 submitted in PENDING verification state/i)).toBeDefined();
    });
  });

  it("supports multi-unit Society Admin switching flats and shows clean zero-state for flat-less external CA", async () => {
    mockSingleRoleOfficer("SOCIETY_ADMIN");

    const multiUnitA201: MyBillingAccountResponse = {
      unitId: "unit-a201",
      unitName: "Tower A - A-201",
      accountNumber: "ACC-A201",
      currentDue: 4200,
      advanceBalance: 0,
      invoices: [],
      units: [
        {
          unitId: "unit-a201",
          unitNumber: "A-201",
          unitName: "Tower A - A-201",
          accountNumber: "ACC-A201",
          currentDue: 4200,
          advanceBalance: 0,
        },
        {
          unitId: "unit-b201",
          unitNumber: "B-201",
          unitName: "Tower B - B-201",
          accountNumber: "ACC-B201",
          currentDue: 5100,
          advanceBalance: 0,
        },
      ],
    };

    const multiUnitB201: MyBillingAccountResponse = {
      ...multiUnitA201,
      unitId: "unit-b201",
      unitName: "Tower B - B-201",
      accountNumber: "ACC-B201",
      currentDue: 5100,
    };

    const getMyAccountSpy = vi
      .spyOn(endpoints.billing, "getMyAccount")
      .mockImplementation(async (uid?: string) =>
        uid === "unit-b201" ? multiUnitB201 : multiUnitA201
      );
    vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([]);
    vi.spyOn(endpoints.payments, "getPayments").mockResolvedValue([]);

    const { unmount } = render(<MyDuesPage />);

    await waitFor(() => {
      expect(screen.getByText(/ACC-A201/)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /Tower B - B-201/i }));

    await waitFor(() => {
      expect(getMyAccountSpy).toHaveBeenCalledWith("unit-b201");
      expect(screen.getByText(/ACC-B201/)).toBeDefined();
    });
    unmount();

    // External non-resident Accountant with no unit
    mockSingleRoleOfficer("ACCOUNTANT");
    vi.spyOn(endpoints.billing, "getMyAccount").mockResolvedValue({
      unitId: "",
      unitName: "No Unit Assigned",
      currentDue: 0,
      advanceBalance: 0,
      invoices: [],
      units: [],
    });

    render(<MyDuesPage />);

    await waitFor(() => {
      expect(screen.getByText(/No Flat Linked to Your Profile Yet/i)).toBeDefined();
    });
  });
});
