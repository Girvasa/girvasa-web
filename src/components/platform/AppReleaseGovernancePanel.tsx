"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitCommit,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from "lucide-react";
import { endpoints } from "@/lib/api/endpoints";
import {
  AppReleaseItem,
  AppReleaseTargetScope,
  AppReleaseUrgency,
} from "@/types/appDistribution";
import { SocietyLifecycleItem } from "@/types/platformAdmin";
import { formatDate } from "@/lib/utils";

interface AppReleaseGovernancePanelProps {
  releases: AppReleaseItem[];
  societies: SocietyLifecycleItem[];
  onRefresh: () => Promise<void>;
  showToast: (text: string, type?: "success" | "error" | "info") => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  AWAITING_BUILD_APPROVAL: "bg-amber-100 text-amber-900 border-amber-300",
  BUILDING: "bg-indigo-100 text-indigo-900 border-indigo-300",
  AWAITING_PUBLISH_APPROVAL: "bg-emerald-100 text-emerald-900 border-emerald-300",
  PUBLISHED: "bg-emerald-600 text-white border-emerald-700",
  BUILD_FAILED: "bg-rose-100 text-rose-900 border-rose-300",
  BUILD_REJECTED: "bg-slate-200 text-slate-700 border-slate-300",
  PUBLISH_REJECTED: "bg-slate-200 text-slate-700 border-slate-300",
  SUPERSEDED: "bg-slate-100 text-slate-700 border-slate-200",
  ROLLED_BACK: "bg-orange-100 text-orange-900 border-orange-300",
};

