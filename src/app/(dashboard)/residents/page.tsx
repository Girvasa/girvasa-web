"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Users,
  Search,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Phone,
  ShieldCheck,
  Shield,
  RefreshCw,
  Building,
  Car,
  FileCheck,
  Eye,
  Edit2,
  ChevronRight,
  Filter,
  BadgeCheck,
  FileText,
  Key,
  X,
  Printer,
  MoreVertical,
  Check,
  Send,
  School,
  Heart,
  Sparkles,
  Lock,
  Grid,
  List,
  Clock,
  UserCheck,
  UserX,
  Home,
  Loader2,
  Smartphone,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Modal } from "@/components/common/Modal";
import { AppShareDownloadCard } from "@/components/common/AppShareDownloadCard";
import { endpoints } from "@/lib/api/endpoints";
import { useTenant } from "@/lib/tenant/TenantContext";
import { formatDate } from "@/lib/utils";
import { UnitResponse } from "@/types/structure";

export interface JoinRequestItem {
  id: string;
  referenceNumber: string;
  societyId: string;
  societyName?: string;
  userId: string;
  unitId?: string;
  wingName?: string;
  unitName: string;
  residencyType: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  rejectionReason?: string;
  createdAt: string;
}

interface ResidentProfile {
  id: string;
  userId?: string;
  initials: string;
  name: string;
  unit: string;
  wing: string;
  bhk: string;
  sqft: number;
  occupancyType: "OWNER" | "TENANT" | "VACANT";
  occupancyBadge: string;
  occupancySub: string;
  committeeRole?: string;
  phone: string;
  email: string;
  iceContact: string;
  familyCount: number;
  vehiclesCount: string;
  vehicleDetails: string;
  kycStatus: "VERIFIED" | "PENDING" | "LEGAL";
  kycBadge: string;
  shareCertNo?: string;
  policeRegNo?: string;
  duesStatus: "NIL" | "OVERDUE" | "ADVANCE";
  duesAmount: number;
  duesSub: string;
  allotmentDate: string;
  votingStatus: string;
  agreementReg: string;
  electricityCa: string;
  nominees: string;
  roles?: string[];
}

