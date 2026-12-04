
import { useState, useEffect } from "react";
import AxleTemperatureProfile from "./components/AxleTemperatureProfile";
import VehicleBreakdownList from "./components/VehicleBreakdownList";
import MaintenanceManagement from "./components/MaintenanceManagement";
import CalibrationReportSection from "./components/CalibrationReportSection";
import WarningAlarmSection from "./components/WarningAlarmSection";
import sidebarTrainImg from "./assets/sidebar-train.jpg";
import {
  getTrainWarningSeverity,
  getTrainRowClasses,
  getTrainBadgeClasses,
  getCellWarningClasses,
  getThresholdLabel,
  buildAxleWarningMap,
} from "./utils/warningHelpers";
import {
  getCachedDeviceRecords,
  setCachedDeviceRecords,
  getCachedTrainDetail,
  setCachedTrainDetail,
} from "./utils/hahwCache";
import {
  DEVICES_LIST,
  buildPathFromState,
  parseRouteFromPathname,
} from "./utils/navigationRoutes";

const API_URL = "http://localhost:5000/api/hahw";
const ROWS_PER_PAGE = 10;
const TRAINS_PER_PAGE = 10;

const getStoredUser = () => {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getInitialRouteSnapshot = () => {
  const pathname =
    typeof window !== "undefined" ? window.location.pathname : "/devices";
  const parsed = parseRouteFromPathname(pathname, DEVICES_LIST);
  const initialDevice = parsed.deviceName
    ? DEVICES_LIST.find((d) => d.name === parsed.deviceName) || null
    : null;
  const cachedList = initialDevice
    ? getCachedDeviceRecords(initialDevice.name)
    : null;
  const cachedTrain = parsed.recordId
    ? getCachedTrainDetail(parsed.recordId) ||
      (Array.isArray(cachedList)
        ? cachedList.find((r) => r?._id === parsed.recordId) || null
        : null)
    : null;
  const initialRecord = parsed.recordId
    ? cachedTrain || {
        _id: parsed.recordId,
        deviceCode: initialDevice?.name || null,
        axles: [],
      }
    : null;
  const hasAxles =
    Array.isArray(initialRecord?.axles) && initialRecord.axles.length > 0;

  return {
    parsed,
    initialDevice,
    cachedList,
    initialRecord,
    needsDetailFetch: Boolean(parsed.recordId && !hasAxles),
  };
};

function DevicePage({ onLogout }) {
  const devices = DEVICES_LIST;
  const [initialRoute] = useState(getInitialRouteSnapshot);

  // States
  const [selectedDevice, setSelectedDevice] = useState(
    initialRoute.initialDevice
  );
  const [selectedRecord, setSelectedRecord] = useState(
    initialRoute.initialRecord
  );
  const [activeSection, setActiveSection] = useState(
    initialRoute.parsed.activeSection
  );
  const [deviceTab, setDeviceTab] = useState(initialRoute.parsed.deviceTab);

  const [records, setRecords] = useState(initialRoute.cachedList || []);
  const [loading, setLoading] = useState(
    Boolean(initialRoute.initialDevice && !initialRoute.cachedList)
  );
  const [detailLoading, setDetailLoading] = useState(
    initialRoute.needsDetailFetch
  );
  const [error, setError] = useState("");

  const [selectedZone, setSelectedZone] = useState("");
  const [selectedDivision, setSelectedDivision] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [trainPage, setTrainPage] = useState(1);
  const [warningsPage, setWarningsPage] = useState(1);
  const [warningsPerPage, setWarningsPerPage] = useState(5);
  const [warningFilter, setWarningFilter] = useState("all");
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState("all");
  const [showWarningAxlesOnly, setShowWarningAxlesOnly] = useState(false);
  const [highlightedAxle, setHighlightedAxle] = useState(null);
  const [scrollTrigger, setScrollTrigger] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentUser = getStoredUser();
  const userName = currentUser?.name || "Operator";
  const userInitials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "OP";

  // Fetch train records when device is selected
  useEffect(() => {
    if (!selectedDevice) {
      return;
    }

    const controller = new AbortController();
    let isActive = true;

    const fetchDeviceRecords = async () => {
      try {
        setError("");

        const deviceName = selectedDevice.name.toUpperCase();
        const otherDevice = deviceName === "KNT" ? "AMRO" : "KNT";
        const otherDeviceRegex = new RegExp(`\\b${otherDevice}\\b`, "i");

        const response = await fetch(
          `${API_URL}/device/${encodeURIComponent(deviceName)}?summary=true`,
          { signal: controller.signal }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Failed to fetch train records"
          );
        }

        if (!isActive) return;

        const strictRecords = (result.data || []).filter((record) => {
          const recDevice = (record.deviceCode || "").toUpperCase();
          const recLocation = record.location || "";
          return recDevice === deviceName && !otherDeviceRegex.test(recLocation);
        });

        setRecords(strictRecords);
        setCachedDeviceRecords(deviceName, strictRecords);
      } catch (err) {
        if (err.name === "AbortError" || !isActive) return;
        setError(err.message || "Something went wrong");
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    fetchDeviceRecords();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [selectedDevice, refreshKey]);

  // Fetch full axle temperatures on demand when inspecting a train summary
  useEffect(() => {
    const recordId = selectedRecord?._id;
    if (!recordId) return;
    if (Array.isArray(selectedRecord?.axles) && selectedRecord.axles.length > 0) {
      return;
    }

    const controller = new AbortController();
    let isActive = true;

    const fetchTrainDetail = async () => {
      try {
        const res = await fetch(`${API_URL}/${encodeURIComponent(recordId)}`, {
          signal: controller.signal,
        });
        const result = await res.json();
        if (!res.ok || !result?.data || !isActive) return;
        setCachedTrainDetail(recordId, result.data);
        setSelectedRecord((prev) =>
          prev && prev._id === recordId ? result.data : prev
        );
      } catch (err) {
        if (err.name !== "AbortError" && isActive) {
          setError(err.message || "Failed to load train axle details");
        }
      } finally {
        if (isActive) {
          setDetailLoading(false);
        }
      }
    };

    fetchTrainDetail();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [selectedRecord?._id, selectedRecord?.axles]);

  useEffect(() => {
    if (highlightedAxle === null || !selectedRecord) {
      return;
    }

    const frameId = requestAnimationFrame(() => {
      const rowEl = document.getElementById(`axle-row-${highlightedAxle}`);
      if (rowEl) {
        rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [highlightedAxle, currentPage, scrollTrigger, selectedRecord]);

  // Sync initial canonical URL and handle browser Back / Forward buttons
  useEffect(() => {
    if (window.location.pathname !== initialRoute.parsed.canonicalPath) {
      window.history.replaceState(null, "", initialRoute.parsed.canonicalPath);
    }

    const handlePopState = () => {
      const next = parseRouteFromPathname(window.location.pathname, DEVICES_LIST);
      const nextDevice = next.deviceName
        ? DEVICES_LIST.find((d) => d.name === next.deviceName) || null
        : null;
      const cachedList = nextDevice
        ? getCachedDeviceRecords(nextDevice.name)
        : null;

      setActiveSection(next.activeSection);
      setSelectedDevice(nextDevice);
      setDeviceTab(next.deviceTab);
      setError("");
      setMobileMenuOpen(false);
      setHighlightedAxle(null);

      if (nextDevice) {
        if (cachedList) {
          setRecords(cachedList);
          setLoading(false);
        } else {
          setRecords([]);
          setLoading(true);
        }
      } else {
        setRecords([]);
        setLoading(false);
      }

      if (next.recordId && nextDevice) {
        const cachedTrain =
          getCachedTrainDetail(next.recordId) ||
          (Array.isArray(cachedList)
            ? cachedList.find((r) => r?._id === next.recordId) || null
            : null);

        if (
          cachedTrain &&
          Array.isArray(cachedTrain.axles) &&
          cachedTrain.axles.length > 0
        ) {
          setSelectedRecord(cachedTrain);
          setDetailLoading(false);
        } else {
          setSelectedRecord(
            cachedTrain || {
              _id: next.recordId,
              deviceCode: nextDevice.name,
              axles: [],
            }
          );
          setDetailLoading(true);
        }
      } else {
        setSelectedRecord(null);
        setDetailLoading(false);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [initialRoute.parsed.canonicalPath]);

  const pushRouteUrl = (routeState) => {
    const nextPath = buildPathFromState(routeState);
    if (typeof window !== "undefined" && window.location.pathname !== nextPath) {
      window.history.pushState(null, "", nextPath);
    }
  };

  // Back to device dashboard
  const handleBack = () => {
    pushRouteUrl({ activeSection: "devices" });
    setActiveSection("devices");
    setSelectedDevice(null);
    setSelectedRecord(null);
    setDeviceTab("records");
    setRecords([]);
    setError("");
    setCurrentPage(1);
    setTrainPage(1);
    setWarningsPage(1);
    setWarningFilter("all");
    setVehicleTypeFilter("all");
    setShowWarningAxlesOnly(false);
    setHighlightedAxle(null);
    setMobileMenuOpen(false);
  };

  // Open Maintenance Management module
  const handleOpenMaintenance = () => {
    pushRouteUrl({ activeSection: "maintenance" });
    setActiveSection("maintenance");
    setSelectedDevice(null);
    setSelectedRecord(null);
    setDeviceTab("records");
    setMobileMenuOpen(false);
  };

  // Open Calibration Report module
  const handleOpenCalibration = () => {
    pushRouteUrl({ activeSection: "calibration" });
    setActiveSection("calibration");
    setSelectedDevice(null);
    setSelectedRecord(null);
    setDeviceTab("records");
    setMobileMenuOpen(false);
  };

  // Open Warning Alarm module
  const handleOpenWarningAlarm = () => {
    pushRouteUrl({ activeSection: "warning-alarm" });
    setActiveSection("warning-alarm");
    setSelectedDevice(null);
    setSelectedRecord(null);
    setDeviceTab("records");
    setMobileMenuOpen(false);
  };

  const resolveTrainRecordForSummary = (record) => {
    if (Array.isArray(record?.axles) && record.axles.length > 0) {
      setCachedTrainDetail(record._id, record);
      setDetailLoading(false);
      return record;
    }
    const cachedDetail = getCachedTrainDetail(record?._id);
    if (cachedDetail) {
      setDetailLoading(false);
      return cachedDetail;
    }
    setDetailLoading(true);
    return record;
  };

  // Jump from Warning Alarm table row / Axle No. to train Temperature Summary
  const handleInspectWarningFromAlarm = (record) => {
    const deviceCode = String(record?.deviceCode || "").toUpperCase();
    const matchedDevice =
      devices.find((d) => d.name === deviceCode) || devices[0];
    const cachedList = getCachedDeviceRecords(matchedDevice.name);

    pushRouteUrl({
      activeSection: "devices",
      selectedDevice: matchedDevice,
      selectedRecord: record,
      deviceTab: "records",
    });
    setActiveSection("devices");
    setSelectedDevice(matchedDevice);
    if (cachedList) {
      setRecords(cachedList);
      setLoading(false);
    } else {
      setRecords([]);
      setLoading(true);
    }
    setSelectedRecord(resolveTrainRecordForSummary(record));
    setDeviceTab("records");
    setCurrentPage(1);
    setWarningsPage(1);
    setShowWarningAxlesOnly(false);
    setHighlightedAxle(null);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Open device details
  const handleDeviceDetails = (device) => {
    const cachedList = getCachedDeviceRecords(device.name);
    pushRouteUrl({
      activeSection: "devices",
      selectedDevice: device,
      deviceTab: "records",
    });
    setActiveSection("devices");
    setSelectedDevice(device);
    setSelectedRecord(null);
    setDeviceTab("records");
    setError("");
    if (cachedList) {
      setRecords(cachedList);
      setLoading(false);
    } else {
      setRecords([]);
      setLoading(true);
    }
    setCurrentPage(1);
    setTrainPage(1);
    setWarningsPage(1);
    setWarningFilter("all");
    setVehicleTypeFilter("all");
    setShowWarningAxlesOnly(false);
    setHighlightedAxle(null);
    setMobileMenuOpen(false);
  };

  // Open train temperature summary
  const handleViewTrain = (record) => {
    pushRouteUrl({
      activeSection: "devices",
      selectedDevice,
      selectedRecord: record,
      deviceTab: "records",
    });
    setSelectedRecord(resolveTrainRecordForSummary(record));
    setDeviceTab("records");
    setCurrentPage(1);
    setWarningsPage(1);
    setShowWarningAxlesOnly(false);
    setHighlightedAxle(null);
  };

  // Back to train list
  const handleBackToTrainList = () => {
    pushRouteUrl({
      activeSection: "devices",
      selectedDevice,
      deviceTab: "records",
    });
    setActiveSection("devices");
    setSelectedRecord(null);
    setDeviceTab("records");
    setCurrentPage(1);
    setWarningsPage(1);
    setShowWarningAxlesOnly(false);
    setHighlightedAxle(null);
  };

  const handleDeviceTabChange = (nextTab) => {
    pushRouteUrl({
      activeSection: "devices",
      selectedDevice,
      deviceTab: nextTab,
    });
    setDeviceTab(nextTab);
  };

  // Date formatting in IST
  const formatDateTime = (date) => {
    if (!date) return "N/A";

    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) return "N/A";

    return parsedDate.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  };

  // Format values
  const showValue = (value) => {
    if (value === null || value === undefined || value === "") {
      return "N/A";
    }

    if (typeof value === "string") {
      return value;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number.toFixed(2) : "N/A";
  };

  // Filter devices
  const filteredDevices = devices.filter((device) => {
    return (
      (!selectedZone || device.zone === selectedZone) &&
      (!selectedDivision || device.division === selectedDivision) &&
      (!selectedLocation || device.location === selectedLocation) &&
      (!selectedStatus || device.status === selectedStatus)
    );
  });

  // Filter train records by warning status & vehicle type
  const filteredRecords = records.filter((record) => {
    const hasWarnings = Number(record.warnings || 0) > 0;

    if (warningFilter === "warnings" && !hasWarnings) return false;
    if (warningFilter === "normal" && hasWarnings) return false;
    if (
      vehicleTypeFilter !== "all" &&
      record.vehicleType !== vehicleTypeFilter
    ) {
      return false;
    }

    return true;
  });

  const totalTrainPages = Math.max(
    1,
    Math.ceil(filteredRecords.length / TRAINS_PER_PAGE)
  );
  const safeTrainPage = Math.min(trainPage, totalTrainPages);
  const trainStartIndex = (safeTrainPage - 1) * TRAINS_PER_PAGE;
  const currentTrainRecords = filteredRecords.slice(
    trainStartIndex,
    trainStartIndex + TRAINS_PER_PAGE
  );
  const warningTrainCount = records.filter(
    (item) => Number(item.warnings || 0) > 0
  ).length;
  const getRecordAxleCount = (record) =>
    typeof record?.axleCount === "number"
      ? record.axleCount
      : Array.isArray(record?.axles)
      ? record.axles.length
      : 0;

  const totalDeviceAxles = records.reduce(
    (sum, item) => sum + getRecordAxleCount(item),
    0
  );

  // Axle warning map & pagination
  const selectedTrainSeverity = getTrainWarningSeverity(selectedRecord);
  const axleWarningMap = buildAxleWarningMap(selectedRecord?.warningDetails);
  const allAxleRows = selectedRecord?.axles || [];
  const warningDetailsList = Array.isArray(selectedRecord?.warningDetails)
    ? selectedRecord.warningDetails
    : [];
  const hasSelectedTrainWarnings =
    Number(selectedRecord?.warnings || 0) > 0 || warningDetailsList.length > 0;
  const totalWarningPages = Math.max(
    1,
    Math.ceil(warningDetailsList.length / warningsPerPage)
  );
  const safeWarningsPage = Math.min(warningsPage, totalWarningPages);
  const warningStartIndex = (safeWarningsPage - 1) * warningsPerPage;
  const currentWarnings = warningDetailsList.slice(
    warningStartIndex,
    warningStartIndex + warningsPerPage
  );
  const uniqueCoachCount = new Set(
    allAxleRows
      .filter((axle) => !/^loco$/i.test((axle.vehicleType || "").trim()))
      .map((axle) => axle.vehicleNumber)
      .filter(Boolean)
  ).size;
  const axleVehicleMap = new Map(
    allAxleRows.map((axle) => [Number(axle.axleNumber), axle.vehicleNumber])
  );

  const getComponentLabel = (component) => {
    if (component === "Axle") return "Axle Sensor";
    if (component === "Brake") return "Brake Disc";
    if (component === "Wheel") return "Wheel Sensor";
    return component || "Sensor";
  };

  const getWarningPillClasses = (warningType) => {
    if (warningType === "Hot") return "bg-red-600 text-white";
    if (warningType === "Warm") return "bg-amber-500 text-white";
    if (warningType === "Difference") return "bg-orange-500 text-white";
    return "bg-slate-500 text-white";
  };

  const handleJumpToAxle = (axleNumber, options = { scroll: true }) => {
    const targetAxle = Number(axleNumber);
    if (!Number.isFinite(targetAxle)) return;

    const axleIndex = allAxleRows.findIndex(
      (axle) => Number(axle.axleNumber) === targetAxle
    );

    if (axleIndex >= 0) {
      setShowWarningAxlesOnly(false);
      setCurrentPage(Math.floor(axleIndex / ROWS_PER_PAGE) + 1);
    }

    setHighlightedAxle(targetAxle);
    if (options?.scroll !== false) {
      setScrollTrigger((prev) => prev + 1);
    }
  };

  const axleRows = showWarningAxlesOnly
    ? allAxleRows.filter((axle) =>
        axleWarningMap.has(Number(axle.axleNumber))
      )
    : allAxleRows;

  const totalPages = Math.ceil(axleRows.length / ROWS_PER_PAGE);

  const startIndex = (currentPage - 1) * ROWS_PER_PAGE;

  const currentAxles = axleRows.slice(
    startIndex,
    startIndex + ROWS_PER_PAGE
  );

  const renderTempCell = (value, warning) => {
    const formatted = showValue(value);

    if (!warning) {
      return formatted;
    }

    return (
      <span
        title={`${warning.warningType}: ${formatted}°C (${getThresholdLabel(warning)})`}
        className={`inline-block ${getCellWarningClasses(warning.warningType)}`}
      >
        {formatted}
      </span>
    );
  };

  const handleExportCsv = () => {
    if (!selectedRecord || allAxleRows.length === 0) return;

    const headers = [
      "Axle Number",
      "Vehicle Number",
      "Vehicle Type",
      "Left Axle Box (C)",
      "Right Axle Box (C)",
      "Axle Box Diff (C)",
      "Left Brake Disc (C)",
      "Right Brake Disc (C)",
      "Brake Disc Diff (C)",
      "Left Wheel (C)",
      "Right Wheel (C)",
      "Wheel Diff (C)",
      "Speed (Km/H)",
    ];

    const escapeCsv = (val) => {
      const str = String(val ?? "");
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    const rows = allAxleRows.map((axle) => {
      const t = axle.temperature || {};
      return [
        axle.axleNumber ?? "",
        axle.vehicleNumber ?? "",
        axle.vehicleType ?? "",
        showValue(t.leftAxleBox),
        showValue(t.rightAxleBox),
        showValue(t.axleBoxDifference),
        showValue(t.leftBrakeDisc),
        showValue(t.rightBrakeDisc),
        showValue(t.brakeDiscDifference),
        showValue(t.leftWheel),
        showValue(t.rightWheel),
        showValue(t.wheelDifference),
        showValue(axle.speed ?? selectedRecord.speed),
      ]
        .map(escapeCsv)
        .join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `HAHW_${selectedRecord.deviceCode || "Report"}_${selectedRecord._id || "train"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen flex bg-[#f5f7fb] text-slate-800">

      {/* ================= MOBILE SIDEBAR OVERLAY ================= */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ================= SIDEBAR ================= */}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] shrink-0 flex-col bg-[#0f172a] px-5 py-6 text-white shadow-2xl transition-transform duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 md:overflow-y-auto ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >

        {/* Carril Logo */}
        <div className="mb-8 flex items-center justify-between rounded-xl bg-slate-900/60 px-3 py-3 ring-1 ring-white/5">
          <img
            src="https://dev-env.carril.io/assets/carril-logo-main-B-Pbidr2.png"
            alt="Carril Solutions Pvt. Ltd."
            className="h-[64px] w-[165px] object-contain"
          />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white md:hidden"
            aria-label="Close navigation"
          >
            ✕
          </button>
        </div>

        {/* Project Information */}
        <div className="mb-7 border-b border-slate-800 px-1 pb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Live Telemetry
          </div>

          <h1 className="mt-3 text-[20px] font-bold tracking-tight text-white">
            HAHW Monitoring
          </h1>

          <p className="mt-2 text-[12px] leading-5 text-slate-400">
            Automatic Hot Axle, Hot Wheel &amp; Hot Brake Disc Detection System
          </p>
        </div>

        {/* Navigation */}
        <nav className="space-y-1.5">
          <button
            onClick={handleBack}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-semibold transition-all duration-200 ${
              activeSection === "devices" && !selectedDevice
                ? "bg-indigo-600 text-white shadow-lg shadow-indigo-900/40"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <span className="text-base">▣</span>
            <span>Devices</span>
          </button>

          {selectedDevice && (
            <button
              onClick={handleBackToTrainList}
              className={`flex w-full items-center justify-between rounded-xl px-4 py-3 pl-7 text-left text-sm font-semibold transition-all duration-200 ${
                activeSection === "devices" && !selectedRecord
                  ? "bg-indigo-600 text-white shadow-lg shadow-indigo-900/40"
                  : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <span className="text-base">◈</span>
                <span>{selectedDevice.name} Trains</span>
              </span>
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] tabular-nums">
                {records.length}
              </span>
            </button>
          )}

          <button
            onClick={handleOpenWarningAlarm}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-semibold transition-all duration-200 ${
              activeSection === "warning-alarm"
                ? "bg-indigo-600 text-white shadow-lg shadow-indigo-900/40"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <span className="text-base">⚠</span>
            <span>Warning Alarm</span>
          </button>

          <button
            onClick={handleOpenMaintenance}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-semibold transition-all duration-200 ${
              activeSection === "maintenance"
                ? "bg-indigo-600 text-white shadow-lg shadow-indigo-900/40"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <span className="text-base">🛠</span>
            <span>Maintenance</span>
          </button>

          <button
            onClick={handleOpenCalibration}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-semibold transition-all duration-200 ${
              activeSection === "calibration"
                ? "bg-indigo-600 text-white shadow-lg shadow-indigo-900/40"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <span className="text-base">📄</span>
            <span>Calibration Report</span>
          </button>
        </nav>

        {/* Sidebar Train Visual */}
        <div className="pointer-events-none relative -mx-5 -mb-6 mt-auto pt-4 overflow-hidden select-none">
          <div className="relative aspect-[16/10] w-full overflow-hidden">
            <img
              src={sidebarTrainImg}
              alt="Railway Monitoring Train"
              className="h-full w-full object-cover object-center brightness-110 contrast-105"
            />
            <div className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#0f172a] via-[#0f172a]/70 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0f172a]/90 to-transparent" />
            <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-[#0f172a]/60 to-transparent" />
            <div className="absolute inset-y-0 right-0 w-3 bg-gradient-to-l from-[#0f172a]/60 to-transparent" />
          </div>
        </div>
      </aside>

      {/* ================= MAIN CONTENT ================= */}

      <main className="min-w-0 flex-1">

        {/* Header */}
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md sm:px-8">

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 md:hidden"
              aria-label="Open menu"
            >
              ☰
            </button>

            <div>
              <nav className="flex items-center gap-1.5 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={handleBack}
                  className="font-medium hover:text-indigo-600"
                >
                  {activeSection === "maintenance"
                    ? "Maintenance"
                    : activeSection === "calibration"
                    ? "Calibration Report"
                    : activeSection === "warning-alarm"
                    ? "Warning Alarm"
                    : "Devices"}
                </button>
                {selectedDevice && (
                  <>
                    <span>/</span>
                    <button
                      type="button"
                      onClick={handleBackToTrainList}
                      className="font-medium hover:text-indigo-600"
                    >
                      {selectedDevice.name}
                    </button>
                  </>
                )}
                {selectedRecord && (
                  <>
                    <span>/</span>
                    <span className="text-slate-600">Temperature Summary</span>
                  </>
                )}
              </nav>

              <p className="text-sm font-bold text-slate-900 sm:text-base">
                {activeSection === "maintenance"
                  ? "Maintenance Management"
                  : activeSection === "calibration"
                  ? "Calibration Report"
                  : activeSection === "warning-alarm"
                  ? "Warning Alarm"
                  : selectedRecord
                  ? `${selectedDevice?.name || ""} — Temperature Summary`
                  : selectedDevice
                  ? `${selectedDevice.name} — ${
                      deviceTab === "maintenance" ? "Maintenance" : "Train Records"
                    }`
                  : "Device Management"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-1.5 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
                {userInitials}
              </span>
              <div className="text-left leading-tight">
                <p className="text-xs font-semibold text-slate-800">{userName}</p>
                <p className="text-[10px] text-slate-400">Northern Railway</p>
              </div>
            </div>

            <button
              onClick={onLogout}
              className="rounded-xl border border-rose-200/80 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 sm:text-sm"
            >
              Logout
            </button>
          </div>
        </header>

        <section className="mx-auto w-full max-w-[1600px] p-5 sm:p-8">

          {/* ================================== */}
          {/* TEMPERATURE SUMMARY */}
          {/* ================================== */}

          {activeSection === "maintenance" ? (
            <MaintenanceManagement />
          ) : activeSection === "calibration" ? (
            <CalibrationReportSection />
          ) : activeSection === "warning-alarm" ? (
            <WarningAlarmSection
              onInspectWarning={handleInspectWarningFromAlarm}
            />
          ) : selectedRecord ? (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={handleBackToTrainList}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-indigo-200 hover:text-indigo-700"
                >
                  ← Back to Train List
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={allAxleRows.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  ↓ Export CSV
                </button>
              </div>

              {hasSelectedTrainWarnings && (
                <div className="mb-8 space-y-6">
                  {/* Top Train Details Card */}
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-5 py-4">
                      <h2 className="text-lg font-bold text-slate-900">
                        {selectedRecord.zone || selectedDevice?.zone || "Train Overview"}
                      </h2>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[980px] text-left text-sm">
                        <thead className="bg-slate-50 text-indigo-600">
                          <tr>
                            {[
                              "S.No",
                              "Vehicle Type",
                              "Zone",
                              "Division",
                              "Location",
                              "Date & Time",
                              "Warnings",
                              "Speed",
                              "Axles",
                              "Coaches",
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

                        <tbody>
                          <tr className="bg-white">
                            <td className="whitespace-nowrap p-4 font-semibold text-slate-600">
                              1
                            </td>
                            <td className="whitespace-nowrap p-4">
                              <span
                                className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold ${getTrainBadgeClasses(
                                  selectedTrainSeverity
                                )}`}
                              >
                                {selectedRecord.vehicleType || "N/A"}
                              </span>
                            </td>
                            <td className="whitespace-nowrap p-4">
                              {selectedRecord.zone || "N/A"}
                            </td>
                            <td className="whitespace-nowrap p-4">
                              {selectedRecord.division || "N/A"}
                            </td>
                            <td className="whitespace-nowrap p-4">
                              {selectedRecord.location || "N/A"}
                            </td>
                            <td className="whitespace-nowrap p-4">
                              {formatDateTime(
                                selectedRecord.createdAt ||
                                selectedRecord.detectionDateTime
                              )}
                            </td>
                            <td className="whitespace-nowrap p-4 font-semibold text-slate-900">
                              {selectedRecord.warnings ?? 0}
                            </td>
                            <td className="whitespace-nowrap p-4">
                              {showValue(selectedRecord.speed)}
                            </td>
                            <td className="whitespace-nowrap p-4">
                              {selectedRecord?.axleCount ?? allAxleRows.length}
                            </td>
                            <td className="whitespace-nowrap p-4">
                              {detailLoading && allAxleRows.length === 0
                                ? "..."
                                : uniqueCoachCount || "N/A"}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Warnings Detail Table */}
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-slate-900">
                          Warnings
                        </h3>
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">
                          !
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-400">
                          Click any warning row to highlight its axle below
                        </span>
                        <span className="rounded-lg bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                          {warningDetailsList.length} Warning{warningDetailsList.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="bg-slate-50 text-indigo-600">
                          <tr>
                            {[
                              "S.No",
                              "Warning Type",
                              "",
                              "Axle No",
                              "Coach No",
                              "Side",
                              "Temperature (°C)",
                            ].map((heading, colIndex) => (
                              <th
                                key={`${heading}-${colIndex}`}
                                className={`whitespace-nowrap border-b border-slate-200 px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider ${
                                  heading === "Temperature (°C)" ? "text-right" : ""
                                }`}
                              >
                                {heading}
                              </th>
                            ))}
                          </tr>
                        </thead>

                        <tbody>
                          {currentWarnings.length > 0 ? (
                            currentWarnings.map((warning, idx) => {
                              const coachNo =
                                warning.vehicleNumber ||
                                axleVehicleMap.get(Number(warning.axleNumber)) ||
                                "N/A";

                              const isSelectedWarningAxle =
                                highlightedAxle !== null &&
                                Number(warning.axleNumber) === highlightedAxle;

                              return (
                                <tr
                                  key={`${warning.axleNumber}-${warning.component}-${warning.side}-${warning.warningType}-${idx}`}
                                  onClick={() => handleJumpToAxle(warning.axleNumber)}
                                  title={`Click to locate Axle #${warning.axleNumber}`}
                                  className={`cursor-pointer border-t border-slate-100 transition ${
                                    isSelectedWarningAxle
                                      ? "bg-indigo-50/90 ring-1 ring-inset ring-indigo-300"
                                      : "hover:bg-indigo-50/50"
                                  }`}
                                >
                                  <td className="w-16 whitespace-nowrap px-4 py-3.5 font-semibold text-slate-600 tabular-nums">
                                    {warningStartIndex + idx + 1}
                                  </td>
                                  <td className="w-36 whitespace-nowrap px-4 py-3.5 font-medium text-slate-700">
                                    {getComponentLabel(warning.component)}
                                  </td>
                                  <td className="w-32 whitespace-nowrap px-4 py-3.5">
                                    <span
                                      className={`inline-flex min-w-[96px] items-center justify-center rounded-md px-3 py-1 text-xs font-bold ${getWarningPillClasses(
                                        warning.warningType
                                      )}`}
                                    >
                                      {warning.warningType || "Warning"}
                                    </span>
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleJumpToAxle(warning.axleNumber);
                                      }}
                                      className="font-semibold text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-800"
                                    >
                                      {warning.axleNumber ?? "N/A"}
                                    </button>
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                                    {coachNo}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                                    {warning.side || "N/A"}
                                  </td>
                                  <td
                                    className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-red-600 tabular-nums"
                                    title={getThresholdLabel(warning)}
                                  >
                                    {showValue(warning.temperature)}°C
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan="7" className="p-8 text-center text-slate-500">
                                No warning details available.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Warnings Pagination */}
                    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-slate-100 px-5 py-3.5 text-sm">
                      <button
                        type="button"
                        onClick={() => setWarningsPage(1)}
                        disabled={safeWarningsPage === 1}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:opacity-40"
                      >
                        «
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setWarningsPage((page) => Math.max(1, page - 1))
                        }
                        disabled={safeWarningsPage === 1}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:opacity-40"
                      >
                        ‹
                      </button>
                      <span className="rounded-lg bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                        {safeWarningsPage} / {totalWarningPages}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setWarningsPage((page) =>
                            Math.min(totalWarningPages, page + 1)
                          )
                        }
                        disabled={safeWarningsPage >= totalWarningPages}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:opacity-40"
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        onClick={() => setWarningsPage(totalWarningPages)}
                        disabled={safeWarningsPage >= totalWarningPages}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:opacity-40"
                      >
                        »
                      </button>

                      <select
                        value={warningsPerPage}
                        onChange={(e) => {
                          setWarningsPerPage(Number(e.target.value));
                          setWarningsPage(1);
                        }}
                        className="ml-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none"
                      >
                        <option value={5}>5</option>
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div
                id="temperature-summary-section"
                className="mb-6 flex flex-wrap items-end justify-between gap-4"
              >

                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
                    Train Temperature Report
                  </p>

                  <h2 className="mt-2 text-3xl font-bold text-slate-900">
                    Temperature Summary
                  </h2>

                  <p className="mt-2 text-sm text-slate-500">
                    Vehicle Type: {selectedRecord.vehicleType || "N/A"}
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    Detected:{" "}
                    {formatDateTime(
                      selectedRecord.createdAt ||
                      selectedRecord.detectionDateTime
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div
                    className={`rounded-xl border px-5 py-3 ${
                      selectedTrainSeverity === "Hot"
                        ? "border-red-200 bg-red-50"
                        : selectedTrainSeverity
                        ? "border-amber-200 bg-amber-50"
                        : "border-emerald-200 bg-emerald-50"
                    }`}
                  >
                    <p
                      className={`text-xs ${
                        selectedTrainSeverity === "Hot"
                          ? "text-red-700"
                          : selectedTrainSeverity
                          ? "text-amber-700"
                          : "text-emerald-700"
                      }`}
                    >
                      Warnings
                    </p>

                    <p
                      className={`mt-1 text-2xl font-bold ${
                        selectedTrainSeverity === "Hot"
                          ? "text-red-900"
                          : selectedTrainSeverity
                          ? "text-amber-900"
                          : "text-emerald-900"
                      }`}
                    >
                      {selectedRecord.warnings ?? 0}
                    </p>
                  </div>

                  <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-5 py-3">
                    <p className="text-xs text-indigo-600">
                      Total Axles
                    </p>

                      <p className="mt-1 text-2xl font-bold text-indigo-900">
                      {selectedRecord?.axleCount ?? allAxleRows.length}
                    </p>
                  </div>
                </div>
              </div>

              {/* Temperature Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="font-bold text-slate-800">
                      Axle-wise Temperature Readings
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      Temperature in °C and speed in Km/H
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 font-semibold text-red-800">
                      <span className="h-2 w-2 rounded-full bg-red-600" />
                      Hot
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      Warm
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-1 font-semibold text-orange-800">
                      <span className="h-2 w-2 rounded-full bg-orange-500" />
                      Difference
                    </span>

                    {Number(selectedRecord.warnings || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowWarningAxlesOnly((prev) => !prev);
                          setCurrentPage(1);
                        }}
                        className={`ml-1 rounded-lg border px-3 py-1.5 font-semibold transition ${
                          showWarningAxlesOnly
                            ? "border-red-600 bg-red-600 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {showWarningAxlesOnly
                          ? "Show All Axles"
                          : "Warning Axles Only"}
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1800px] text-left text-sm">

                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        {[
                          "Axle Number",
                          "Vehicle Number",
                          "Vehicle Type",
                          "Left Axle Box (°C)",
                          "Right Axle Box (°C)",
                          "Axle Box Diff (°C)",
                          "Left Brake Disc (°C)",
                          "Right Brake Disc (°C)",
                          "Brake Disc Diff (°C)",
                          "Left Wheel (°C)",
                          "Right Wheel (°C)",
                          "Wheel Diff (°C)",
                          "Speed (Km/H)",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="whitespace-nowrap border-b border-slate-200 px-4 py-4 text-[11px] font-bold uppercase tracking-wider"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {currentAxles.length > 0 ? (
                        currentAxles.map((axle, index) => {
                          const temp = axle.temperature || {};
                          const axleWarning = axleWarningMap.get(
                            Number(axle.axleNumber)
                          );
                          const fields = axleWarning?.fields || {};
                          const isTargetAxle =
                            highlightedAxle !== null &&
                            Number(axle.axleNumber) === highlightedAxle;

                          const targetRowClasses = isTargetAxle
                            ? axleWarning?.maxSeverity === "Hot"
                              ? "bg-red-100/90 border-l-4 border-l-red-600 ring-2 ring-inset ring-red-400"
                              : axleWarning?.maxSeverity
                              ? "bg-amber-100/90 border-l-4 border-l-amber-500 ring-2 ring-inset ring-amber-400"
                              : "bg-indigo-100/80 border-l-4 border-l-indigo-600 ring-2 ring-inset ring-indigo-400"
                            : getTrainRowClasses(axleWarning?.maxSeverity || null);

                          return (
                            <tr
                              id={`axle-row-${axle.axleNumber}`}
                              key={`${selectedRecord._id}-${axle.axleNumber}-${index}`}
                              className={`border-b border-slate-100 transition ${targetRowClasses}`}
                            >
                              <td className="whitespace-nowrap p-4 font-bold">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={
                                      isTargetAxle
                                        ? `inline-flex min-w-[30px] items-center justify-center rounded-md px-2 py-0.5 text-white ${
                                            axleWarning?.maxSeverity === "Hot"
                                              ? "bg-red-600"
                                              : axleWarning?.maxSeverity
                                              ? "bg-amber-600"
                                              : "bg-indigo-600"
                                          }`
                                        : ""
                                    }
                                  >
                                    {axle.axleNumber ?? "N/A"}
                                  </span>
                                  {isTargetAxle && (
                                    <span className="rounded bg-slate-900/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700">
                                      Selected
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="whitespace-nowrap p-4">
                                {axle.vehicleNumber ?? "N/A"}
                              </td>

                              <td className="whitespace-nowrap p-4">
                                {axle.vehicleType ?? "N/A"}
                              </td>

                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.leftAxleBox, fields.leftAxleBox)}
                              </td>
                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.rightAxleBox, fields.rightAxleBox)}
                              </td>
                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.axleBoxDifference, fields.axleBoxDifference)}
                              </td>

                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.leftBrakeDisc, fields.leftBrakeDisc)}
                              </td>
                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.rightBrakeDisc, fields.rightBrakeDisc)}
                              </td>
                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.brakeDiscDifference, fields.brakeDiscDifference)}
                              </td>

                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.leftWheel, fields.leftWheel)}
                              </td>
                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.rightWheel, fields.rightWheel)}
                              </td>
                              <td className="whitespace-nowrap p-4">
                                {renderTempCell(temp.wheelDifference, fields.wheelDifference)}
                              </td>

                              <td className="whitespace-nowrap p-4">
                                {showValue(axle.speed ?? selectedRecord.speed)}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="13" className="p-10 text-center text-slate-500">
                            {detailLoading
                              ? "Loading axle temperature readings..."
                              : "No axle data available."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Pagination */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4">

                <p className="text-sm text-slate-500 tabular-nums">
                  {axleRows.length === 0
                    ? "Showing 0 axles"
                    : `Showing ${startIndex + 1}–${Math.min(
                        startIndex + ROWS_PER_PAGE,
                        axleRows.length
                      )} of ${axleRows.length} axles`}
                </p>

                <div className="flex items-center gap-1.5">

                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    «
                  </button>

                  <button
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    disabled={currentPage === 1}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    ‹
                  </button>

                  <span className="rounded-lg bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-indigo-700 tabular-nums">
                    Page {currentPage} of {Math.max(totalPages, 1)}
                  </span>

                  <button
                    onClick={() =>
                      setCurrentPage((page) =>
                        Math.min(totalPages, page + 1)
                      )
                    }
                    disabled={currentPage >= totalPages || totalPages === 0}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    ›
                  </button>

                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage >= totalPages || totalPages === 0}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    »
                  </button>

                </div>
              </div>

              <AxleTemperatureProfile
                key={`${selectedRecord._id}-${allAxleRows.length > 0 ? "ready" : "loading"}`}
                axles={allAxleRows}
                deviceCode={selectedRecord.deviceCode || selectedDevice?.name || "HAHW"}
                highlightedAxle={highlightedAxle}
                onSelectAxle={handleJumpToAxle}
              />

              <VehicleBreakdownList
                key={`vehicles-${selectedRecord._id}-${allAxleRows.length > 0 ? "ready" : "loading"}`}
                axles={allAxleRows}
                trainVehicleType={selectedRecord.vehicleType || ""}
                axleWarningMap={axleWarningMap}
              />
            </>

          ) : selectedDevice ? (

            /* ================================== */
            /* TRAIN LIST */
            /* ================================== */

            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={handleBack}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-indigo-200 hover:text-indigo-700"
                >
                  ← Back to Devices
                </button>

                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                    <button
                      type="button"
                      onClick={() => handleDeviceTabChange("records")}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        deviceTab === "records"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Train Records
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeviceTabChange("maintenance")}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        deviceTab === "maintenance"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Maintenance
                    </button>
                  </div>

                  {deviceTab === "records" && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoading(true);
                        setRefreshKey((prev) => prev + 1);
                      }}
                      disabled={loading}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      <span>↻</span>
                      <span>{loading ? "Refreshing..." : "Refresh"}</span>
                    </button>
                  )}
                </div>
              </div>

              {deviceTab === "maintenance" ? (
                <MaintenanceManagement
                  key={`maint-${selectedDevice.name}`}
                  defaultDeviceCode={selectedDevice.name}
                />
              ) : (
                <>

              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">

                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
                    Device Overview
                  </p>

                  <h2 className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900">
                    {selectedDevice.name} — Train List
                  </h2>

                  <p className="mt-2 text-sm text-slate-500">
                    {selectedDevice.zone} &bull; {selectedDevice.division} &bull;{" "}
                    {selectedDevice.fullLocation}
                  </p>
                </div>

                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-700">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  {selectedDevice.status}
                </span>
              </div>

              {/* Train Statistics */}
              <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Train Records
                    </p>
                    <span className="rounded-lg bg-indigo-50 px-2 py-1 text-xs font-bold text-indigo-600">
                      Total
                    </span>
                  </div>

                  <p className="mt-2.5 text-3xl font-bold text-slate-900 tabular-nums">
                    {loading ? "..." : records.length}
                  </p>

                  <p className="mt-1.5 text-xs text-slate-500">
                    Records received from {selectedDevice.name}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Trains With Warnings
                    </p>
                    <span
                      className={`rounded-lg px-2 py-1 text-xs font-bold ${
                        warningTrainCount > 0
                          ? "bg-rose-50 text-rose-600"
                          : "bg-emerald-50 text-emerald-600"
                      }`}
                    >
                      Alerts
                    </span>
                  </div>

                  <p
                    className={`mt-2.5 text-3xl font-bold tabular-nums ${
                      warningTrainCount > 0 ? "text-rose-600" : "text-emerald-600"
                    }`}
                  >
                    {loading ? "..." : warningTrainCount}
                  </p>

                  <p className="mt-1.5 text-xs text-slate-500">
                    Flagged for temperature inspection
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Total Axles
                    </p>
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">
                      Sensors
                    </span>
                  </div>

                  <p className="mt-2.5 text-3xl font-bold text-slate-900 tabular-nums">
                    {loading ? "..." : totalDeviceAxles}
                  </p>

                  <p className="mt-1.5 text-xs text-slate-500">
                    Across fetched train records
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Device Status
                    </p>
                    <span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-600">
                      Online
                    </span>
                  </div>

                  <p className="mt-2.5 text-3xl font-bold text-emerald-600">
                    {selectedDevice.status}
                  </p>

                  <p className="mt-1.5 text-xs text-slate-500">
                    Configured station status
                  </p>
                </div>

              </div>

              {loading ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
                  <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-medium text-rose-700">
                  {error}
                </div>
              ) : (

                <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">

                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div>
                      <h3 className="font-bold text-slate-800">
                        Train Records
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        Select a train to inspect warnings and axle temperatures
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 font-semibold text-red-800">
                          <span className="h-2 w-2 rounded-full bg-red-600" />
                          Hot Warning
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                          Warm / Diff
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600">
                          <span className="h-2 w-2 rounded-full border border-slate-300 bg-white" />
                          Normal
                        </span>
                      </div>

                      <select
                        value={vehicleTypeFilter}
                        onChange={(e) => {
                          setVehicleTypeFilter(e.target.value);
                          setTrainPage(1);
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="all">All Types</option>
                        <option value="Goods">Goods</option>
                        <option value="Passenger(LHB)">Passenger(LHB)</option>
                        <option value="Passenger(ICF)">Passenger(ICF)</option>
                        <option value="Passenger(Vande Bharat)">
                          Passenger(Vande Bharat)
                        </option>
                      </select>

                      <select
                        value={warningFilter}
                        onChange={(e) => {
                          setWarningFilter(e.target.value);
                          setTrainPage(1);
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="all">All Trains</option>
                        <option value="warnings">Trains With Warnings</option>
                        <option value="normal">Normal Trains</option>
                      </select>

                      {(warningFilter !== "all" || vehicleTypeFilter !== "all") && (
                        <button
                          type="button"
                          onClick={() => {
                            setWarningFilter("all");
                            setVehicleTypeFilter("all");
                            setTrainPage(1);
                          }}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1160px] text-left text-sm">

                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          {[
                            "S.No",
                            "Action",
                            "Vehicle Type",
                            "Zone",
                            "Division",
                            "Location",
                            "Date & Time",
                            "Warnings",
                            "Axles",
                            "Speed",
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

                      <tbody>
                        {currentTrainRecords.length > 0 ? (
                          currentTrainRecords.map((record, index) => {
                            const severity = getTrainWarningSeverity(record);
                            const warningCount = Number(record.warnings || 0);

                            return (
                              <tr
                                key={record._id}
                                className="border-t border-slate-100 transition hover:bg-indigo-50/40"
                              >
                                <td className="whitespace-nowrap p-4 font-semibold text-slate-500 tabular-nums">
                                  {trainStartIndex + index + 1}
                                </td>

                                <td className="p-4">
                                  <button
                                    onClick={() => handleViewTrain(record)}
                                    className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
                                  >
                                    View →
                                  </button>
                                </td>

                                <td className="whitespace-nowrap p-4">
                                  {severity ? (
                                    <span
                                      className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold ${getTrainBadgeClasses(
                                        severity
                                      )}`}
                                    >
                                      {record.vehicleType || "N/A"}
                                    </span>
                                  ) : (
                                    record.vehicleType || "N/A"
                                  )}
                                </td>

                                <td className="p-4">
                                  {record.zone || "N/A"}
                                </td>

                                <td className="p-4">
                                  {record.division || "N/A"}
                                </td>

                                <td className="p-4 font-medium text-slate-700">
                                  {record.location || "N/A"}
                                </td>

                                <td className="whitespace-nowrap p-4 tabular-nums">
                                  {formatDateTime(
                                    record.createdAt ||
                                    record.detectionDateTime
                                  )}
                                </td>

                                <td className="p-4">
                                  <span
                                    className={`inline-block rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums ${getTrainBadgeClasses(
                                      severity
                                    )}`}
                                  >
                                    {warningCount}
                                  </span>
                                </td>

                                <td className="p-4 font-medium text-slate-700 tabular-nums">
                                  {getRecordAxleCount(record)}
                                </td>

                                <td className="p-4 tabular-nums">
                                  {showValue(record.speed)}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="10" className="p-12 text-center text-slate-500">
                              No train records match the selected filter for {selectedDevice.name}.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {!loading && !error && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-slate-500 tabular-nums">
                    {filteredRecords.length === 0
                      ? `Showing 0 of ${records.length} train records`
                      : `Showing ${trainStartIndex + 1}–${Math.min(
                          trainStartIndex + TRAINS_PER_PAGE,
                          filteredRecords.length
                        )} of ${filteredRecords.length} train records`}
                  </p>

                  {totalTrainPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTrainPage(1)}
                        disabled={safeTrainPage === 1}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                      >
                        «
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTrainPage((page) => Math.max(1, page - 1))
                        }
                        disabled={safeTrainPage === 1}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                      >
                        ‹
                      </button>
                      <span className="rounded-lg bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-indigo-700 tabular-nums">
                        Page {safeTrainPage} of {totalTrainPages}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setTrainPage((page) =>
                            Math.min(totalTrainPages, page + 1)
                          )
                        }
                        disabled={safeTrainPage >= totalTrainPages}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrainPage(totalTrainPages)}
                        disabled={safeTrainPage >= totalTrainPages}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                      >
                        »
                      </button>
                    </div>
                  )}
                </div>
              )}
                </>
              )}
            </>

          ) : (

            /* ================================== */
            /* DEVICE DASHBOARD */
            /* ================================== */

            <>

              {/* Page Heading */}
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">

                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">
                    Operations Overview
                  </p>

                  <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                    Devices
                  </h2>

                  <p className="mt-2 text-sm text-slate-500">
                    Monitor and manage railway HAHW detection devices.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-right shadow-sm">
                  <p className="text-xs text-slate-500">
                    Device Monitoring
                  </p>

                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    Northern Railway
                  </p>
                </div>

              </div>

              {/* Dashboard Cards */}
              <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <p className="text-sm font-medium text-slate-500">
                    Total Devices
                  </p>

                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {devices.length}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    Registered monitoring points
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <p className="text-sm font-medium text-slate-500">
                    Active Devices
                  </p>

                  <p className="mt-2 text-3xl font-bold text-emerald-600">
                    {devices.filter((d) => d.status === "Active").length}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    Currently marked active
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <p className="text-sm font-medium text-slate-500">
                    Inactive Devices
                  </p>

                  <p className="mt-2 text-3xl font-bold text-rose-600">
                    {devices.filter((d) => d.status === "Inactive").length}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    Currently marked inactive
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <p className="text-sm font-medium text-slate-500">
                    Locations
                  </p>

                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {new Set(devices.map((d) => d.location)).size}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    Unique device locations
                  </p>
                </div>

              </div>

              {/* Device Filters */}
              <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">

                  <div>
                    <h3 className="font-bold text-slate-800">
                      Filter Devices
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      Filter devices by railway area and status.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedZone("");
                      setSelectedDivision("");
                      setSelectedLocation("");
                      setSelectedStatus("");
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    Reset Filters
                  </button>

                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

                  {/* Zone */}
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Zone
                    </span>

                    <select
                      value={selectedZone}
                      onChange={(e) => {
                        setSelectedZone(e.target.value);
                        setSelectedDivision("");
                        setSelectedLocation("");
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                    >
                      <option value="">All Zones</option>
                      <option value="Northern Railway">
                        Northern Railway
                      </option>
                    </select>
                  </label>

                  {/* Division */}
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Division
                    </span>

                    <select
                      value={selectedDivision}
                      onChange={(e) => {
                        setSelectedDivision(e.target.value);
                        setSelectedLocation("");
                      }}
                      disabled={!selectedZone}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-100"
                    >
                      <option value="">All Divisions</option>

                      {selectedZone === "Northern Railway" && (
                        <option value="Moradabad">Moradabad</option>
                      )}
                    </select>
                  </label>

                  {/* Location */}
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Location
                    </span>

                    <select
                      value={selectedLocation}
                      onChange={(e) => setSelectedLocation(e.target.value)}
                      disabled={!selectedDivision}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-100"
                    >
                      <option value="">All Locations</option>

                      {selectedDivision === "Moradabad" && (
                        <>
                          <option value="KNT">KNT</option>
                          <option value="AMRO">AMRO</option>
                        </>
                      )}
                    </select>
                  </label>

                  {/* Status */}
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Status
                    </span>

                    <select
                      value={selectedStatus}
                      onChange={(e) => setSelectedStatus(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                    >
                      <option value="">All Statuses</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </label>

                </div>
              </div>

              {/* Registered Devices Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">

                  <div>
                    <h3 className="font-bold text-slate-800">
                      Registered Devices
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      Device location and operational status
                    </p>
                  </div>

                  <span className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700">
                    {filteredDevices.length} of {devices.length} Devices
                  </span>

                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[950px] text-left text-sm">

                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        {[
                          "S.No",
                          "Action",
                          "Device Name",
                          "Zone",
                          "Division",
                          "Location",
                          "Status",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="whitespace-nowrap px-4 py-4 text-xs font-bold uppercase tracking-wider"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {filteredDevices.length > 0 ? (
                        filteredDevices.map((device, index) => (
                          <tr
                            key={device.id}
                            className="border-t border-slate-100 transition hover:bg-indigo-50/40"
                          >
                            <td className="whitespace-nowrap p-4 font-semibold text-slate-500">
                              {index + 1}
                            </td>

                            <td className="p-4">
                              <button
                                onClick={() => handleDeviceDetails(device)}
                                className="whitespace-nowrap rounded-lg bg-indigo-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
                              >
                                See Details →
                              </button>
                            </td>

                            <td className="whitespace-nowrap p-4 font-bold text-slate-900">
                              {device.name}
                            </td>

                            <td className="whitespace-nowrap p-4">
                              {device.zone}
                            </td>

                            <td className="whitespace-nowrap p-4">
                              {device.division}
                            </td>

                            <td className="whitespace-nowrap p-4">
                              {device.fullLocation}
                            </td>

                            <td className="p-4">
                              <span
                                className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${
                                  device.status === "Active"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-rose-50 text-rose-700"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    device.status === "Active"
                                      ? "bg-emerald-500"
                                      : "bg-rose-500"
                                  }`}
                                />

                                {device.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan="7"
                            className="p-10 text-center text-slate-500"
                          >
                            No devices found. Try changing the filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-500">
                Showing {filteredDevices.length} of {devices.length} devices
              </p>

            </>
          )}

        </section>
      </main>
    </div>
  );
}

export default DevicePage;
