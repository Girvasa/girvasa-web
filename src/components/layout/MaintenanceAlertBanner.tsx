"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Wrench } from "lucide-react";
import { endpoints } from "@/lib/api/endpoints";
import { usePermission } from "@/lib/rbac/usePermission";

export interface PublicMaintenanceState {
  isMaintenanceMode: boolean;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  title?: string | null;
  bannerMessage?: string | null;
  affectedServices?: string[];
}

export interface MaintenanceAlertBannerProps {
  onMaintenanceChange?: (locked: boolean) => void;
}

export const MaintenanceAlertBanner: React.FC<MaintenanceAlertBannerProps> = ({
  onMaintenanceChange,
}) => {
  const { isPlatformSuperAdmin } = usePermission();
  const [maintenance, setMaintenance] = useState<PublicMaintenanceState | null>(null);
  const [forcedBy503, setForcedBy503] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      if (!endpoints.publicStatus?.getMaintenance) {
        return;
      }
      setIsChecking(true);
      const data = await endpoints.publicStatus.getMaintenance();
      if (data && typeof data.isMaintenanceMode === "boolean") {
        setMaintenance(data);
        if (!data.isMaintenanceMode) {
          setForcedBy503(false);
        }
        onMaintenanceChange?.(Boolean(data.isMaintenanceMode && !isPlatformSuperAdmin));
      }
    } catch {
      // Preserve current state if status endpoint is temporarily unreachable
    } finally {
      setIsChecking(false);
    }
  }, [isPlatformSuperAdmin, onMaintenanceChange]);

  useEffect(() => {
    loadStatus();
    const timer = window.setInterval(loadStatus, 60000);

    const onMaintenance503 = (evt: Event) => {
      const detail = (evt as CustomEvent<{ active?: boolean; title?: string; bannerMessage?: string }>)?.detail;
      if (detail?.active) {
        setForcedBy503(true);
        setMaintenance((prev) => ({
          ...prev,
          isMaintenanceMode: true,
          title: detail.title || prev?.title || "Scheduled Platform Maintenance",
          bannerMessage:
            detail.bannerMessage ||
            prev?.bannerMessage ||
            "Girvasa Society OS is currently undergoing scheduled maintenance.",
        }));
        onMaintenanceChange?.(!isPlatformSuperAdmin);
      }
    };

    const onMaintenanceUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<PublicMaintenanceState>)?.detail;
      if (detail && typeof detail.isMaintenanceMode === "boolean") {
        setMaintenance(detail);
        setForcedBy503(false);
        onMaintenanceChange?.(Boolean(detail.isMaintenanceMode && !isPlatformSuperAdmin));
      } else {
        loadStatus();
      }
    };

    window.addEventListener("platform:maintenance", onMaintenance503);
    window.addEventListener("maintenance:updated", onMaintenanceUpdated);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("platform:maintenance", onMaintenance503);
      window.removeEventListener("maintenance:updated", onMaintenanceUpdated);
    };
  }, [isPlatformSuperAdmin, loadStatus, onMaintenanceChange]);

  const isActive = Boolean(forcedBy503 || maintenance?.isMaintenanceMode);
  if (!isActive) {
    return null;
  }

  return (
    <div
      role="alert"
      className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="rounded-lg bg-amber-200/80 p-2 text-amber-900 shrink-0">
            {forcedBy503 ? <AlertTriangle className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
              {isPlatformSuperAdmin
                ? "Platform Maintenance Mode Active (Admin Bypass)"
                : maintenance?.title || "Scheduled Platform Maintenance"}
            </p>
            <p className="text-xs text-amber-900 mt-1 break-words">
              {maintenance?.bannerMessage ||
                "Girvasa Society OS is currently undergoing scheduled maintenance. Please check back shortly."}
            </p>
            {maintenance?.scheduledEnd && (
              <p className="text-[11px] font-semibold text-amber-800 mt-1">
                Estimated Restoration: {maintenance.scheduledEnd}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadStatus}
            disabled={isChecking}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? "animate-spin" : ""}`} />
            <span>Check Status</span>
          </button>
          {isPlatformSuperAdmin && (
            <Link
              href="/platform/admin"
              className="inline-flex items-center rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Manage Window
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
