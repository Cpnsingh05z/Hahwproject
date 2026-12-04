import { useEffect, useMemo, useState } from "react";
import {
  getCachedDeviceRecords,
  setCachedDeviceRecords,
} from "../utils/hahwCache";
import {
  buildWarningAlarmCsv,
  computeWarningAlarmData,
  extractFilterOptions,
  filterDeviceStrictRecords,
  getIstDateKey,
  getPresetDateRange,
  sortWarningRows,
} from "../utils/warningAlarmUtils";

const API_URL = "http://localhost:5000/api/hahw";
const DEVICE_OPTIONS = ["KNT", "AMRO"];

function TrainCardIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <rect x="5" y="3" width="14" height="14" rx="3" />
      <path d="M5 11h14" />
      <path d="M9 17l-2 4" />
      <path d="M15 17l2 4" />
      <circle cx="9" cy="14" r="1" />
      <circle cx="15" cy="14" r="1" />
    </svg>
  );
}

function AxleCardIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="6.5" cy="7" r="2.5" />
      <circle cx="17.5" cy="7" r="2.5" />
      <circle cx="6.5" cy="17" r="2.5" />
      <circle cx="17.5" cy="17" r="2.5" />
      <path d="M9 7h6" />
      <path d="M9 17h6" />
      <path d="M12 7v10" />
    </svg>
  );
}

function AlertCardIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <path d="M12 16h.01" />
    </svg>
  );
}

function DownloadButtonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function SpeedGaugeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-indigo-500"
      aria-hidden="true"
    >
      <path d="M12 14l4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </svg>
  );
}

function SortIcon({ active, direction }) {
  if (!active) {
    return <span className="ml-1 text-[10px] text-slate-300">⇅</span>;
  }
  return (
    <span className="ml-1 text-[10px] text-indigo-600">
      {direction === "asc" ? "▲" : "▼"}
    </span>
  );
}

function FloatingSelect({ label, id, value, onChange, children }) {
  return (
    <div className="relative">
      <label
        htmlFor={id}
        className="absolute -top-2 left-3 z-10 bg-white px-1 text-[11px] font-medium text-slate-500"
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={onChange}
        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
      >
        {children}
      </select>
    </div>
  );
}

function FloatingDateInput({ label, id, value, onChange }) {
  return (
    <div className="relative">
      <label
        htmlFor={id}
        className="absolute -top-2 left-3 z-10 bg-white px-1 text-[11px] font-medium text-slate-500"
      >
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={onChange}
        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
      />
    </div>
  );
}

function getSeverityDotClass(severity) {
  if (severity === "Hot") return "bg-red-600";
  if (severity === "Warm") return "bg-amber-500";
  return "bg-orange-500";
}

function getEffectBadgeClass(severity) {
  if (severity === "Hot") {
    return "border-red-600 bg-red-600 text-white hover:bg-red-700";
  }
  if (severity === "Warm") {
    return "border-amber-200 bg-amber-100 text-amber-900 hover:bg-amber-200/80";
  }
  return "border-orange-200 bg-orange-100 text-orange-800 hover:bg-orange-200/80";
}

/**
 * Warning Alarm dashboard for KNT and AMRO devices with dynamic filters,
 * 7 summary cards, sortable/paginated warning table, and CSV export.
 */
