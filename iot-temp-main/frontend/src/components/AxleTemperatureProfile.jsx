import { useState, useRef, useMemo } from "react";

const VIEW_MODES = [
  { id: "axle", label: "Axle Box", dotClass: "bg-blue-600" },
  { id: "wheel", label: "Wheel", dotClass: "bg-sky-500" },
  { id: "brake", label: "Brake Disc", dotClass: "bg-rose-600" },
  { id: "all", label: "All Combined", dotClass: "bg-slate-600" },
];

const SERIES_BY_VIEW = {
  axle: [
    {
      key: "leftAxleBox",
      label: "Left Axle Box",
      color: "#2563eb",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "rightAxleBox",
      label: "Right Axle Box",
      color: "#16a34a",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "axleBoxDifference",
      label: "Difference (ΔT) Axle",
      color: "#dc2626",
      fill: "#dc2626",
      dashed: true,
    },
  ],
  wheel: [
    {
      key: "leftWheel",
      label: "Left Wheel",
      color: "#2563eb",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "rightWheel",
      label: "Right Wheel",
      color: "#16a34a",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "wheelDifference",
      label: "Difference (ΔT) Wheel",
      color: "#dc2626",
      fill: "#dc2626",
      dashed: true,
    },
  ],
  brake: [
    {
      key: "leftBrakeDisc",
      label: "Left Brake Disc",
      color: "#2563eb",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "rightBrakeDisc",
      label: "Right Brake Disc",
      color: "#16a34a",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "brakeDiscDifference",
      label: "Difference (ΔT) Brake Disc",
      color: "#dc2626",
      fill: "#dc2626",
      dashed: true,
    },
  ],
  all: [
    {
      key: "leftAxleBox",
      label: "Left Axle",
      color: "#2563eb",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "rightAxleBox",
      label: "Right Axle",
      color: "#16a34a",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "axleBoxDifference",
      label: "ΔT Axle",
      color: "#dc2626",
      fill: "#dc2626",
      dashed: true,
    },
    {
      key: "leftWheel",
      label: "Left Wheel",
      color: "#0284c7",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "rightWheel",
      label: "Right Wheel",
      color: "#0d9488",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "leftBrakeDisc",
      label: "Left Brake",
      color: "#9333ea",
      fill: "#ffffff",
      dashed: false,
    },
    {
      key: "rightBrakeDisc",
      label: "Right Brake",
      color: "#ea580c",
      fill: "#ffffff",
      dashed: false,
    },
  ],
};

const toNumeric = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const formatTemp = (value) => {
  const n = toNumeric(value);
  return n === null ? "N/A" : `${n.toFixed(2)}°C`;
};

const buildLineSegments = (points) => {
  const segments = [];
  let current = [];

  for (const pt of points) {
    if (pt.y === null) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    } else {
      current.push(pt);
    }
  }

  if (current.length > 0) {
    segments.push(current);
  }

  return segments;
};

