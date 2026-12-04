import { useState, useMemo } from "react";
import {
  getCellWarningClasses,
  getHigherSeverity,
  getThresholdLabel,
} from "../utils/warningHelpers";

const formatVehicleHeading = (vehicleNumber, index) => {
  if (!vehicleNumber) return `Vehicle: ${index + 1}`;
  const match = String(vehicleNumber).trim().match(/^vehicle[\s_-]*(\d+)$/i);
  if (match) return `Vehicle: ${match[1]}`;
  return `Vehicle: ${vehicleNumber}`;
};

const formatTemp = (value) => {
  if (value === null || value === undefined || value === "") return "N/A";
  const num = Number(value);
  return Number.isFinite(num) ? `${num.toFixed(2)} °C` : "N/A";
};

function VehicleBreakdownList({
  axles = [],
  trainVehicleType = "",
  axleWarningMap = new Map(),
}) {
  const vehicles = useMemo(() => {
    const grouped = new Map();

    axles.forEach((axle, idx) => {
      const key = axle.vehicleNumber || `Vehicle${idx + 1}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          key,
          vehicleNumber: axle.vehicleNumber,
          vehicleType: axle.vehicleType || trainVehicleType || "Vehicle",
          axles: [],
        });
      }
      grouped.get(key).axles.push(axle);
    });

    return Array.from(grouped.values()).map((group, idx) => {
      const nums = group.axles
        .map((a) => Number(a.axleNumber))
        .filter(Number.isFinite);
      const minAxle = nums.length > 0 ? Math.min(...nums) : 1;
      const maxAxle = nums.length > 0 ? Math.max(...nums) : group.axles.length;
      const rangeLabel =
        minAxle === maxAxle ? `${minAxle}` : `${minAxle}-${maxAxle}`;

      let warningCount = 0;
      let maxSeverity = null;
      for (const axle of group.axles) {
        const entry = axleWarningMap.get(Number(axle.axleNumber));
        if (entry) {
          warningCount += Object.keys(entry.fields || {}).length;
          maxSeverity = getHigherSeverity(maxSeverity, entry.maxSeverity);
        }
      }

      return {
        ...group,
        title: formatVehicleHeading(group.vehicleNumber, idx),
        typeLabel: `Type: ${group.vehicleType}_${rangeLabel}`,
        warningCount,
        maxSeverity,
      };
    });
  }, [axles, trainVehicleType, axleWarningMap]);

  const [openMap, setOpenMap] = useState(() =>
    vehicles.length > 0 ? { [vehicles[0].key]: true } : {}
  );

  const toggleVehicle = (key) => {
    setOpenMap((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const renderCell = (value, warning) => {
    const formatted = formatTemp(value);
    if (!warning) return formatted;

    return (
      <span
        title={`${warning.warningType}: ${formatted} (${getThresholdLabel(warning)})`}
        className={`inline-block ${getCellWarningClasses(warning.warningType)}`}
      >
        {formatted}
      </span>
    );
  };

  if (vehicles.length === 0) {
    return null;
  }

  return (
    <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm divide-y divide-slate-200/80">
      {vehicles.map((vehicle) => {
        const isOpen = Boolean(openMap[vehicle.key]);

        return (
          <div key={vehicle.key} className="bg-white">
            {/* Accordion Header */}
            <button
              type="button"
              onClick={() => toggleVehicle(vehicle.key)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="text-sm font-bold text-slate-900">
                    {vehicle.title}
                  </p>
                  {vehicle.warningCount > 0 && (
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        vehicle.maxSeverity === "Hot"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {vehicle.warningCount} Warning
                      {vehicle.warningCount === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {vehicle.typeLabel}
                </p>
              </div>

              <span
                className={`text-sm font-bold text-slate-500 transition-transform duration-200 ${
                  isOpen ? "rotate-180" : ""
                }`}
              >
                ⌄
              </span>
            </button>

            {/* Expanded Vehicle Axles Table */}
            {isOpen && (
              <div className="border-t border-slate-100 bg-white px-5 pb-5 pt-2">
                <div className="overflow-x-auto rounded-xl border border-slate-100">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="bg-slate-50 text-indigo-600">
                      <tr>
                        {[
                          "S.No",
                          "Axle Number",
                          "Left Axle (°C)",
                          "Right Axle (°C)",
                          "Left Wheel (°C)",
                          "Right Wheel (°C)",
                          "Left Brake (°C)",
                          "Right Brake (°C)",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="whitespace-nowrap border-b border-slate-200 px-4 py-3 text-[11px] font-bold uppercase tracking-wider"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {vehicle.axles.map((axle, idx) => {
                        const temp = axle.temperature || {};
                        const axleWarning = axleWarningMap.get(
                          Number(axle.axleNumber)
                        );
                        const fields = axleWarning?.fields || {};

                        return (
                          <tr
                            key={`${vehicle.key}-${axle.axleNumber}-${idx}`}
                            className="transition hover:bg-slate-50/80"
                          >
                            <td className="whitespace-nowrap px-4 py-3 text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800 tabular-nums">
                              Axle {axle.axleNumber ?? "N/A"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                              {renderCell(temp.leftAxleBox, fields.leftAxleBox)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                              {renderCell(temp.rightAxleBox, fields.rightAxleBox)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                              {renderCell(temp.leftWheel, fields.leftWheel)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                              {renderCell(temp.rightWheel, fields.rightWheel)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                              {renderCell(temp.leftBrakeDisc, fields.leftBrakeDisc)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums">
                              {renderCell(temp.rightBrakeDisc, fields.rightBrakeDisc)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default VehicleBreakdownList;