export default function WarningAlarmSection({ onInspectWarning }) {
  const [selectedDevice, setSelectedDevice] = useState("all");
  const [zone, setZone] = useState("all");
  const [division, setDivision] = useState("all");
  const [location, setLocation] = useState("all");
  const [status, setStatus] = useState("all");
  const [warningType, setWarningType] = useState("all");
  const [warningCategory, setWarningCategory] = useState("all");
  const [dateRange, setDateRange] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [records, setRecords] = useState(
    () => getCachedDeviceRecords("all") || []
  );
  const [loading, setLoading] = useState(
    () => getCachedDeviceRecords("all") === null
  );
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [sortKey, setSortKey] = useState("dateTime");
  const [sortDirection, setSortDirection] = useState("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  useEffect(() => {
    const controller = new AbortController();
    let isActive = true;

    async function fetchSingleDevice(deviceCode) {
      const res = await fetch(
        `${API_URL}/device/${encodeURIComponent(deviceCode)}?summary=true`,
        { signal: controller.signal }
      );
      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.message || `Failed to fetch ${deviceCode} records`);
      }
      const strict = filterDeviceStrictRecords(result.data, deviceCode);
      setCachedDeviceRecords(deviceCode, strict);
      return strict;
    }

    async function fetchDeviceData() {
      try {
        let combined;
        if (selectedDevice === "all") {
          const results = await Promise.all(
            DEVICE_OPTIONS.map((dev) => fetchSingleDevice(dev))
          );
          combined = results.flat();
        } else {
          combined = await fetchSingleDevice(selectedDevice);
        }

        if (!isActive) return;
        setRecords(combined);
        setError("");
      } catch (err) {
        if (err.name === "AbortError" || !isActive) return;
        setRecords((prev) => (prev.length > 0 ? prev : []));
        setError(err.message || "Failed to load warning alarm data.");
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    fetchDeviceData();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [selectedDevice, refreshTick]);

  const filterOptions = useMemo(() => extractFilterOptions(records), [records]);

  const { summary, rows: filteredRows } = useMemo(
    () =>
      computeWarningAlarmData(records, {
        device: selectedDevice,
        zone,
        division,
        location,
        status,
        warningType,
        warningCategory,
        fromDate,
        toDate,
      }),
    [
      records,
      selectedDevice,
      zone,
      division,
      location,
      status,
      warningType,
      warningCategory,
      fromDate,
      toDate,
    ]
  );

  const sortedRows = useMemo(
    () => sortWarningRows(filteredRows, sortKey, sortDirection),
    [filteredRows, sortKey, sortDirection]
  );

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * rowsPerPage;
  const paginatedRows = sortedRows.slice(startIndex, startIndex + rowsPerPage);

  const handleDeviceChange = (e) => {
    const nextDevice = e.target.value;
    const cached = getCachedDeviceRecords(nextDevice);
    setSelectedDevice(nextDevice);
    setZone("all");
    setDivision("all");
    setLocation("all");
    setWarningCategory("all");
    setCurrentPage(1);
    setError("");
    if (cached) {
      setRecords(cached);
      setLoading(false);
    } else {
      setLoading(true);
      setRecords([]);
    }
  };

  const handleRefresh = () => {
    setLoading(true);
    setError("");
    setRefreshTick((prev) => prev + 1);
  };

  const handleDateRangeChange = (e) => {
    const nextRange = e.target.value;
    setDateRange(nextRange);
    if (nextRange !== "custom") {
      const range = getPresetDateRange(nextRange);
      setFromDate(range.fromDate);
      setToDate(range.toDate);
    }
    setCurrentPage(1);
  };

  const handleFromDateChange = (e) => {
    setFromDate(e.target.value);
    setDateRange("custom");
    setCurrentPage(1);
  };

  const handleToDateChange = (e) => {
    setToDate(e.target.value);
    setDateRange("custom");
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    if (selectedDevice !== "all") {
      const cachedAll = getCachedDeviceRecords("all");
      setSelectedDevice("all");
      if (cachedAll) {
        setRecords(cachedAll);
        setLoading(false);
      } else {
        setLoading(true);
        setRecords([]);
      }
    }
    setZone("all");
    setDivision("all");
    setLocation("all");
    setStatus("all");
    setWarningType("all");
    setWarningCategory("all");
    setDateRange("all");
    setFromDate("");
    setToDate("");
    setCurrentPage(1);
  };

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection(key === "dateTime" ? "desc" : "asc");
    }
    setCurrentPage(1);
  };

  const handleDownloadCsv = () => {
    const csvContent = buildWarningAlarmCsv(sortedRows);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const dateStamp = getIstDateKey(new Date()) || "export";
    const link = document.createElement("a");
    link.href = url;
    const deviceStamp = selectedDevice === "all" ? "ALL" : selectedDevice;
    link.download = `warning-alarm-${deviceStamp}-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const summaryCards = [
    {
      label: "Total Passed Trains",
      value: summary.totalPassedTrains,
      iconBg: "bg-indigo-100 text-indigo-600",
      icon: <TrainCardIcon />,
    },
    {
      label: "Total Axle Count",
      value: summary.totalAxleCount,
      iconBg: "bg-teal-100 text-teal-600",
      icon: <AxleCardIcon />,
    },
    {
      label: "Total Warning Trains",
      value: summary.totalWarningTrains,
      iconBg: "bg-indigo-100 text-indigo-600",
      icon: <TrainCardIcon />,
    },
    {
      label: "Total Axles",
      value: summary.totalAxles,
      iconBg: "bg-teal-100 text-teal-600",
      icon: <AxleCardIcon />,
    },
    {
      label: "Total Warnings",
      value: summary.totalWarnings,
      iconBg: "bg-red-100 text-red-600",
      icon: <AlertCardIcon />,
    },
    {
      label: "Total Warnings Axles",
      value: summary.totalWarningsAxles,
      iconBg: "bg-red-100 text-red-600",
      icon: <AlertCardIcon />,
    },
  ];

  const sortableColumns = [
    { key: "warningType", label: "Warning Type" },
    { key: "device", label: "Device" },
    { key: "zone", label: "Zone" },
    { key: "division", label: "Division" },
    { key: "location", label: "Location" },
    { key: "dateTime", label: "Date & Time" },
    { key: "axleNumber", label: "Axle No." },
    { key: "axleSide", label: "Axle Side" },
    { key: "coachNumber", label: "Coach No." },
    { key: "coachLocoType", label: "Coach/Loco Type" },
    { key: "speed", label: "Speed" },
    { key: "temperature", label: "Temp" },
    { key: "vehicleType", label: "Vehicle Type" },
  ];

  return (
    <div className="space-y-6">
      {/* ================= FILTERS PANEL ================= */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-slate-900">Filters</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-0.5 text-xs font-semibold text-indigo-700">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
              Device: {selectedDevice === "all" ? "All (KNT & AMRO)" : selectedDevice}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-indigo-700 disabled:opacity-60"
          >
            <span>↻</span>
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FloatingSelect
            id="alarm-filter-zone"
            label="Zone"
            value={zone}
            onChange={(e) => {
              setZone(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Select All</option>
            {filterOptions.zones.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </FloatingSelect>

          <FloatingSelect
            id="alarm-filter-division"
            label="Division"
            value={division}
            onChange={(e) => {
              setDivision(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Select All</option>
            {filterOptions.divisions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </FloatingSelect>

          <FloatingSelect
            id="alarm-filter-location"
            label="Location"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Select All</option>
            {filterOptions.locations.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </FloatingSelect>

          <FloatingSelect
            id="alarm-filter-device"
            label="Device"
            value={selectedDevice}
            onChange={handleDeviceChange}
          >
            <option value="all">Select All</option>
            {DEVICE_OPTIONS.map((dev) => (
              <option key={dev} value={dev}>
                {dev}
              </option>
            ))}
          </FloatingSelect>

          <FloatingSelect
            id="alarm-filter-status"
            label="Status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Select All</option>
            <option value="Hot">Hot</option>
            <option value="Warm">Warm</option>
            <option value="Difference">Difference</option>
          </FloatingSelect>

          <FloatingSelect
            id="alarm-filter-warning-type"
            label="Warning Type"
            value={warningType}
            onChange={(e) => {
              setWarningType(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Select All</option>
            <option value="Axle Sensor">Axle Sensor</option>
            <option value="Brake Sensor">Brake Sensor</option>
            <option value="Wheel Sensor">Wheel Sensor</option>
          </FloatingSelect>

          <FloatingSelect
            id="alarm-filter-category"
            label="Warning Category"
            value={warningCategory}
            onChange={(e) => {
              setWarningCategory(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Select All</option>
            {filterOptions.categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </FloatingSelect>

          <FloatingSelect
            id="alarm-filter-date-range"
            label="Date Range"
            value={dateRange}
            onChange={handleDateRangeChange}
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="last7">Last 7 Days</option>
            <option value="last30">Last 30 Days</option>
            <option value="last90">Last 90 Days</option>
            <option value="custom">Custom Range</option>
          </FloatingSelect>

          <FloatingDateInput
            id="alarm-filter-from"
            label="From Date"
            value={fromDate}
            onChange={handleFromDateChange}
          />

          <FloatingDateInput
            id="alarm-filter-to"
            label="To Date"
            value={toDate}
            onChange={handleToDateChange}
          />

          <div className="flex items-center gap-2.5 sm:col-span-2 lg:col-span-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={sortedRows.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <DownloadButtonIcon />
              <span>Download</span>
            </button>

            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 sm:text-sm">
          {error}
        </div>
      )}

      {/* ================= SUMMARY CARDS (6 METRICS) ================= */}
      <section
        aria-label="Warning Alarm Summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-4 shadow-sm transition hover:shadow-md"
          >
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}
            >
              {card.icon}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-slate-500">
                {card.label}
              </p>
              <p className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 tabular-nums">
                {loading ? "..." : card.value}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* ================= WARNING ALARM DATA TABLE ================= */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Warning Alarm Records ({selectedDevice === "all" ? "All Devices" : selectedDevice})
            </h3>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <label htmlFor="alarm-rows-per-page" className="font-medium">
              Rows per page:
            </label>
            <select
              id="alarm-rows-per-page"
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50/90 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  S.No.
                </th>
                {sortableColumns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className="whitespace-nowrap px-4 py-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex items-center font-semibold tracking-wider text-slate-500 uppercase transition hover:text-indigo-700"
                    >
                      <span>{col.label}</span>
                      <SortIcon
                        active={sortKey === col.key}
                        direction={sortDirection}
                      />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white text-xs text-slate-700 sm:text-sm">
              {loading ? (
                <tr>
                  <td
                    colSpan={14}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    Loading warning alarm records
                    {selectedDevice === "all" ? " for all devices" : ` for ${selectedDevice}`}...
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={14}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No warning alarm records match the selected filters
                    {selectedDevice === "all" ? "." : ` for ${selectedDevice}.`}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, idx) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-900 tabular-nums">
                      {startIndex + idx + 1}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                          <span>{row.sensorLabel}</span>
                          <span
                            className={`h-2 w-2 rounded-full ${getSeverityDotClass(
                              row.severity
                            )}`}
                            title={row.severity}
                          />
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectWarning?.(row.record, row.axleNumber)}
                          className={`inline-flex cursor-pointer items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${getEffectBadgeClass(
                            row.severity
                          )}`}
                          title={
                            row.temperature != null
                              ? `${row.severity}: ${row.temperature}°C (Threshold ${row.threshold}°C) — Click to view Temperature Summary`
                              : `${row.severity} — Click to view Temperature Summary`
                          }
                        >
                          {row.severity} • {row.effectLabel}
                        </button>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-800">
                      {row.device}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 uppercase">
                      {row.zone}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 uppercase">
                      {row.division}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                      {row.location}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 tabular-nums">
                      {row.dateTimeFormatted}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className="font-semibold text-indigo-600 tabular-nums">
                        {row.axleNumber}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                      {row.axleSide}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800">
                      {row.coachNumber}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                      {row.coachLocoType}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 tabular-nums">
                      {row.speed != null ? (
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <SpeedGaugeIcon />
                          <span>{Math.round(row.speed)} Kmph</span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-red-600 tabular-nums">
                      {row.temperature != null ? `${row.temperature} °C` : "—"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                      {row.vehicleType}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5 text-xs text-slate-600">
          <p>
            {sortedRows.length === 0
              ? "Showing 0 of 0 records"
              : `Showing ${startIndex + 1}–${Math.min(
                  startIndex + rowsPerPage,
                  sortedRows.length
                )} of ${sortedRows.length} records`}
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Prev
            </button>
            <span className="px-2.5 font-semibold text-slate-800 tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
