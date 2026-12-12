/**
 * Rideau Canal Skateway — Express Backend Server
 *
 * Serves the static dashboard frontend (public/) and provides REST API
 * endpoints that query 5-minute aggregated sensor data from Azure Cosmos DB.
 */

require("dotenv").config();

const path = require("path");
const express = require("express");
const cors = require("cors");
const { CosmosClient } = require("@azure/cosmos");

const app = express();

// Azure App Service injects PORT automatically; default to 3000 for local development
const PORT = process.env.PORT || 3000;

// Cosmos DB configuration loaded from environment variables
const COSMOS_ENDPOINT = process.env.COSMOS_ENDPOINT;
const COSMOS_KEY = process.env.COSMOS_KEY;
const COSMOS_DATABASE = process.env.COSMOS_DATABASE || "RideauCanalDB";
const COSMOS_CONTAINER = process.env.COSMOS_CONTAINER || "SensorAggregations";

// The 3 Rideau Canal monitoring stations (also used as the Cosmos DB /location partition key)
const LOCATIONS = ["Dow's Lake", "Fifth Avenue", "NAC"];

// 12 five-minute tumbling windows = 1 hour of historical chart data per location
const HISTORY_WINDOW_COUNT = 12;

// Reuse a single Cosmos DB container reference across all requests (Azure SDK best practice)
let cosmosContainer = null;

function getContainer() {
  if (!cosmosContainer) {
    if (!COSMOS_ENDPOINT || !COSMOS_KEY) {
      throw new Error(
        "Missing COSMOS_ENDPOINT or COSMOS_KEY environment variables."
      );
    }

    const client = new CosmosClient({
      endpoint: COSMOS_ENDPOINT,
      key: COSMOS_KEY,
    });

    cosmosContainer = client
      .database(COSMOS_DATABASE)
      .container(COSMOS_CONTAINER);
  }

  return cosmosContainer;
}

// Middleware: enable CORS, JSON parsing, and static hosting for public/
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

/**
 * Query the single most recent aggregated document for one location.
 * Passing { partitionKey: location } scopes the query to one Cosmos DB partition,
 * keeping reads fast and low-cost (low RU consumption).
 */
async function fetchLatestForLocation(location) {
  const container = getContainer();
  const querySpec = {
    query: `
      SELECT TOP 1
        c.id,
        c.location,
        c.windowEnd,
        c.avgIceThickness,
        c.minIceThickness,
        c.maxIceThickness,
        c.avgSurfaceTemperature,
        c.minSurfaceTemperature,
        c.maxSurfaceTemperature,
        c.maxSnowAccumulation,
        c.avgExternalTemperature,
        c.readingCount,
        c.safetyStatus
      FROM c
      WHERE c.location = @location
      ORDER BY c.windowEnd DESC
    `,
    parameters: [{ name: "@location", value: location }],
  };

  const { resources } = await container.items
    .query(querySpec, { partitionKey: location })
    .fetchAll();

  return resources[0] || null;
}

/**
 * Query the latest 12 aggregated windows (~1 hour of 5-minute tumbling windows)
 * for one location, then reverse them so they are sorted oldest-to-newest for Chart.js.
 *
 * Querying the latest 12 documents instead of filtering strictly by Date.now() - 1 hour
 * ensures the charts still render recent data even if Stream Analytics was paused between tests.
 */
async function fetchHistoryForLocation(location) {
  const container = getContainer();
  const querySpec = {
    query: `
      SELECT TOP ${HISTORY_WINDOW_COUNT}
        c.id,
        c.location,
        c.windowEnd,
        c.avgIceThickness,
        c.minIceThickness,
        c.maxIceThickness,
        c.avgSurfaceTemperature,
        c.minSurfaceTemperature,
        c.maxSurfaceTemperature,
        c.maxSnowAccumulation,
        c.avgExternalTemperature,
        c.readingCount,
        c.safetyStatus
      FROM c
      WHERE c.location = @location
      ORDER BY c.windowEnd DESC
    `,
    parameters: [{ name: "@location", value: location }],
  };

  const { resources } = await container.items
    .query(querySpec, { partitionKey: location })
    .fetchAll();

  // Reverse from newest-first to oldest-first so time flows left-to-right on charts
  return resources.reverse();
}

/**
 * Compute overall canal safety status using a "worst-case wins" rule:
 * - "Unsafe" if any station is Unsafe
 * - "Caution" if no station is Unsafe, but at least one is Caution
 * - "Safe" if all reporting stations are Safe
 * - "Unknown" if no station readings exist in Cosmos DB yet
 */
function determineOverallStatus(readings) {
  const validReadings = readings.filter(Boolean);
  if (validReadings.length === 0) {
    return "Unknown";
  }

  const statuses = validReadings.map((reading) => reading.safetyStatus);
  if (statuses.includes("Unsafe")) {
    return "Unsafe";
  }
  if (statuses.includes("Caution")) {
    return "Caution";
  }
  return "Safe";
}

// Health check endpoint for verifying Azure App Service deployment
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// Returns the latest aggregated document for each of the 3 stations + overallStatus
app.get("/api/latest", async (req, res) => {
  try {
    // Query all 3 location partitions in parallel for faster response times
    const results = await Promise.all(
      LOCATIONS.map((location) => fetchLatestForLocation(location))
    );

    const locations = results.filter(Boolean);
    const overallStatus = determineOverallStatus(locations);

    res.json({
      overallStatus,
      generatedAt: new Date().toISOString(),
      locations,
    });
  } catch (error) {
    console.error("[GET /api/latest] Cosmos DB query failed:", error.message);
    res.status(500).json({
      error: "Failed to fetch latest sensor readings from Cosmos DB.",
      details: error.message,
    });
  }
});

// Returns the latest 12 five-minute windows per location sorted oldest-to-newest
app.get("/api/history", async (req, res) => {
  try {
    const results = await Promise.all(
      LOCATIONS.map((location) => fetchHistoryForLocation(location))
    );

    const history = {};
    LOCATIONS.forEach((location, index) => {
      history[location] = results[index];
    });

    res.json({
      windowCount: HISTORY_WINDOW_COUNT,
      generatedAt: new Date().toISOString(),
      history,
    });
  } catch (error) {
    console.error("[GET /api/history] Cosmos DB query failed:", error.message);
    res.status(500).json({
      error: "Failed to fetch historical sensor readings from Cosmos DB.",
      details: error.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`Rideau Canal Dashboard running on http://localhost:${PORT}`);
});