function AxleTemperatureProfile({
  axles = [],
  deviceCode = "HAHW",
  highlightedAxle = null,
  onSelectAxle,
}) {
  const [viewMode, setViewMode] = useState("axle");
  const [hiddenSeries, setHiddenSeries] = useState({});
  const [range, setRange] = useState(() => ({
    start: 0,
    end: Math.max(0, axles.length - 1),
  }));
  const [hoverIndex, setHoverIndex] = useState(null);
  const [pinnedAxleNumber, setPinnedAxleNumber] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const svgRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startRange: null,
  });

  const totalAxles = axles.length;
  const maxIdx = Math.max(0, totalAxles - 1);
  const safeStart = Math.max(0, Math.min(range.start, maxIdx));
  const safeEnd = Math.max(safeStart, Math.min(range.end, maxIdx));
  const visibleCount = totalAxles === 0 ? 0 : safeEnd - safeStart + 1;

  const visibleAxles = useMemo(
    () => axles.slice(safeStart, safeEnd + 1),
    [axles, safeStart, safeEnd]
  );

  const activeSeries = SERIES_BY_VIEW[viewMode] || SERIES_BY_VIEW.axle;
  const visibleSeries = useMemo(
    () => activeSeries.filter((series) => !hiddenSeries[series.key]),
    [activeSeries, hiddenSeries]
  );

  const toggleSeries = (key) => {
    setHiddenSeries((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Compute Quick Jump ranges in chunks of 20 axles
  const quickJumpRanges = useMemo(() => {
    const chunks = [];
    for (let start = 0; start < totalAxles; start += 20) {
      const end = Math.min(totalAxles - 1, start + 19);
      const firstAxleNum = axles[start]?.axleNumber ?? start + 1;
      const lastAxleNum = axles[end]?.axleNumber ?? end + 1;
      chunks.push({
        label: `Axles ${firstAxleNum}–${lastAxleNum}`,
        start,
        end,
      });
    }
    return chunks;
  }, [axles, totalAxles]);

  // Compute Y-axis max and clean tick steps dynamically from visible series
  const { yMax, yTicks } = useMemo(() => {
    let maxVal = 0;
    for (const axle of visibleAxles) {
      const temp = axle.temperature || {};
      for (const series of visibleSeries) {
        const val = toNumeric(temp[series.key]);
        if (val !== null && val > maxVal) {
          maxVal = val;
        }
      }
    }

    const padded = Math.max(45, Math.ceil(maxVal * 1.15));
    let step = 15;
    if (padded > 60 && padded <= 120) step = 30;
    else if (padded > 120 && padded <= 240) step = 60;
    else if (padded > 240 && padded <= 500) step = 100;
    else if (padded > 500) step = 150;

    const top = Math.ceil(padded / step) * step;
    const ticks = [];
    for (let v = 0; v <= top; v += step) {
      ticks.push(v);
    }
    return { yMax: top, yTicks: ticks };
  }, [visibleAxles, visibleSeries]);

  // SVG Layout dimensions
  const width = 1080;
  const height = 340;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (localIdx) => {
    if (visibleAxles.length <= 1) return padLeft + plotW / 2;
    return padLeft + (localIdx / (visibleAxles.length - 1)) * plotW;
  };

  const getY = (val) => {
    if (val === null) return null;
    const clamped = Math.max(0, val);
    return padTop + plotH - (clamped / (yMax || 1)) * plotH;
  };

  const getNearestAxleIndex = (clientX, clientY = 0) => {
    const svgEl = svgRef.current;
    if (!svgEl || visibleAxles.length === 0) return null;

    const ctm = svgEl.getScreenCTM();
    let relX;

    if (ctm) {
      const pt = svgEl.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      relX = pt.matrixTransform(ctm.inverse()).x;
    } else {
      const rect = svgEl.getBoundingClientRect();
      relX = ((clientX - rect.left) / rect.width) * width;
    }

    const clampedX = Math.max(padLeft, Math.min(width - padRight, relX));
    const ratio = (clampedX - padLeft) / (plotW || 1);
    const nearest = Math.round(ratio * Math.max(0, visibleAxles.length - 1));
    return Math.max(0, Math.min(visibleAxles.length - 1, nearest));
  };

  // Zoom / Pan actions
  const handleFitAll = () => {
    setRange({ start: 0, end: maxIdx });
  };

  const handleZoom = (direction) => {
    if (totalAxles <= 2) return;
    const minWindow = Math.min(totalAxles, 5);
    const currentSpan = safeEnd - safeStart + 1;
    const factor = direction === "in" ? 0.65 : 1.5;
    const nextSpan = Math.max(
      minWindow,
      Math.min(totalAxles, Math.round(currentSpan * factor))
    );

    const center = (safeStart + safeEnd) / 2;
    let nextStart = Math.round(center - (nextSpan - 1) / 2);
    let nextEnd = nextStart + nextSpan - 1;

    if (nextStart < 0) {
      nextStart = 0;
      nextEnd = nextSpan - 1;
    }
    if (nextEnd > maxIdx) {
      nextEnd = maxIdx;
      nextStart = Math.max(0, maxIdx - nextSpan + 1);
    }

    setRange({ start: nextStart, end: nextEnd });
  };

  const handlePan = (direction) => {
    const span = safeEnd - safeStart;
    const step = Math.max(1, Math.round((span + 1) * 0.35));
    if (direction === "left") {
      const nextStart = Math.max(0, safeStart - step);
      setRange({ start: nextStart, end: nextStart + span });
    } else {
      const nextEnd = Math.min(maxIdx, safeEnd + step);
      setRange({ start: Math.max(0, nextEnd - span), end: nextEnd });
    }
  };

  const handleWheel = (e) => {
    if (totalAxles <= 2) return;
    e.preventDefault();
    handleZoom(e.deltaY < 0 ? "in" : "out");
  };

  const handleMouseDown = (e) => {
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startRange: { start: safeStart, end: safeEnd },
    };
    if (visibleCount < totalAxles) {
      setIsDragging(true);
    }
  };

  const handleMouseMove = (e) => {
    const svgEl = svgRef.current;
    if (!svgEl || visibleAxles.length === 0) return;

    if (dragStateRef.current.active) {
      const dx = e.clientX - dragStateRef.current.startX;
      if (Math.abs(dx) > 5) {
        dragStateRef.current.moved = true;
      }

      if (visibleCount < totalAxles && dragStateRef.current.moved && dragStateRef.current.startRange) {
        const ctm = svgEl.getScreenCTM();
        const scaleX = ctm ? ctm.a : svgEl.getBoundingClientRect().width / width;
        const plotPxWidth = Math.max(1, plotW * scaleX);
        const span =
          dragStateRef.current.startRange.end -
          dragStateRef.current.startRange.start;
        const pxPerAxle = Math.max(1, plotPxWidth / Math.max(1, span));
        const shift = Math.round(-dx / pxPerAxle);

        let nextStart = dragStateRef.current.startRange.start + shift;
        let nextEnd = nextStart + span;
        if (nextStart < 0) {
          nextStart = 0;
          nextEnd = span;
        }
        if (nextEnd > maxIdx) {
          nextEnd = maxIdx;
          nextStart = Math.max(0, maxIdx - span);
        }
        setRange({ start: nextStart, end: nextEnd });
        return;
      }
    }

    const nearest = getNearestAxleIndex(e.clientX, e.clientY);
    if (nearest !== null) {
      setHoverIndex(nearest);
    }
  };

  const handleMouseUp = (e) => {
    const wasClick = dragStateRef.current.active && !dragStateRef.current.moved;
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
    setIsDragging(false);

    if (wasClick) {
      const nearest = getNearestAxleIndex(e.clientX, e.clientY);
      if (nearest !== null && visibleAxles[nearest]) {
        const clickedAxleNum = Number(visibleAxles[nearest].axleNumber);
        setPinnedAxleNumber(clickedAxleNum);
        if (onSelectAxle) {
          onSelectAxle(clickedAxleNum, { scroll: false });
        }
      }
    }
  };

  const handleMouseLeave = () => {
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
    setIsDragging(false);
    setHoverIndex(null);
  };

  const handleExportPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgString], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = (height + 56) * scale;
      const ctx = canvas.getContext("2d");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#0f172a";
      ctx.font = `bold ${16 * scale}px system-ui, sans-serif`;
      ctx.fillText(
        `HAHW Axle Temperature Profile — ${deviceCode} (${
          VIEW_MODES.find((m) => m.id === viewMode)?.label || ""
        })`,
        24 * scale,
        30 * scale
      );

      ctx.drawImage(img, 0, 44 * scale, width * scale, height * scale);

      URL.revokeObjectURL(url);
      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = pngUrl;
      link.download = `HAHW_Axle_Profile_${deviceCode}_${viewMode}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };
    img.src = url;
  };

  const xLabelStep =
    visibleAxles.length <= 20
      ? 1
      : visibleAxles.length <= 50
      ? 2
      : Math.ceil(visibleAxles.length / 30);

  const hoveredAxle =
    hoverIndex !== null && visibleAxles[hoverIndex]
      ? visibleAxles[hoverIndex]
      : null;

  const activeAxleNum = pinnedAxleNumber ?? highlightedAxle;
  const pinnedAxle = useMemo(
    () =>
      activeAxleNum !== null
        ? axles.find((a) => Number(a.axleNumber) === Number(activeAxleNum)) || null
        : null,
    [axles, activeAxleNum]
  );

  const isFullTrain = safeStart === 0 && safeEnd === maxIdx;
  const firstVisibleNum = visibleAxles[0]?.axleNumber ?? 1;
  const lastVisibleNum =
    visibleAxles[visibleAxles.length - 1]?.axleNumber ?? totalAxles;

  const hoverLeftPercent =
    hoverIndex !== null && visibleAxles.length > 0
      ? (getX(hoverIndex) / width) * 100
      : 50;

  return (
    <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-lg text-indigo-600 ring-1 ring-indigo-100">
            📈
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Axle Temperature Profile
            </h3>
            <p className="text-xs text-slate-500">
              Thermal inspection profile &amp; difference analysis across all train axles
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 tabular-nums">
            Axles: {totalAxles}
          </span>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={totalAxles === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-40"
          >
            ↓ Export PNG
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="space-y-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* View Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              View:
            </span>
            {VIEW_MODES.map((mode) => {
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      active ? "bg-white" : mode.dotClass
                    }`}
                  />
                  {mode.label}
                </button>
              );
            })}
          </div>

          {/* Zoom & Pan Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Zoom:
            </span>
            <button
              type="button"
              onClick={() => handleZoom("in")}
              disabled={visibleCount <= Math.min(totalAxles, 5)}
              title="Zoom In"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              🔍+
            </button>
            <button
              type="button"
              onClick={() => handleZoom("out")}
              disabled={isFullTrain}
              title="Zoom Out"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              🔍-
            </button>
            <button
              type="button"
              onClick={() => handlePan("left")}
              disabled={safeStart === 0}
              title="Pan Left"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => handlePan("right")}
              disabled={safeEnd >= maxIdx}
              title="Pan Right"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              ›
            </button>
            <button
              type="button"
              onClick={handleFitAll}
              disabled={isFullTrain}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              ↻ Fit All
            </button>
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 tabular-nums">
              {isFullTrain
                ? `Full Train (${totalAxles} Axles)`
                : `Axles ${firstVisibleNum}–${lastVisibleNum} (${visibleCount})`}
            </span>
          </div>
        </div>

        {/* Quick Jump */}
        {quickJumpRanges.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Jump:
            </span>
            {quickJumpRanges.map((chunk) => {
              const isActiveChunk =
                safeStart === chunk.start && safeEnd === chunk.end;
              return (
                <button
                  key={chunk.label}
                  type="button"
                  onClick={() =>
                    setRange({ start: chunk.start, end: chunk.end })
                  }
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition ${
                    isActiveChunk
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {chunk.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Legend (Click to Toggle Series) */}
      <div className="flex flex-wrap items-center justify-center gap-3 px-5 pt-4 text-xs font-medium">
        {activeSeries.map((series) => {
          const isHidden = Boolean(hiddenSeries[series.key]);
          return (
            <button
              key={series.key}
              type="button"
              onClick={() => toggleSeries(series.key)}
              title={
                isHidden
                  ? `Click to show ${series.label}`
                  : `Click to hide ${series.label}`
              }
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 transition ${
                isHidden
                  ? "border-slate-200 bg-slate-50 text-slate-400 line-through opacity-60 hover:opacity-90"
                  : "border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50"
              }`}
            >
              <span
                className="inline-block h-3 w-3 rounded-full border-2"
                style={{
                  borderColor: isHidden ? "#94a3b8" : series.color,
                  backgroundColor: isHidden
                    ? "#e2e8f0"
                    : series.dashed
                    ? series.color
                    : "#ffffff",
                }}
              />
              <span>{series.label}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive SVG Chart */}
      <div className="relative px-3 pb-3 pt-2 sm:px-5">
        {totalAxles === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No axle telemetry data available to plot.
          </div>
        ) : (
          <div className="relative">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${width} ${height}`}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseLeave}
              className={`w-full aspect-[1080/340] select-none ${
                isDragging ? "cursor-grabbing" : "cursor-pointer"
              }`}
            >
              {/* Horizontal Grid & Y-Axis Labels */}
              {yTicks.map((tick) => {
                const y = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={tick === 0 ? undefined : "3 3"}
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#64748b"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Grid, X-Axis Labels, & Active Highlight */}
              {visibleAxles.map((axle, idx) => {
                const x = getX(idx);
                const showTick =
                  idx % xLabelStep === 0 || idx === visibleAxles.length - 1;
                const isSelectedAxle =
                  activeAxleNum !== null &&
                  Number(axle.axleNumber) === Number(activeAxleNum);

                return (
                  <g key={axle.axleNumber ?? idx}>
                    {showTick && (
                      <>
                        <line
                          x1={x}
                          y1={padTop}
                          x2={x}
                          y2={padTop + plotH}
                          stroke="#f1f5f9"
                          strokeWidth="1"
                        />
                        <text
                          x={x}
                          y={padTop + plotH + 18}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight={isSelectedAxle ? "700" : "500"}
                          fill={isSelectedAxle ? "#4f46e5" : "#475569"}
                        >
                          #{axle.axleNumber}
                        </text>
                      </>
                    )}

                    {isSelectedAxle && (
                      <line
                        x1={x}
                        y1={padTop}
                        x2={x}
                        y2={padTop + plotH}
                        stroke="#4f46e5"
                        strokeWidth="2"
                        strokeDasharray="4 3"
                      />
                    )}
                  </g>
                );
              })}

              {/* Y Axis Title */}
              <text
                x={16}
                y={padTop + plotH / 2}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#475569"
                transform={`rotate(-90 16 ${padTop + plotH / 2})`}
              >
                Temperature (°C)
              </text>

              {/* X Axis Title */}
              <text
                x={padLeft + plotW / 2}
                y={height - 6}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#334155"
              >
                AXLE NUMBER (Train Head 🚆 ────────► Train Rear)
              </text>

              {/* Hover Crosshair */}
              {hoverIndex !== null && visibleAxles[hoverIndex] && (
                <line
                  x1={getX(hoverIndex)}
                  y1={padTop}
                  x2={getX(hoverIndex)}
                  y2={padTop + plotH}
                  stroke="#94a3b8"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                />
              )}

              {/* Data Lines & Points */}
              {visibleSeries.map((series) => {
                const pts = visibleAxles.map((axle, idx) => {
                  const val = toNumeric(axle.temperature?.[series.key]);
                  return {
                    idx,
                    axleNumber: axle.axleNumber,
                    x: getX(idx),
                    y: getY(val),
                    val,
                  };
                });

                const segments = buildLineSegments(pts);
                const pointRadius = visibleAxles.length > 70 ? 2.5 : 3.5;

                return (
                  <g key={series.key}>
                    {segments.map((seg, sIdx) => (
                      <polyline
                        key={sIdx}
                        fill="none"
                        stroke={series.color}
                        strokeWidth="2"
                        strokeDasharray={series.dashed ? "5 4" : undefined}
                        points={seg.map((p) => `${p.x},${p.y}`).join(" ")}
                      />
                    ))}

                    {pts.map(
                      (pt) =>
                        pt.y !== null && (
                          <circle
                            key={`${series.key}-${pt.idx}`}
                            cx={pt.x}
                            cy={pt.y}
                            r={
                              hoverIndex === pt.idx ||
                              Number(pt.axleNumber) === Number(activeAxleNum)
                                ? pointRadius + 2
                                : pointRadius
                            }
                            fill={series.fill}
                            stroke={series.color}
                            strokeWidth="2"
                          />
                        )
                    )}
                  </g>
                );
              })}
            </svg>

            {visibleSeries.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="rounded-lg border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-500 shadow-xs">
                  All lines hidden — click any legend circle above to show
                </span>
              </div>
            )}

            {/* Interactive Hover Tooltip positioned cleanly beside crosshair */}
            {hoveredAxle && hoverIndex !== null && visibleSeries.length > 0 && (
              <div
                className="pointer-events-none absolute top-2 z-10 w-64 rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-xl backdrop-blur-xs"
                style={
                  hoverLeftPercent > 55
                    ? { right: `calc(${100 - hoverLeftPercent}% + 1rem)` }
                    : { left: `calc(${hoverLeftPercent}% + 1rem)` }
                }
              >
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <span className="font-bold text-slate-900">
                    Axle #{hoveredAxle.axleNumber}
                  </span>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                    {hoveredAxle.vehicleNumber || "N/A"} &bull;{" "}
                    {hoveredAxle.vehicleType || "N/A"}
                  </span>
                </div>

                <div className="space-y-1 tabular-nums">
                  {visibleSeries.map((series) => (
                    <div
                      key={series.key}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-1.5 text-slate-600">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: series.color }}
                        />
                        {series.label}
                      </span>
                      <span className="font-bold text-slate-900">
                        {formatTemp(hoveredAxle.temperature?.[series.key])}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] font-medium text-indigo-600">
                  Click anywhere on Axle #{hoveredAxle.axleNumber} to pin its details
                </p>
              </div>
            )}
          </div>
        )}

        {/* Clicked / Selected Axle Data Panel */}
        {pinnedAxle && (
          <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/60 pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-indigo-600 px-2.5 py-0.5 font-bold text-white">
                  Axle #{pinnedAxle.axleNumber}
                </span>
                <span className="font-semibold text-slate-800">
                  {pinnedAxle.vehicleNumber || "N/A"} ({pinnedAxle.vehicleType || "N/A"})
                </span>
              </div>

              <div className="flex items-center gap-2">
                {onSelectAxle && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAxle(pinnedAxle.axleNumber, { scroll: true })
                    }
                    className="rounded-lg bg-white px-3 py-1 font-semibold text-indigo-700 shadow-2xs ring-1 ring-indigo-200 transition hover:bg-indigo-600 hover:text-white"
                  >
                    Locate in Table ↑
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPinnedAxleNumber(null)}
                  className="rounded-lg px-2 py-1 font-bold text-slate-500 hover:bg-white hover:text-slate-800"
                  aria-label="Clear selected axle"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="mt-2.5 grid gap-2 sm:grid-cols-3 tabular-nums">
              <div className="rounded-lg bg-white/90 px-3 py-2 ring-1 ring-slate-200/70">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Axle Box
                </p>
                <p className="mt-1 font-semibold text-slate-800">
                  L: {formatTemp(pinnedAxle.temperature?.leftAxleBox)} &bull; R:{" "}
                  {formatTemp(pinnedAxle.temperature?.rightAxleBox)} &bull; ΔT:{" "}
                  <span className="text-rose-600">
                    {formatTemp(pinnedAxle.temperature?.axleBoxDifference)}
                  </span>
                </p>
              </div>

              <div className="rounded-lg bg-white/90 px-3 py-2 ring-1 ring-slate-200/70">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Brake Disc
                </p>
                <p className="mt-1 font-semibold text-slate-800">
                  L: {formatTemp(pinnedAxle.temperature?.leftBrakeDisc)} &bull; R:{" "}
                  {formatTemp(pinnedAxle.temperature?.rightBrakeDisc)} &bull; ΔT:{" "}
                  <span className="text-rose-600">
                    {formatTemp(pinnedAxle.temperature?.brakeDiscDifference)}
                  </span>
                </p>
              </div>

              <div className="rounded-lg bg-white/90 px-3 py-2 ring-1 ring-slate-200/70">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Wheel
                </p>
                <p className="mt-1 font-semibold text-slate-800">
                  L: {formatTemp(pinnedAxle.temperature?.leftWheel)} &bull; R:{" "}
                  {formatTemp(pinnedAxle.temperature?.rightWheel)} &bull; ΔT:{" "}
                  <span className="text-rose-600">
                    {formatTemp(pinnedAxle.temperature?.wheelDifference)}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Inspection Tips */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-[11px] text-slate-500">
        <p>
          <span className="font-semibold text-indigo-600">
            ⓘ Authority Inspection Tips:
          </span>{" "}
          Click legend items to show/hide lines. Use scroll wheel or [+] / [-] to zoom,
          drag horizontally to pan, and click anywhere on the chart to inspect that axle.
        </p>
        <span className="font-semibold text-emerald-600">
          Status: <span className="font-bold">Active Monitoring</span>
        </span>
      </div>
    </div>
  );
}

export default AxleTemperatureProfile;
