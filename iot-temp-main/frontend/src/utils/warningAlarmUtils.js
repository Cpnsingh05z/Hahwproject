const COMPONENT_SENSOR_LABELS = {
  Axle: "Axle Sensor",
  Brake: "Brake Sensor",
  Wheel: "Wheel Sensor",
};

const EFFECT_LABELS = {
  Hot: "Excess Temperature",
  Warm: "Excess Temperature",
  Difference: "Temperature Difference",
};

export function getSensorLabel(component) {
  return COMPONENT_SENSOR_LABELS[component] || `${component || "Axle"} Sensor`;
}

export function getEffectLabel(warningType) {
  return EFFECT_LABELS[warningType] || "Temperature Alert";
}

export function getRecordAxleCount(record) {
  if (typeof record?.axleCount === "number" && Number.isFinite(record.axleCount)) {
    return record.axleCount;
  }
  return Array.isArray(record?.axles) ? record.axles.length : 0;
}

export function getRecordTimestamp(record) {
  const raw = record?.detectionDateTime || record?.createdAt;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getIstDateKey(dateValue) {
  const parsed = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return year && month && day ? `${year}-${month}-${day}` : "";
}

export function getPresetDateRange(rangeKey, referenceDate = new Date()) {
  if (!rangeKey || rangeKey === "all" || rangeKey === "custom") {
    return { fromDate: "", toDate: "" };
  }

  const end = new Date(referenceDate);
  const start = new Date(referenceDate);

  if (rangeKey === "today") {
    const todayKey = getIstDateKey(end);
    return { fromDate: todayKey, toDate: todayKey };
  }

  const daysBack =
    rangeKey === "last7" ? 7 : rangeKey === "last30" ? 30 : rangeKey === "last90" ? 90 : 0;

  if (daysBack > 0) {
    start.setDate(start.getDate() - daysBack);
    return {
      fromDate: getIstDateKey(start),
      toDate: getIstDateKey(end),
    };
  }

  return { fromDate: "", toDate: "" };
}

export function formatIstDateTime(dateValue) {
  if (!dateValue) return "N/A";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return "N/A";

  return parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

export function filterDeviceStrictRecords(records, selectedDevice) {
  const device = String(selectedDevice || "").trim().toUpperCase();
  if (!device || device === "ALL") {
    return (Array.isArray(records) ? records : []).filter((record) => {
      const recDevice = String(record?.deviceCode || "").trim().toUpperCase();
      if (recDevice !== "KNT" && recDevice !== "AMRO") return false;
      const otherDevice = recDevice === "KNT" ? "AMRO" : "KNT";
      const otherDeviceRegex = new RegExp(`\\b${otherDevice}\\b`, "i");
      return !otherDeviceRegex.test(String(record?.location || ""));
    });
  }

  const otherDevice = device === "KNT" ? "AMRO" : "KNT";
  const otherDeviceRegex = new RegExp(`\\b${otherDevice}\\b`, "i");

  return (Array.isArray(records) ? records : []).filter((record) => {
    const recDevice = String(record?.deviceCode || "").trim().toUpperCase();
    const recLocation = String(record?.location || "");
    return recDevice === device && !otherDeviceRegex.test(recLocation);
  });
}

export function extractFilterOptions(records) {
  const zones = new Set();
  const divisions = new Set();
  const locations = new Set();
  const categories = new Set();

  for (const record of records) {
    if (record?.zone) zones.add(String(record.zone).trim());
    if (record?.division) divisions.add(String(record.division).trim());
    if (record?.location) locations.add(String(record.location).trim());
    if (record?.vehicleType) categories.add(String(record.vehicleType).trim());

    for (const warning of record?.warningDetails || []) {
      if (warning?.vehicleType) {
        categories.add(String(warning.vehicleType).trim());
      }
    }
  }

  return {
    zones: Array.from(zones).sort(),
    divisions: Array.from(divisions).sort(),
    locations: Array.from(locations).sort(),
    categories: Array.from(categories).sort(),
  };
}

export function computeWarningAlarmData(records, filters) {
  const {
    device = "all",
    zone = "all",
    division = "all",
    location = "all",
    status = "all",
    warningType = "all",
    warningCategory = "all",
    fromDate = "",
    toDate = "",
  } = filters || {};

  const strictRecords = filterDeviceStrictRecords(records, device);

  // 1. Scope train passes by location metadata & date range
  const scopedTrains = strictRecords.filter((record) => {
    if (zone !== "all" && String(record?.zone || "").trim() !== zone) return false;
    if (division !== "all" && String(record?.division || "").trim() !== division) return false;
    if (location !== "all" && String(record?.location || "").trim() !== location) return false;

    if (fromDate || toDate) {
      const ts = getRecordTimestamp(record);
      if (!ts) return false;
      const dateKey = getIstDateKey(ts);
      if (fromDate && dateKey < fromDate) return false;
      if (toDate && dateKey > toDate) return false;
    }

    return true;
  });

  const totalPassedTrains = scopedTrains.length;
  const totalAxleCount = scopedTrains.reduce(
    (sum, rec) => sum + getRecordAxleCount(rec),
    0
  );

  // 2. Flatten warning details from scoped trains & apply warning filters
  const warningRows = [];
  const warningTrainMap = new Map();
  const uniqueWarningAxles = new Set();

  for (const record of scopedTrains) {
    const details = Array.isArray(record?.warningDetails) ? record.warningDetails : [];
    const axlesByNumber = new Map(
      (Array.isArray(record?.axles) ? record.axles : []).map((a) => [
        Number(a?.axleNumber),
        a,
      ])
    );
    const trainSpeed = record?.speed != null ? Number(record.speed) : null;
    const trainVehicleType = record?.vehicleType || "—";
    const ts = getRecordTimestamp(record);
    const timestampMs = ts ? ts.getTime() : 0;

    for (let idx = 0; idx < details.length; idx += 1) {
      const warning = details[idx];
      if (!warning) continue;

      const matchedAxle = axlesByNumber.get(Number(warning.axleNumber));
      const sensorLabel = getSensorLabel(warning.component);
      const effectLabel = getEffectLabel(warning.warningType);
      const coachLocoType =
        warning.vehicleType || matchedAxle?.vehicleType || record.vehicleType || "—";
      const categoryLabel = coachLocoType;
      const speedVal =
        matchedAxle?.speed != null ? Number(matchedAxle.speed) : trainSpeed;

      if (status !== "all" && warning.warningType !== status) continue;
      if (warningType !== "all" && sensorLabel !== warningType) continue;
      if (
        warningCategory !== "all" &&
        categoryLabel !== warningCategory &&
        record.vehicleType !== warningCategory
      ) {
        continue;
      }

      const trainId = String(record._id || `${record.deviceCode}-${timestampMs}`);
      warningTrainMap.set(trainId, record);
      uniqueWarningAxles.add(`${trainId}::${warning.axleNumber}`);

      warningRows.push({
        id: `${trainId}-${warning.axleNumber}-${warning.component}-${warning.side}-${idx}`,
        record,
        warning,
        sensorLabel,
        effectLabel,
        severity: warning.warningType || "Warm",
        warningCategory: categoryLabel,
        device: record.deviceCode || device,
        zone: record.zone || "—",
        division: record.division || "—",
        location: record.location || "—",
        dateTimeRaw: record.detectionDateTime || record.createdAt || null,
        timestampMs,
        dateTimeFormatted: formatIstDateTime(record.detectionDateTime || record.createdAt),
        axleNumber: Number(warning.axleNumber ?? 0),
        axleSide: warning.side || "Difference",
        coachNumber: warning.vehicleNumber || matchedAxle?.vehicleNumber || "—",
        coachLocoType,
        speed: Number.isFinite(speedVal) ? speedVal : null,
        temperature: warning.temperature != null ? Number(warning.temperature) : null,
        threshold: warning.threshold,
        vehicleType: trainVehicleType,
      });
    }
  }

  const totalWarningTrains = warningTrainMap.size;
  let totalAxles = 0;
  for (const rec of warningTrainMap.values()) {
    totalAxles += getRecordAxleCount(rec);
  }

  const totalWarnings = warningRows.length;
  const totalWarningsAxles = uniqueWarningAxles.size;
  const alarmPercentage =
    totalAxles > 0 ? `${((totalWarningsAxles / totalAxles) * 100).toFixed(2)}%` : "0.00%";

  return {
    summary: {
      totalPassedTrains,
      totalAxleCount,
      totalWarningTrains,
      totalAxles,
      totalWarnings,
      totalWarningsAxles,
      alarmPercentage,
    },
    rows: warningRows,
  };
}

export function sortWarningRows(rows, sortKey, sortDirection) {
  const dir = sortDirection === "asc" ? 1 : -1;
  const copy = [...rows];

  copy.sort((a, b) => {
    let cmp;

    switch (sortKey) {
      case "warningType":
        cmp = a.sensorLabel.localeCompare(b.sensorLabel) || a.severity.localeCompare(b.severity);
        break;
      case "device":
        cmp = a.device.localeCompare(b.device);
        break;
      case "zone":
        cmp = a.zone.localeCompare(b.zone);
        break;
      case "division":
        cmp = a.division.localeCompare(b.division);
        break;
      case "location":
        cmp = a.location.localeCompare(b.location);
        break;
      case "axleNumber":
        cmp = a.axleNumber - b.axleNumber;
        break;
      case "axleSide":
        cmp = a.axleSide.localeCompare(b.axleSide);
        break;
      case "coachNumber":
        cmp = a.coachNumber.localeCompare(b.coachNumber, undefined, { numeric: true });
        break;
      case "coachLocoType":
        cmp = a.coachLocoType.localeCompare(b.coachLocoType);
        break;
      case "speed":
        cmp = (a.speed ?? -1) - (b.speed ?? -1);
        break;
      case "temperature":
        cmp = (a.temperature ?? -Infinity) - (b.temperature ?? -Infinity);
        break;
      case "vehicleType":
        cmp = a.vehicleType.localeCompare(b.vehicleType);
        break;
      case "dateTime":
      default:
        cmp = a.timestampMs - b.timestampMs || a.axleNumber - b.axleNumber;
        break;
    }

    return cmp * dir;
  });

  return copy;
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildWarningAlarmCsv(rows) {
  const headers = [
    "S.No.",
    "Warning Type",
    "Status",
    "Device",
    "Zone",
    "Division",
    "Location",
    "Date & Time",
    "Axle No.",
    "Axle Side",
    "Coach No.",
    "Coach/Loco Type",
    "Speed (Kmph)",
    "Temp (°C)",
    "Vehicle Type",
    "Threshold (°C)",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];

  rows.forEach((row, index) => {
    lines.push(
      [
        index + 1,
        row.sensorLabel,
        row.severity,
        row.device,
        row.zone,
        row.division,
        row.location,
        row.dateTimeFormatted,
        row.axleNumber,
        row.axleSide,
        row.coachNumber,
        row.coachLocoType,
        row.speed != null ? Math.round(row.speed) : "",
        row.temperature ?? "",
        row.vehicleType,
        row.threshold ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  });

  return lines.join("\n");
}