export function AppReleaseGovernancePanel({
  releases,
  societies,
  onRefresh,
  showToast,
}: AppReleaseGovernancePanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Gate 1 modal state
  const [buildTarget, setBuildTarget] = useState<AppReleaseItem | null>(null);
  const [buildAndroid, setBuildAndroid] = useState(true);
  const [buildIos, setBuildIos] = useState(true);

  // Gate 2 modal state
  const [publishTarget, setPublishTarget] = useState<AppReleaseItem | null>(null);
  const [publishNotes, setPublishNotes] = useState("");
  const [publishUrgency, setPublishUrgency] = useState<AppReleaseUrgency>("RECOMMENDED");
  const [minBuildInput, setMinBuildInput] = useState("");
  const [targetScope, setTargetScope] = useState<AppReleaseTargetScope>("ALL");
  const [targetSocietyId, setTargetSocietyId] = useState("");
  const [targetAudience, setTargetAudience] = useState("ALL");
  const [notifyUsers, setNotifyUsers] = useState(true);
  const [playStoreUrl, setPlayStoreUrl] = useState("");
  const [appStoreUrl, setAppStoreUrl] = useState("");

  const gate1Pending = releases.filter((r) => r.status === "AWAITING_BUILD_APPROVAL");
  const activeBuilds = releases.filter((r) => r.status === "BUILDING");
  const gate2Pending = releases.filter((r) => r.status === "AWAITING_PUBLISH_APPROVAL");
  const historyList = releases.filter(
    (r) =>
      r.status !== "AWAITING_BUILD_APPROVAL" &&
      r.status !== "BUILDING" &&
      r.status !== "AWAITING_PUBLISH_APPROVAL"
  );

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const openGate1Modal = (rel: AppReleaseItem) => {
    setBuildTarget(rel);
    setBuildAndroid(rel.androidEnabled);
    setBuildIos(rel.iosEnabled);
  };

  const handleApproveBuild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buildTarget) return;
    if (!buildAndroid && !buildIos) {
      showToast("Select at least one platform (Android or iOS).", "error");
      return;
    }
    setBusyId(buildTarget.id);
    try {
      await endpoints.platformAdmin.approveAppReleaseBuild(buildTarget.id, {
        androidEnabled: buildAndroid,
        iosEnabled: buildIos,
      });
      showToast(
        `Gate 1 approved: GitHub Actions build started for v${buildTarget.versionName} (#${buildTarget.buildNumber}).`
      );
      setBuildTarget(null);
      await onRefresh();
    } catch (err: any) {
      showToast(err?.message || "Failed to dispatch GitHub build.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectBuild = async (rel: AppReleaseItem) => {
    const reason = prompt(`Enter rejection reason for build v${rel.versionName} (${rel.gitSha.slice(0, 7)}):`);
    if (!reason || !reason.trim()) return;
    setBusyId(rel.id);
    try {
      await endpoints.platformAdmin.rejectAppReleaseBuild(rel.id, reason.trim());
      showToast(`Build candidate v${rel.versionName} rejected.`);
      await onRefresh();
    } catch (err: any) {
      showToast(err?.message || "Failed to reject candidate.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const openGate2Modal = (rel: AppReleaseItem) => {
    setPublishTarget(rel);
    setPublishNotes(rel.releaseNotes || rel.developerReleaseNotes || "");
    setPublishUrgency(rel.updateUrgency || "RECOMMENDED");
    setMinBuildInput(rel.minSupportedBuildNumber ? String(rel.minSupportedBuildNumber) : "");
    setTargetScope(rel.targetScope || "ALL");
    setTargetSocietyId(rel.targetSocietyId || "");
    setTargetAudience(rel.targetAudience || "ALL");
    setNotifyUsers(true);
    setPlayStoreUrl(rel.androidPlayStoreUrl || "");
    setAppStoreUrl(rel.iosAppStoreUrl || "");
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishTarget) return;
    setBusyId(publishTarget.id);
    try {
      const payload: Record<string, any> = {
        releaseNotes: publishNotes.trim(),
        updateUrgency: publishUrgency,
        targetScope,
        targetAudience,
        notifyUsers,
      };
      if (minBuildInput.trim()) {
        payload.minSupportedBuildNumber = Number(minBuildInput.trim());
      }
      if (targetScope === "SOCIETY") {
        if (!targetSocietyId) {
          showToast("Please select a pilot society for SOCIETY scope.", "error");
          setBusyId(null);
          return;
        }
        payload.targetSocietyId = targetSocietyId;
      }
      if (playStoreUrl.trim()) payload.androidPlayStoreUrl = playStoreUrl.trim();
      if (appStoreUrl.trim()) payload.iosAppStoreUrl = appStoreUrl.trim();

      const result = await endpoints.platformAdmin.publishAppRelease(publishTarget.id, payload);
      showToast(
        `Published v${publishTarget.versionName} (#${publishTarget.buildNumber})! Notified ${result.inAppNotificationsCreated} outdated users (${result.pushDeliveredCount}/${result.pushTargetedDevices} FCM pushes).`
      );
      setPublishTarget(null);
      await onRefresh();
    } catch (err: any) {
      showToast(err?.message || "Failed to publish release.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectPublish = async (rel: AppReleaseItem) => {
    const reason = prompt(`Enter reason for rejecting artifacts of v${rel.versionName} (#${rel.buildNumber}):`);
    if (!reason || !reason.trim()) return;
    setBusyId(rel.id);
    try {
      await endpoints.platformAdmin.rejectAppReleasePublish(rel.id, reason.trim());
      showToast(`Artifacts for v${rel.versionName} rejected at Gate 2.`);
      await onRefresh();
    } catch (err: any) {
      showToast(err?.message || "Failed to reject publish.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRollback = async (rel: AppReleaseItem) => {
    const reason = prompt(`Confirm rollback to v${rel.versionName} (#${rel.buildNumber}). Enter justification:`);
    if (!reason || !reason.trim()) return;
    setBusyId(rel.id);
    try {
      await endpoints.platformAdmin.rollbackAppRelease(rel.id, reason.trim());
      showToast(`Rolled back active release to v${rel.versionName} (#${rel.buildNumber}).`);
      await onRefresh();
    } catch (err: any) {
      showToast(err?.message || "Failed to rollback release.", "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Rocket className="w-4 h-4 text-rose-600" />
            Two-Gate Production App Release Pipeline (Android &amp; iOS)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Gate 1 approves GitHub Actions build generation on production merges; Gate 2 publishes verified builds and sends In-App + FCM update alerts exclusively to outdated mobile versions.
          </p>
        </div>
        <button
          onClick={handleManualRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* GATE 1: Pending Build Approval */}
      <div className="bg-white rounded-xl border border-amber-200/90 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-2">
            <Play className="w-4 h-4 text-amber-600" />
            Gate 1 — Awaiting Build Approval ({gate1Pending.length})
          </h4>
          <span className="text-[11px] text-amber-700 font-medium">
            Triggered automatically when code merges to main
          </span>
        </div>

        {gate1Pending.length === 0 ? (
          <p className="text-xs text-slate-500 italic">No merged release candidates waiting for build approval.</p>
        ) : (
          <div className="space-y-3">
            {gate1Pending.map((rel) => (
              <div key={rel.id} className="rounded-lg border border-amber-200 bg-amber-50/40 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      v{rel.versionName} (Build #{rel.buildNumber})
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-900 text-white uppercase">
                      {rel.environment}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                      <GitCommit className="w-3 h-3" />
                      {rel.gitSha.slice(0, 8)} ({rel.branchName})
                    </span>
                    <span className="text-[11px] text-slate-500">Merged {formatDate(rel.submittedAt)}</span>
                  </div>
                  <div className="text-xs text-slate-700 bg-white/80 border border-amber-100 rounded p-2.5 whitespace-pre-line">
                    <span className="font-semibold text-slate-900 block mb-0.5">Developer Commit Release Notes:</span>
                    {rel.developerReleaseNotes || "No developer release notes provided on commit."}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() => openGate1Modal(rel)}
                    disabled={busyId === rel.id}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Approve &amp; Build Android + iOS</span>
                  </button>
                  <button
                    onClick={() => handleRejectBuild(rel)}
                    disabled={busyId === rel.id}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Skip / Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ACTIVE BUILDS */}
      {activeBuilds.length > 0 && (
        <div className="bg-white rounded-xl border border-indigo-200 p-5 shadow-sm space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin" />
            GitHub Actions Building in Progress ({activeBuilds.length})
          </h4>
          {activeBuilds.map((rel) => (
            <div key={rel.id} className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-slate-900">
                  v{rel.versionName} (#{rel.buildNumber})
                </span>
                <span className="ml-2 text-slate-600">
                  Android: <strong>{rel.androidStatus}</strong> • iOS: <strong>{rel.iosStatus}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                {rel.androidCiRunUrl && (
                  <a href={rel.androidCiRunUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-700 hover:underline inline-flex items-center gap-1 font-semibold">
                    <span>Android Run</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {rel.iosCiRunUrl && (
                  <a href={rel.iosCiRunUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-700 hover:underline inline-flex items-center gap-1 font-semibold">
                    <span>iOS Run</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* GATE 2: Pending Publish Approval */}
      <div className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Gate 2 — Ready for Publish Approval ({gate2Pending.length})
          </h4>
          <span className="text-[11px] text-emerald-700 font-medium">
            Verifies Android &amp; iOS succeeded before alerting outdated users
          </span>
        </div>

        {gate2Pending.length === 0 ? (
          <p className="text-xs text-slate-500 italic">No completed builds awaiting publish approval.</p>
        ) : (
          <div className="space-y-3">
            {gate2Pending.map((rel) => (
              <div key={rel.id} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 flex-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      v{rel.versionName} (Build #{rel.buildNumber})
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                      Android: {rel.androidStatus} • iOS: {rel.iosStatus}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-[10px]">
                      {rel.outdatedDeviceCount} Outdated Device(s) Eligible
                    </span>
                  </div>
                  {rel.androidSha256 && (
                    <div className="text-[11px] font-mono text-slate-600">
                      SHA-256: {rel.androidSha256.slice(0, 16)}...{rel.androidSha256.slice(-8)}
                    </div>
                  )}
                  <div className="text-slate-700 bg-white/90 border border-emerald-100 rounded p-2 whitespace-pre-line">
                    {rel.releaseNotes || rel.developerReleaseNotes || "No release notes."}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() => openGate2Modal(rel)}
                    disabled={busyId === rel.id}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#006a61] hover:bg-[#00554e] text-white text-xs font-bold shadow-sm transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Approve &amp; Publish to Users</span>
                  </button>
                  <button
                    onClick={() => handleRejectPublish(rel)}
                    disabled={busyId === rel.id}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RELEASE HISTORY & ROLLBACK */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Release Audit History &amp; Emergency Rollback
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-2.5">Version / Build</th>
                <th className="px-3 py-2.5">Commit</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Urgency / Scope</th>
                <th className="px-3 py-2.5">Published</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {historyList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No historical releases recorded yet.
                  </td>
                </tr>
              ) : (
                historyList.map((rel) => (
                  <tr key={rel.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      v{rel.versionName} #{rel.buildNumber}
                      <span className="ml-1.5 text-[10px] font-semibold uppercase text-slate-500">
                        ({rel.environment})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                      {rel.gitSha.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${
                          STATUS_BADGE_MAP[rel.status] || "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {rel.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {rel.updateUrgency} • {rel.targetScope}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">
                      {rel.publishedAt ? formatDate(rel.publishedAt) : formatDate(rel.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {(rel.status === "SUPERSEDED" || rel.status === "ROLLED_BACK") && (
                        <button
                          onClick={() => handleRollback(rel)}
                          disabled={busyId === rel.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-[11px]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Rollback</span>
                        </button>
                      )}
                      {rel.status === "PUBLISHED" && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Active
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* GATE 1 APPROVAL MODAL */}
      {buildTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                Gate 1: Start GitHub Build v{buildTarget.versionName} (#{buildTarget.buildNumber})
              </h3>
              <button onClick={() => setBuildTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleApproveBuild} className="space-y-3 text-xs">
              <p className="text-slate-600">
                Dispatches <code className="bg-slate-100 px-1 rounded">prod-release-build.yml</code> on{" "}
                <code className="bg-slate-100 px-1 rounded">{buildTarget.gitSha.slice(0, 8)}</code>.
              </p>
              <div className="space-y-2">
                <label className="flex items-center gap-2 font-semibold text-slate-800">
                  <input type="checkbox" checked={buildAndroid} onChange={(e) => setBuildAndroid(e.target.checked)} />
                  <span>Build Android Production Release</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-800">
                  <input type="checkbox" checked={buildIos} onChange={(e) => setBuildIos(e.target.checked)} />
                  <span>Build iOS Production Release</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setBuildTarget(null)} className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">
                  Cancel
                </button>
                <button type="submit" disabled={busyId === buildTarget.id} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700">
                  Confirm &amp; Trigger Build
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GATE 2 PUBLISH MODAL */}
      {publishTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Rocket className="w-4 h-4 text-[#006a61]" />
                Gate 2: Publish v{publishTarget.versionName} (#{publishTarget.buildNumber})
              </h3>
              <button onClick={() => setPublishTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePublishSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  User-Facing Release Notes (Extracted from Developer Commit)
                </label>
                <textarea
                  rows={4}
                  value={publishNotes}
                  onChange={(e) => setPublishNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none"
                  placeholder="Describe bug fixes and new features..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Update Urgency</label>
                  <select
                    value={publishUrgency}
                    onChange={(e) => setPublishUrgency(e.target.value as AppReleaseUrgency)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="OPTIONAL">OPTIONAL (Dismissible)</option>
                    <option value="RECOMMENDED">RECOMMENDED (Prompt)</option>
                    <option value="MANDATORY">MANDATORY (Force Update)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Min Supported Build #</label>
                  <input
                    type="number"
                    value={minBuildInput}
                    onChange={(e) => setMinBuildInput(e.target.value)}
                    placeholder={String(publishTarget.buildNumber)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Rollout Scope</label>
                  <select
                    value={targetScope}
                    onChange={(e) => setTargetScope(e.target.value as AppReleaseTargetScope)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="ALL">ALL Societies (Global)</option>
                    <option value="SOCIETY">Pilot Canary Society</option>
                    <option value="AUDIENCE">Specific Role Audience</option>
                  </select>
                </div>
                {targetScope === "SOCIETY" ? (
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Pilot Society</label>
                    <select
                      value={targetSocietyId}
                      onChange={(e) => setTargetSocietyId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    >
                      <option value="">Select society...</option>
                      {societies.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : targetScope === "AUDIENCE" ? (
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Target Audience</label>
                    <select
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    >
                      <option value="ALL">ALL</option>
                      <option value="SOCIETY_ADMINS">SOCIETY_ADMINS</option>
                      <option value="SECURITY_STAFF">SECURITY_STAFF</option>
                      <option value="RESIDENTS">RESIDENTS</option>
                    </select>
                  </div>
                ) : null}
              </div>

              {publishTarget.environment === "prod" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Google Play URL</label>
                    <input
                      type="url"
                      value={playStoreUrl}
                      onChange={(e) => setPlayStoreUrl(e.target.value)}
                      placeholder="https://play.google.com/store/apps/..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Apple App Store URL</label>
                    <input
                      type="url"
                      value={appStoreUrl}
                      onChange={(e) => setAppStoreUrl(e.target.value)}
                      placeholder="https://apps.apple.com/app/..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2">
                <input
                  id="notify-outdated-users"
                  type="checkbox"
                  checked={notifyUsers}
                  onChange={(e) => setNotifyUsers(e.target.checked)}
                  className="mt-0.5"
                />
                <label htmlFor="notify-outdated-users" className="text-emerald-950 font-semibold cursor-pointer">
                  Send Firebase Push + In-App Update Notification to {publishTarget.outdatedDeviceCount} outdated mobile device(s)
                </label>
              </div>

              {publishTarget.environment === "prod" && notifyUsers && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Confirm your Play Store / App Store release is live before notifying users so tapping &quot;Update&quot; shows the latest store build.
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setPublishTarget(null)} className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">
                  Cancel
                </button>
                <button type="submit" disabled={busyId === publishTarget.id} className="px-4 py-2 rounded-lg bg-[#006a61] text-white font-bold hover:bg-[#00554e]">
                  Publish Release Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
