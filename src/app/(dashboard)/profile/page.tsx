"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  User,
  Phone,
  Mail,
  ShieldCheck,
  Calendar,
  CheckCircle2,
  Key,
  Smartphone,
  ChevronRight,
  ShieldAlert,
  Lock,
  Pencil,
  Camera,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { useTenant } from "@/lib/tenant/TenantContext";
import { endpoints } from "@/lib/api/endpoints";
import { formatDate } from "@/lib/utils";
import { WhatsAppIcon } from "@/components/common/WhatsAppIcon";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ALLOWED_AVATAR_EXTENSIONS = /\.(jpg|jpeg|png|webp)$/i;

export default function ProfilePage() {
  const {
    user,
    requestOtp,
    changePinWithOtp,
    updateProfile,
    uploadProfilePhoto,
    deleteProfilePhoto,
  } = useAuth();
  const { currentSociety } = useTenant();

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [stagedPhotoFile, setStagedPhotoFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string | null>(null);
  const [pendingRemovePhoto, setPendingRemovePhoto] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [isUpdatingPin, setIsUpdatingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | null = null;

    if (!user?.profileImageKey) {
      setAvatarUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    endpoints.auth
      .getProfilePhotoBlob()
      .then((blob) => {
        if (!active || !blob || blob.size === 0) return;
        objectUrlToRevoke = URL.createObjectURL(blob);
        setAvatarUrl((prev) => {
          if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
          return objectUrlToRevoke;
        });
      })
      .catch(() => {
        if (!active) return;
        setAvatarUrl((prev) => {
          if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
          return null;
        });
      });

    return () => {
      active = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [user?.profileImageKey]);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl && stagedPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(stagedPreviewUrl);
      }
    };
  }, [stagedPreviewUrl]);

  const openEditProfileModal = () => {
    if (stagedPreviewUrl && stagedPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(stagedPreviewUrl);
    }
    setEditFullName(user?.fullName || "");
    setEditEmail(user?.email || "");
    setStagedPhotoFile(null);
    setStagedPreviewUrl(null);
    setPendingRemovePhoto(false);
    setProfileError(null);
    setShowEditModal(true);
  };

  const closeEditProfileModal = () => {
    if (isSavingProfile) return;
    if (stagedPreviewUrl && stagedPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(stagedPreviewUrl);
    }
    setStagedPhotoFile(null);
    setStagedPreviewUrl(null);
    setPendingRemovePhoto(false);
    setProfileError(null);
    setShowEditModal(false);
  };

  const handlePhotoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setProfileError(null);
    const mimeOk = file.type ? ALLOWED_AVATAR_TYPES.has(file.type.toLowerCase()) : false;
    const extOk = ALLOWED_AVATAR_EXTENSIONS.test(file.name);
    if (!mimeOk && !extOk) {
      setProfileError("Unsupported file format. Please select a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size === 0) {
      setProfileError("Selected image file is empty.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setProfileError("Profile photo must be 2 MB or smaller.");
      return;
    }

    if (stagedPreviewUrl && stagedPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(stagedPreviewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    setStagedPhotoFile(file);
    setStagedPreviewUrl(previewUrl);
    setPendingRemovePhoto(false);
  };

  const handleStageRemovePhoto = () => {
    setProfileError(null);
    if (stagedPreviewUrl && stagedPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(stagedPreviewUrl);
    }
    setStagedPhotoFile(null);
    setStagedPreviewUrl(null);
    setPendingRemovePhoto(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const trimmedName = editFullName.trim();
    const trimmedEmail = editEmail.trim();
    if (!trimmedName) {
      setProfileError("Full name is required.");
      return;
    }
    if (trimmedName.length > 200) {
      setProfileError("Full name cannot exceed 200 characters.");
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setProfileError("Enter a valid email address.");
      return;
    }

    setIsSavingProfile(true);
    try {
      if (stagedPhotoFile) {
        await uploadProfilePhoto?.(stagedPhotoFile);
      } else if (pendingRemovePhoto && user?.profileImageKey) {
        await deleteProfilePhoto?.();
      }

      const prevName = (user?.fullName || "").trim();
      const prevEmail = (user?.email || "").trim();
      if (trimmedName !== prevName || trimmedEmail !== prevEmail) {
        await updateProfile?.({
          fullName: trimmedName,
          email: trimmedEmail,
        });
      }

      if (stagedPreviewUrl && stagedPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(stagedPreviewUrl);
      }
      setStagedPhotoFile(null);
      setStagedPreviewUrl(null);
      setPendingRemovePhoto(false);
      setShowEditModal(false);
      setProfileSuccess("Profile updated successfully.");
    } catch (err: any) {
      setProfileError(err?.detail || err?.message || "Failed to save profile changes.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const effectiveModalPreviewUrl = stagedPreviewUrl
    ? stagedPreviewUrl
    : pendingRemovePhoto
      ? null
      : avatarUrl;
  const hasModalPhoto = Boolean(stagedPhotoFile || (!pendingRemovePhoto && (user?.profileImageKey || avatarUrl)));

  useEffect(() => {
    let t: NodeJS.Timeout;
    if (otpSent && resendTimer > 0) {
      t = setTimeout(() => setResendTimer((prev) => prev - 1), 1000);
    }
    return () => clearTimeout(t);
  }, [otpSent, resendTimer]);

  const handleSendChangeOtp = async (channel: "SMS" | "WHATSAPP") => {
    setPinError(null);
    setPinSuccess(null);
    if (!user?.mobileNumber) {
      setPinError("Registered mobile number unavailable.");
      return;
    }
    setIsUpdatingPin(true);
    try {
      const res = await requestOtp(user.mobileNumber, channel, "PIN_CHANGE");
      setOtpSent(true);
      setResendTimer(typeof res.resendAfterSeconds === "number" && res.resendAfterSeconds >= 0 ? res.resendAfterSeconds : 60);
    } catch (err: any) {
      setPinError(err?.detail || err?.message || "Failed to send verification OTP.");
    } finally {
      setIsUpdatingPin(false);
    }
  };

  const handleSubmitPinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinSuccess(null);
    if (!/^\d{4}$/.test(currentPin.trim())) {
      setPinError("Enter your current 4-digit PIN");
      return;
    }
    if (!/^\d{4}$/.test(newPin.trim())) {
      setPinError("New PIN must be 4 digits");
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setPinError("New PIN and confirmation do not match");
      return;
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setPinError("Enter the 6-digit verification OTP");
      return;
    }

    setIsUpdatingPin(true);
    try {
      await changePinWithOtp?.(currentPin.trim(), otp.trim(), newPin.trim());
      setPinSuccess("Login PIN changed successfully.");
      setShowPinForm(false);
      setOtpSent(false);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      setOtp("");
    } catch (err: any) {
      setPinError(err?.detail || err?.message || "Unable to update Login PIN.");
    } finally {
      setIsUpdatingPin(false);
    }
  };

  const assignedRoles = currentSociety?.roles && currentSociety.roles.length > 0
    ? currentSociety.roles
    : ["MEMBER"];

  const granularPermissions = currentSociety?.permissions || [];

  return (
    <div className="flex flex-col w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans antialiased text-[#131b2e]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#47464f] uppercase tracking-wider">
            <span>Identity &amp; Governance</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#787680]" />
            <span className="text-[#070235] font-bold">User Dossier &amp; Access Credentials</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#070235] mt-1">
            User Profile &amp; Access Credentials
          </h1>
          <p className="text-xs sm:text-sm text-[#47464f] mt-0.5">
            Personal identity verification, role-based access control (RBAC), and active session attributes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-[#86f2e4]/30 text-[#006f66] text-xs font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#006a61] animate-pulse"></span>
            Authenticated Session Active
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Personal info & Society context */}
        <div className="lg:col-span-7 space-y-6">
          {/* Personal Identity Card */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-sm font-bold text-[#070235]">Personal Identity Details</span>
              <button
                type="button"
                onClick={openEditProfileModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#070235] transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Profile</span>
              </button>
            </div>

            {profileSuccess && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-medium">
                {profileSuccess}
              </div>
            )}

            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#070235] text-white flex items-center justify-center font-bold text-2xl shadow-md overflow-hidden shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`${user?.fullName || "User"} profile photo`}
                    className="w-full h-full object-cover"
                  />
                ) : user?.fullName ? (
                  user.fullName.charAt(0).toUpperCase()
                ) : (
                  <User className="w-8 h-8" />
                )}
              </div>
              <div className="space-y-0.5">
                <h2 className="text-lg font-bold text-[#070235]">
                  {user?.fullName || "Member User"}
                </h2>
                <div className="flex items-center gap-2 text-xs text-[#47464f]">
                  <span className="font-mono text-slate-400">UID: {user?.id?.substring(0, 12) || "—"}</span>
                  <span>•</span>
                  <span className="text-[#006a61] font-semibold">
                    {assignedRoles[0] || "Resident"}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[#787680] text-[10px] uppercase font-bold flex items-center gap-1">
                  <Phone className="w-3 h-3 text-[#006a61]" /> Registered Mobile
                </span>
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-sm text-[#131b2e]">
                    {user?.mobileNumber || "—"}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    OTP Verified
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[#787680] text-[10px] uppercase font-bold flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[#006a61]" /> Email Address
                </span>
                <span className="font-medium text-xs text-[#131b2e] block truncate">
                  {user?.email || "No email linked"}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[#787680] text-[10px] uppercase font-bold flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-[#006a61]" /> Society Induction Date
                </span>
                <span className="font-medium text-xs text-[#131b2e] block">
                  {user?.createdAt ? formatDate(user.createdAt) : "Active Account"}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[#787680] text-[10px] uppercase font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-[#006a61]" /> Active Society Tenant
                </span>
                <span className="font-medium text-xs text-[#131b2e] block truncate">
                  {currentSociety?.societyName || "Active Society Context"}
                </span>
              </div>
            </div>
          </div>

          {/* Session Security Card */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-sm font-bold text-[#070235]">Active Session &amp; Hardware Token</span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                Session Active
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 text-[#070235]" />
                <div>
                  <span className="font-bold text-[#131b2e] block">Girvasa Portal Session</span>
                  <span className="text-slate-400 text-[10px]">Secure HTTPS Transport • Authenticated User Context</span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-[11px] border border-emerald-200">
                Active Session
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#070235]" />
                  <div>
                    <span className="text-xs font-bold text-[#070235] block">4-Digit Login PIN</span>
                    <span className="text-[11px] text-slate-500">OTP-verified PIN update for portal access</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPinForm((v) => !v);
                    setPinError(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#070235] text-white text-xs font-semibold hover:bg-[#131b2e]"
                >
                  {showPinForm ? "Cancel" : "Change 4-Digit PIN"}
                </button>
              </div>

              {pinSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                  {pinSuccess}
                </div>
              )}

              {showPinForm && (
                <form onSubmit={handleSubmitPinChange} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Current PIN</label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={currentPin}
                        onChange={(e) => {
                          setCurrentPin(e.target.value.replace(/\D/g, ""));
                          if (pinError) setPinError(null);
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white font-mono text-center tracking-widest"
                        placeholder="••••"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">New PIN</label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPin}
                        onChange={(e) => {
                          setNewPin(e.target.value.replace(/\D/g, ""));
                          if (pinError) setPinError(null);
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white font-mono text-center tracking-widest"
                        placeholder="••••"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Confirm PIN</label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={confirmPin}
                        onChange={(e) => {
                          setConfirmPin(e.target.value.replace(/\D/g, ""));
                          if (pinError) setPinError(null);
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white font-mono text-center tracking-widest"
                        placeholder="••••"
                      />
                    </div>
                  </div>

                  {!otpSent ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isUpdatingPin}
                        onClick={() => handleSendChangeOtp("SMS")}
                        className="px-3 py-2 rounded-lg bg-[#107A48] text-white font-semibold disabled:opacity-50"
                      >
                        Send SMS Verification OTP
                      </button>
                      <button
                        type="button"
                        disabled={isUpdatingPin}
                        onClick={() => handleSendChangeOtp("WHATSAPP")}
                        className="px-3 py-2 rounded-lg bg-[#25D366] text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <span className="inline-flex items-center justify-center rounded-full bg-white/95 p-0.5">
                          <WhatsAppIcon className="w-3.5 h-3.5" />
                        </span>
                        <span>Send via WhatsApp</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row gap-2 items-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={otp}
                          onChange={(e) => {
                            setOtp(e.target.value.replace(/\D/g, ""));
                            if (pinError) setPinError(null);
                          }}
                          className="w-full sm:w-44 h-9 px-3 rounded-lg border border-slate-300 bg-white font-mono text-center tracking-widest"
                          placeholder="6-digit OTP"
                        />
                        <button
                          type="submit"
                          disabled={isUpdatingPin}
                          className="px-4 py-2 rounded-lg bg-[#070235] text-white font-semibold disabled:opacity-50"
                        >
                          {isUpdatingPin ? "Updating..." : "Update Login PIN"}
                        </button>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500">
                        <span>{resendTimer > 0 ? `Resend in 00:${resendTimer < 10 ? `0${resendTimer}` : resendTimer}s` : "Resend OTP:"}</span>
                        <button type="button" disabled={resendTimer > 0} onClick={() => handleSendChangeOtp("SMS")} className="font-semibold text-[#107A48] disabled:opacity-40">SMS</button>
                        <button type="button" disabled={resendTimer > 0} onClick={() => handleSendChangeOtp("WHATSAPP")} className="font-semibold text-[#128C7E] inline-flex items-center gap-1 disabled:opacity-40">
                          <WhatsAppIcon className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {pinError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                      {pinError}
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Roles & Permissions Matrix */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-[#070235]" />
                <h3 className="text-sm font-bold text-[#070235]">Assigned Roles &amp; Authorizations</h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#86f2e4]/30 text-[#006f66] text-[10px] font-bold">
                {assignedRoles.length} Roles
              </span>
            </div>

            <div>
              <span className="text-[10px] uppercase font-bold text-[#787680] block mb-2">
                Society Tenant Roles
              </span>
              <div className="flex flex-wrap gap-2">
                {assignedRoles.map((role) => (
                  <span
                    key={role}
                    className="px-3 py-1 rounded-lg bg-[#070235] text-white text-xs font-bold shadow-sm"
                  >
                    {role}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <span className="text-[10px] uppercase font-bold text-[#787680] block">
                Active Granular Permissions ({granularPermissions.length} Capabilities)
              </span>
              {granularPermissions.length > 0 ? (
                <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-1.5 text-xs">
                  {granularPermissions.map((perm) => (
                    <div
                      key={perm}
                      className="flex items-center gap-2 p-1.5 rounded-lg bg-white border border-slate-100/60 font-mono text-[11px] text-[#070235]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#006a61] shrink-0" />
                      <span className="font-semibold">{perm}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 text-center text-xs text-slate-500">
                  <ShieldAlert className="w-6 h-6 text-slate-400 mx-auto mb-1" />
                  <p className="font-semibold text-slate-700">No Granular Permissions Assigned</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Permissions are inherited from your society roles.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showEditModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 id="edit-profile-modal-title" className="text-base font-bold text-[#070235]">
                  Edit Profile
                </h2>
                <p className="text-xs text-[#47464f]">
                  Update your name, email, and profile photo (preview locally before saving).
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditProfileModal}
                disabled={isSavingProfile}
                aria-label="Close Edit Profile modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-5">
              {/* Avatar local preview & actions */}
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="w-20 h-20 rounded-full bg-[#070235] text-white flex items-center justify-center font-bold text-2xl overflow-hidden border-2 border-[#1e295d]/20 shrink-0">
                  {effectiveModalPreviewUrl ? (
                    <img
                      src={effectiveModalPreviewUrl}
                      alt="Profile photo preview"
                      className="w-full h-full object-cover"
                    />
                  ) : editFullName.trim() ? (
                    editFullName.trim().charAt(0).toUpperCase()
                  ) : (
                    <User className="w-8 h-8" />
                  )}
                </div>

                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoFileSelected}
                    className="sr-only"
                    aria-label="Select profile photo"
                  />
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      disabled={isSavingProfile}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#070235] text-white text-xs font-semibold hover:bg-[#131b2e] disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{hasModalPhoto ? "Change Photo" : "Upload Photo"}</span>
                    </button>
                    {hasModalPhoto && (
                      <button
                        type="button"
                        disabled={isSavingProfile}
                        onClick={handleStageRemovePhoto}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Photo</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#787680]">
                    JPG, PNG, or WEBP up to 2 MB. Uploaded only when you click Save Changes.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="edit-profile-fullname" className="block font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="edit-profile-fullname"
                    type="text"
                    maxLength={200}
                    value={editFullName}
                    onChange={(e) => {
                      setEditFullName(e.target.value);
                      if (profileError) setProfileError(null);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-[#131b2e]"
                    placeholder="Enter your full name"
                  />
                </div>

                <div>
                  <label htmlFor="edit-profile-email" className="block font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    id="edit-profile-email"
                    type="email"
                    maxLength={254}
                    value={editEmail}
                    onChange={(e) => {
                      setEditEmail(e.target.value);
                      if (profileError) setProfileError(null);
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-[#131b2e]"
                    placeholder="you@example.com"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Registered Mobile Number (Verified)
                  </label>
                  <div className="flex items-center justify-between h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-sm font-mono text-slate-600">
                    <span>{user?.mobileNumber || "—"}</span>
                    <span className="text-[10px] font-sans font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      OTP Verified
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={closeEditProfileModal}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-4 py-2 rounded-lg bg-[#070235] text-white text-xs font-semibold hover:bg-[#131b2e] disabled:opacity-50"
                >
                  {isSavingProfile ? "Saving..." : "Save Changes"}
                </button>
              </div>

              {profileError && (
                <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {profileError}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
