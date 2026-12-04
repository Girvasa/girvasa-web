import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import UnitsPage from "@/app/(dashboard)/units/page";
import BuildingsRedirectPage from "@/app/(dashboard)/buildings/page";
import { Sidebar } from "@/components/layout/Sidebar";
import { endpoints } from "@/lib/api/endpoints";
import * as TenantContextModule from "@/lib/tenant/TenantContext";
import * as PermissionModule from "@/lib/rbac/usePermission";
import { BuildingResponse, UnitResponse, WingResponse } from "@/types/structure";

const mockRedirect = vi.fn();
const mockPathname = vi.fn(() => "/units");
let mockSearchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock("@/lib/tenant/TenantContext");
vi.mock("@/lib/rbac/usePermission");

const SAMPLE_BUILDINGS: BuildingResponse[] = [
  {
    id: "bld-1",
    societyId: "soc-1",
    name: "Tower A",
    code: "TWR-A",
    totalFloors: 7,
    numberOfFloors: 7,
    status: "ACTIVE",
    createdAt: "2026-12-01T00:00:00Z",
  },
];

const SAMPLE_UNITS: UnitResponse[] = [
  {
    id: "unit-402",
    societyId: "soc-1",
    buildingId: "bld-1",
    buildingName: "Tower A",
    buildingCode: "TWR-A",
    wingName: "East Wing",
    unitNumber: "A-402",
    floorNumber: 4,
    unitType: "RESIDENTIAL",
    status: "OCCUPIED",
    areaSqft: 1250,
    configuration: "3BHK",
    createdAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "unit-301",
    societyId: "soc-1",
    buildingId: "bld-1",
    buildingName: "Tower A",
    buildingCode: "TWR-A",
    unitNumber: "A-301",
    floorNumber: 3,
    unitType: "RESIDENTIAL",
    status: "VACANT",
    areaSqft: 950,
    configuration: "2BHK",
    createdAt: "2026-12-01T00:00:00Z",
  },
];

const SAMPLE_WINGS: WingResponse[] = [
  {
    id: "wing-1",
    buildingId: "bld-1",
    name: "East Wing",
    code: "E",
    totalFloors: 7,
  },
];

function mockTenant(role: "SOCIETY_ADMIN" | "ACCOUNTANT" = "SOCIETY_ADMIN") {
  vi.spyOn(TenantContextModule, "useTenant").mockReturnValue({
    activeSocietyId: "soc-1",
    currentSociety: {
      societyId: "soc-1",
      societyName: "Emerald Heights",
      societyCode: "EMH-01",
      roles: [role],
    } as any,
    societies: [],
    isLoadingTenant: false,
    switchSociety: vi.fn(),
    refreshTenant: vi.fn(),
  });

  const isAdmin = role === "SOCIETY_ADMIN";
  vi.spyOn(PermissionModule, "usePermission").mockReturnValue({
    hasRole: (r: string | string[]) => (Array.isArray(r) ? r.includes(role) : r === role),
    hasPermission: () => isAdmin,
    canAccessModule: (moduleKey: string) => {
      if (moduleKey === "buildings") return isAdmin;
      if (moduleKey === "units" || moduleKey === "residents" || moduleKey === "dashboard") {
        return true;
      }
      return isAdmin;
    },
    isPlatformAdmin: false,
    isPlatformSuperAdmin: false,
    isSocietyAdmin: isAdmin,
    isAccountant: !isAdmin,
    isWebAuthorized: true,
    permissions: [],
    roles: [role],
  });
}

