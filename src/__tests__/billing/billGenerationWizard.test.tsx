import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import BillingPage from "@/app/(dashboard)/billing/page";
import { BillGenerationWizardModal } from "@/components/billing/BillGenerationWizardModal";
import {
  getBillingCollectionInfo,
  suggestNextBillingPeriod,
} from "@/lib/billing/cycleUtils";
import * as usePermissionModule from "@/lib/rbac/usePermission";
import * as TenantContextModule from "@/lib/tenant/TenantContext";
import { endpoints } from "@/lib/api/endpoints";
import {
  BillSummaryResponse,
  BillingPeriodResponse,
  BillingPreviewResponse,
  BillingRunResponse,
  ChargeHeadResponse,
} from "@/types/billing";
import { UnitResponse } from "@/types/structure";

vi.mock("@/lib/rbac/usePermission");
vi.mock("@/lib/tenant/TenantContext");

const sampleUnits: UnitResponse[] = [
  {
    id: "unit-a101",
    societyId: "soc-1",
    buildingId: "bld-1",
    buildingName: "Tower A",
    unitNumber: "A-101",
    floorNumber: 1,
    unitType: "RESIDENTIAL",
    status: "OCCUPIED",
    areaSqft: 1000,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "unit-a102",
    societyId: "soc-1",
    buildingId: "bld-1",
    buildingName: "Tower A",
    unitNumber: "A-102",
    floorNumber: 1,
    unitType: "RESIDENTIAL",
    status: "OCCUPIED",
    areaSqft: 1400,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
];

const sampleChargeHeads: ChargeHeadResponse[] = [
  {
    id: "ch-1",
    societyId: "soc-1",
    code: "MAINT",
    name: "Base Maintenance",
    calculationType: "PER_SQFT",
    rate: 3,
    status: "ACTIVE",
    effectiveFrom: "2026-01-01",
  },
  {
    id: "ch-2",
    societyId: "soc-1",
    code: "SINKING",
    name: "Sinking Fund",
    calculationType: "FIXED_AMOUNT",
    rate: 500,
    status: "ACTIVE",
    effectiveFrom: "2026-01-01",
  },
];

const previewUnit101: BillingPreviewResponse = {
  unitId: "unit-a101",
  unitNumber: "A-101",
  buildingName: "Tower A",
  areaSqft: 1000,
  currency: "INR",
  lineItems: [
    {
      chargeHeadId: "ch-1",
      chargeHeadCode: "MAINT",
      chargeHeadName: "Base Maintenance",
      calculationType: "PER_SQFT",
      quantity: 1000,
      unitRate: 3,
      amount: 3000,
    },
    {
      chargeHeadId: "ch-2",
      chargeHeadCode: "SINKING",
      chargeHeadName: "Sinking Fund",
      calculationType: "FIXED_AMOUNT",
      quantity: 1,
      unitRate: 500,
      amount: 500,
    },
  ],
  totalAmount: 3500,
};

const previewUnit102: BillingPreviewResponse = {
  unitId: "unit-a102",
  unitNumber: "A-102",
  buildingName: "Tower A",
  areaSqft: 1400,
  currency: "INR",
  lineItems: [
    {
      chargeHeadId: "ch-1",
      chargeHeadCode: "MAINT",
      chargeHeadName: "Base Maintenance",
      calculationType: "PER_SQFT",
      quantity: 1400,
      unitRate: 3,
      amount: 4200,
    },
    {
      chargeHeadId: "ch-2",
      chargeHeadCode: "SINKING",
      chargeHeadName: "Sinking Fund",
      calculationType: "FIXED_AMOUNT",
      quantity: 1,
      unitRate: 500,
      amount: 500,
    },
  ],
  totalAmount: 4700,
};

function mockPermissionContext(options: {
  roles: string[];
  permissions: string[];
  canAccessBilling: boolean;
  isSocietyAdmin?: boolean;
  isAccountant?: boolean;
}) {
  vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
    isPlatformSuperAdmin: false,
    isPlatformAdmin: false,
    isSocietyAdmin: Boolean(options.isSocietyAdmin),
    isAccountant: Boolean(options.isAccountant),
    isWebAuthorized: options.canAccessBilling,
    permissions: options.permissions,
    roles: options.roles,
    hasPermission: vi.fn((perm: string) =>
      options.permissions.includes(perm) || options.permissions.includes("*")
    ),
    hasRole: vi.fn((r: string | string[]) => {
      const target = Array.isArray(r) ? r : [r];
      return target.some((item) => options.roles.includes(item));
    }),
    canAccessModule: vi.fn((mod: string) =>
      mod === "billing" ? options.canAccessBilling : false
    ),
  });
}

