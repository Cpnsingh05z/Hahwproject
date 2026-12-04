export const DEVICES_LIST = [
  {
    id: 1,
    name: "KNT",
    zone: "Northern Railway",
    division: "Moradabad",
    location: "KNT",
    fullLocation: "DN, 432B/3E, KNT",
    status: "Active",
  },
  {
    id: 2,
    name: "AMRO",
    zone: "Northern Railway",
    division: "Moradabad",
    location: "AMRO",
    fullLocation: "DN, 27C/2T, AMRO",
    status: "Active",
  },
];

export function buildPathFromState({
  activeSection = "devices",
  selectedDevice = null,
  selectedRecord = null,
  deviceTab = "records",
}) {
  if (activeSection === "warning-alarm") {
    return "/warning-alarm";
  }
  if (activeSection === "maintenance") {
    return "/maintenance";
  }
  if (activeSection === "calibration") {
    return "/calibration-report";
  }

  const deviceName =
    typeof selectedDevice === "string"
      ? selectedDevice
      : selectedDevice?.name || null;

  if (deviceName) {
    const encodedDevice = encodeURIComponent(deviceName);
    if (selectedRecord?._id) {
      return `/devices/${encodedDevice}/trains/${encodeURIComponent(
        selectedRecord._id
      )}`;
    }
    if (deviceTab === "maintenance") {
      return `/devices/${encodedDevice}/maintenance`;
    }
    return `/devices/${encodedDevice}`;
  }

  return "/devices";
}

export function parseRouteFromPathname(pathname, devices = DEVICES_LIST) {
  const cleaned = String(pathname || "/")
    .split("?")[0]
    .replace(/\/+$/, "");
  const segments = cleaned.split("/").filter(Boolean);

  if (segments.length === 0) {
    return {
      activeSection: "devices",
      deviceName: null,
      deviceTab: "records",
      recordId: null,
      canonicalPath: "/devices",
    };
  }

  const root = segments[0].toLowerCase();

  if (root === "warning-alarm") {
    return {
      activeSection: "warning-alarm",
      deviceName: null,
      deviceTab: "records",
      recordId: null,
      canonicalPath: "/warning-alarm",
    };
  }

  if (root === "maintenance") {
    return {
      activeSection: "maintenance",
      deviceName: null,
      deviceTab: "records",
      recordId: null,
      canonicalPath: "/maintenance",
    };
  }

  if (root === "calibration-report" || root === "calibration") {
    return {
      activeSection: "calibration",
      deviceName: null,
      deviceTab: "records",
      recordId: null,
      canonicalPath: "/calibration-report",
    };
  }

  if (root === "devices") {
    if (segments.length >= 2) {
      const requestedDevice = decodeURIComponent(segments[1]).toUpperCase();
      const matchedDevice = devices.find(
        (d) => d.name.toUpperCase() === requestedDevice
      );

      if (matchedDevice) {
        const sub = segments[2] ? segments[2].toLowerCase() : "";

        if (sub === "maintenance") {
          return {
            activeSection: "devices",
            deviceName: matchedDevice.name,
            deviceTab: "maintenance",
            recordId: null,
            canonicalPath: `/devices/${matchedDevice.name}/maintenance`,
          };
        }

        if (sub === "trains" && segments[3]) {
          const recordId = decodeURIComponent(segments[3]);
          return {
            activeSection: "devices",
            deviceName: matchedDevice.name,
            deviceTab: "records",
            recordId,
            canonicalPath: `/devices/${matchedDevice.name}/trains/${encodeURIComponent(
              recordId
            )}`,
          };
        }

        return {
          activeSection: "devices",
          deviceName: matchedDevice.name,
          deviceTab: "records",
          recordId: null,
          canonicalPath: `/devices/${matchedDevice.name}`,
        };
      }
    }

    return {
      activeSection: "devices",
      deviceName: null,
      deviceTab: "records",
      recordId: null,
      canonicalPath: "/devices",
    };
  }

  return {
    activeSection: "devices",
    deviceName: null,
    deviceTab: "records",
    recordId: null,
    canonicalPath: "/devices",
  };
}
