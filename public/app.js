/**
 * Rideau Canal Skateway — Dashboard Frontend Logic
 *
 * Fetches /api/latest and /api/history from the Express backend, updates the
 * 3 station cards + overall safety badge, renders/updates the two Chart.js
 * trend graphs in place, and polls automatically every 30 seconds.
 */

const LOCATIONS = ["Dow's Lake", "Fifth Avenue", "NAC"];
const REFRESH_INTERVAL_MS = 30000; // 30 seconds
const OTTAWA_TIMEZONE = "America/Toronto";

// Distinct high-contrast line colors for the 3 canal locations
const LOCATION_COLORS = {
  "Dow's Lake": "#1d70b8",   // Deep winter blue
  "Fifth Avenue": "#d97706", // Warm amber
  "NAC": "#dc2626",          // Crisp crimson
};

// Keep Chart.js instances in module scope so we update them instead of recreating canvases
let iceChart = null;
let tempChart = null;
let isRefreshing = false;

/**
 * Format an ISO timestamp into local Ottawa date + time (e.g., "Dec 11, 1:40 p.m.").
 */
function formatOttawaDateTime(isoString) {
  if (!isoString) {
    return "--";
  }

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: OTTAWA_TIMEZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(isoString));
}

/**
 * Format an ISO timestamp into short Ottawa clock time for chart X-axis labels.
 */
function formatOttawaChartTime(isoString) {
  if (!isoString) {
    return "";
  }

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: OTTAWA_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(isoString));
}

/**
 * Safely format a numeric reading to 1 decimal place with a unit suffix.
 */
function formatMetric(value, unit) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "--";
  }
  return `${value.toFixed(1)} ${unit}`;
}

/**
 * Map a safety status string ("Safe", "Caution", "Unsafe") to a safe CSS suffix.
 */
function getStatusKey(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "safe" || normalized === "caution" || normalized === "unsafe") {
    return normalized;
  }
  return "unknown";
}

/**
 * Update the overall system status badge in the page header.
 */
function renderOverallStatus(overallStatus) {
  const badge = document.getElementById("overall-status-badge");
  const statusKey = getStatusKey(overallStatus);
  badge.textContent = overallStatus || "Unknown";
  badge.className = `status-badge status-${statusKey}`;
}

/**
 * Build and render the 3 station cards (Dow's Lake, Fifth Avenue, NAC).
 */
function renderLocationCards(latestLocations) {
  const grid = document.getElementById("cards-grid");

  // Index returned documents by location so cards always appear in consistent order
  const readingsByLocation = new Map(
    (latestLocations || []).map((doc) => [doc.location, doc])
  );

  grid.innerHTML = "";

  for (const location of LOCATIONS) {
    const reading = readingsByLocation.get(location);
    const card = document.createElement("article");

    if (!reading) {
      card.className = "station-card";
      card.innerHTML = `
        <div class="station-card-header">
          <h3 class="station-name">${location}</h3>
          <span class="status-badge status-unknown">No Data</span>
        </div>
        <p class="empty-state">Waiting for aggregated readings from Cosmos DB.</p>
      `;
      grid.appendChild(card);
      continue;
    }

    const statusKey = getStatusKey(reading.safetyStatus);
    const statusLabel = reading.safetyStatus || "Unknown";

    card.className = `station-card accent-${statusKey}`;
    card.innerHTML = `
      <div class="station-card-header">
        <h3 class="station-name">${location}</h3>
        <span class="status-badge status-${statusKey}">${statusLabel}</span>
      </div>

      <div class="metrics-grid">
        <div class="metric-tile">
          <span class="metric-label">Ice Thickness (Avg)</span>
          <span class="metric-value">${formatMetric(reading.avgIceThickness, "cm")}</span>
          <span class="metric-range">
            Min ${formatMetric(reading.minIceThickness, "cm")} &bull;
            Max ${formatMetric(reading.maxIceThickness, "cm")}
          </span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">Surface Temp (Avg)</span>
          <span class="metric-value">${formatMetric(reading.avgSurfaceTemperature, "°C")}</span>
          <span class="metric-range">
            Min ${formatMetric(reading.minSurfaceTemperature, "°C")} &bull;
            Max ${formatMetric(reading.maxSurfaceTemperature, "°C")}
          </span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">Snow Accumulation (Max)</span>
          <span class="metric-value">${formatMetric(reading.maxSnowAccumulation, "cm")}</span>
        </div>

        <div class="metric-tile">
          <span class="metric-label">External Temp (Avg)</span>
          <span class="metric-value">${formatMetric(reading.avgExternalTemperature, "°C")}</span>
        </div>
      </div>

      <div class="station-card-footer">
        <span>Readings: <strong>${reading.readingCount ?? "--"}</strong></span>
        <span>Window: ${formatOttawaDateTime(reading.windowEnd)}</span>
      </div>
    `;

    grid.appendChild(card);
  }
}

