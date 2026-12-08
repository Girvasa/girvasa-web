import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import DashboardPage from "@/app/(dashboard)/dashboard/page";
import * as TenantContextModule from "@/lib/tenant/TenantContext";
import { endpoints } from "@/lib/api/endpoints";

vi.mock("@/lib/tenant/TenantContext");
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/dashboard",
}));

describe("Dashboard Share App (APK) Button Contrast & Modal", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();

    vi.spyOn(TenantContextModule, "useTenant").mockReturnValue({
      societies: [],
      currentSociety: {
        societyId: "soc-1",
        societyName: "Shree Sai Mauli Society",
        societyCode: "SHREES_9190",
        roles: ["ACCOUNTANT"],
        permissions: ["billing.view"],
        membershipStatus: "ACTIVE",
      } as any,
      activeSocietyId: "soc-1",
      isLoadingTenant: false,
      switchSociety: vi.fn(),
      refreshTenant: vi.fn(),
    });

    vi.spyOn(endpoints.dashboard, "getExecutiveSummary").mockResolvedValue(null as any);
    vi.spyOn(endpoints.billing, "getBills").mockResolvedValue([]);
    vi.spyOn(endpoints.visitors, "getVisits").mockResolvedValue([]);
    vi.spyOn(endpoints.complaints, "getComplaints").mockResolvedValue([]);
    vi.spyOn(endpoints.structure, "getUnits").mockResolvedValue([]);
    vi.spyOn(endpoints.reports, "getAccountingSummary").mockResolvedValue(null as any);
    vi.spyOn(endpoints.subscription, "getOnboardingProgress").mockResolvedValue(null as any);
    vi.spyOn(endpoints.members, "getMembers").mockResolvedValue([]);
    vi.spyOn(endpoints.appDistribution, "getLatest").mockResolvedValue({
      environment: "dev",
      available: true,
      appName: "Girvasa Dev",
      fileName: "Girvasa_dev.apk",
      versionName: "1.0.0",
      downloadUrl: "https://cdn.example.com/Girvasa_dev.apk",
    });
  });

  it("renders Share App (APK) button with dark text contrast on the white command center header and opens share modal", async () => {
    render(<DashboardPage />);

    const shareButton = await screen.findByRole("button", { name: /Share App \(APK\)/i });
    expect(shareButton).toBeInTheDocument();
    expect(shareButton.className).not.toContain("text-white");
    expect(shareButton.className).not.toContain("bg-white/15");
    expect(shareButton.className).toContain("text-emerald-900");
    expect(shareButton.className).toContain("bg-emerald-50");

    fireEvent.click(shareButton);

    await waitFor(() => {
      expect(screen.getByText("Share & Download Girvasa Mobile App")).toBeInTheDocument();
    });
  });
});

