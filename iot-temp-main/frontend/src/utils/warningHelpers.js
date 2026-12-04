const WARNING_PRIORITY = {
  Hot: 3,
  Warm: 2,
  Difference: 1,
};

const COMPONENT_FIELD_MAP = {
  Axle: {
    Left: ["leftAxleBox"],
    Right: ["rightAxleBox"],
    Both: ["leftAxleBox", "rightAxleBox"],
    Difference: ["axleBoxDifference"],
  },
  Brake: {
    Left: ["leftBrakeDisc"],
    Right: ["rightBrakeDisc"],
    Both: ["leftBrakeDisc", "rightBrakeDisc"],
    Difference: ["brakeDiscDifference"],
  },
  Wheel: {
    Left: ["leftWheel"],
    Right: ["rightWheel"],
    Both: ["leftWheel", "rightWheel"],
    Difference: ["wheelDifference"],
  },
};

export const getHigherSeverity = (current, candidate) => {
  if (!candidate) return current;
  if (!current) return candidate;

  return (WARNING_PRIORITY[candidate] || 0) > (WARNING_PRIORITY[current] || 0)
    ? candidate
    : current;
};

export const getTrainWarningSeverity = (record) => {
  const details = Array.isArray(record?.warningDetails)
    ? record.warningDetails
    : [];

  let highest = null;

  for (const item of details) {
    highest = getHigherSeverity(highest, item?.warningType);
  }

  if (highest) {
    return highest;
  }

  return Number(record?.warnings || 0) > 0 ? "Warm" : null;
};

export const getTrainRowClasses = (severity) => {
  if (severity === "Hot") {
    return "bg-red-50/90 hover:bg-red-100/80 border-l-4 border-l-red-600";
  }

  if (severity === "Warm" || severity === "Difference") {
    return "bg-amber-50/90 hover:bg-amber-100/80 border-l-4 border-l-amber-500";
  }

  return "hover:bg-indigo-50/40";
};

export const getTrainBadgeClasses = (severity) => {
  if (severity === "Hot") {
    return "border border-red-200 bg-red-100 text-red-800";
  }

  if (severity === "Warm" || severity === "Difference") {
    return "border border-amber-200 bg-amber-100 text-amber-800";
  }

  return "bg-emerald-50 text-emerald-700";
};

export const getCellWarningClasses = (warningType) => {
  if (warningType === "Hot") {
    return "rounded-md bg-red-100 px-2.5 py-1 font-bold text-red-800 ring-1 ring-red-400";
  }

  if (warningType === "Warm") {
    return "rounded-md bg-amber-100 px-2.5 py-1 font-bold text-amber-800 ring-1 ring-amber-300";
  }

  if (warningType === "Difference") {
    return "rounded-md bg-orange-100 px-2.5 py-1 font-bold text-orange-800 ring-1 ring-orange-300";
  }

  return "";
};

export const getThresholdLabel = (warning) => {
  if (!warning) return "";
  if (warning.warningType === "Difference" && Number(warning.threshold) === 35) {
    return "Threshold >= 35°C";
  }
  return `Threshold > ${warning.threshold}°C`;
};

export const buildAxleWarningMap = (warningDetails = []) => {
  const map = new Map();

  if (!Array.isArray(warningDetails)) {
    return map;
  }

  for (const warning of warningDetails) {
    const axleNumber = Number(warning?.axleNumber);
    if (!Number.isFinite(axleNumber)) continue;

    if (!map.has(axleNumber)) {
      map.set(axleNumber, {
        maxSeverity: null,
        fields: {},
      });
    }

    const entry = map.get(axleNumber);
    entry.maxSeverity = getHigherSeverity(
      entry.maxSeverity,
      warning?.warningType
    );

    const fieldKeys =
      COMPONENT_FIELD_MAP[warning?.component]?.[warning?.side] || [];

    for (const fieldKey of fieldKeys) {
      const existing = entry.fields[fieldKey];
      const nextSeverity = getHigherSeverity(
        existing?.warningType,
        warning?.warningType
      );

      if (!existing || nextSeverity === warning?.warningType) {
        entry.fields[fieldKey] = warning;
      }
    }
  }

  return map;
};