describe("Web Bill Generation Wizard", () => {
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
        membershipId: "mem-1",
        membershipStatus: "ACTIVE",
        roles: ["ACCOUNTANT"],
        permissions: ["billing.view", "billing.create"],
        isPlatformAdmin: false,
      },
      activeSocietyId: "soc-1",
      isLoadingTenant: false,
      switchSociety: vi.fn(),
      refreshTenant: vi.fn(),
    });
  });

  it("enforces billing RBAC: denies unauthorized users, hides wizard for view-only committee members, and enables for billing.create", async () => {
    const getBillsSpy = vi.spyOn(endpoints.billing, "getBills").mockResolvedValue([]);
    vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([]);
    vi.spyOn(endpoints.billing, "getChargeHeads").mockResolvedValue(sampleChargeHeads);
    vi.spyOn(endpoints.billing, "getBillingRuns").mockResolvedValue([]);

    // 1. Unauthorized resident
    mockPermissionContext({
      roles: ["RESIDENT"],
      permissions: [],
      canAccessBilling: false,
    });
    const { unmount } = render(<BillingPage />);
    expect(screen.getByText(/Access Restricted \(403\)/i)).toBeDefined();
    expect(getBillsSpy).not.toHaveBeenCalled();
    unmount();

    // 2. Committee member with view/approve access only (no billing.create)
    mockPermissionContext({
      roles: ["COMMITTEE_MEMBER"],
      permissions: ["billing.view", "billing.approve"],
      canAccessBilling: true,
      isSocietyAdmin: true,
    });
    const { unmount: unmountCommittee } = render(<BillingPage />);
    await waitFor(() => {
      expect(getBillsSpy).toHaveBeenCalled();
    });
    expect(screen.queryByRole("button", { name: /\+ Run Bill Generation Wizard/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Open Wizard/i })).toBeNull();
    expect(screen.getByText(/Base Maintenance/i)).toBeDefined();
    expect(screen.queryByText(/November 2026 Invoicing/i)).toBeNull();
    unmountCommittee();

    // 3. Accountant with billing.create
    mockPermissionContext({
      roles: ["ACCOUNTANT"],
      permissions: ["billing.view", "billing.create"],
      canAccessBilling: true,
      isAccountant: true,
    });
    render(<BillingPage />);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /\+ Run Bill Generation Wizard/i })
      ).toBeDefined();
    });
    expect(screen.getByRole("button", { name: /Open Wizard/i })).toBeDefined();
  });

  it("creates and opens a billing period, previews unit calculations, generates bills, and refreshes the ledger", async () => {
    mockPermissionContext({
      roles: ["ACCOUNTANT"],
      permissions: ["billing.view", "billing.create"],
      canAccessBilling: true,
      isAccountant: true,
    });

    const upcomingPeriod: BillingPeriodResponse = {
      id: "bp-dec",
      societyId: "soc-1",
      name: "December 2026",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      dueDate: "2026-12-15",
      status: "UPCOMING",
      version: 0,
    };

    const openedPeriod: BillingPeriodResponse = {
      ...upcomingPeriod,
      status: "OPEN",
      version: 1,
    };

    const generatedRun: BillingRunResponse = {
      id: "run-dec",
      societyId: "soc-1",
      billingPeriodId: "bp-dec",
      billingPeriodName: "December 2026",
      runNumber: "RUN-2026-12-01",
      status: "COMPLETED",
      totalUnits: 2,
      eligibleUnits: 2,
      generatedBills: 2,
      skippedUnits: 0,
      failedUnits: 0,
      totalAmount: 8200,
      createdAt: "2026-12-01T10:00:00Z",
    };

    const generatedBillsList: BillSummaryResponse[] = [
      {
        id: "bill-101",
        societyId: "soc-1",
        unitId: "unit-a101",
        unitNumber: "A-101",
        buildingName: "Tower A",
        billNumber: "BILL-DEC-101",
        billingPeriodId: "bp-dec",
        billingPeriodName: "December 2026",
        subtotal: 3500,
        taxAmount: 0,
        totalAmount: 3500,
        paidAmount: 0,
        outstandingAmount: 3500,
        dueDate: "2026-12-15",
        status: "GENERATED",
        createdAt: "2026-12-01T10:00:00Z",
      },
    ];

    let periodsState: BillingPeriodResponse[] = [];
    let billsState: BillSummaryResponse[] = [];
    let runsState: BillingRunResponse[] = [];

    vi.spyOn(endpoints.billing, "getBills").mockImplementation(async () => billsState);
    vi.spyOn(endpoints.billing, "getBillingPeriods").mockImplementation(async () => periodsState);
    vi.spyOn(endpoints.billing, "getChargeHeads").mockResolvedValue(sampleChargeHeads);
    vi.spyOn(endpoints.billing, "getBillingRuns").mockImplementation(async () => runsState);
    vi.spyOn(endpoints.structure, "getUnits").mockResolvedValue(sampleUnits as any);

    const createPeriodSpy = vi
      .spyOn(endpoints.billing, "createBillingPeriod")
      .mockImplementation(async () => {
        periodsState = [upcomingPeriod];
        return upcomingPeriod;
      });
    const updatePeriodSpy = vi
      .spyOn(endpoints.billing, "updateBillingPeriod")
      .mockImplementation(async () => {
        periodsState = [openedPeriod];
        return openedPeriod;
      });
    const previewSpy = vi
      .spyOn(endpoints.billing, "previewCalculation")
      .mockImplementation(async (unitId) =>
        unitId === "unit-a102" ? previewUnit102 : previewUnit101
      );
    const generateSpy = vi
      .spyOn(endpoints.billing, "generateBills")
      .mockImplementation(async () => {
        billsState = generatedBillsList;
        runsState = [generatedRun];
        return generatedRun;
      });

    render(<BillingPage />);

    await waitFor(() => {
      expect(screen.getByText(/No Active Billing Cycle/i)).toBeDefined();
    });

    // Open wizard from header CTA
    fireEvent.click(screen.getByRole("button", { name: /\+ Run Bill Generation Wizard/i }));

    await waitFor(() => {
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByRole("heading", { name: /Bill Generation Wizard/i })).toBeDefined();
      expect(within(dialog).getByLabelText(/Period Name/i)).toBeDefined();
    });

    const dialog = screen.getByRole("dialog");

    // Create & Open Period
    fireEvent.change(within(dialog).getByLabelText(/Period Name/i), {
      target: { value: "December 2026" },
    });
    fireEvent.change(within(dialog).getByLabelText(/Start Date/i), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(within(dialog).getByLabelText(/End Date/i), {
      target: { value: "2026-12-31" },
    });
    fireEvent.change(within(dialog).getByLabelText(/Payment Due Date/i), {
      target: { value: "2026-12-15" },
    });

    fireEvent.click(within(dialog).getByRole("button", { name: /Create & Open Period/i }));

    await waitFor(() => {
      expect(createPeriodSpy).toHaveBeenCalledWith({
        name: "December 2026",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
        dueDate: "2026-12-15",
      });
      expect(updatePeriodSpy).toHaveBeenCalledWith("bp-dec", {
        status: "OPEN",
        version: 0,
      });
    });

    // Proceed to Step 2: Calculation Preview
    fireEvent.click(within(dialog).getByRole("button", { name: /Next: Preview Calculation/i }));

    await waitFor(() => {
      expect(previewSpy).toHaveBeenCalledWith("unit-a101", ["ch-1", "ch-2"]);
      expect(within(dialog).getByText(/Unit Tower A - A-101/i)).toBeDefined();
      expect(within(dialog).getByText(/Projected Unit Total/i)).toBeDefined();
    });

    // Switch preview unit to A-102
    fireEvent.change(
      within(dialog).getByLabelText(/Sample Unit for Deterministic Server Preview/i),
      {
        target: { value: "unit-a102" },
      }
    );

    await waitFor(() => {
      expect(previewSpy).toHaveBeenCalledWith("unit-a102", ["ch-1", "ch-2"]);
      expect(within(dialog).getByText(/Unit Tower A - A-102/i)).toBeDefined();
    });

    // Proceed to Step 3: Execute Bill Generation
    fireEvent.click(within(dialog).getByRole("button", { name: /Next: Review & Generate/i }));

    await waitFor(() => {
      expect(within(dialog).getByText(/Confirm Batch Bill Generation Run/i)).toBeDefined();
      expect(within(dialog).getByText(/2 Flats/i)).toBeDefined();
    });

    fireEvent.click(within(dialog).getByRole("button", { name: /Generate Bills Now/i }));

    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledWith("bp-dec");
      expect(within(dialog).getByText(/Billing Run RUN-2026-12-01/i)).toBeDefined();
      expect(within(dialog).getByText("COMPLETED")).toBeDefined();
    });

    // Finish wizard and verify ledger & banner refreshed
    fireEvent.click(within(dialog).getByRole("button", { name: /^Done$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Active Cycle: December 2026/i)).toBeDefined();
      expect(screen.getByText(/2 Bills Generated • 0 Failed/i)).toBeDefined();
      expect(screen.getByText("A-101")).toBeDefined();
      expect(screen.getByText("BILL-DEC-101")).toBeDefined();
    });
  });

  it("opens an UPCOMING period automatically and surfaces preview/generation errors without losing state", async () => {
    const upcomingJanuary: BillingPeriodResponse = {
      id: "bp-jan",
      societyId: "soc-1",
      name: "January 2027",
      periodStart: "2027-01-01",
      periodEnd: "2027-01-31",
      dueDate: "2027-01-15",
      status: "UPCOMING",
      version: 2,
    };

    vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([upcomingJanuary]);
    vi.spyOn(endpoints.billing, "getChargeHeads").mockResolvedValue(sampleChargeHeads);
    vi.spyOn(endpoints.structure, "getUnits").mockResolvedValue(sampleUnits as any);

    const openSpy = vi
      .spyOn(endpoints.billing, "updateBillingPeriod")
      .mockResolvedValue({ ...upcomingJanuary, status: "OPEN", version: 3 });

    vi.spyOn(endpoints.billing, "previewCalculation").mockRejectedValue({
      detail: "Unit area in sq. ft. is required for PER_SQFT charge head",
    });

    vi.spyOn(endpoints.billing, "generateBills").mockRejectedValue({
      detail: "Billing period is locked by another active run",
    });

    const onBillsGenerated = vi.fn();
    const onClose = vi.fn();

    render(
      <BillGenerationWizardModal
        isOpen={true}
        onClose={onClose}
        onBillsGenerated={onBillsGenerated}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/January 2027/i)).toBeDefined();
    });

    const modal = screen.getByRole("dialog");
    fireEvent.click(within(modal).getByRole("button", { name: /Open Period & Preview/i }));

    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith("bp-jan", {
        status: "OPEN",
        version: 2,
      });
      expect(
        screen.getByText(/Unit area in sq\. ft\. is required for PER_SQFT charge head/i)
      ).toBeDefined();
    });

    // Advance to Step 3 and trigger batch run failure
    fireEvent.click(within(modal).getByRole("button", { name: /Next: Review & Generate/i }));
    fireEvent.click(within(modal).getByRole("button", { name: /Generate Bills Now/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Billing period is locked by another active run/i)
      ).toBeDefined();
    });

    expect(onBillsGenerated).not.toHaveBeenCalled();
    expect(within(modal).getByRole("button", { name: /Generate Bills Now/i })).toBeDefined();
  });

  it("defaults empty period suggestion to previous completed month and displays postpaid collection cycle", async () => {
    mockPermissionContext({
      roles: ["ACCOUNTANT"],
      permissions: ["billing.view", "billing.create"],
      canAccessBilling: true,
      isAccountant: true,
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T10:00:00Z"));
    try {
      expect(suggestNextBillingPeriod([], new Date("2026-12-03T10:00:00Z"))).toEqual({
        name: "November 2026",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        dueDate: "2026-12-15",
      });

      const novemberPostpaid: BillingPeriodResponse = {
        id: "bp-nov",
        societyId: "soc-1",
        name: "November 2026",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        dueDate: "2026-12-15",
        status: "OPEN",
        version: 1,
      };
      expect(getBillingCollectionInfo(novemberPostpaid).cycleHeadline).toBe(
        "Collection Cycle: December 2026 (Bill for November 2026)"
      );

      // 1. When no periods exist in December 2026, wizard prefills November 2026 with due date 2026-12-15
      vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([]);
      vi.spyOn(endpoints.billing, "getChargeHeads").mockResolvedValue(sampleChargeHeads);
      vi.spyOn(endpoints.structure, "getUnits").mockResolvedValue(sampleUnits as any);

      const { unmount: unmountWizard } = render(
        <BillGenerationWizardModal
          isOpen={true}
          onClose={vi.fn()}
          onBillsGenerated={vi.fn()}
        />
      );

      await waitFor(() => {
        const dialog = screen.getByRole("dialog");
        expect(
          (within(dialog).getByLabelText(/Period Name/i) as HTMLInputElement).value
        ).toBe("November 2026");
      });

      const dialog = screen.getByRole("dialog");
      expect((within(dialog).getByLabelText(/Start Date/i) as HTMLInputElement).value).toBe(
        "2026-11-01"
      );
      expect((within(dialog).getByLabelText(/End Date/i) as HTMLInputElement).value).toBe(
        "2026-11-30"
      );
      expect(
        (within(dialog).getByLabelText(/Payment Due Date/i) as HTMLInputElement).value
      ).toBe("2026-12-15");
      unmountWizard();

      // 2. When November 2026 period (due Dec 15) is OPEN, banner shows December 2026 Collection Cycle
      vi.spyOn(endpoints.billing, "getBills").mockResolvedValue([]);
      vi.spyOn(endpoints.billing, "getBillingPeriods").mockResolvedValue([novemberPostpaid]);
      vi.spyOn(endpoints.billing, "getBillingRuns").mockResolvedValue([]);

      render(<BillingPage />);

      await waitFor(() => {
        expect(
          screen.getByText(/Collection Cycle: December 2026 \(Bill for November 2026\)/i)
        ).toBeDefined();
      });
      expect(
        screen.getByText(/Service Period: 01 Nov 2026 – 30 Nov 2026 • Due Date: 15 Dec 2026/i)
      ).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
