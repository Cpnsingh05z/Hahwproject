import { useEffect, useState } from "react";
import { getCacheEntry, setCacheEntry } from "../utils/hahwCache";

const API_BASE = "http://localhost:5000/api/calibration";
const CALIBRATION_CACHE_KEY = "hahw:calibration:reports";
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatIsoToDisplayDate(isoDate) {
  const parts = String(isoDate || "").split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read selected PDF file"));
    reader.readAsDataURL(file);
  });
}

function getStatusBadgeClass(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "completed") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (normalized === "pending") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  return "border-blue-200 bg-blue-50 text-blue-700";
}

function getStatusDotClass(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "completed") return "bg-emerald-500";
  if (normalized === "pending") return "bg-amber-500";
  return "bg-blue-500";
}

function PdfDownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M12 11v6" />
      <path d="m9.5 14.5 2.5 2.5 2.5-2.5" />
    </svg>
  );
}

/**
 * Calibration Report view where users upload PDF calibration reports and download saved reports.
 */
export default function CalibrationReportSection() {
  const [reports, setReports] = useState(
    () => getCacheEntry(CALIBRATION_CACHE_KEY) || []
  );
  const [loading, setLoading] = useState(
    () => getCacheEntry(CALIBRATION_CACHE_KEY) === null
  );
  const [fetchError, setFetchError] = useState("");
  const [downloadingId, setDownloadingId] = useState(null);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [deviceName, setDeviceName] = useState("");
  const [reportDate, setReportDate] = useState(getTodayIsoDate);
  const [reportName, setReportName] = useState("");
  const [calibrationStatus, setCalibrationStatus] = useState("completed");
  const [processingProgress, setProcessingProgress] = useState("Completed");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchCalibrationReports() {
      try {
        const res = await fetch(API_BASE, { signal: controller.signal });
        if (!res.ok) throw new Error("Failed to fetch calibration reports");
        const json = await res.json();
        const nextReports = Array.isArray(json.data) ? json.data : [];
        setReports(nextReports);
        setCacheEntry(CALIBRATION_CACHE_KEY, nextReports);
        setFetchError("");
      } catch (err) {
        if (err.name !== "AbortError") {
          setFetchError("Unable to load calibration reports from the server.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchCalibrationReports();
    return () => controller.abort();
  }, []);

  const resetUploadForm = () => {
    setDeviceName("");
    setReportDate(getTodayIsoDate());
    setReportName("");
    setCalibrationStatus("completed");
    setProcessingProgress("Completed");
    setSelectedFile(null);
    setUploadError("");
  };

  const handleOpenUploadModal = () => {
    resetUploadForm();
    setShowUploadModal(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setUploadError("");

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setSelectedFile(null);
      setUploadError("Please select a valid PDF (.pdf) file.");
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setUploadError("PDF file must be 10 MB or smaller.");
      return;
    }

    setSelectedFile(file);
    setReportName((prev) => (prev.trim() ? prev : file.name));
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadError("");

    if (!deviceName.trim()) {
      setUploadError("Device Name is required.");
      return;
    }
    if (!reportDate) {
      setUploadError("Date is required.");
      return;
    }
    if (!selectedFile) {
      setUploadError("Please select a PDF calibration report file to upload.");
      return;
    }

    const finalName = reportName.trim() || selectedFile.name;
    setUploading(true);

    try {
      const fileBase64 = await readFileAsBase64(selectedFile);
      const res = await fetch(API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceName: deviceName.trim(),
          date: formatIsoToDisplayDate(reportDate),
          name: finalName,
          calibrationStatus,
          processingProgress,
          fileBase64,
          mimeType: selectedFile.type || "application/pdf",
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to upload calibration report");
      }

      setReports((prev) => {
        const next = [...prev, json.data];
        setCacheEntry(CALIBRATION_CACHE_KEY, next);
        return next;
      });
      setFetchError("");
      setShowUploadModal(false);
      resetUploadForm();
    } catch (err) {
      setUploadError(err.message || "Failed to upload calibration report.");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (report) => {
    const rowKey = report._id;
    if (!rowKey) return;

    setDownloadingId(rowKey);
    try {
      const res = await fetch(`${API_BASE}/${rowKey}/download`);
      if (!res.ok) throw new Error("Failed to download PDF");

      const blob = await res.blob();
      const cleanName = String(report.name || "calibration-report").trim();
      const fileName = cleanName.toLowerCase().endsWith(".pdf")
        ? cleanName
        : `${cleanName}.pdf`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setFetchError(err.message || "Failed to download calibration report.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Calibration Report
          </h2>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Upload and manage trackside HAHW sensor calibration report PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-xs">
            {reports.length} {reports.length === 1 ? "Report" : "Reports"}
          </span>
          <button
            type="button"
            onClick={handleOpenUploadModal}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 sm:text-sm"
          >
            <span>+ Upload Calibration Report</span>
          </button>
        </div>
      </div>

      {fetchError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 sm:text-sm">
          {fetchError}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50/90 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  S.No.
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Device Name
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Date
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Name
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5 text-center">
                  Download
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Calibration Status
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Processing Progress
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    Loading calibration reports...
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <div className="mx-auto max-w-md space-y-3">
                      <p className="text-sm font-semibold text-slate-800">
                        No calibration reports uploaded yet
                      </p>
                      <p className="text-xs text-slate-500">
                        Click the button below to upload a calibration report PDF and add it to this table.
                      </p>
                      <button
                        type="button"
                        onClick={handleOpenUploadModal}
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        + Upload Calibration Report
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                reports.map((report, index) => {
                  const rowKey = report._id || `${report.name}-${index}`;
                  const isDownloading = downloadingId === report._id;
                  const statusText = report.calibrationStatus || "completed";
                  const progressText = report.processingProgress || "Completed";

                  return (
                    <tr key={rowKey} className="transition-colors hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-900">
                        {index + 1}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold tracking-wide text-slate-800">
                          {report.deviceName}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-700">
                        {report.date}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-900">
                        {report.name}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleDownload(report)}
                          disabled={isDownloading}
                          title={`Download ${report.name}`}
                          aria-label={`Download ${report.name} PDF`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:border-rose-300 hover:bg-rose-100 disabled:cursor-wait disabled:opacity-60"
                        >
                          <PdfDownloadIcon />
                          <span>{isDownloading ? "Downloading..." : "PDF"}</span>
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(
                            statusText
                          )}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${getStatusDotClass(
                              statusText
                            )}`}
                          />
                          {statusText}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(
                            progressText
                          )}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${getStatusDotClass(
                              progressText
                            )}`}
                          />
                          {progressText}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showUploadModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-calibration-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3
                  id="upload-calibration-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Upload Calibration Report
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Attach a PDF calibration report to save it in the Calibration Report table.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="mt-5 space-y-4">
              {uploadError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {uploadError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="calibration-device-name"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Device Name *
                  </label>
                  <input
                    id="calibration-device-name"
                    type="text"
                    list="calibration-device-options"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                    placeholder="e.g. BRC, KNT, AMRO"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  />
                  <datalist id="calibration-device-options">
                    <option value="BRC" />
                    <option value="KNT" />
                    <option value="AMRO" />
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="calibration-date"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Date *
                  </label>
                  <input
                    id="calibration-date"
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="calibration-pdf-file"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Calibration Report PDF File *
                </label>
                <input
                  id="calibration-pdf-file"
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleFileChange}
                  required
                  className="block w-full cursor-pointer rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700"
                />
                {selectedFile && (
                  <p className="mt-1.5 text-xs text-emerald-700">
                    Selected: {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="calibration-report-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Report File Name *
                </label>
                <input
                  id="calibration-report-name"
                  type="text"
                  value={reportName}
                  onChange={(e) => setReportName(e.target.value)}
                  placeholder="e.g. BRC Calibration report.pdf"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="calibration-status"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Calibration Status
                  </label>
                  <select
                    id="calibration-status"
                    value={calibrationStatus}
                    onChange={(e) => setCalibrationStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  >
                    <option value="completed">completed</option>
                    <option value="pending">pending</option>
                    <option value="in progress">in progress</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="processing-progress"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Processing Progress
                  </label>
                  <select
                    id="processing-progress"
                    value={processingProgress}
                    onChange={(e) => setProcessingProgress(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  >
                    <option value="Completed">Completed</option>
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
                >
                  {uploading ? "Uploading..." : "Upload Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