/**
 * Align the historical readings of all 3 locations onto a shared chronological
 * X-axis (up to the 12 most recent window timestamps) for Chart.js.
 */
function buildChartData(historyByLocation, metricField) {
  const timestampSet = new Set();

  for (const location of LOCATIONS) {
    const readings = historyByLocation[location] || [];
    for (const reading of readings) {
      if (reading.windowEnd) {
        timestampSet.add(reading.windowEnd);
      }
    }
  }

  // Sort ISO timestamps oldest-to-newest and keep the latest 12 windows
  const sortedTimestamps = Array.from(timestampSet).sort().slice(-12);
  const labels = sortedTimestamps.map(formatOttawaChartTime);

  const datasets = LOCATIONS.map((location) => {
    const readings = historyByLocation[location] || [];
    const valueByTimestamp = new Map(
      readings.map((item) => [item.windowEnd, item[metricField]])
    );

    return {
      label: location,
      data: sortedTimestamps.map((ts) =>
        valueByTimestamp.has(ts) ? valueByTimestamp.get(ts) : null
      ),
      borderColor: LOCATION_COLORS[location],
      backgroundColor: LOCATION_COLORS[location],
      borderWidth: 2.5,
      pointRadius: 3.5,
      pointHoverRadius: 6,
      tension: 0.3,
      spanGaps: true,
      fill: false,
    };
  });

  return { labels, datasets };
}

/**
 * Create a Chart.js line chart on first load, or update its labels and datasets
 * in place on subsequent 30-second refreshes so canvases are never duplicated.
 */
function renderOrUpdateLineChart(existingChart, canvasId, yAxisLabel, chartData) {
  if (existingChart) {
    existingChart.data.labels = chartData.labels;
    existingChart.data.datasets = chartData.datasets;
    existingChart.update();
    return existingChart;
  }

  const canvas = document.getElementById(canvasId);
  return new Chart(canvas, {
    type: "line",
    data: chartData,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          position: "top",
          labels: {
            usePointStyle: true,
            boxWidth: 10,
            padding: 16,
          },
        },
      },
      scales: {
        x: {
          grid: {
            display: false,
          },
          ticks: {
            maxRotation: 45,
            autoSkip: true,
          },
        },
        y: {
          title: {
            display: true,
            text: yAxisLabel,
          },
          grid: {
            color: "#e6eef5",
          },
        },
      },
    },
  });
}

/**
 * Update both historical charts using the response from GET /api/history.
 */
function updateCharts(historyByLocation) {
  const iceData = buildChartData(historyByLocation, "avgIceThickness");
  const tempData = buildChartData(historyByLocation, "avgSurfaceTemperature");

  iceChart = renderOrUpdateLineChart(iceChart, "ice-chart", "Ice Thickness (cm)", iceData);
  tempChart = renderOrUpdateLineChart(tempChart, "temp-chart", "Surface Temp (°C)", tempData);
}

/**
 * Show or hide the error alert banner at the top of the dashboard.
 */
function setErrorMessage(message) {
  const banner = document.getElementById("error-banner");
  if (!message) {
    banner.textContent = "";
    banner.classList.add("hidden");
    return;
  }
  banner.textContent = message;
  banner.classList.remove("hidden");
}

/**
 * Fetch latest readings and historical trends in parallel, then update the UI.
 * Called once on page load, on manual button click, and every 30s via setInterval.
 */
async function refreshDashboard() {
  if (isRefreshing) {
    return;
  }

  const refreshBtn = document.getElementById("refresh-btn");
  isRefreshing = true;
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Refreshing...";

  try {
    // Request both endpoints concurrently for a fast refresh
    const [latestRes, historyRes] = await Promise.all([
      fetch("/api/latest"),
      fetch("/api/history"),
    ]);

    if (!latestRes.ok || !historyRes.ok) {
      throw new Error(
        `API returned HTTP ${latestRes.status} / ${historyRes.status}`
      );
    }

    const [latestData, historyData] = await Promise.all([
      latestRes.json(),
      historyRes.json(),
    ]);

    renderOverallStatus(latestData.overallStatus);
    renderLocationCards(latestData.locations);
    updateCharts(historyData.history || {});

    document.getElementById(
      "last-updated"
    ).textContent = `Last updated: ${formatOttawaDateTime(new Date().toISOString())}`;

    setErrorMessage("");
  } catch (error) {
    console.error("Dashboard refresh failed:", error);
    setErrorMessage(
      `Unable to load live sensor data (${error.message}). Retrying automatically in 30 seconds.`
    );
  } finally {
    isRefreshing = false;
    refreshBtn.disabled = false;
    refreshBtn.textContent = "Refresh Now";
  }
}

// Start the dashboard once the DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  document
    .getElementById("refresh-btn")
    .addEventListener("click", refreshDashboard);

  // Perform the initial data load immediately
  refreshDashboard();

  // Poll the backend every 30 seconds and update the cards + charts in place
  setInterval(refreshDashboard, REFRESH_INTERVAL_MS);
});
