import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MaintenanceAlertBanner } from "@/components/layout/MaintenanceAlertBanner";
import * as usePermissionModule from "@/lib/rbac/usePermission";
import { endpoints } from "@/lib/api/endpoints";
import { ApiClient } from "@/lib/api/client";

describe("Platform Maintenance Banner & 503 Handling", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders banner and locks non-super-admin when /public/maintenance is active", async () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: false,
      isPlatformAdmin: false,
      isSocietyAdmin: true,
      isAccountant: false,
      isWebAuthorized: true,
      permissions: ["society.view"],
      roles: ["SOCIETY_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(false),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    vi.spyOn(endpoints.publicStatus, "getMaintenance").mockResolvedValueOnce({
      isMaintenanceMode: true,
      scheduledStart: "2026-12-15T02:00",
      scheduledEnd: "2026-12-15T04:00",
      title: "Scheduled Cloud DB Upgrade",
      bannerMessage: "System offline for scheduled maintenance.",
      affectedServices: ["Web Portal"],
    });

    const onMaintenanceChange = vi.fn();
    render(<MaintenanceAlertBanner onMaintenanceChange={onMaintenanceChange} />);

    expect(await screen.findByText(/Scheduled Cloud DB Upgrade/i)).toBeInTheDocument();
    expect(screen.getByText(/System offline for scheduled maintenance\./i)).toBeInTheDocument();
    expect(screen.getByText(/Estimated Restoration: 2026-12-15T04:00/i)).toBeInTheDocument();
    expect(onMaintenanceChange).toHaveBeenCalledWith(true);
  });

  it("allows Platform Super Admin bypass notice without locking workspace", async () => {
    vi.spyOn(usePermissionModule, "usePermission").mockReturnValue({
      isPlatformSuperAdmin: true,
      isPlatformAdmin: true,
      isSocietyAdmin: true,
      isAccountant: false,
      isWebAuthorized: true,
      permissions: ["*"],
      roles: ["PLATFORM_SUPER_ADMIN"],
      hasPermission: vi.fn().mockReturnValue(true),
      hasRole: vi.fn().mockReturnValue(true),
      canAccessModule: vi.fn().mockReturnValue(true),
    });

    vi.spyOn(endpoints.publicStatus, "getMaintenance").mockResolvedValueOnce({
      isMaintenanceMode: true,
      title: "Planned Upgrade",
      bannerMessage: "Restricted to Super Admins only.",
    });

    const onMaintenanceChange = vi.fn();
    render(<MaintenanceAlertBanner onMaintenanceChange={onMaintenanceChange} />);

    expect(await screen.findByText(/Platform Maintenance Mode Active \(Admin Bypass\)/i)).toBeInTheDocument();
    expect(onMaintenanceChange).toHaveBeenCalledWith(false);
  });

  it("ApiClient dispatches platform:maintenance event on HTTP 503 PLATFORM_MAINTENANCE", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 503,
          code: "PLATFORM_MAINTENANCE",
          title: "Service Unavailable",
          detail: "Scheduled downtime active until 04:00 IST.",
        }),
        { status: 503, headers: { "Content-Type": "application/problem+json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const events: any[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener("platform:maintenance", listener);

    const client = new ApiClient("http://localhost:8080/api/v1", "");
    await expect(client.get("/notifications")).rejects.toThrow("Scheduled downtime active until 04:00 IST.");

    window.removeEventListener("platform:maintenance", listener);
    await waitFor(() => {
      expect(events.length).toBe(1);
    });
    expect(events[0].active).toBe(true);
    expect(events[0].bannerMessage).toBe("Scheduled downtime active until 04:00 IST.");
  });
});
