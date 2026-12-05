"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Building,
  Building2,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Home,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { Table, Column } from "@/components/common/Table";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { Input } from "@/components/common/Input";
import { Select } from "@/components/common/Select";
import { Badge } from "@/components/common/Badge";
import { ErrorState } from "@/components/common/ErrorState";
import { endpoints } from "@/lib/api/endpoints";
import { BuildingResponse, UnitResponse, WingResponse } from "@/types/structure";
import { useTenant } from "@/lib/tenant/TenantContext";
import { usePermission } from "@/lib/rbac/usePermission";

type PropertyTab = "inventory" | "floor-map" | "towers";

interface ParsedUnitRow {
  unitNumber: string;
  floorNumber: number;
  configuration: string;
  areaSqft: number;
  unitType: string;
  isValid: boolean;
  error?: string;
}

function normalizeTab(raw: string | null): PropertyTab {
  if (raw === "floor-map" || raw === "stacking") return "floor-map";
  if (raw === "towers" || raw === "buildings") return "towers";
  return "inventory";
}

function BuildingsAndUnitsContent() {
  const { activeSocietyId } = useTenant();
  const { canAccessModule } = usePermission();
  const canManageBuildings = canAccessModule("buildings");
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<PropertyTab>(() =>
    normalizeTab(searchParams.get("tab"))
  );

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab) {
      setActiveTab(normalizeTab(paramTab));
    }
  }, [searchParams]);

  const [units, setUnits] = useState<UnitResponse[]>([]);
  const [buildings, setBuildings] = useState<BuildingResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const prevSocietyIdRef = useRef<string | null>(null);

  // Inventory filters
  const [search, setSearch] = useState("");
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>("");
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [selectedUnit, setSelectedUnit] = useState<UnitResponse | null>(null);

  // Floor map state
  const [floorMapBuildingId, setFloorMapBuildingId] = useState<string | null>(null);

  // Towers & Wings state
  const [towerSearch, setTowerSearch] = useState("");
  const [inspectedBuilding, setInspectedBuilding] = useState<BuildingResponse | null>(null);
  const [wings, setWings] = useState<WingResponse[]>([]);
  const [isLoadingWings, setIsLoadingWings] = useState(false);

  // Add Building modal state
  const [isAddBuildingModalOpen, setIsAddBuildingModalOpen] = useState(false);
  const [bName, setBName] = useState("");
  const [bCode, setBCode] = useState("");
  const [bFloors, setBFloors] = useState("10");
  const [bDesc, setBDesc] = useState("");
  const [buildingFormError, setBuildingFormError] = useState<string | null>(null);
  const [isSubmittingBuilding, setIsSubmittingBuilding] = useState(false);

  // Add Unit modal state
  const [isAddUnitModalOpen, setIsAddUnitModalOpen] = useState(false);
  const [isSubmittingUnit, setIsSubmittingUnit] = useState(false);
  const [unitFormError, setUnitFormError] = useState<string | null>(null);
  const [newUnitData, setNewUnitData] = useState<{
    buildingId: string;
    unitNumber: string;
    floorNumber: number;
    unitType: string;
    configuration: string;
    areaSqft: number | "";
  }>({
    buildingId: "",
    unitNumber: "",
    floorNumber: 1,
    unitType: "RESIDENTIAL",
    configuration: "2BHK",
    areaSqft: "",
  });

  // Bulk Excel/CSV Import state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importBuildingId, setImportBuildingId] = useState("");
  const [parsedRows, setParsedRows] = useState<ParsedUnitRow[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number } | null>(null);
  const [bulkImportError, setBulkImportError] = useState<string | null>(null);
  const [bulkImportSuccess, setBulkImportSuccess] = useState<string | null>(null);

  const fetchStructure = useCallback(async () => {
    if (!activeSocietyId) return;
    setIsLoading(true);
    setError(null);

    if (prevSocietyIdRef.current !== activeSocietyId) {
      prevSocietyIdRef.current = activeSocietyId;
      setUnits([]);
      setBuildings([]);
      setSelectedBuildingId("");
      setSelectedStatus("");
      setSearch("");
      setTowerSearch("");
      setFloorMapBuildingId(null);
      setInspectedBuilding(null);
      setWings([]);
    }

    let attempt = 0;
    while (attempt < 2) {
      try {
        const [unitsData, buildingsData] = await Promise.all([
          endpoints.structure.getUnits(),
          endpoints.structure.getBuildings(),
        ]);
        const uList = unitsData || [];
        const bList = buildingsData || [];
        setUnits(uList);
        setBuildings(bList);

        if (bList.length > 0) {
          setFloorMapBuildingId((prev) =>
            prev && bList.some((b) => b.id === prev) ? prev : bList[0].id
          );
          setNewUnitData((prev) => (prev.buildingId ? prev : { ...prev, buildingId: bList[0].id }));
          setImportBuildingId((prev) => (prev ? prev : bList[0].id));
        } else {
          setFloorMapBuildingId(null);
        }
        setError(null);
        break;
      } catch (err: any) {
        attempt++;
        if (attempt >= 2) {
          setError(err?.detail || err?.message || "Unable to load society buildings and units.");
        } else {
          await new Promise((r) => setTimeout(r, 800));
        }
      } finally {
        setIsLoading(false);
      }
    }
  }, [activeSocietyId]);

  useEffect(() => {
    fetchStructure();
  }, [fetchStructure]);

  // Summary metrics from full society inventory
  const totalSocietyUnits = units.length;
  const occupiedUnits = units.filter((u) => u.status === "OCCUPIED").length;
  const vacantUnits = units.filter((u) => u.status === "VACANT").length;
  const occupancyRate =
    totalSocietyUnits > 0 ? ((occupiedUnits / totalSocietyUnits) * 100).toFixed(1) : "0.0";
  const totalAssessableSqFt = units.reduce(
    (sum, u) => sum + (u.areaSqft ?? u.squareFeet ?? 0),
    0
  );

  // Filtered units for Inventory tab
  const filteredUnits = useMemo(() => {
    const query = search.trim().toLowerCase();
    return units.filter((u) => {
      if (selectedBuildingId && u.buildingId !== selectedBuildingId) return false;
      if (selectedStatus) {
        if (selectedStatus === "ACTIVE") {
          if (u.status === "INACTIVE") return false;
        } else if (u.status !== selectedStatus) {
          return false;
        }
      }
      if (query) {
        const matchesUnit = (u.unitNumber || "").toLowerCase().includes(query);
        const matchesBuilding = (u.buildingName || "").toLowerCase().includes(query);
        const matchesWing = (u.wingName || "").toLowerCase().includes(query);
        if (!matchesUnit && !matchesBuilding && !matchesWing) return false;
      }
      return true;
    });
  }, [units, search, selectedBuildingId, selectedStatus]);

  // Floor map groupings
  const activeFloorUnits = useMemo(
    () => units.filter((u) => !floorMapBuildingId || u.buildingId === floorMapBuildingId),
    [units, floorMapBuildingId]
  );

  const floorsMap = useMemo(() => {
    return activeFloorUnits.reduce((acc, u) => {
      const f = u.floorNumber ?? 0;
      if (!acc[f]) acc[f] = [];
      acc[f].push(u);
      return acc;
    }, {} as Record<number, UnitResponse[]>);
  }, [activeFloorUnits]);

  const distinctFloors = useMemo(
    () =>
      Object.keys(floorsMap)
        .map(Number)
        .sort((a, b) => b - a),
    [floorsMap]
  );

  // Filtered towers for Towers & Wings tab
  const filteredBuildings = useMemo(() => {
    const query = towerSearch.trim().toLowerCase();
    if (!query) return buildings;
    return buildings.filter(
      (b) =>
        (b.name || "").toLowerCase().includes(query) ||
        (b.code || "").toLowerCase().includes(query)
    );
  }, [buildings, towerSearch]);

  const openTowersSetup = (openModal = false) => {
    setActiveTab("towers");
    if (openModal && canManageBuildings) {
      setBuildingFormError(null);
      setIsAddBuildingModalOpen(true);
    }
  };

  const handleInspectWings = async (building: BuildingResponse) => {
    setInspectedBuilding(building);
    setIsLoadingWings(true);
    try {
      const wingsData = await endpoints.structure.getWings(building.id);
      setWings(wingsData || []);
    } catch {
      setWings([]);
    } finally {
      setIsLoadingWings(false);
    }
  };

  const handleCreateBuildingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuildingFormError(null);
    if (!bName.trim() || !bCode.trim()) {
      setBuildingFormError("Building name and code are required.");
      return;
    }
    setIsSubmittingBuilding(true);
    try {
      await endpoints.structure.createBuilding({
        name: bName.trim(),
        code: bCode.trim().toUpperCase(),
        numberOfFloors: parseInt(bFloors, 10) || 1,
        displayOrder: buildings.length,
        description: bDesc.trim(),
      });
      await fetchStructure();
      setIsAddBuildingModalOpen(false);
      setBName("");
      setBCode("");
      setBFloors("10");
      setBDesc("");
    } catch (err: any) {
      setBuildingFormError(
        err?.detail || err?.message || "Failed to create building. Please check permissions."
      );
    } finally {
      setIsSubmittingBuilding(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    let csv = "Unit Number,Floor Number,Configuration,Area (SqFt),Type\n";
    for (let floor = 1; floor <= 5; floor++) {
      for (let flat = 1; flat <= 7; flat++) {
        const unitNo = `${floor}0${flat}`;
        const config = flat <= 2 ? "3BHK" : "2BHK";
        const area = flat <= 2 ? 1250 : 950;
        csv += `${unitNo},${floor},${config},${area},RESIDENTIAL\n`;
      }
    }
    for (let flat = 1; flat <= 6; flat++) {
      const unitNo = `60${flat}`;
      const config = flat <= 2 ? "3BHK" : "2BHK";
      const area = flat <= 2 ? 1250 : 950;
      csv += `${unitNo},6,${config},${area},RESIDENTIAL\n`;
    }
    for (let flat = 1; flat <= 5; flat++) {
      const unitNo = `70${flat}`;
      const config = flat <= 2 ? "3BHK" : "2BHK";
      const area = flat <= 2 ? 1250 : 950;
      csv += `${unitNo},7,${config},${area},RESIDENTIAL\n`;
    }

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "girvasa_46_flats_sample_roster.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileParse = (e: React.ChangeEvent<HTMLInputElement>) => {
    setBulkImportError(null);
    setBulkImportSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = (event.target?.result as string) || "";
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length <= 1) {
          setBulkImportError("The uploaded CSV file is empty or contains only headers.");
          setParsedRows([]);
          return;
        }

        const headers = lines[0]
          .split(",")
          .map((h) => h.replace(/["']/g, "").trim().toLowerCase());
        const unitIdx = headers.findIndex((h) => h.includes("unit") || h.includes("flat"));
        const floorIdx = headers.findIndex((h) => h.includes("floor"));
        const configIdx = headers.findIndex((h) => h.includes("config") || h.includes("bhk"));
        const areaIdx = headers.findIndex((h) => h.includes("area") || h.includes("sqft"));
        const typeIdx = headers.findIndex((h) => h.includes("type"));

        const rows: ParsedUnitRow[] = [];
        const seenUnits = new Set<string>();

        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(",").map((c) => c.replace(/["']/g, "").trim());
          if (cols.length < 2) continue;

          const unitNumber = unitIdx !== -1 ? cols[unitIdx] : cols[0];
          const floorNumber =
            floorIdx !== -1 ? parseInt(cols[floorIdx], 10) : parseInt(cols[1], 10);
          const configuration =
            configIdx !== -1 && cols[configIdx] ? cols[configIdx].toUpperCase() : "2BHK";
          const areaSqft =
            areaIdx !== -1 && cols[areaIdx]
              ? parseFloat(cols[areaIdx])
              : configuration === "3BHK"
              ? 1250
              : 950;
          const unitType =
            typeIdx !== -1 && cols[typeIdx] ? cols[typeIdx].toUpperCase() : "RESIDENTIAL";

          let isValid = true;
          let errorMsg: string | undefined;

          if (!unitNumber) {
            isValid = false;
            errorMsg = "Missing unit number";
          } else if (seenUnits.has(unitNumber.toUpperCase())) {
            isValid = false;
            errorMsg = `Duplicate unit (${unitNumber})`;
          } else if (isNaN(floorNumber) || floorNumber < 0) {
            isValid = false;
            errorMsg = "Invalid floor level";
          }

          if (unitNumber) {
            seenUnits.add(unitNumber.toUpperCase());
          }

          rows.push({
            unitNumber,
            floorNumber: isNaN(floorNumber) ? 1 : floorNumber,
            configuration: configuration || "2BHK",
            areaSqft: isNaN(areaSqft) ? 950 : areaSqft,
            unitType: unitType || "RESIDENTIAL",
            isValid,
            error: errorMsg,
          });
        }

        if (rows.length === 0) {
          setBulkImportError("No valid rows could be parsed from the file.");
        }
        setParsedRows(rows);
      } catch (err: any) {
        setBulkImportError("Failed to parse file: " + (err.message || "Unknown error"));
      }
    };
    reader.readAsText(file);
  };

  const handleExecuteBulkImport = async () => {
    if (!importBuildingId) {
      setBulkImportError("Please select a target building.");
      return;
    }
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setBulkImportError("No valid unit rows to import.");
      return;
    }

    setIsImporting(true);
    setBulkImportError(null);
    setBulkImportSuccess(null);
    setImportProgress({ current: 0, total: validRows.length });

    let successCount = 0;
    const failures: string[] = [];

    for (let i = 0; i < validRows.length; i++) {
      const row = validRows[i];
      try {
        await endpoints.structure.createUnit({
          buildingId: importBuildingId,
          unitNumber: row.unitNumber,
          floorNumber: row.floorNumber,
          unitType: row.unitType,
          configuration: row.configuration,
          areaSqft: row.areaSqft,
        });
        successCount++;
      } catch (err: any) {
        failures.push(`${row.unitNumber}: ${err.detail || err.message || "Failed"}`);
      }
      setImportProgress({ current: i + 1, total: validRows.length });
    }

    setIsImporting(false);
    if (failures.length > 0) {
      setBulkImportError(
        `Imported ${successCount} flats. Failed ${failures.length} flats: ${failures.slice(0, 3).join(", ")}${
          failures.length > 3 ? "..." : ""
        }`
      );
    } else {
      setBulkImportSuccess(`Successfully imported all ${successCount} flats into the building!`);
      setTimeout(() => {
        setIsImportModalOpen(false);
        setParsedRows([]);
        setFileName("");
        setBulkImportSuccess(null);
        setImportProgress(null);
      }, 1800);
    }
    fetchStructure();
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnitFormError(null);
    if (!newUnitData.unitNumber.trim()) {
      setUnitFormError("Unit number is required.");
      return;
    }
    if (!newUnitData.buildingId) {
      setUnitFormError("Please select a target building.");
      return;
    }
    setIsSubmittingUnit(true);
    try {
      await endpoints.structure.createUnit({
        buildingId: newUnitData.buildingId,
        unitNumber: newUnitData.unitNumber.trim(),
        floorNumber: Number(newUnitData.floorNumber),
        unitType: newUnitData.unitType,
        configuration: newUnitData.configuration,
        areaSqft:
          newUnitData.areaSqft !== "" && Number(newUnitData.areaSqft) > 0
            ? Number(newUnitData.areaSqft)
            : undefined,
      });
      setIsAddUnitModalOpen(false);
      setNewUnitData({
        buildingId: buildings[0]?.id || "",
        unitNumber: "",
        floorNumber: 1,
        unitType: "RESIDENTIAL",
        configuration: "2BHK",
        areaSqft: "",
      });
      fetchStructure();
    } catch (err: any) {
      setUnitFormError(err?.detail || err?.message || "Failed to create unit.");
    } finally {
      setIsSubmittingUnit(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredUnits.length === 0) return;
    const header = "Unit Number,Building,Floor,Type,Area (sq ft),Status\n";
    const rows = filteredUnits
      .map(
        (u) =>
          `"${u.unitNumber}","${u.buildingName || ""}","${u.floorNumber ?? ""}","${
            u.unitType || ""
          }","${u.areaSqft ?? u.squareFeet ?? ""}","${u.status}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `unit_roster_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case "OCCUPIED":
        return <Badge variant="success">Occupied</Badge>;
      case "VACANT":
        return <Badge variant="neutral">Vacant</Badge>;
      case "UNDER_MAINTENANCE":
        return <Badge variant="warning">Maintenance</Badge>;
      default:
        return <Badge variant="info">{status || "Registered"}</Badge>;
    }
  };

  const unitColumns: Column<UnitResponse>[] = [
    {
      header: "Unit Number",
      accessor: (u) => (
        <div className="flex flex-col">
          <span className="font-bold text-[#070235] text-sm">{u.unitNumber}</span>
          <span className="text-[10px] text-slate-400 font-mono">ID: #{u.id?.substring(0, 8)}</span>
        </div>
      ),
    },
    {
      header: "Building & Wing",
      accessor: (u) => (
        <div>
          <span className="font-semibold text-slate-800 text-xs block">{u.buildingName || "—"}</span>
          <span className="text-[11px] text-[#006a61] font-medium">
            {u.wingName ? `Wing ${u.wingName}` : u.buildingCode || "—"}
          </span>
        </div>
      ),
    },
    {
      header: "Floor Level",
      accessor: (u) => <span className="text-xs text-slate-700">Floor {u.floorNumber}</span>,
    },
    {
      header: "Classification",
      accessor: (u) => (
        <span className="px-2 py-0.5 rounded bg-slate-100 text-xs text-slate-700 font-semibold uppercase">
          {u.configuration || u.unitType || "—"}
        </span>
      ),
    },
    {
      header: "Assessable Area",
      accessor: (u) => {
        const area = u.areaSqft ?? u.squareFeet;
        return (
          <div className="flex flex-col">
            {area && Number(area) > 0 ? (
              <span className="text-xs font-bold text-slate-900">{area} sq.ft</span>
            ) : (
              <span className="text-xs font-medium text-amber-600">Pending assessment</span>
            )}
          </div>
        );
      },
    },
    {
      header: "Status",
      accessor: (u) => getStatusBadge(u.status),
    },
    {
      header: "Actions",
      className: "text-right",
      accessor: (u) => (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setSelectedUnit(u)}>
            <Eye className="w-3.5 h-3.5 mr-1 text-[#006a61]" />
            Dossier
          </Button>
        </div>
      ),
    },
  ];

  const buildingColumns: Column<BuildingResponse>[] = [
    {
      header: "Building Code",
      accessor: (b) => <span className="font-mono font-bold text-[#070235]">{b.code}</span>,
    },
    {
      header: "Building / Tower Name",
      accessor: (b) => (
        <div>
          <span className="font-bold text-slate-900 block">{b.name}</span>
          {b.description && <span className="text-[11px] text-slate-400">{b.description}</span>}
        </div>
      ),
    },
    {
      header: "Total Floors",
      accessor: (b) => (
        <span className="text-slate-700 font-medium">
          {b.numberOfFloors ?? b.totalFloors ?? "—"} floors
        </span>
      ),
    },
    {
      header: "Total Units",
      accessor: (b) => (
        <span className="font-bold text-[#070235]">
          {units.filter((u) => u.buildingId === b.id).length} units
        </span>
      ),
    },
    {
      header: "Status",
      accessor: (b) => (
        <Badge variant={b.status === "ACTIVE" || !b.status ? "success" : "neutral"}>
          {b.status || "ACTIVE"}
        </Badge>
      ),
    },
    {
      header: "Actions",
      className: "text-right",
      accessor: (b) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => handleInspectWings(b)}>
            <Eye className="w-3.5 h-3.5 mr-1 text-[#006a61]" />
            Inspect Wings
          </Button>
        </div>
      ),
    },
  ];

  const renderMissingBuildingNotice = (purpose: string) => (
    <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-2">
      <p className="font-semibold">No buildings or wings found in this society.</p>
      <p className="text-amber-800">
        {canManageBuildings
          ? `Add at least one building or tower before ${purpose}.`
          : `Ask your Society Admin to register a building or tower before ${purpose}.`}
      </p>
      {canManageBuildings && (
        <div>
          <button
            type="button"
            onClick={() => {
              setIsAddUnitModalOpen(false);
              setIsImportModalOpen(false);
              openTowersSetup(true);
            }}
            className="inline-flex items-center text-xs font-bold text-[#070235] underline hover:text-[#006a61]"
          >
            Add Building / Tower Now &rarr;
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 uppercase tracking-wider font-semibold">
          <span>Society Management</span>
          <span>&rsaquo;</span>
          <span className="text-[#070235] font-bold">Buildings &amp; Units</span>
        </div>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mt-1">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#070235]">
              Buildings &amp; Units
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-4xl">
              Unified workspace for society towers, wings, interactive floor stacking elevation, flat sq.ft assessments, and unit inventory.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchStructure}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-[#070235] text-xs font-semibold shadow-sm hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-[#070235] text-xs font-semibold shadow-sm hover:bg-slate-50 transition-colors"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsImportModalOpen(true);
                setBulkImportError(null);
                setBulkImportSuccess(null);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 border border-teal-200 text-[#006a61] text-xs font-semibold shadow-sm hover:bg-teal-100/80 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#006a61]" />
              <span>Import Flats (CSV)</span>
            </button>
            {canManageBuildings && (
              <button
                type="button"
                onClick={() => {
                  setBuildingFormError(null);
                  setIsAddBuildingModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#070235]/20 text-[#070235] text-xs font-semibold shadow-sm hover:bg-indigo-50/60 transition-colors"
              >
                <Building2 className="w-4 h-4 text-[#070235]" />
                <span>+ Add Building</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setUnitFormError(null);
                setIsAddUnitModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#070235] text-white text-xs font-semibold shadow-md hover:bg-[#1e1b4b] transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Flat / Unit</span>
            </button>
          </div>
        </div>
      </div>

      {/* Spatial Metric Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#070235]"></div>
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                Total Society Units
              </span>
              <span className="text-2xl font-bold text-[#070235] mt-1">
                {totalSocietyUnits}{" "}
                <span className="text-xs text-slate-400 font-normal">Units</span>
              </span>
            </div>
            <div className="p-2 rounded-lg bg-indigo-50 text-[#070235]">
              <Home className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 pt-3 mt-1 border-t border-slate-100">
            <span>{buildings.length} Buildings / Towers Configured</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#006a61]"></div>
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                Occupancy Rate
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-bold text-[#006a61]">{occupancyRate}%</span>
                <span className="text-xs text-slate-500">({occupiedUnits} Active)</span>
              </div>
            </div>
            <div className="p-2 rounded-lg bg-teal-50 text-[#006a61]">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center gap-1.5 pt-3 mt-1 border-t border-slate-100 text-[10px]">
            <span className="px-1.5 py-0.5 rounded bg-[#070235] text-white">
              {occupiedUnits} Occupied
            </span>
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
              {vacantUnits} Vacant
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-400"></div>
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                Assessable Area
              </span>
              <span className="text-2xl font-bold text-[#070235] mt-1">
                {totalAssessableSqFt > 0 ? (
                  <>
                    {totalAssessableSqFt.toLocaleString("en-IN")}{" "}
                    <span className="text-xs text-slate-400 font-normal">sq.ft</span>
                  </>
                ) : (
                  <span className="text-base font-bold text-slate-500">Pending Assessment</span>
                )}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <Layers className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 pt-3 mt-1 border-t border-slate-100">
            <span>
              {totalAssessableSqFt > 0
                ? "Total assessable sq.ft across units"
                : "Sq.ft displays once areas are configured"}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-teal-400"></div>
          <div className="flex items-start justify-between">
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                Towers / Wings
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-bold text-[#070235]">
                  {buildings.length} Active
                </span>
              </div>
            </div>
            <div className="p-2 rounded-lg bg-teal-50 text-[#006a61]">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 pt-3 mt-1 border-t border-slate-100">
            <span>Manage towers, wings &amp; floor layout</span>
          </div>
        </div>
      </div>

      {/* Unified Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Property Views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "inventory"}
            onClick={() => setActiveTab("inventory")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "inventory"
                ? "bg-[#070235] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Units Inventory</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] ${
                activeTab === "inventory"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {units.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "floor-map"}
            onClick={() => setActiveTab("floor-map")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "floor-map"
                ? "bg-[#070235] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Floor Stacking Map</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "towers"}
            onClick={() => setActiveTab("towers")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "towers"
                ? "bg-[#070235] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Towers &amp; Wings</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] ${
                activeTab === "towers"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {buildings.length}
            </span>
          </button>
        </div>

        <Link
          href="/residents"
          className="text-xs font-semibold text-[#006a61] hover:underline flex items-center gap-1"
        >
          <Users className="w-3.5 h-3.5" />
          <span>Resident Directory &amp; Approvals &rarr;</span>
        </Link>
      </div>

      {/* Tab 1: Units Inventory */}
      {activeTab === "inventory" && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="w-full md:w-80">
              <Input
                placeholder="Search by flat (e.g. A-402, B-701)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search className="w-4 h-4 text-slate-400" />}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="w-48">
                <Select
                  value={selectedBuildingId}
                  onChange={(e) => setSelectedBuildingId(e.target.value)}
                  placeholder="All Buildings"
                  options={buildings.map((b) => ({ label: b.name, value: b.id }))}
                />
              </div>
              <div className="w-48">
                <Select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  placeholder="All Statuses"
                  options={[
                    { label: "Active", value: "ACTIVE" },
                    { label: "Inactive", value: "INACTIVE" },
                    { label: "Occupied", value: "OCCUPIED" },
                    { label: "Vacant", value: "VACANT" },
                    { label: "Under Maintenance", value: "UNDER_MAINTENANCE" },
                  ]}
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
            {error ? (
              <ErrorState message={error} onRetry={fetchStructure} />
            ) : buildings.length === 0 && !isLoading ? (
              <div className="p-8 text-center bg-white rounded-xl">
                <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
                  <Building className="w-6 h-6 text-slate-500" />
                </div>
                <h3 className="text-base font-bold text-[#070235]">
                  No Buildings or Wings Configured
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Flats and apartments belong to a building or tower (e.g., Tower A, Wing B). Register your first building in the Towers &amp; Wings tab to start adding units.
                </p>
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => openTowersSetup(canManageBuildings)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#070235] text-white text-xs font-semibold hover:bg-[#1e1b4b] transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{canManageBuildings ? "Add Building / Tower" : "View Towers & Wings"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <Table
                columns={unitColumns}
                data={filteredUnits}
                keyExtractor={(u) => u.id}
                isLoading={isLoading}
                emptyMessage="No units matching the selected criteria."
              />
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Floor Stacking Map */}
      {activeTab === "floor-map" && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <Layers className="w-5 h-5 text-[#070235]" />
                <h2 className="text-base font-bold text-[#070235]">Floor Stacking Architecture</h2>
              </div>
              <p className="text-xs text-slate-500">
                Click any flat tile to inspect its Flat Dossier and billing sq.ft details.
              </p>
            </div>

            {buildings.length > 0 && (
              <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs overflow-x-auto">
                {buildings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setFloorMapBuildingId(b.id)}
                    className={`px-3.5 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                      floorMapBuildingId === b.id
                        ? "bg-white text-[#070235] shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        floorMapBuildingId === b.id ? "bg-[#006a61]" : "bg-slate-400"
                      }`}
                    ></span>
                    <span>
                      {b.name} ({b.code})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#070235]"></span> Occupied Unit
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-200"></span> Vacant Unit
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-100 border border-amber-300"></span> Under Maintenance
            </span>
          </div>

          {error ? (
            <ErrorState message={error} onRetry={fetchStructure} />
          ) : distinctFloors.length === 0 ? (
            <div className="py-8 text-center text-slate-400 bg-slate-50 rounded-xl">
              <p className="text-xs font-medium">No units mapped to this building yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {distinctFloors.map((floor) => {
                const floorUnits = floorsMap[floor] || [];
                return (
                  <div
                    key={floor}
                    className="flex flex-col sm:flex-row sm:items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <div className="w-full sm:w-20 shrink-0 text-center text-xs font-bold text-[#070235] bg-white py-1.5 sm:py-2 rounded shadow-sm">
                      Floor {floor}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 flex-1 text-xs">
                      {floorUnits.map((u) => {
                        const isOccupied = u.status === "OCCUPIED";
                        const isMaintenance = u.status === "UNDER_MAINTENANCE";
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setSelectedUnit(u)}
                            className={`p-2 rounded flex flex-col text-left cursor-pointer transition-all ${
                              isOccupied
                                ? "bg-[#070235] text-white hover:opacity-90"
                                : isMaintenance
                                ? "bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200/70"
                                : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                            }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span className="font-bold">{u.unitNumber}</span>
                              <span
                                className={`text-[9px] uppercase font-bold ${
                                  isOccupied
                                    ? "text-indigo-300"
                                    : isMaintenance
                                    ? "text-amber-800"
                                    : "text-slate-500"
                                }`}
                              >
                                {u.configuration || u.unitType || "UNIT"}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] ${
                                isOccupied
                                  ? "text-indigo-200"
                                  : isMaintenance
                                  ? "text-amber-800"
                                  : "text-slate-500"
                              }`}
                            >
                              {(u.areaSqft ?? u.squareFeet) && (u.areaSqft ?? u.squareFeet)! > 0
                                ? `${u.areaSqft ?? u.squareFeet} sq.ft • ${u.status}`
                                : `Area pending • ${u.status}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Towers & Wings */}
      {activeTab === "towers" && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#070235]">Configured Society Buildings</h2>
              <p className="text-xs text-slate-500">
                Structural towers, wing subdivisions, and floor counts registered for this society.
              </p>
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search by code or name..."
                  value={towerSearch}
                  onChange={(e) => setTowerSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>
              {canManageBuildings && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setBuildingFormError(null);
                    setIsAddBuildingModalOpen(true);
                  }}
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Building
                </Button>
              )}
            </div>
          </div>

          {error ? (
            <ErrorState message={error} onRetry={fetchStructure} />
          ) : (
            <Table
              columns={buildingColumns}
              data={filteredBuildings}
              keyExtractor={(b) => b.id}
              isLoading={isLoading}
              emptyMessage="No buildings registered for this society."
            />
          )}
        </div>
      )}

      {/* Add Building Modal (Society Admin only) */}
      <Modal
        isOpen={isAddBuildingModalOpen}
        onClose={() => setIsAddBuildingModalOpen(false)}
        title="Add Building / Wing"
        description="Configure a new structural tower or wing in the housing society."
        maxWidth="md"
      >
        <form onSubmit={handleCreateBuildingSubmit} className="space-y-4 pt-2">
          {buildingFormError && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
              {buildingFormError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Building Name *</label>
            <Input
              placeholder="e.g. Tower C / Parijat Wing"
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Building Code *</label>
              <Input
                placeholder="e.g. TWR-C"
                value={bCode}
                onChange={(e) => setBCode(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Floors</label>
              <Input
                type="number"
                min="1"
                value={bFloors}
                onChange={(e) => setBFloors(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description / Notes
            </label>
            <textarea
              className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-[#070235] focus:outline-none bg-white text-[#131b2e]"
              rows={2}
              placeholder="Wing characteristics or architectural notes..."
              value={bDesc}
              onChange={(e) => setBDesc(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => setIsAddBuildingModalOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={isSubmittingBuilding}>
              {isSubmittingBuilding ? "Creating..." : "Save Building"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Inspect Wings Modal */}
      {inspectedBuilding && (
        <Modal
          isOpen={!!inspectedBuilding}
          onClose={() => setInspectedBuilding(null)}
          title={`Wings in ${inspectedBuilding.name} (${inspectedBuilding.code})`}
          description="Structural wing subdivisions for this building."
          maxWidth="lg"
        >
          <div className="space-y-4 pt-2">
            {isLoadingWings ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Loading wing configuration...
              </div>
            ) : wings.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No wings configured for this building.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {wings.map((w) => (
                  <div key={w.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-[#070235]">
                        {w.name} ({w.code})
                      </span>
                      <span className="text-slate-400 text-[11px] block">{w.totalFloors} floors</span>
                    </div>
                    <Badge variant="success">Active</Badge>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end pt-3 border-t border-slate-100">
              <Button variant="secondary" size="sm" onClick={() => setInspectedBuilding(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add Unit Modal */}
      <Modal
        isOpen={isAddUnitModalOpen}
        onClose={() => setIsAddUnitModalOpen(false)}
        title="Add New Society Flat / Unit"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateUnit} className="space-y-4">
          {unitFormError && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
              {unitFormError}
            </div>
          )}

          {buildings.length === 0 ? (
            renderMissingBuildingNotice("creating individual flats")
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Building
              </label>
              <select
                value={newUnitData.buildingId}
                onChange={(e) => setNewUnitData({ ...newUnitData, buildingId: e.target.value })}
                required
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#070235]"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Unit / Flat Number
              </label>
              <input
                type="text"
                required
                value={newUnitData.unitNumber}
                onChange={(e) => setNewUnitData({ ...newUnitData, unitNumber: e.target.value })}
                placeholder="e.g. A-801"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#070235]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Floor Level</label>
              <input
                type="number"
                required
                value={newUnitData.floorNumber}
                onChange={(e) =>
                  setNewUnitData({ ...newUnitData, floorNumber: Number(e.target.value) })
                }
                placeholder="e.g. 8"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#070235]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Unit Configuration
              </label>
              <select
                value={newUnitData.configuration}
                onChange={(e) => setNewUnitData({ ...newUnitData, configuration: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#070235]"
              >
                <option value="1BHK">1 BHK</option>
                <option value="2BHK">2 BHK</option>
                <option value="3BHK">3 BHK</option>
                <option value="4BHK">4 BHK</option>
                <option value="PENTHOUSE">Penthouse</option>
                <option value="COMMERCIAL">Commercial Unit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Built-Up Area (sq.ft)
              </label>
              <input
                type="number"
                value={newUnitData.areaSqft}
                onChange={(e) =>
                  setNewUnitData({
                    ...newUnitData,
                    areaSqft: e.target.value === "" ? "" : Number(e.target.value),
                  })
                }
                placeholder="e.g. 950 (Sq. ft. assessed by society)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#070235]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="outline" type="button" onClick={() => setIsAddUnitModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={buildings.length === 0 || isSubmittingUnit}
              isLoading={isSubmittingUnit}
              className="bg-[#070235] text-white"
            >
              Create Flat
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Excel/CSV Import Modal */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => {
          if (!isImporting) {
            setIsImportModalOpen(false);
            setBulkImportError(null);
            setBulkImportSuccess(null);
          }
        }}
        title="Bulk Ingest Flats (Excel / CSV Spreadsheet)"
        description="Upload a structured CSV/Excel sheet to automatically create all flats across floors with their 2BHK/3BHK classifications."
        maxWidth="2xl"
      >
        <div className="space-y-4">
          {bulkImportError && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{bulkImportError}</span>
            </div>
          )}

          {bulkImportSuccess && (
            <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{bulkImportSuccess}</span>
            </div>
          )}

          {buildings.length === 0 ? (
            renderMissingBuildingNotice("importing flats")
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Building
              </label>
              <select
                value={importBuildingId}
                onChange={(e) => setImportBuildingId(e.target.value)}
                disabled={isImporting}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#070235]"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="font-bold text-xs text-[#070235] block">
                Step 1: Download Standard Template
              </span>
              <span className="text-[11px] text-slate-500">
                Pre-configured with 46 flats across 7 floors (Floors 1-5: 7 flats, Floor 6: 6 flats, Floor 7: 5 flats).
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-[#070235] text-xs font-semibold rounded-lg shadow-sm transition-all shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#006a61]" />
              <span>Sample 46-Flat CSV</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Step 2: Upload Filled CSV File
            </label>
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-5 text-center hover:border-[#006a61] transition-colors bg-slate-50/50">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileParse}
                disabled={isImporting}
                className="hidden"
                id="unit-csv-upload"
              />
              <label
                htmlFor="unit-csv-upload"
                className="cursor-pointer flex flex-col items-center gap-2 text-xs text-slate-600"
              >
                <div className="w-10 h-10 rounded-full bg-teal-50 text-[#006a61] flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                {fileName ? (
                  <span className="font-bold text-[#070235]">{fileName}</span>
                ) : (
                  <span>
                    Click to select a <strong className="text-[#070235]">.csv</strong> flat roster file
                  </span>
                )}
                <span className="text-[10px] text-slate-400">
                  Columns: Unit Number, Floor Number, Configuration, Area (SqFt), Type
                </span>
              </label>
            </div>
          </div>

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#070235]">
                <span>Parsed Unit Preview ({parsedRows.length} rows)</span>
                <span className="text-[11px] text-[#006a61]">
                  {parsedRows.filter((r) => r.isValid).length} Ready to Ingest
                </span>
              </div>
              <div className="max-h-44 overflow-auto rounded-xl border border-slate-200 text-xs">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Unit #</th>
                      <th className="py-2 px-3">Floor</th>
                      <th className="py-2 px-3">Config</th>
                      <th className="py-2 px-3">Sq.Ft</th>
                      <th className="py-2 px-3">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.slice(0, 15).map((row, idx) => (
                      <tr key={idx} className={row.isValid ? "" : "bg-rose-50/60"}>
                        <td className="py-1.5 px-3 font-bold text-[#070235]">{row.unitNumber}</td>
                        <td className="py-1.5 px-3">{row.floorNumber}</td>
                        <td className="py-1.5 px-3">{row.configuration}</td>
                        <td className="py-1.5 px-3">{row.areaSqft}</td>
                        <td className="py-1.5 px-3">
                          {row.isValid ? (
                            <span className="inline-flex items-center text-emerald-700 text-[10px] font-semibold gap-0.5">
                              <Check className="w-3 h-3 text-emerald-600" />
                              Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-rose-700 text-[10px] font-semibold gap-0.5">
                              <AlertCircle className="w-3 h-3 text-rose-600" />
                              {row.error}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedRows.length > 15 && (
                <p className="text-[10px] text-slate-400 text-center italic">
                  Showing first 15 of {parsedRows.length} units. All valid units will be ingested.
                </p>
              )}
            </div>
          )}

          {isImporting && importProgress && (
            <div className="space-y-1.5 p-3 rounded-xl bg-teal-50 border border-teal-200">
              <div className="flex justify-between text-xs font-semibold text-teal-900">
                <span className="flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#006a61]" />
                  Ingesting units into society database...
                </span>
                <span>
                  {importProgress.current} / {importProgress.total} (
                  {Math.round((importProgress.current / importProgress.total) * 100)}%)
                </span>
              </div>
              <div className="w-full h-2 bg-teal-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#006a61] transition-all duration-200"
                  style={{ width: `${(importProgress.current / importProgress.total) * 100}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              type="button"
              disabled={isImporting}
              onClick={() => setIsImportModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="button"
              disabled={
                buildings.length === 0 ||
                isImporting ||
                parsedRows.filter((r) => r.isValid).length === 0
              }
              onClick={handleExecuteBulkImport}
              isLoading={isImporting}
              className="bg-[#006a61] hover:bg-[#00524b] text-white"
            >
              {isImporting
                ? "Ingesting..."
                : `Commit & Ingest ${parsedRows.filter((r) => r.isValid).length} Flats`}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Unit Dossier Modal */}
      {selectedUnit && (
        <Modal
          isOpen={!!selectedUnit}
          onClose={() => setSelectedUnit(null)}
          title={`Flat Dossier — Unit ${selectedUnit.unitNumber}`}
          description={`Structural and spatial records for Unit ${selectedUnit.unitNumber}.`}
          maxWidth="lg"
        >
          <div className="space-y-4 pt-1 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#f2f3ff] rounded-2xl border border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 shrink-0 rounded-2xl bg-[#070235] text-white flex items-center justify-center font-bold text-base shadow-sm">
                  {selectedUnit.unitNumber}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-sm">
                    {selectedUnit.buildingName || "Building"} &bull; Floor {selectedUnit.floorNumber}
                  </h3>
                  <span className="text-slate-500 text-xs">
                    {selectedUnit.wingName ? `Wing: ${selectedUnit.wingName} • ` : ""}
                    Configuration: {selectedUnit.configuration || selectedUnit.unitType || "—"}
                  </span>
                </div>
              </div>
              <div className="sm:text-right">
                {getStatusBadge(selectedUnit.status)}
                <span className="text-[11px] text-slate-400 block mt-1">
                  Assessable:{" "}
                  {selectedUnit.areaSqft ?? selectedUnit.squareFeet
                    ? `${selectedUnit.areaSqft ?? selectedUnit.squareFeet} sq.ft`
                    : "Not assessed"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                  Premises Type
                </span>
                <span className="font-semibold text-slate-800 text-xs mt-0.5 block">
                  {selectedUnit.unitType}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                  Floor Level
                </span>
                <span className="font-semibold text-slate-800 text-xs mt-0.5 block">
                  Level {selectedUnit.floorNumber}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                  Carpet / Built-up
                </span>
                <span className="font-semibold text-slate-800 text-xs mt-0.5 block">
                  {selectedUnit.areaSqft ?? selectedUnit.squareFeet
                    ? `${selectedUnit.areaSqft ?? selectedUnit.squareFeet} sq.ft`
                    : "Not assessed"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                  Building Tower
                </span>
                <span className="font-semibold text-slate-800 text-xs mt-0.5 block">
                  {selectedUnit.buildingName || "—"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                  Subdivision / Wing
                </span>
                <span className="font-semibold text-slate-800 text-xs mt-0.5 block">
                  {selectedUnit.wingName || selectedUnit.buildingCode || "—"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">
                  Unit Reference ID
                </span>
                <span className="font-mono font-semibold text-[#006a61] text-xs mt-0.5 block">
                  #{selectedUnit.id?.substring(0, 8)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <Link
                href="/residents"
                className="text-xs font-semibold text-[#006a61] hover:underline flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Manage Residents &amp; Occupants &rarr;</span>
              </Link>
              <Button variant="secondary" size="sm" onClick={() => setSelectedUnit(null)}>
                Close Dossier
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function UnitsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-xs text-slate-500">
          Loading Buildings &amp; Units workspace...
        </div>
      }
    >
      <BuildingsAndUnitsContent />
    </Suspense>
  );
}
