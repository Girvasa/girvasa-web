"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCcw, CheckCircle2, AlertTriangle, QrCode, Smartphone, Database, HardDrive } from "lucide-react";
import { WhatsAppIcon } from "@/components/common/WhatsAppIcon";
import { endpoints } from "@/lib/api/endpoints";
import type { WhatsAppGatewayQrResponse, WhatsAppGatewayStatus } from "@/types/platformAdmin";

interface WhatsAppGatewayPairingCardProps {
  onToast?: (text: string, type?: "success" | "error" | "info") => void;
}

export function WhatsAppGatewayPairingCard({ onToast }: WhatsAppGatewayPairingCardProps) {
  const [statusData, setStatusData] = useState<WhatsAppGatewayQrResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isResetting, setIsResetting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadGatewayState = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const statusRes: WhatsAppGatewayStatus = await endpoints.platformAdmin.getWhatsAppStatus();
      if (!statusRes.configured) {
        setStatusData(statusRes);
        setErrorMessage(null);
        return;
      }

      if (statusRes.gatewayStatus === "QR_READY" || statusRes.hasQr) {
        const qrRes = await endpoints.platformAdmin.getWhatsAppQr();
        setStatusData(qrRes);
      } else {
        setStatusData(statusRes);
      }
      setErrorMessage(null);
    } catch (err: any) {
      setErrorMessage(err?.detail || err?.message || "Unable to load WhatsApp gateway pairing status.");
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadGatewayState(false);
  }, [loadGatewayState]);

  useEffect(() => {
    const state = statusData?.gatewayStatus;
    if (!statusData?.configured) return;
    if (state !== "QR_READY" && state !== "CONNECTING" && state !== "DISCONNECTED") {
      return;
    }

    const intervalId = setInterval(() => {
      void loadGatewayState(true);
    }, 2500);

    return () => clearInterval(intervalId);
  }, [statusData?.configured, statusData?.gatewayStatus, loadGatewayState]);

  const handleResetSession = async () => {
    setIsResetting(true);
    setErrorMessage(null);
    try {
      await endpoints.platformAdmin.resetWhatsAppSession();
      onToast?.("WhatsApp session cleared. Generating a fresh QR code...", "info");
      await loadGatewayState(true);
    } catch (err: any) {
      const msg = err?.detail || err?.message || "Failed to reset WhatsApp gateway session.";
      setErrorMessage(msg);
      onToast?.(msg, "error");
    } finally {
      setIsResetting(false);
    }
  };

  const state = statusData?.gatewayStatus || "UNREACHABLE";

  const renderBadge = () => {
    switch (state) {
      case "CONNECTED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>CONNECTED</span>
          </span>
        );
      case "QR_READY":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span>WAITING FOR QR SCAN</span>
          </span>
        );
      case "CONNECTING":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
            <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
            <span>CONNECTING</span>
          </span>
        );
      case "NOT_CONFIGURED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>NOT CONFIGURED</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{state}</span>
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <WhatsAppIcon className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                WhatsApp OTP Gateway Pairing &amp; QR Session
              </h3>
              {!loading && renderBadge()}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Pair the official Girvasa WhatsApp sender phone here so residents and admins receive WhatsApp OTP codes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadGatewayState(false)}
            disabled={loading || isResetting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh Status</span>
          </button>

          {statusData?.configured && (
            <button
              type="button"
              onClick={() => void handleResetSession()}
              disabled={isResetting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? "animate-spin" : ""}`} />
              <span>
                {isResetting
                  ? "Resetting..."
                  : state === "CONNECTED"
                  ? "Disconnect / Re-pair QR"
                  : "Reset & Generate New QR"}
              </span>
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {errorMessage}
        </div>
      )}

      {loading && !statusData ? (
        <div className="py-8 text-center text-xs text-slate-500">
          Checking WhatsApp OTP gateway connectivity...
        </div>
      ) : !statusData?.configured ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 space-y-1.5">
          <p className="font-bold">WhatsApp Gateway URL Not Configured</p>
          <p className="text-amber-800 leading-relaxed">
            Set <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">WHATSAPP_GATEWAY_URL</code> and{" "}
            <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">WHATSAPP_GATEWAY_API_KEY</code> on the backend
            pointing to the deployed <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">whatsapp-gateway</code>{" "}
            service. Once configured, the live QR pairing code will appear right here for Super Admin scanning.
          </p>
        </div>
      ) : state === "CONNECTED" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-900 text-xs font-bold">
              <Smartphone className="w-4 h-4 text-emerald-600" />
              <span>Linked Sender Number</span>
            </div>
            <p className="text-lg font-extrabold text-emerald-950 font-mono">
              {statusData.connectedPhone ? `+${statusData.connectedPhone.replace(/^\+/, "")}` : "Linked Device Active"}
            </p>
            <p className="text-[11px] text-emerald-800">
              WhatsApp OTP dispatch is live. Requests made on Login and PIN Recovery will deliver through this linked WhatsApp device.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs text-slate-700">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              {statusData.storageMode === "postgres" ? (
                <Database className="w-4 h-4 text-indigo-600" />
              ) : (
                <HardDrive className="w-4 h-4 text-slate-600" />
              )}
              <span>Session Persistence Details</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Instance ID:</span>
              <span className="font-mono font-semibold">{statusData.instance}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Auth Storage Mode:</span>
              <span className="font-mono font-semibold uppercase">{statusData.storageMode || "file"}</span>
            </div>
            <p className="text-[11px] text-slate-500 pt-1">
              {statusData.storageMode === "postgres"
                ? "Session keys are saved in PostgreSQL so pairing survives container restarts."
                : "Session keys are saved on disk; attach persistent storage if deploying on cloud."}
            </p>
          </div>
        </div>
      ) : state === "QR_READY" && statusData.qrDataUrl ? (
        <div className="flex flex-col md:flex-row items-center gap-6 rounded-xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={statusData.qrDataUrl}
              alt="WhatsApp Gateway Pairing QR Code"
              className="w-52 h-52 sm:w-60 sm:h-60 object-contain block"
            />
          </div>
          <div className="space-y-3 text-xs text-slate-700 flex-1 min-w-0">
            <h4 className="text-sm font-bold text-slate-900">
              Scan QR Code with Girvasa Sender WhatsApp
            </h4>
            <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
              <li>Open <strong>WhatsApp</strong> on the official society sender phone.</li>
              <li>Open <strong>Settings</strong> (or menu <strong>⋮</strong>) and tap <strong>Linked devices</strong>.</li>
              <li>Tap <strong>Link a device</strong> and scan this QR code.</li>
            </ol>
            <p className="text-[11px] text-slate-500">
              Auto-refreshing every 2.5 seconds. As soon as you scan, status switches to CONNECTED automatically.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-2">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <RefreshCw className={`w-4 h-4 ${state === "CONNECTING" ? "animate-spin text-blue-600" : "text-rose-600"}`} />
            <span>
              {state === "CONNECTING"
                ? "Connecting to WhatsApp network and preparing session..."
                : "WhatsApp Gateway Session Needs Attention"}
            </span>
          </div>
          {statusData.lastError && <p className="text-rose-700">{statusData.lastError}</p>}
          <p className="text-[11px] text-slate-500">
            Click <strong>Reset &amp; Generate New QR</strong> if the previous WhatsApp linked session was revoked or stuck.
          </p>
        </div>
      )}
    </div>
  );
}