describe("Consolidated Buildings & Units Workspace", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockRedirect.mockReset();
    mockPathname.mockReturnValue("/units");
    mockSearchParams = new URLSearchParams("");
    mockTenant("SOCIETY_ADMIN");
  });

  it("consolidates Sidebar navigation into Buildings & Units while keeping Residents separate", () => {
    render(<Sidebar isOpen={true} onClose={vi.fn()} />);

    const mergedLink = screen.getByRole("link", { name: "Buildings & Units" });
    expect(mergedLink).toHaveAttribute("href", "/units");

    const residentsLink = screen.getByRole("link", { name: "Residents" });
    expect(residentsLink).toHaveAttribute("href", "/residents");

    expect(screen.queryByRole("link", { name: "Buildings" })).not.toBeInTheDocument();
  });

  it("redirects legacy /buildings route to /units?tab=towers", () => {
    BuildingsRedirectPage();
    expect(mockRedirect).toHaveBeenCalledWith("/units?tab=towers");
  });

  it("renders Units Inventory, interactive Floor Stacking Map dossier click, and Towers & Wings management", async () => {
    vi.spyOn(endpoints.structure, "getBuildings").mockResolvedValue(SAMPLE_BUILDINGS);
    vi.spyOn(endpoints.structure, "getUnits").mockResolvedValue(SAMPLE_UNITS);
    const getWingsSpy = vi.spyOn(endpoints.structure, "getWings").mockResolvedValue(SAMPLE_WINGS);
    const createBuildingSpy = vi.spyOn(endpoints.structure, "createBuilding").mockResolvedValue({
      id: "bld-2",
      societyId: "soc-1",
      name: "Tower C",
      code: "TWR-C",
      numberOfFloors: 12,
      createdAt: "2026-12-04T00:00:00Z",
    });

    render(<UnitsPage />);

    await waitFor(() => {
      expect(screen.getByText("A-402")).toBeInTheDocument();
      expect(screen.getByText("A-301")).toBeInTheDocument();
    });

    // Summary metrics from full unit inventory
    expect(screen.getByText("50.0%")).toBeInTheDocument();
    expect(screen.getByText("2,200")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /\+ Add Building/i })).toBeInTheDocument();

    // Switch to Floor Stacking Map & click unit tile to open Flat Dossier
    fireEvent.click(screen.getByRole("tab", { name: /Floor Stacking Map/i }));
    await waitFor(() => {
      expect(screen.getByText("Floor Stacking Architecture")).toBeInTheDocument();
    });

    const floorTile = screen.getByRole("button", { name: /A-402/i });
    fireEvent.click(floorTile);
    await waitFor(() => {
      expect(screen.getByText("Flat Dossier — Unit A-402")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Manage Residents & Occupants/i })).toHaveAttribute(
        "href",
        "/residents"
      );
    });
    fireEvent.click(screen.getByRole("button", { name: /Close Dossier/i }));

    // Switch to Towers & Wings, inspect wings, and add a new tower
    fireEvent.click(screen.getByRole("tab", { name: /Towers & Wings/i }));
    await waitFor(() => {
      expect(screen.getByText("Configured Society Buildings")).toBeInTheDocument();
      expect(screen.getByText("TWR-A")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Inspect Wings/i }));
    await waitFor(() => {
      expect(getWingsSpy).toHaveBeenCalledWith("bld-1");
      expect(screen.getByText("East Wing (E)")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByRole("button", { name: "Add Building" }));
    fireEvent.change(screen.getByPlaceholderText("e.g. Tower C / Parijat Wing"), {
      target: { value: "Tower C" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. TWR-C"), {
      target: { value: "twr-c" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Building" }));

    await waitFor(() => {
      expect(createBuildingSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Tower C",
          code: "TWR-C",
        })
      );
    });
  });

  it("opens directly on Towers & Wings via ?tab=towers and hides + Add Building for Accountants", async () => {
    mockTenant("ACCOUNTANT");
    mockSearchParams = new URLSearchParams("tab=towers");
    vi.spyOn(endpoints.structure, "getBuildings").mockResolvedValue(SAMPLE_BUILDINGS);
    vi.spyOn(endpoints.structure, "getUnits").mockResolvedValue(SAMPLE_UNITS);

    render(<UnitsPage />);

    await waitFor(() => {
      expect(screen.getByText("Configured Society Buildings")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /\+ Add Building/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Building" })).not.toBeInTheDocument();
  });
});

