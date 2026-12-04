import { useState, useEffect, useMemo } from "react";

const API_URL = "http://localhost:5000/api/maintenance";

const DEFAULT_SITE_LOCATIONS = {
  KNT: "DN, 432B/3E, KNT",
  AMRO: "DN, 27C/2T, AMRO",
};

const STATUS_OPTIONS = ["Pending", "In Progress", "Completed"];

const getStatusBadgeClasses = (status) => {
  if (status === "Completed") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (status === "In Progress") {
    return "border-blue-200 bg-blue-50 text-blue-700";
  }
  return "border-amber-200 bg-amber-50 text-amber-800";
};

const getTodayIsoDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const formatDateOnly = (dateVal) => {
  if (!dateVal) return "N/A";
  const parsed = new Date(dateVal);
  if (Number.isNaN(parsed.getTime())) return "N/A";
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const toIsoDateInput = (dateVal) => {
  if (!dateVal) return getTodayIsoDate();
  const parsed = new Date(dateVal);
  if (Number.isNaN(parsed.getTime())) return getTodayIsoDate();
  return parsed.toISOString().slice(0, 10);
};

const formatCompletionPeriod = (val) => {
  if (!val) return "N/A";
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return val;
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function MaintenanceManagement({ defaultDeviceCode = "" }) {
  const [visits, setVisits] = useState([]);
  const [logEntries, setLogEntries] = useState([]);
  const [technicianVisits, setTechnicianVisits] = useState([]);
  const [summary, setSummary] = useState({
    totalSiteVisits: 0,
    totalTechnicians: 0,
    completedActivities: 0,
    pendingActivities: 0,
    inProgressActivities: 0,
  });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  // Search & Filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [technicianFilter, setTechnicianFilter] = useState("ALL");
  const [siteFilter, setSiteFilter] = useState("ALL");
  const [deviceFilter, setDeviceFilter] = useState(defaultDeviceCode || "ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Modals
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [editingVisitId, setEditingVisitId] = useState(null);
  const [viewingVisit, setViewingVisit] = useState(null);
  const [historyTechnician, setHistoryTechnician] = useState(null);
  const [siteHistoryOpen, setSiteHistoryOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Add/Edit Form state
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    technicianName: "",
    technicianId: "",
    deviceCode: defaultDeviceCode || "KNT",
    siteLocation: DEFAULT_SITE_LOCATIONS[defaultDeviceCode || "KNT"],
    visitDate: getTodayIsoDate(),
    activities: [
      {
        serialNumber: "",
        activityDescription: "",
        completionPeriod: getTodayIsoDate(),
        status: "Pending",
        remarks: "",
      },
    ],
  });

  // Fetch visits from backend
  useEffect(() => {
    const controller = new AbortController();
    let isActive = true;

    const loadMaintenance = async () => {
      try {
        setLoading(true);
        setError("");

        const targetDevice =
          defaultDeviceCode || (deviceFilter !== "ALL" ? deviceFilter : "");
        const url = targetDevice
          ? `${API_URL}/device/${encodeURIComponent(targetDevice)}`
          : API_URL;

        const response = await fetch(url, { signal: controller.signal });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Failed to fetch maintenance records"
          );
        }

        if (!isActive) return;

        setVisits(result.visits || []);
        setLogEntries(result.logEntries || []);
        setTechnicianVisits(result.technicianVisits || []);
        setSummary(
          result.summary || {
            totalSiteVisits: 0,
            totalTechnicians: 0,
            completedActivities: 0,
            pendingActivities: 0,
            inProgressActivities: 0,
          }
        );
      } catch (err) {
        if (err.name === "AbortError" || !isActive) return;
        setError(err.message || "Unable to connect to maintenance service");
      } finally {
        if (isActive) setLoading(false);
      }
    };

    loadMaintenance();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [defaultDeviceCode, deviceFilter, refreshTick]);

  // Unique dropdown options
  const technicianNames = useMemo(
    () =>
      Array.from(
        new Set(technicianVisits.map((t) => t.technicianName).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b)),
    [technicianVisits]
  );

  const siteLocations = useMemo(
    () =>
      Array.from(
        new Set(visits.map((v) => v.siteLocation).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b)),
    [visits]
  );

  const nextSerialNumber = useMemo(() => {
    const max = logEntries.reduce(
      (acc, entry) => Math.max(acc, Number(entry.serialNumber || 0)),
      0
    );
    return max + 1;
  }, [logEntries]);

  // Client-side filtered log sheet entries (combining all 5 filters + search)
  const filteredLogEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const fromTs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toTs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return logEntries.filter((entry) => {
      if (
        technicianFilter !== "ALL" &&
        (entry.technicianName || "").toLowerCase() !==
          technicianFilter.toLowerCase()
      ) {
        return false;
      }

      if (siteFilter !== "ALL" && entry.siteLocation !== siteFilter) {
        return false;
      }

      if (deviceFilter !== "ALL" && entry.deviceCode !== deviceFilter) {
        return false;
      }

      if (statusFilter !== "ALL" && entry.status !== statusFilter) {
        return false;
      }

      if (fromTs !== null || toTs !== null) {
        const visitTs = new Date(entry.visitDate).getTime();
        if (Number.isNaN(visitTs)) return false;
        if (fromTs !== null && visitTs < fromTs) return false;
        if (toTs !== null && visitTs > toTs) return false;
      }

      if (!q) return true;

      return (
        String(entry.serialNumber).includes(q) ||
        (entry.activityDescription || "").toLowerCase().includes(q) ||
        (entry.completionPeriod || "").toLowerCase().includes(q) ||
        (entry.remarks || "").toLowerCase().includes(q) ||
        (entry.technicianName || "").toLowerCase().includes(q) ||
        (entry.technicianId || "").toLowerCase().includes(q) ||
        (entry.siteLocation || "").toLowerCase().includes(q) ||
        (entry.deviceCode || "").toLowerCase().includes(q)
      );
    });
  }, [
    logEntries,
    technicianFilter,
    siteFilter,
    deviceFilter,
    statusFilter,
    fromDate,
    toDate,
    searchTerm,
  ]);

  const hasActiveFilters =
    searchTerm !== "" ||
    technicianFilter !== "ALL" ||
    siteFilter !== "ALL" ||
    (!defaultDeviceCode && deviceFilter !== "ALL") ||
    statusFilter !== "ALL" ||
    fromDate !== "" ||
    toDate !== "";

  const resetFilters = () => {
    setSearchTerm("");
    setTechnicianFilter("ALL");
    setSiteFilter("ALL");
    if (!defaultDeviceCode) setDeviceFilter("ALL");
    setStatusFilter("ALL");
    setFromDate("");
    setToDate("");
  };

  // Open Add Visit Modal
  const openAddVisitModal = () => {
    const initialDevice =
      defaultDeviceCode || (deviceFilter !== "ALL" ? deviceFilter : "KNT");
    const today = getTodayIsoDate();

    setEditingVisitId(null);
    setFormError("");
    setForm({
      technicianName: "",
      technicianId: "",
      deviceCode: initialDevice,
      siteLocation: DEFAULT_SITE_LOCATIONS[initialDevice] || initialDevice,
      visitDate: today,
      activities: [
        {
          serialNumber: String(nextSerialNumber),
          activityDescription: "",
          completionPeriod: today,
          status: "Pending",
          remarks: "",
        },
      ],
    });
    setVisitModalOpen(true);
  };

  // Open Edit Visit Modal
  const openEditVisitModal = (visitId) => {
    const visit = visits.find((v) => String(v._id) === String(visitId));
    if (!visit) return;

    setEditingVisitId(visit._id);
    setFormError("");
    setForm({
      technicianName: visit.technicianName || "",
      technicianId: visit.technicianId || "",
      deviceCode: visit.deviceCode || "KNT",
      siteLocation: visit.siteLocation || "",
      visitDate: toIsoDateInput(visit.visitDate),
      activities: (visit.activities || []).map((act) => ({
        _id: act._id,
        serialNumber: String(act.serialNumber ?? ""),
        activityDescription: act.activityDescription || "",
        completionPeriod: toIsoDateInput(act.completionPeriod),
        status: act.status || "Pending",
        remarks: act.remarks || "",
      })),
    });
    setVisitModalOpen(true);
  };

  const openViewVisitModal = (visitId) => {
    const visit = visits.find((v) => String(v._id) === String(visitId));
    if (visit) {
      setViewingVisit(visit);
    }
  };

  // Multi-activity helpers inside visit form
  const handleActivityChange = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      activities: prev.activities.map((act, idx) =>
        idx === index ? { ...act, [field]: value } : act
      ),
    }));
  };

  const handleAddActivityRow = () => {
    setForm((prev) => {
      const currentMax = prev.activities.reduce(
        (max, act) => Math.max(max, Number(act.serialNumber || 0)),
        nextSerialNumber - 1
      );
      return {
        ...prev,
        activities: [
          ...prev.activities,
          {
            serialNumber: String(currentMax + 1),
            activityDescription: "",
            completionPeriod: prev.visitDate || getTodayIsoDate(),
            status: "Pending",
            remarks: "",
          },
        ],
      };
    });
  };

  const handleRemoveActivityRow = (index) => {
    setForm((prev) => {
      if (prev.activities.length <= 1) return prev;
      return {
        ...prev,
        activities: prev.activities.filter((_, idx) => idx !== index),
      };
    });
  };

  // Save new or edited visit
  const handleSaveVisit = async (e) => {
    e.preventDefault();
    setFormError("");
    setFeedback("");

    try {
      setSaving(true);
      const endpoint = editingVisitId
        ? `${API_URL}/${editingVisitId}`
        : API_URL;
      const method = editingVisitId ? "PUT" : "POST";

      const payload = {
        technicianName: form.technicianName.trim(),
        technicianId: form.technicianId.trim(),
        deviceCode: form.deviceCode,
        siteLocation: form.siteLocation.trim(),
        visitDate: form.visitDate,
        activities: form.activities.map((act) => ({
          ...(act._id ? { _id: act._id } : {}),
          serialNumber: act.serialNumber ? Number(act.serialNumber) : undefined,
          activityDescription: act.activityDescription.trim(),
          completionPeriod: act.completionPeriod.trim(),
          status: act.status,
          remarks: act.remarks.trim(),
        })),
      };

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Failed to save maintenance visit");
      }

      setVisitModalOpen(false);
      setEditingVisitId(null);
      setFeedback(
        editingVisitId
          ? "Maintenance record updated successfully."
          : `Maintenance visit saved! Technician total site visits: ${
              result.technicianTotalVisits ?? ""
            }`
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setFormError(err.message || "Unable to save maintenance record");
    } finally {
      setSaving(false);
    }
  };

  // Confirmed delete (single activity or entire visit)
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      setSaving(true);
      setError("");
      setFeedback("");

      const url =
        deleteTarget.type === "activity"
          ? `${API_URL}/${deleteTarget.visitId}/activity/${deleteTarget.activityId}`
          : `${API_URL}/${deleteTarget.visitId}`;

      const response = await fetch(url, { method: "DELETE" });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete record");
      }

      setDeleteTarget(null);
      setFeedback(result.message || "Maintenance record deleted.");
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err.message || "Error deleting maintenance record");
    } finally {
      setSaving(false);
    }
  };

  // Export filtered Maintenance Log Sheet CSV
  const handleExportCsv = () => {
    if (filteredLogEntries.length === 0) return;

    const headers = [
      "Serial Number",
      "Activity / Milestone Description",
      "Completion Date / Period",
      "Status",
      "Remarks / Verification Details",
      "Technician Name",
      "Technician ID",
      "Device Code",
      "Site / Location",
      "Visit Date",
      "Technician Total Site Visits",
    ];

    const escapeCsv = (val) => {
      const str = String(val ?? "");
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    const rows = filteredLogEntries.map((item) =>
      [
        item.serialNumber,
        item.activityDescription,
        item.completionPeriod,
        item.status,
        item.remarks || "-",
        item.technicianName,
        item.technicianId || "-",
        item.deviceCode,
        item.siteLocation,
        formatDateOnly(item.visitDate),
        item.technicianTotalVisits,
      ]
        .map(escapeCsv)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `HAHW_Maintenance_Log_${defaultDeviceCode || deviceFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            Railway Equipment Maintenance
          </p>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {defaultDeviceCode
              ? `${defaultDeviceCode} — Maintenance Management`
              : "Maintenance Management"}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Monitor technician site visits, maintenance activities, completion
            status, and verification remarks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSiteHistoryOpen(true)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            Site History ({visits.length})
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogEntries.length === 0}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-40"
          >
            ↓ Export CSV
          </button>

          <button
            type="button"
            onClick={openAddVisitModal}
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700"
          >
            + Add Maintenance Visit
          </button>
        </div>
      </div>

      {/* 4. Maintenance Dashboard Summary Cards (5 cards) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Total Site Visits
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
            {loading ? "..." : summary.totalSiteVisits}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Unique site visit records
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Total Technicians
          </p>
          <p className="mt-2 text-3xl font-bold text-indigo-600 tabular-nums">
            {loading ? "..." : summary.totalTechnicians}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Active maintenance engineers
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Completed Activities
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-600 tabular-nums">
            {loading ? "..." : summary.completedActivities}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Verified &amp; closed tasks
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Pending Activities
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-600 tabular-nums">
            {loading ? "..." : summary.pendingActivities}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Awaiting completion
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            In Progress Activities
          </p>
          <p className="mt-2 text-3xl font-bold text-blue-600 tabular-nums">
            {loading ? "..." : summary.inProgressActivities}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Currently underway
          </p>
        </div>
      </div>

      {/* Feedback / Error Banners */}
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="text-xs font-bold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* 2. Technician Visit Tracking */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-slate-900">
              Technician Visit Tracking
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Unique site visits per technician (multiple activities in one
              visit count as 1 site visit)
            </p>
          </div>
          <span className="rounded-lg bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 tabular-nums">
            {technicianVisits.length} Technician
            {technicianVisits.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-slate-50 text-indigo-600">
              <tr>
                {[
                  "Technician Name",
                  "Total Site Visits",
                  "Last Visit Date",
                  "Site / Location",
                  "Completed Activities",
                  "Pending Activities",
                  "Visit History",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="whitespace-nowrap border-b border-slate-200 px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-slate-400">
                    Loading technician visit statistics...
                  </td>
                </tr>
              ) : technicianVisits.length > 0 ? (
                technicianVisits.map((tech) => (
                  <tr
                    key={tech.technicianKey}
                    className="transition hover:bg-indigo-50/30"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {tech.technicianName}
                      </div>
                      {tech.technicianId && (
                        <div className="text-[11px] text-slate-400">
                          ID: {tech.technicianId}
                        </div>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800">
                        {tech.totalSiteVisits} Visit
                        {tech.totalSiteVisits === 1 ? "" : "s"}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 tabular-nums">
                      {formatDateOnly(tech.lastVisitDate)}
                    </td>

                    <td className="px-4 py-3.5 text-slate-700">
                      <div className="flex flex-wrap gap-1">
                        {(tech.deviceCodes || []).map((code) => (
                          <span
                            key={code}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700"
                          >
                            {code}
                          </span>
                        ))}
                        <span className="text-xs text-slate-500">
                          {(tech.sites || []).join(", ")}
                        </span>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 font-bold text-emerald-600 tabular-nums">
                      {tech.totalCompletedActivities}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 font-bold text-amber-600 tabular-nums">
                      {tech.pendingActivities}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setHistoryTechnician(tech)}
                          className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                        >
                          View History
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTechnicianFilter((prev) =>
                              prev.toLowerCase() ===
                              tech.technicianName.toLowerCase()
                                ? "ALL"
                                : tech.technicianName
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          {technicianFilter.toLowerCase() ===
                          tech.technicianName.toLowerCase()
                            ? "Filtered"
                            : "Filter"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-slate-400">
                    No technician visits recorded yet. Click{" "}
                    <span className="font-semibold text-indigo-600">
                      + Add Maintenance Visit
                    </span>{" "}
                    to add the first visit.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Search & Filters */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900">
              Search &amp; Filter Maintenance Logs
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Filter by technician, site/location, device code, status, or visit
              date range.
            </p>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <label className="block xl:col-span-2">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Search
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search serial, activity, remarks, technician..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Technician Name
            </span>
            <select
              value={technicianFilter}
              onChange={(e) => setTechnicianFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              <option value="ALL">All Technicians</option>
              {technicianNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Site / Location
            </span>
            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              <option value="ALL">All Locations</option>
              {siteLocations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Device Code
            </span>
            <select
              value={deviceFilter}
              disabled={Boolean(defaultDeviceCode)}
              onChange={(e) => setDeviceFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100"
            >
              <option value="ALL">All Devices</option>
              <option value="KNT">KNT</option>
              <option value="AMRO">AMRO</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Status
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              <option value="ALL">All Statuses</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Visit Date From
            </span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Visit Date To
            </span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </label>
        </div>
      </div>

      {/* 1. Maintenance Log Sheet */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-slate-900">Maintenance Log Sheet</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Complete record of maintenance activities, completion periods,
              status, remarks, and assigned technician
            </p>
          </div>
          <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 tabular-nums">
            Showing {filteredLogEntries.length} of {logEntries.length} Activities
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-indigo-600">
              <tr>
                {[
                  "Serial Number",
                  "Activity / Milestone Description",
                  "Completion Date / Period",
                  "Status",
                  "Remarks / Verification Details",
                  "Technician Name",
                  "Site / Device",
                  "Visit Date",
                  "Actions",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="whitespace-nowrap border-b border-slate-200 px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="9" className="p-10 text-center text-slate-400">
                    Loading maintenance log sheet...
                  </td>
                </tr>
              ) : filteredLogEntries.length > 0 ? (
                filteredLogEntries.map((entry) => (
                  <tr
                    key={`${entry.visitId}-${entry._id}`}
                    className="transition hover:bg-indigo-50/30"
                  >
                    <td className="whitespace-nowrap border-r border-slate-100 px-4 py-3.5 font-bold text-slate-700 tabular-nums">
                      #{entry.serialNumber}
                    </td>

                    <td className="max-w-xs border-r border-slate-100 px-4 py-3.5 font-medium text-slate-900">
                      {entry.activityDescription}
                    </td>

                    <td className="whitespace-nowrap border-r border-slate-100 px-4 py-3.5 text-slate-700 tabular-nums">
                      {formatCompletionPeriod(entry.completionPeriod)}
                    </td>

                    <td className="whitespace-nowrap border-r border-slate-100 px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClasses(
                          entry.status
                        )}`}
                      >
                        {entry.status}
                      </span>
                    </td>

                    <td className="max-w-xs border-r border-slate-100 px-4 py-3.5 text-slate-600">
                      {entry.remarks || "—"}
                    </td>

                    <td className="whitespace-nowrap border-r border-slate-100 px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {entry.technicianName}
                        </span>
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 tabular-nums">
                          {entry.technicianTotalVisits} visit
                          {entry.technicianTotalVisits === 1 ? "" : "s"}
                        </span>
                      </div>
                    </td>

                    <td className="whitespace-nowrap border-r border-slate-100 px-4 py-3.5">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                        {entry.deviceCode}
                      </span>
                      <span className="ml-1.5 text-xs text-slate-500">
                        {entry.siteLocation}
                      </span>
                    </td>

                    <td className="whitespace-nowrap border-r border-slate-100 px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                      {formatDateOnly(entry.visitDate)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openViewVisitModal(entry.visitId)}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditVisitModal(entry.visitId)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              type:
                                entry.visitActivitiesCount > 1
                                  ? "activity"
                                  : "visit",
                              visitId: entry.visitId,
                              activityId: entry._id,
                              label: `Activity #${entry.serialNumber} (${entry.activityDescription})`,
                            })
                          }
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="p-10 text-center text-slate-400">
                    No maintenance records match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================= ADD / EDIT VISIT MODAL ================= */}
      {visitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingVisitId
                    ? "Edit Maintenance Visit"
                    : "Add New Maintenance Visit"}
                </h3>
                <p className="text-xs text-slate-500">
                  Multiple activities logged in this form count as 1 unique site
                  visit for the technician.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVisitModalOpen(false)}
                className="rounded-lg px-2.5 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveVisit} className="space-y-5">
              {/* Visit Metadata */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Technician Name *
                  </span>
                  <input
                    type="text"
                    required
                    list="tech-names-datalist"
                    value={form.technicianName}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        technicianName: e.target.value,
                      }))
                    }
                    placeholder="e.g. Rajesh Kumar"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                  <datalist id="tech-names-datalist">
                    {technicianNames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Technician ID (Optional)
                  </span>
                  <input
                    type="text"
                    value={form.technicianId}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        technicianId: e.target.value,
                      }))
                    }
                    placeholder="e.g. TECH-104"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Visit Date *
                  </span>
                  <input
                    type="date"
                    required
                    value={form.visitDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, visitDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Device Code *
                  </span>
                  <select
                    value={form.deviceCode}
                    disabled={Boolean(defaultDeviceCode)}
                    onChange={(e) => {
                      const nextCode = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        deviceCode: nextCode,
                        siteLocation:
                          DEFAULT_SITE_LOCATIONS[nextCode] || nextCode,
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100"
                  >
                    <option value="KNT">KNT</option>
                    <option value="AMRO">AMRO</option>
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Railway Site / Location *
                  </span>
                  <input
                    type="text"
                    required
                    value={form.siteLocation}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        siteLocation: e.target.value,
                      }))
                    }
                    placeholder="e.g. DN, 432B/3E, KNT"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
              </div>

              {/* Activities in This Visit */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Maintenance Activities in This Visit (
                      {form.activities.length})
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Add one or more activities completed or inspected during
                      this visit.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddActivityRow}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    + Add Activity
                  </button>
                </div>

                <div className="space-y-3">
                  {form.activities.map((act, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-bold text-indigo-600">
                          Activity #{idx + 1}
                        </span>
                        {form.activities.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveActivityRow(idx)}
                            className="text-xs font-semibold text-rose-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block">
                          <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Serial Number
                          </span>
                          <input
                            type="number"
                            min="1"
                            value={act.serialNumber}
                            onChange={(e) =>
                              handleActivityChange(
                                idx,
                                "serialNumber",
                                e.target.value
                              )
                            }
                            placeholder="Auto"
                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                          />
                        </label>

                        <label className="block sm:col-span-2">
                          <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Activity / Milestone Description *
                          </span>
                          <input
                            type="text"
                            required
                            value={act.activityDescription}
                            onChange={(e) =>
                              handleActivityChange(
                                idx,
                                "activityDescription",
                                e.target.value
                              )
                            }
                            placeholder="e.g. Trackside IR sensor calibration & lens cleaning"
                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                          />
                        </label>

                        <label className="block">
                          <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Status *
                          </span>
                          <select
                            value={act.status}
                            onChange={(e) =>
                              handleActivityChange(
                                idx,
                                "status",
                                e.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block">
                          <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Completion Date / Period *
                          </span>
                          <input
                            type="date"
                            required
                            value={act.completionPeriod}
                            onChange={(e) =>
                              handleActivityChange(
                                idx,
                                "completionPeriod",
                                e.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                          />
                        </label>

                        <label className="block sm:col-span-3">
                          <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Remarks / Verification Details
                          </span>
                          <input
                            type="text"
                            value={act.remarks}
                            onChange={(e) =>
                              handleActivityChange(
                                idx,
                                "remarks",
                                e.target.value
                              )
                            }
                            placeholder="e.g. Verified thermal accuracy within ±0.5°C"
                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setVisitModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingVisitId
                    ? "Update Maintenance Visit"
                    : "Save Maintenance Visit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= VIEW MAINTENANCE DETAILS MODAL ================= */}
      {viewingVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Maintenance Visit Details
                </h3>
                <p className="text-xs text-slate-500">
                  {viewingVisit.deviceCode} &bull; {viewingVisit.siteLocation}{" "}
                  &bull; {formatDateOnly(viewingVisit.visitDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingVisit(null)}
                className="rounded-lg px-2.5 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="text-slate-400">Technician</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {viewingVisit.technicianName}
                  {viewingVisit.technicianId
                    ? ` (${viewingVisit.technicianId})`
                    : ""}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Device / Site</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {viewingVisit.deviceCode} — {viewingVisit.siteLocation}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Visit Date</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {formatDateOnly(viewingVisit.visitDate)}
                </p>
              </div>
            </div>

            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Activities Performed ({(viewingVisit.activities || []).length})
            </h4>

            <div className="space-y-2.5">
              {(viewingVisit.activities || []).map((act) => (
                <div
                  key={act._id || act.serialNumber}
                  className="rounded-xl border border-slate-200 p-3.5 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      #{act.serialNumber} — {act.activityDescription}
                    </span>
                    <span
                      className={`rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(
                        act.status
                      )}`}
                    >
                      {act.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    <span className="font-semibold">Completion Period:</span>{" "}
                    {act.completionPeriod}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    <span className="font-semibold">Remarks:</span>{" "}
                    {act.remarks || "—"}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = viewingVisit._id;
                  setViewingVisit(null);
                  openEditVisitModal(id);
                }}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
              >
                Edit Visit
              </button>
              <button
                type="button"
                onClick={() => setViewingVisit(null)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TECHNICIAN VISIT HISTORY MODAL ================= */}
      {historyTechnician && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Technician Visit History — {historyTechnician.technicianName}
                </h3>
                <p className="text-xs text-slate-500">
                  Total Unique Site Visits: {historyTechnician.totalSiteVisits}{" "}
                  &bull; Completed Activities:{" "}
                  {historyTechnician.totalCompletedActivities} &bull; Pending:{" "}
                  {historyTechnician.pendingActivities}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTechnician(null)}
                className="rounded-lg px-2.5 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {(historyTechnician.visitHistory || []).map((v, idx) => (
                <div
                  key={v._id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white">
                        Visit #{historyTechnician.visitHistory.length - idx}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {formatDateOnly(v.visitDate)}
                      </span>
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700">
                        {v.deviceCode}
                      </span>
                      <span className="text-xs text-slate-500">
                        {v.siteLocation}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-600">
                      {v.activityCount} activit
                      {v.activityCount === 1 ? "y" : "ies"}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {(v.activities || []).map((act) => (
                      <div
                        key={act._id || act.serialNumber}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-slate-200/80"
                      >
                        <div>
                          <span className="font-bold text-slate-800">
                            #{act.serialNumber} {act.activityDescription}
                          </span>
                          {act.remarks && (
                            <span className="ml-2 text-slate-500">
                              — {act.remarks}
                            </span>
                          )}
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                            act.status
                          )}`}
                        >
                          {act.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= COMPLETE SITE MAINTENANCE HISTORY MODAL ================= */}
      {siteHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Complete Site Maintenance History
                </h3>
                <p className="text-xs text-slate-500">
                  Chronological log of all site visits ({visits.length} unique
                  visits)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSiteHistoryOpen(false)}
                className="rounded-lg px-2.5 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            {visits.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No site visits recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {visits.map((visit) => (
                  <div
                    key={visit._id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                          {visit.deviceCode}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {visit.siteLocation}
                        </span>
                        <span className="text-xs text-slate-500">
                          &bull; {formatDateOnly(visit.visitDate)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-700">
                          Technician: {visit.technicianName}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSiteHistoryOpen(false);
                            setDeleteTarget({
                              type: "visit",
                              visitId: visit._id,
                              label: `Entire visit by ${visit.technicianName} on ${formatDateOnly(
                                visit.visitDate
                              )}`,
                            });
                          }}
                          className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-600 hover:bg-rose-100"
                        >
                          Delete Visit
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                      {(visit.activities || []).map((act) => (
                        <div
                          key={act._id || act.serialNumber}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-slate-800">
                            #{act.serialNumber} {act.activityDescription}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                              act.status
                            )}`}
                          >
                            {act.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">
              Confirm Delete
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget.label}
              </span>
              ? This action cannot be undone.
            </p>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {saving ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MaintenanceManagement;