export default function ResidentsPage() {
  const { activeSocietyId, currentSociety } = useTenant();
  const [search, setSearch] = useState("");
  const [wingFilter, setWingFilter] = useState("all");
  const [occupancyFilter, setOccupancyFilter] = useState("all");
  const [kycFilter, setKycFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  const [selectedResidentId, setSelectedResidentId] = useState<string>("res-1");
  const [isDossierModalOpen, setIsDossierModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isShareAppModalOpen, setIsShareAppModalOpen] = useState(false);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [isUpdatingRoles, setIsUpdatingRoles] = useState(false);
  const [roleUpdateError, setRoleUpdateError] = useState<string | null>(null);

  // Link Flat / Unit Occupancy modal state (allows linking flats to Admin/Accountant without adding a 2nd role)
  const [isLinkFlatModalOpen, setIsLinkFlatModalOpen] = useState(false);
  const [availableUnits, setAvailableUnits] = useState<UnitResponse[]>([]);
  const [linkUnitId, setLinkUnitId] = useState("");
  const [linkOccType, setLinkOccType] = useState<"OWNER" | "TENANT">("OWNER");
  const [isLinkingFlat, setIsLinkingFlat] = useState(false);
  const [linkFlatError, setLinkFlatError] = useState<string | null>(null);

  // Tab switcher and Join Request State
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<"directory" | "requests">("directory");
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectTargetReq, setRejectTargetReq] = useState<JoinRequestItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  // Form for onboarding
  const [onboardForm, setOnboardForm] = useState({
    name: "",
    phone: "",
    email: "",
    flat: "",
    occupancyType: "OWNER",
    familyCount: 1,
  });
  const [isOnboarding, setIsOnboarding] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);
  const [onboardSuccess, setOnboardSuccess] = useState<string | null>(null);

  const [census, setCensus] = useState<ResidentProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLiveMembers = useCallback(async () => {
    if (!activeSocietyId) return;
    setIsLoading(true);
    setError(null);
    setCensus([]);
    let attempt = 0;
    while (attempt < 2) {
      try {
        const data = await endpoints.members.getMembers();
        const rawList = Array.isArray(data) ? data : (data as any)?.data || [];
        if (rawList && rawList.length > 0) {
          const mapped: ResidentProfile[] = rawList.map((m: any) => {
            const name = m.user?.fullName || m.fullName || "Society Resident";
            const unitNo = m.occupancies?.[0]?.unitNumber || m.unitNumber || "Unassigned";
            const wing = m.occupancies?.[0]?.buildingName || m.buildingName || "—";
            const occType = (m.occupancies?.[0]?.occupancyType as any) || (m.roles?.some((r: any) => (typeof r === "string" ? r : r.code) === "TENANT") ? "TENANT" : "OWNER");
            const isOwner = occType === "OWNER";
            const initials = name.split(" ").map((n: string) => n[0]).join("").substring(0, 2).toUpperCase() || "SR";
            const extractedRoles: string[] = (m.roles || []).map((r: any) =>
              (typeof r === "string" ? r : r.code || "").toUpperCase()
            );
            const isAccountant = extractedRoles.includes("ACCOUNTANT");
            const isCommittee = extractedRoles.includes("COMMITTEE_MEMBER");
            const isSocietyAdmin = extractedRoles.includes("SOCIETY_ADMIN");
            const isFacilityManager = extractedRoles.includes("FACILITY_MANAGER");

            const committeeTitle = isSocietyAdmin
              ? "Society Admin"
              : isAccountant
              ? "Accountant (Treasurer)"
              : isCommittee
              ? "Committee Member"
              : isFacilityManager
              ? "Facility Manager"
              : undefined;

            return {
              id: m.id,
              userId: m.user?.id || m.userId,
              initials,
              name,
              unit: unitNo,
              wing,
              bhk: (m.occupancies?.[0] as any)?.configuration || "—",
              sqft: (m.occupancies?.[0] as any)?.areaSqft || 0,
              occupancyType: occType,
              occupancyBadge: isOwner ? "Owner Residing" : "Tenant",
              occupancySub: `Joined: ${m.joinedAt ? formatDate(m.joinedAt) : "Active Member"}`,
              committeeRole: committeeTitle,
              phone: m.user?.mobileNumber || m.mobileNumber || "N/A",
              email: m.user?.email || m.email || "—",
              iceContact: "—",
              familyCount: 0,
              vehiclesCount: "None",
              vehicleDetails: "No pass registered",
              kycStatus: m.status === "ACTIVE" ? "VERIFIED" : "PENDING",
              kycBadge: m.status === "ACTIVE" ? "Fully Verified" : "Verification Pending",
              shareCertNo: isOwner && m.id ? `SC-${m.id.substring(0, 5).toUpperCase()}` : undefined,
              duesStatus: "NIL",
              duesAmount: 0,
              duesSub: "Nil Dues Clean",
              allotmentDate: m.joinedAt ? formatDate(m.joinedAt) : "—",
              votingStatus: isOwner ? "Active Member" : "Non-Voting (Tenant)",
              agreementReg: "—",
              electricityCa: "—",
              nominees: isOwner ? "On File" : "N/A",
              roles: extractedRoles,
            };
          });
          setCensus(mapped);
          setSelectedResidentId((prev) => (mapped.some((x) => x.id === prev) ? prev : mapped[0].id));
        } else {
          setCensus([]);
        }
        setError(null);
        break;
      } catch (err: any) {
        attempt++;
        if (attempt >= 2) {
          setError(err?.detail || err?.message || "Failed to load live society members.");
          setCensus([]);
        } else {
          await new Promise((r) => setTimeout(r, 800));
        }
      } finally {
        setIsLoading(false);
      }
    }
  }, [activeSocietyId]);

  const fetchJoinRequests = useCallback(async () => {
    if (!activeSocietyId) return;
    setIsLoadingRequests(true);
    let attempt = 0;
    while (attempt < 2) {
      try {
        const res: any = await endpoints.joinRequests.getJoinRequests({ status: "PENDING" });
        const list = Array.isArray(res) ? res : res?.data || res?.content || [];
        setJoinRequests(list);
        break;
      } catch {
        attempt++;
        if (attempt >= 2) {
          setJoinRequests([]);
        } else {
          await new Promise((r) => setTimeout(r, 800));
        }
      } finally {
        setIsLoadingRequests(false);
      }
    }
  }, [activeSocietyId]);

  useEffect(() => {
    fetchLiveMembers();
    fetchJoinRequests();
  }, [fetchLiveMembers, fetchJoinRequests]);

  useEffect(() => {
    if (searchParams && searchParams.get("tab") === "requests") {
      setActiveTab("requests");
    }
  }, [searchParams]);

  const handleApproveJoinRequest = async (req: JoinRequestItem) => {
    setActionLoadingId(req.id);
    try {
      await endpoints.joinRequests.approveJoinRequest(req.id);
      setJoinRequests((prev) => prev.filter((r) => r.id !== req.id));
      await fetchLiveMembers();
      alert(`✓ Approved ${req.fullName || "Resident"} for ${req.unitName}! Membership activated.`);
    } catch (err: any) {
      alert(`Failed to approve: ${err?.message || "Unknown error"}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectJoinRequest = async () => {
    if (!rejectTargetReq) return;
    setActionLoadingId(rejectTargetReq.id);
    try {
      await endpoints.joinRequests.rejectJoinRequest(rejectTargetReq.id, rejectionReason);
      setJoinRequests((prev) => prev.filter((r) => r.id !== rejectTargetReq.id));
      setIsRejectModalOpen(false);
      setRejectTargetReq(null);
      setRejectionReason("");
      alert(`Join application for ${rejectTargetReq.fullName || "Resident"} rejected.`);
    } catch (err: any) {
      alert(`Failed to reject: ${err?.message || "Unknown error"}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredCensus = census.filter((item) => {
    if (wingFilter === "wing-a" && !item.unit.startsWith("A")) return false;
    if (wingFilter === "wing-b" && !item.unit.startsWith("B")) return false;
    if (occupancyFilter === "owner" && item.occupancyType !== "OWNER") return false;
    if (occupancyFilter === "tenant" && item.occupancyType !== "TENANT") return false;
    if (occupancyFilter === "vacant" && item.occupancyType !== "VACANT") return false;
    if (kycFilter === "pending" && item.kycStatus === "VERIFIED") return false;

    const q = search.trim().toLowerCase();
    if (
      q &&
      !(item.name || "").toLowerCase().includes(q) &&
      !(item.unit || "").toLowerCase().includes(q) &&
      !(item.phone || "").includes(search.trim())
    ) {
      return false;
    }
    return true;
  });

  const selectedResident =
    census.find((r) => r.id === selectedResidentId) || census[0] || null;

  const AVAILABLE_ROLES = [
    {
      code: "ACCOUNTANT",
      title: "Society Accountant (Treasurer)",
      badge: "Finance & Accounts",
      badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
      description: "Grants access to Maintenance Billing, Invoices, Payment tracking, offline receipt logging, and Financial Reports.",
    },
    {
      code: "COMMITTEE_MEMBER",
      title: "Managing Committee Member",
      badge: "Governance",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
      description: "Grants access to Society Circulars, Complaints resolution, Tenant Police verification review, and Emergency Broadcasts.",
    },
    {
      code: "SOCIETY_ADMIN",
      title: "Society Administrator (President / Secretary)",
      badge: "Full Admin",
      badgeColor: "bg-rose-100 text-rose-800 border-rose-200",
      description: "Full administrative access to Society Settings, Member Onboarding, Wing/Unit configuration, and Role Assignments.",
    },
    {
      code: "FACILITY_MANAGER",
      title: "Facility / Estate Manager",
      badge: "Operations",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      description: "Operational management of Amenities reservation, Parking slot allotments, Visitor gate logs, and Staff management.",
    },
  ];

  const openRoleModal = (resident: ResidentProfile) => {
    setSelectedResidentId(resident.id);
    const initialRoles = resident.roles && resident.roles.length > 0 ? [...resident.roles] : [];
    const hasStaffRole = initialRoles.some((r) =>
      ["SOCIETY_ADMIN", "ACCOUNTANT", "COMMITTEE_MEMBER", "FACILITY_MANAGER"].includes(r)
    );
    const baseRole = resident.occupancyType === "TENANT" ? "TENANT" : "OWNER";
    if (!hasStaffRole && !initialRoles.includes(baseRole) && !initialRoles.includes("RESIDENT")) {
      initialRoles.push(baseRole);
    }
    setSelectedRoles(initialRoles);
    setRoleUpdateError(null);
    setIsRoleModalOpen(true);
  };

  const toggleRoleSelection = (roleCode: string) => {
    setSelectedRoles((prev) => {
      if (prev.includes(roleCode)) {
        return prev.filter((r) => r !== roleCode);
      } else {
        return [...prev, roleCode];
      }
    });
  };

  const handleSaveRoles = async () => {
    if (!selectedResident) return;
    setIsUpdatingRoles(true);
    setRoleUpdateError(null);
    try {
      const baseRole = selectedResident.occupancyType === "TENANT" ? "TENANT" : "OWNER";
      const existingHadResidentRole = (selectedResident.roles || []).some((r) =>
        ["RESIDENT", "OWNER", "TENANT"].includes(r)
      );
      // Preserve single-role Accountant/Admin memberships unless they already carry a resident role or no role was checked
      const finalRoleSet = Array.from(
        new Set(
          existingHadResidentRole || selectedRoles.length === 0
            ? [baseRole, ...selectedRoles]
            : selectedRoles
        )
      );

      await endpoints.members.updateMember(selectedResident.id, {
        roleCodes: finalRoleSet,
      });
      setIsRoleModalOpen(false);
      await fetchLiveMembers();
    } catch (err: any) {
      setRoleUpdateError(err?.detail || err?.message || "Failed to update member roles.");
    } finally {
      setIsUpdatingRoles(false);
    }
  };

  const openLinkFlatModal = async (resident: ResidentProfile) => {
    setSelectedResidentId(resident.id);
    setLinkFlatError(null);
    setLinkOccType("OWNER");
    setIsLinkFlatModalOpen(true);
    try {
      const rawUnits = await endpoints.structure.getUnits();
      const list = Array.isArray(rawUnits) ? rawUnits : (rawUnits as any)?.data || [];
      setAvailableUnits(list);
      setLinkUnitId(list[0]?.id || "");
    } catch {
      setAvailableUnits([]);
      setLinkUnitId("");
      setLinkFlatError("Failed to load society flats.");
    }
  };

  const handleLinkFlat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResident?.userId) {
      setLinkFlatError("Member user identifier is unavailable for unit assignment.");
      return;
    }
    if (!linkUnitId) {
      setLinkFlatError("Select a flat to link.");
      return;
    }
    setIsLinkingFlat(true);
    setLinkFlatError(null);
    try {
      await endpoints.structure.createUnitOccupant(linkUnitId, {
        userId: selectedResident.userId,
        relationshipType: linkOccType,
        isPrimary: true,
      });
      setIsLinkFlatModalOpen(false);
      await fetchLiveMembers();
    } catch (err: any) {
      setLinkFlatError(err?.detail || err?.message || "Failed to link flat occupancy.");
    } finally {
      setIsLinkingFlat(false);
    }
  };

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsOnboarding(true);
    setOnboardError(null);
    setOnboardSuccess(null);
    try {
      await endpoints.members.createMember({
        mobileNumber: onboardForm.phone,
        fullName: onboardForm.name,
        email: onboardForm.email,
        unitNumber: onboardForm.flat,
        occupancyType: onboardForm.occupancyType,
        role: "RESIDENT",
        roleCodes: [onboardForm.occupancyType === "TENANT" ? "TENANT" : "RESIDENT"],
        status: "ACTIVE",
      });
      await fetchLiveMembers();
      setOnboardSuccess(`Resident ${onboardForm.name} onboarded successfully!`);
      setTimeout(() => {
        setIsAddModalOpen(false);
        setOnboardSuccess(null);
        setOnboardForm({ name: "", phone: "", email: "", flat: "", occupancyType: "OWNER", familyCount: 1 });
      }, 1200);
    } catch (err: any) {
      const rawMsg = err?.detail || err?.message || "";
      if (
        rawMsg.toLowerCase().includes("does not exist on the platform") ||
        rawMsg.toLowerCase().includes("user must register via otp") ||
        err?.code === "RESOURCE_NOT_FOUND"
      ) {
        setOnboardError(
          `User with mobile number "${onboardForm.phone}" has not verified their phone on Girvasa yet. Per security compliance, the resident must complete mobile OTP verification once before an administrator can link them to a society.`
        );
      } else {
        setOnboardError(rawMsg || "Failed to onboard resident. Please check member details.");
      }
    } finally {
      setIsOnboarding(false);
    }
  };

  return (
    <div className="flex flex-col w-full space-y-6">
      {/* 1. Top Breadcrumb & Action Header (Stitch Design) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <span>Society Management</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#006a61] font-bold">Occupancy Ledger &amp; Census</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Residents &amp; Occupancy Directory
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#86f2e4]/30 text-[#006f66] text-xs font-bold border border-[#86f2e4]">
              {census.length} Members Live
            </span>
          </div>
          <p className="text-xs text-slate-500 max-w-3xl mt-1">
            Manage unit allotments, owner vs tenant profiles, family census, domestic staff passes, statutory Maharashtra Co-operative Societies (MCS) compliance, and police verification archives.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setIsShareAppModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-xs font-semibold shadow-sm transition-all"
          >
            <Smartphone className="w-4 h-4 text-emerald-700" />
            <span>Share App (APK)</span>
          </button>
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-sm transition-all"
          >
            <Upload className="w-4 h-4 text-slate-500" />
            <span>Bulk CSV Import Wizard</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#070235] hover:bg-[#1e1b4b] text-white text-xs font-semibold shadow-md transition-all"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Onboard New Resident</span>
          </button>
        </div>
      </div>

      {/* Tabs Switcher & Quick Notification Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("directory")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "directory"
                ? "bg-[#070235] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Census &amp; Occupancy Directory</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] ${
              activeTab === "directory" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
            }`}>
              {census.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("requests")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "requests"
                ? "bg-[#070235] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Clock className="w-4 h-4 text-amber-500" />
            <span>Pending Join Requests</span>
            {joinRequests.length > 0 ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500 text-white font-bold animate-pulse">
                {joinRequests.length} New
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-500">
                0
              </span>
            )}
          </button>
        </div>

        {activeTab === "directory" && joinRequests.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            <span className="font-semibold">{joinRequests.length} resident registration request(s) waiting for approval</span>
            <button
              type="button"
              onClick={() => setActiveTab("requests")}
              className="ml-2 font-bold text-amber-900 underline hover:text-amber-700"
            >
              Review Now &rarr;
            </button>
          </div>
        )}
      </div>

      {activeTab === "requests" ? (
        /* Join Requests Management View */
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">Society Resident Join &amp; Registration Requests</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review new resident registrations submitted via mobile/web. Approving automatically binds the member to their unit and sends a push notification unlocking their dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchJoinRequests}
                disabled={isLoadingRequests}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
              >
                <Loader2 className={`w-3.5 h-3.5 ${isLoadingRequests ? "animate-spin" : ""}`} />
                <span>Refresh Requests</span>
              </button>
            </div>

            {isLoadingRequests ? (
              <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
                <Loader2 className="w-8 h-8 text-[#070235] animate-spin mb-2" />
                <span className="text-xs font-semibold text-slate-700">Loading pending requests...</span>
              </div>
            ) : joinRequests.length === 0 ? (
              <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">All Registration Requests Cleared</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-md">
                  There are currently no pending resident join applications. When new users register for this society via the mobile app, their requests will appear here instantly for verification.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
                {joinRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 shadow-sm p-4 flex flex-col justify-between transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-[#070235] text-white flex items-center justify-center font-bold text-sm">
                            {(req.fullName || "UR").slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900 text-sm leading-tight">{req.fullName || "Unregistered User"}</h4>
                            <span className="text-[11px] font-mono text-slate-400">Ref: {req.referenceNumber}</span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          PENDING
                        </span>
                      </div>

                      <div className="space-y-1.5 py-3 border-y border-slate-100 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Requested Unit:</span>
                          <span className="font-bold text-slate-900">
                            {req.unitName} {req.wingName ? `(${req.wingName})` : ""}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Residency Type:</span>
                          <span className="font-semibold text-slate-700 px-2 py-0.5 rounded bg-slate-100 text-[11px]">
                            {req.residencyType}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Mobile:</span>
                          <span className="font-mono text-slate-800 font-semibold">{req.phoneNumber}</span>
                        </div>
                        {req.email && (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Email:</span>
                            <span className="text-slate-700 truncate max-w-[180px]">{req.email}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                          <span>Applied on:</span>
                          <span>{req.createdAt ? formatDate(req.createdAt) : "Recently"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 mt-1">
                      <button
                        type="button"
                        disabled={actionLoadingId === req.id}
                        onClick={() => {
                          setRejectTargetReq(req);
                          setIsRejectModalOpen(true);
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionLoadingId === req.id}
                        onClick={() => handleApproveJoinRequest(req)}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
                      >
                        {actionLoadingId === req.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5" />
                        )}
                        <span>Approve</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>

      {/* 2. Statistical Metric Grid (Audit-Grade Civic Analytics - 5 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Total Population */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Population</span>
            <Users className="w-4 h-4 text-[#070235]" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-slate-900">
              {census.reduce((acc, r) => acc + (r.familyCount || 1), 0)}
            </span>
            <span className="text-xs text-slate-500 ml-1 font-medium">Individuals</span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 pt-1 bg-[#f2f3ff] px-2.5 py-1 rounded-lg">
            <span>Occupancy density:</span>
            <span className="font-bold text-slate-900">
              {census.length > 0 ? (census.reduce((acc, r) => acc + (r.familyCount || 1), 0) / census.length).toFixed(1) : "0"} / flat
            </span>
          </div>
        </div>

        {/* Card 2: Primary Owners */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Primary Owners</span>
            <Building className="w-4 h-4 text-[#070235]" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-slate-900">
              {census.filter((r) => r.occupancyType === "OWNER").length}
            </span>
            <span className="text-xs text-[#006a61] ml-1 font-bold">
              {census.length > 0
                ? Math.round(
                    (census.filter((r) => r.occupancyType === "OWNER").length / census.length) * 1000
                  ) / 10
                : 0}
              %
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 bg-[#f2f3ff] px-2.5 py-1 rounded-lg">
            <span>Share Certificates:</span>
            <span className="font-bold text-[#006a61]">
              {census.filter((r) => r.occupancyType === "OWNER").length} Issued
            </span>
          </div>
        </div>

        {/* Card 3: Active Tenancies */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Active Tenancies</span>
            <Key className="w-4 h-4 text-[#070235]" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-slate-900">
              {census.filter((r) => r.occupancyType === "TENANT").length}
            </span>
            <span className="text-xs text-slate-500 ml-1 font-semibold">
              {census.length > 0
                ? Math.round(
                    (census.filter((r) => r.occupancyType === "TENANT").length / census.length) * 1000
                  ) / 10
                : 0}
              %
            </span>
          </div>
          <div className="flex items-center justify-between text-xs bg-[#f2f3ff] px-2.5 py-1 rounded-lg">
            <span>Regd Lease Deeds:</span>
            <span className="font-bold text-slate-900">
              {census.filter((r) => r.occupancyType === "TENANT").length} Valid
            </span>
          </div>
        </div>

        {/* Card 4: Police Verification */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Police Verification</span>
            <ShieldCheck className="w-4 h-4 text-[#006a61]" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-slate-900">
              {census.filter((r) => r.kycStatus === "VERIFIED").length}{" "}
              <span className="text-base text-slate-400 font-normal">/ {census.length}</span>
            </span>
          </div>
          <div className="flex items-center justify-between text-xs bg-[#86f2e4]/30 text-[#006f66] px-2.5 py-1 rounded-lg">
            <span className="font-semibold">
              {census.filter((r) => r.kycStatus === "PENDING").length} Pending
            </span>
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Card 5: Allotted Units */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Allotted Units</span>
            <BadgeCheck className="w-4 h-4 text-[#070235]" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-slate-900">{census.length}</span>
            <span className="text-xs text-slate-500 ml-1 font-medium">Allotments</span>
          </div>
          <div className="flex items-center justify-between text-xs bg-[#f2f3ff] px-2.5 py-1 rounded-lg">
            <span className="text-slate-500">Occupancy status:</span>
            <span className="font-bold text-[#006a61]">
              {census.length > 0 ? "100% Active" : "No Allotments"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Filter & Search Console */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col gap-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          {/* Main Search Bar */}
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Resident Name, Flat No (e.g. A-402), Mobile (+91), or Vehicle No..."
              className="w-full h-10 pl-10 pr-9 bg-[#f2f3ff] rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#070235]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Faceted Filters */}
          <div className="lg:col-span-2">
            <select
              value={wingFilter}
              onChange={(e) => setWingFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#f2f3ff] text-slate-800 text-xs font-semibold rounded-xl focus:outline-none cursor-pointer"
            >
              <option value="all">All Wings &amp; Floors</option>
              <option value="wing-a">Wing A (1-10 Floors)</option>
              <option value="wing-b">Wing B (1-10 Floors)</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={occupancyFilter}
              onChange={(e) => setOccupancyFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#f2f3ff] text-slate-800 text-xs font-semibold rounded-xl focus:outline-none cursor-pointer"
            >
              <option value="all">Occupancy: All Types</option>
              <option value="owner">Owner-Residing</option>
              <option value="tenant">Tenant (Registered Lease)</option>
              <option value="vacant">Vacant / Locked Flat</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={kycFilter}
              onChange={(e) => setKycFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#f2f3ff] text-slate-800 text-xs font-semibold rounded-xl focus:outline-none cursor-pointer"
            >
              <option value="all">KYC: All Statuses</option>
              <option value="verified">Fully Verified</option>
              <option value="pending">Police Verification Pending</option>
            </select>
          </div>

          <div className="lg:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setWingFilter("all");
                setOccupancyFilter("all");
                setKycFilter("all");
              }}
              className="w-full h-10 flex items-center justify-center gap-1 rounded-xl bg-[#eaedff] hover:bg-[#dae2fd] text-slate-700 text-xs font-semibold transition-colors"
              title="Reset Filters"
            >
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Quick Filter Tags & View Options */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 uppercase tracking-wider text-[11px] font-semibold mr-1">
              Active Facets:
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#eaedff] text-[#070235] text-xs font-semibold">
              <span>Showing: {filteredCensus.length} Units</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f2f3ff] text-slate-700 text-xs">
              <span>Tenant Police Check Mandate Active</span>
            </span>
          </div>

          <div className="flex items-center gap-3 text-slate-500">
            <span>Showing {filteredCensus.length} of 164 total flats</span>
            <div className="flex items-center rounded-xl bg-[#f2f3ff] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === "table" ? "bg-white text-[#070235] shadow-sm" : "text-slate-400 hover:text-slate-600"
                }`}
                title="Tabular View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === "grid" ? "bg-white text-[#070235] shadow-sm" : "text-slate-400 hover:text-slate-600"
                }`}
                title="Grid View"
              >
                <Grid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Master Layout Split: Table (Left/Center) + Active Quick Inspector Drawer (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Table View Container (8 cols) */}
        <div className="xl:col-span-8 bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden flex flex-col">
          {isLoading ? (
            <div className="p-16 text-center text-slate-500 flex flex-col items-center justify-center">
              <div className="w-8 h-8 border-4 border-[#070235] border-t-transparent rounded-full animate-spin mb-3" />
              <span className="font-semibold text-slate-800 text-sm">Loading Society Census...</span>
              <span className="text-xs text-slate-400 mt-1">Connecting to live API endpoint</span>
            </div>
          ) : error ? (
            <div className="p-10 text-center text-red-600 bg-red-50/80 rounded-xl m-4 flex flex-col items-center justify-center gap-2">
              <AlertTriangle className="w-8 h-8 text-red-500" />
              <span className="font-semibold text-sm">{error}</span>
              <button
                type="button"
                onClick={() => fetchLiveMembers()}
                className="mt-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                Retry API Request
              </button>
            </div>
          ) : filteredCensus.length === 0 ? (
            <div className="p-16 text-center text-slate-500 flex flex-col items-center justify-center">
              <Users className="w-12 h-12 text-slate-300 mb-3" />
              <span className="font-bold text-slate-800 text-base">No Residents Found</span>
              <p className="text-slate-400 text-xs mt-1 max-w-sm">
                {search || wingFilter !== "all" || occupancyFilter !== "all" || kycFilter !== "all"
                  ? "No residents match the active filter criteria."
                  : "No residents enrolled in this society yet. Click '+ Onboard New Resident' to add members."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#f2f3ff] text-slate-600 font-semibold h-11 uppercase tracking-wider">
                      <th className="px-4 py-2">Resident / Flat</th>
                      <th className="px-4 py-2">Tenure &amp; Association</th>
                      <th className="px-4 py-2">Contact &amp; Privacy</th>
                      <th className="px-4 py-2">Household &amp; Assets</th>
                      <th className="px-4 py-2">Statutory KYC</th>
                      <th className="px-4 py-2 text-right">Dues Ledger</th>
                      <th className="px-4 py-2 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                {filteredCensus.map((r) => {
                  const isSelected = r.id === selectedResidentId;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedResidentId(r.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#eaedff]/60 border-l-4 border-[#070235]"
                          : r.duesStatus === "OVERDUE"
                          ? "bg-[#ffdad6]/20 hover:bg-[#ffdad6]/30"
                          : "hover:bg-[#f2f3ff]/60"
                      }`}
                    >
                      {/* Resident / Flat */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                              r.occupancyType === "OWNER"
                                ? "bg-[#070235] text-white"
                                : r.occupancyType === "TENANT"
                                ? "bg-[#86f2e4] text-[#006f66]"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {r.initials}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 text-sm truncate">{r.name}</span>
                              {r.occupancyType === "OWNER" && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#006a61]" />
                              )}
                              {r.committeeRole && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-tight inline-flex items-center gap-1 border ${
                                    r.committeeRole.includes("Accountant")
                                      ? "bg-purple-100 text-purple-800 border-purple-200"
                                      : r.committeeRole.includes("Admin")
                                      ? "bg-rose-100 text-rose-800 border-rose-200"
                                      : "bg-blue-100 text-blue-800 border-blue-200"
                                  }`}
                                >
                                  <Shield className="w-2.5 h-2.5" />
                                  {r.committeeRole}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-slate-500 text-[11px]">
                              <span className="font-bold text-[#070235]">Flat {r.unit}</span>
                              <span>•</span>
                              <span>
                                {r.wing} ({r.bhk}, {r.sqft} sq.ft)
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Tenure & Association */}
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                              r.occupancyType === "OWNER"
                                ? "bg-[#eaedff] text-[#070235]"
                                : r.occupancyType === "TENANT"
                                ? "bg-amber-100 text-amber-900"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                r.occupancyType === "OWNER" ? "bg-[#070235]" : "bg-amber-600"
                              }`}
                            ></span>
                            {r.occupancyBadge}
                          </span>
                          <span className="text-slate-400 text-[11px]">{r.occupancySub}</span>
                        </div>
                      </td>

                      {/* Contact & Privacy */}
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-900">{r.phone}</span>
                          <span className="text-slate-400 text-[11px]">{r.email}</span>
                          <span className="text-slate-400 text-[10px]">{r.iceContact}</span>
                        </div>
                      </td>

                      {/* Household & Assets */}
                      <td className="px-4 py-3">
                        <div className="flex flex-col text-slate-500 text-[11px] gap-0.5">
                          <span className="font-bold text-slate-900">
                            {r.familyCount > 0 ? `${r.familyCount} Family Members` : "0 Occupants"}
                          </span>
                          <span>{r.vehiclesCount}</span>
                          <span className="text-slate-400 text-[10px]">{r.vehicleDetails}</span>
                        </div>
                      </td>

                      {/* Statutory KYC */}
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                              r.kycStatus === "VERIFIED"
                                ? "bg-[#86f2e4]/30 text-[#006f66]"
                                : "bg-[#ffdad6] text-[#93000a]"
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {r.kycBadge}
                          </span>
                          <span className="text-slate-400 text-[10px]">
                            {r.shareCertNo || r.policeRegNo || "Registration Complete"}
                          </span>
                        </div>
                      </td>

                      {/* Dues Ledger */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-col items-end">
                          <span
                            className={`font-bold text-xs ${
                              r.duesStatus === "OVERDUE" ? "text-[#ba1a1a]" : "text-[#006a61]"
                            }`}
                          >
                            {r.duesAmount > 0 ? `₹${r.duesAmount.toLocaleString()}` : "₹0.00"}
                          </span>
                          <span
                            className={`text-[10px] font-semibold ${
                              r.duesStatus === "OVERDUE" ? "text-[#ba1a1a]" : "text-[#006a61]"
                            }`}
                          >
                            {r.duesSub}
                          </span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openLinkFlatModal(r);
                            }}
                            className="p-1.5 rounded-lg hover:bg-emerald-100 text-emerald-700 transition-colors"
                            title="Link Flat / Unit Ownership (works for Admin, Accountant & Residents)"
                          >
                            <Home className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRoleModal(r);
                            }}
                            className="p-1.5 rounded-lg hover:bg-purple-100 text-purple-700 transition-colors"
                            title="Assign Roles / Designation (Accountant, Committee Member, etc.)"
                          >
                            <Shield className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResidentId(r.id);
                              setIsDossierModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg hover:bg-[#eaedff] text-[#070235] transition-colors"
                            title="View Dossier"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination and Audit Footer */}
          <div className="px-4 py-3 bg-[#f2f3ff] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 border-t border-slate-200">
            <div className="flex items-center gap-2">
              <span>Showing records 1 - {filteredCensus.length} of {census.length} total members</span>
              <span>•</span>
              <span className="text-[#006a61] font-semibold">
                Society Census Live API Data
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-400 disabled:opacity-50"
                disabled
              >
                Previous
              </button>
              <button type="button" className="px-2.5 py-1 rounded-lg bg-[#070235] text-white font-bold">
                1
              </button>
              <button type="button" className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50">
                Next
              </button>
            </div>
          </div>
          </>
          )}
        </div>

        {/* Quick Resident Details Side Drawer (4 cols sticky top-20 - Stitch Design) */}
        {selectedResident ? (
        <div className="xl:col-span-4 bg-white rounded-2xl shadow-md border border-slate-200/80 p-5 flex flex-col gap-4 sticky top-20 text-xs">
          {/* Drawer Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#070235] text-white flex items-center justify-center font-bold text-base shadow-sm">
                {selectedResident.initials}
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 text-base">{selectedResident.name}</h3>
                  <span className="px-2 py-0.5 rounded-lg bg-[#86f2e4]/30 text-[#006f66] font-bold text-xs">
                    {selectedResident.unit}
                  </span>
                </div>
                {selectedResident.committeeRole && (
                  <span
                    className={`mt-1 px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 w-fit border ${
                      selectedResident.committeeRole.includes("Accountant")
                        ? "bg-purple-100 text-purple-800 border-purple-200"
                        : selectedResident.committeeRole.includes("Admin")
                        ? "bg-rose-100 text-rose-800 border-rose-200"
                        : "bg-blue-100 text-blue-800 border-blue-200"
                    }`}
                  >
                    <Shield className="w-3 h-3" />
                    {selectedResident.committeeRole}
                  </span>
                )}
                <span className="text-slate-400 text-xs mt-0.5">
                  Unit Allotment Date: {selectedResident.allotmentDate}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="p-2 rounded-xl hover:bg-[#eaedff] text-slate-600 transition-colors"
                title="Print Resident Dossier"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Role & Committee Designation Card */}
          <div className="p-3.5 bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200/80 rounded-2xl flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-xs">Society Designation</h4>
                  <p className="text-[10px] text-slate-500 font-medium">
                    {selectedResident.committeeRole || "Standard Member (No Executive Role)"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openRoleModal(selectedResident)}
                className="px-2.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px] transition-colors flex items-center gap-1 shadow-xs"
              >
                <Shield className="w-3 h-3" />
                Manage Roles
              </button>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              In residential societies, flat owners are appointed as Accountant (Treasurer), Committee Members, or President. Assign designations to grant access to the Finance suite or Admin tools.
            </p>
          </div>

          {/* Member Profile Dossier */}
          <div className="bg-[#f2f3ff] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Statutory Member Details
              </span>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#006a61]" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex flex-col">
                <span className="text-slate-400 text-[11px]">Primary Contact:</span>
                <span className="font-mono font-bold text-slate-900">{selectedResident.phone || "—"}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-slate-400 text-[11px]">Membership Status:</span>
                <span className="font-bold text-[#006a61]">{selectedResident.kycStatus || "VERIFIED"}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-slate-400 text-[11px]">Share Certificate:</span>
                <span className="font-semibold text-slate-900">{selectedResident.shareCertNo || "—"}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-slate-400 text-[11px]">Voting Membership:</span>
                <span className="font-semibold text-slate-900">{selectedResident.votingStatus || "Verified"}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-slate-400 text-[11px]">Occupancy Category:</span>
                <span className="font-semibold text-slate-900">{selectedResident.occupancyBadge || "Resident"}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-slate-400 text-[11px]">Induction Date:</span>
                <span className="font-semibold text-slate-900">{selectedResident.allotmentDate || "—"}</span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Society Census Roster Record</span>
            <span className="font-mono text-slate-700 text-[11px]">UID: #{selectedResident.id?.substring(0, 8)}</span>
          </div>
        </div>
        ) : (
          <div className="xl:col-span-4 bg-white rounded-2xl border border-dashed border-slate-200 p-8 flex flex-col items-center justify-center text-center text-xs text-slate-500">
            <Users className="w-10 h-10 text-slate-300 mb-2" />
            <span className="font-semibold text-slate-700">No Resident Selected</span>
            <p className="text-slate-400 mt-1">Select a resident from the table to view statutory profile details.</p>
          </div>
        )}
      </div>
      </>
      )}

      {/* 5. Onboard New Resident Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {
          if (!isOnboarding) {
            setIsAddModalOpen(false);
            setOnboardError(null);
            setOnboardSuccess(null);
          }
        }}
        title="Onboard New Resident / Flat Allotment"
        description="Add a resident to this society's statutory census directory. Users must complete mobile OTP verification."
        maxWidth="md"
      >
        <form onSubmit={handleOnboardSubmit} className="space-y-4 text-xs pt-1">
          {/* Informational Guidance Notice */}
          <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl flex items-start gap-2.5 text-blue-900 text-[11px] leading-relaxed">
            <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Security Requirement:</span> For tenant data protection, a resident must have logged into Girvasa at least once via mobile OTP before being enrolled by an admin. Alternatively, residents can register via their app and submit a self-service join request under <span className="font-semibold underline">Pending Join Requests</span>.
            </div>
          </div>

          {/* Error Banner */}
          {onboardError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800 text-xs">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">Resident Not Yet Registered on Girvasa</div>
                <div className="text-[11px] text-rose-700 leading-relaxed">{onboardError}</div>
                <div className="text-[11px] text-slate-600 pt-1 border-t border-rose-200/60 mt-1">
                  <strong>Recommended Next Step:</strong> Ask <span className="font-bold text-slate-900">{onboardForm.name || "the resident"}</span> to log into Girvasa once using <span className="font-mono font-bold text-slate-900">{onboardForm.phone || "their mobile number"}</span> via OTP. Once verified, you can onboard them here immediately.
                </div>
                {onboardForm.phone && (
                  <div className="pt-2">
                    <a
                      href={`https://api.whatsapp.com/send?phone=91${onboardForm.phone.replace(/[^0-9]/g, "").slice(-10)}&text=${encodeURIComponent(
                        `Hello ${onboardForm.name || "Resident"},\n\nYou have been invited to join Shree Sai Mauli Society (Flat ${onboardForm.flat || "Allotment"}) on Girvasa Society OS.\n\nPlease verify your mobile number and activate your resident account here:\nhttps://girvasa-web.vercel.app`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send WhatsApp Invite to {onboardForm.phone}
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Success Banner */}
          {onboardSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{onboardSuccess}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              disabled={isOnboarding}
              value={onboardForm.name}
              onChange={(e) => setOnboardForm({ ...onboardForm, name: e.target.value })}
              placeholder="e.g. Rahul Deshmukh"
              className="w-full h-10 px-3 bg-[#f2f3ff] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#070235] text-slate-900 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                required
                disabled={isOnboarding}
                value={onboardForm.phone}
                onChange={(e) => setOnboardForm({ ...onboardForm, phone: e.target.value })}
                placeholder="+91 98765 43210"
                className="w-full h-10 px-3 bg-[#f2f3ff] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#070235] text-slate-900 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                disabled={isOnboarding}
                value={onboardForm.email}
                onChange={(e) => setOnboardForm({ ...onboardForm, email: e.target.value })}
                placeholder="name@domain.com"
                className="w-full h-10 px-3 bg-[#f2f3ff] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#070235] text-slate-900 disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Flat / Unit Number
              </label>
              <input
                type="text"
                required
                disabled={isOnboarding}
                value={onboardForm.flat}
                onChange={(e) => setOnboardForm({ ...onboardForm, flat: e.target.value })}
                placeholder="e.g. A-402"
                className="w-full h-10 px-3 bg-[#f2f3ff] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#070235] text-slate-900 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Occupancy Type
              </label>
              <select
                disabled={isOnboarding}
                value={onboardForm.occupancyType}
                onChange={(e) => setOnboardForm({ ...onboardForm, occupancyType: e.target.value })}
                className="w-full h-10 px-3 bg-[#f2f3ff] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#070235] text-slate-900 disabled:opacity-60"
              >
                <option value="OWNER">Owner Residing</option>
                <option value="TENANT">Tenant (Lease Agreement)</option>
                <option value="VACANT">Vacant / Investor Unit</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              disabled={isOnboarding}
              onClick={() => {
                setIsAddModalOpen(false);
                setOnboardError(null);
                setOnboardSuccess(null);
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isOnboarding || !!onboardSuccess}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#070235] text-white font-bold hover:bg-[#1e1b4b] transition-colors disabled:opacity-50"
            >
              {isOnboarding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isOnboarding ? "Onboarding Resident..." : "Onboard & Generate Form 14"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* 6. Bulk CSV Import Wizard Modal */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        title="Bulk Census & Resident CSV Import"
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            Upload your society membership census list in CSV format. Columns supported:{" "}
            <span className="font-mono bg-slate-100 px-1 py-0.5 rounded">
              unit, full_name, mobile, email, occupancy_type, share_cert_no
            </span>.
          </p>
          <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center hover:bg-slate-50 transition-colors cursor-pointer">
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <div className="font-bold text-slate-900">Click or Drag CSV File Here</div>
            <div className="text-slate-400 text-[11px] mt-1">Maximum file size: 5MB</div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsImportModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-[#070235] text-white font-bold hover:bg-[#1e1b4b]"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* 7. Resident Member Dossier Modal */}
      <Modal
        isOpen={isDossierModalOpen && !!selectedResident}
        onClose={() => setIsDossierModalOpen(false)}
        title="Resident Member Dossier"
        description="Comprehensive statutory member record, unit allotment details, KYC compliance, and dues statement."
        maxWidth="md"
      >
        {selectedResident && (
          <div className="space-y-4 pt-1 text-xs">
            <div className="flex items-center gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-100">
              <div className="w-12 h-12 rounded-2xl bg-[#070235] text-white flex items-center justify-center font-bold text-base shrink-0 shadow-sm">
                {selectedResident.initials}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-slate-900 text-sm truncate">{selectedResident.name}</h4>
                  <span className="px-2 py-0.5 rounded-lg bg-[#86f2e4]/30 text-[#006f66] font-bold text-xs">
                    Flat {selectedResident.unit}
                  </span>
                </div>
                <span className="text-slate-400 text-xs mt-0.5 block">
                  Induction Date: {selectedResident.allotmentDate}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl border border-slate-100 bg-white shadow-xs">
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">Primary Contact</span>
                <span className="font-mono font-bold text-slate-900 text-xs mt-0.5 block">{selectedResident.phone || "—"}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">Membership Status</span>
                <span className="font-bold text-[#006a61] text-xs mt-0.5 block">{selectedResident.kycStatus || "VERIFIED"}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">Occupancy Category</span>
                <span className="font-semibold text-slate-900 text-xs mt-0.5 block">{selectedResident.occupancyBadge || "Resident"}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">Share Certificate</span>
                <span className="font-semibold text-slate-900 text-xs mt-0.5 block">{selectedResident.shareCertNo || "—"}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">Voting Rights</span>
                <span className="font-semibold text-slate-900 text-xs mt-0.5 block">{selectedResident.votingStatus || "Verified"}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">Outstanding Dues</span>
                <span className={`font-bold text-xs mt-0.5 block ${selectedResident.duesStatus === "OVERDUE" ? "text-rose-600" : "text-[#006a61]"}`}>
                  {selectedResident.duesAmount > 0 ? `₹${selectedResident.duesAmount.toLocaleString()}` : "NIL (Current)"}
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-slate-600">
              <span>Society Census UID:</span>
              <span className="font-mono font-bold text-[#070235]">#{selectedResident.id?.substring(0, 8)}</span>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsDossierModalOpen(false);
                  openRoleModal(selectedResident);
                }}
                className="px-3 py-2 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                Manage Designation
              </button>
              <button
                type="button"
                onClick={() => setIsDossierModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold"
              >
                Close Dossier
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 8. Reject Resident Registration Modal */}
      <Modal
        isOpen={isRejectModalOpen && !!rejectTargetReq}
        onClose={() => {
          setIsRejectModalOpen(false);
          setRejectTargetReq(null);
          setRejectionReason("");
        }}
        title="Reject Resident Registration Request"
        description="Provide a clear reason for rejecting this join request. The applicant will be notified via mobile push and SMS/WhatsApp."
        maxWidth="md"
      >
        {rejectTargetReq && (
          <div className="space-y-4 pt-1 text-xs">
            <div className="p-3.5 bg-rose-50 border border-rose-100 rounded-xl text-rose-800">
              <div className="font-bold text-sm">{rejectTargetReq.fullName || "Applicant"}</div>
              <div className="text-xs text-rose-600 mt-0.5">
                Requested Unit: <span className="font-semibold">{rejectTargetReq.unitName} {rejectTargetReq.wingName ? `(${rejectTargetReq.wingName})` : ""}</span> • {rejectTargetReq.residencyType} • Ref: {rejectTargetReq.referenceNumber}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Reason for Rejection <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Unverified tenancy agreement, incorrect unit allotment details, or invalid contact."
                className="w-full p-3 bg-[#f2f3ff] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#070235] text-slate-900 placeholder:text-slate-400 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsRejectModalOpen(false);
                  setRejectTargetReq(null);
                  setRejectionReason("");
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectionReason.trim() || actionLoadingId === rejectTargetReq.id}
                onClick={handleRejectJoinRequest}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold transition-colors"
              >
                {actionLoadingId === rejectTargetReq.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Rejection
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* 9. Manage Society Roles & Designation Modal */}
      <Modal
        isOpen={isRoleModalOpen && !!selectedResident}
        onClose={() => {
          if (!isUpdatingRoles) {
            setIsRoleModalOpen(false);
            setRoleUpdateError(null);
          }
        }}
        title="Assign Society Designation & Executive Roles"
        description="Assign executive committee designations (e.g. Accountant / Treasurer, Committee Member, Admin) to flat owners or residents to grant authorized portal permissions."
        maxWidth="lg"
      >
        {selectedResident && (
          <div className="space-y-4 pt-1 text-xs">
            {/* Member Summary Header */}
            <div className="flex items-center gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
              <div className="w-11 h-11 rounded-xl bg-[#070235] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
                {selectedResident.initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-bold text-slate-900 text-sm">{selectedResident.name}</h4>
                  <span className="px-2 py-0.5 rounded-md bg-[#86f2e4]/30 text-[#006f66] font-bold text-xs">
                    Flat {selectedResident.unit}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-semibold text-[11px]">
                    {selectedResident.occupancyBadge}
                  </span>
                </div>
                <div className="text-slate-500 text-[11px] mt-0.5 flex items-center gap-2">
                  <span>Contact: {selectedResident.phone}</span>
                  <span>•</span>
                  <span>Wing: {selectedResident.wing}</span>
                </div>
              </div>
            </div>

            {/* Base Occupancy Notice */}
            <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="text-blue-900 text-[11px] leading-relaxed">
                <span className="font-bold">Base Occupancy ({selectedResident.occupancyType === "TENANT" ? "Tenant" : "Flat Owner"}):</span>{" "}
                Always preserved. Adding executive committee designations grants administrative and financial access without affecting their residential unit allotment or share certificate.
              </div>
            </div>

            {/* Error Banner */}
            {roleUpdateError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-rose-700 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{roleUpdateError}</span>
              </div>
            )}

            {/* Executive Role Cards */}
            <div className="space-y-2.5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Select Administrative &amp; Committee Roles
              </label>

              {AVAILABLE_ROLES.map((role) => {
                const isChecked = selectedRoles.includes(role.code);
                return (
                  <label
                    key={role.code}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                      isChecked
                        ? "bg-purple-50/60 border-purple-300 ring-1 ring-purple-400"
                        : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={isUpdatingRoles}
                      onChange={() => toggleRoleSelection(role.code)}
                      className="mt-1 w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-slate-300 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-xs">{role.title}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${role.badgeColor}`}>
                          {role.badge}
                        </span>
                      </div>
                      <p className="text-slate-500 text-[11px] mt-1 leading-normal">
                        {role.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={isUpdatingRoles}
                onClick={() => {
                  setIsRoleModalOpen(false);
                  setRoleUpdateError(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingRoles}
                onClick={handleSaveRoles}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#070235] hover:bg-[#070235]/90 text-white font-bold text-xs shadow-sm transition-colors disabled:opacity-50"
              >
                {isUpdatingRoles ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating Roles &amp; Permissions...</span>
                  </>
                ) : (
                  <>
                    <Shield className="w-3.5 h-3.5" />
                    <span>Save Designation Changes</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Link Flat Ownership / Occupancy Modal (single-role friendly) */}
      <Modal
        isOpen={isLinkFlatModalOpen}
        onClose={() => {
          setIsLinkFlatModalOpen(false);
          setLinkFlatError(null);
        }}
        title={`Link Flat — ${selectedResident?.name || "Member"}`}
        maxWidth="md"
      >
        {selectedResident && (
          <form onSubmit={handleLinkFlat} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] leading-relaxed">
              Linking a flat creates an active occupancy record so this member (including single-role Accountants and Society Admins) can view and pay maintenance dues for their own unit under <strong>My Flat &amp; Dues</strong>.
            </div>

            {linkFlatError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{linkFlatError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="link-flat-unit-select"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1"
              >
                Select Flat / Unit
              </label>
              <select
                id="link-flat-unit-select"
                value={linkUnitId}
                onChange={(e) => setLinkUnitId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-900 font-semibold"
              >
                {availableUnits.length === 0 ? (
                  <option value="">No units available</option>
                ) : (
                  availableUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.buildingName ? `${u.buildingName} - ` : ""}
                      {u.unitNumber}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="link-flat-occupancy-type"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1"
              >
                Occupancy Relationship
              </label>
              <select
                id="link-flat-occupancy-type"
                value={linkOccType}
                onChange={(e) => setLinkOccType(e.target.value as "OWNER" | "TENANT")}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-900 font-semibold"
              >
                <option value="OWNER">Owner</option>
                <option value="TENANT">Tenant</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={isLinkingFlat}
                onClick={() => {
                  setIsLinkFlatModalOpen(false);
                  setLinkFlatError(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLinkingFlat || !linkUnitId}
                className="px-4 py-2 rounded-xl bg-[#070235] hover:bg-[#1e1b4b] disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5"
              >
                {isLinkingFlat && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Link Flat Occupancy</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        isOpen={isShareAppModalOpen}
        onClose={() => setIsShareAppModalOpen(false)}
        title="Share & Download Girvasa Mobile App"
        description="Distribute the verified Girvasa Dev Android app link or QR code to residents, tenants, and security staff."
        maxWidth="2xl"
      >
        <AppShareDownloadCard societyName={currentSociety?.societyName} />
      </Modal>
    </div>
  );
}
