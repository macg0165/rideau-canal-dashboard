# Rideau Canal Skateway — Real-Time Safety Monitor Dashboard

## Overview

This repository contains the web dashboard for the **Rideau Canal Skateway Real-Time Monitoring System**. It reads 5-minute aggregated ice and weather records produced by **Azure Stream Analytics** in **Azure Cosmos DB** and presents live station conditions, overall canal safety status, and 1-hour historical trend charts in a clean, zero-build web application ready for direct deployment to **Azure App Service (Linux)**.

### Key Capabilities
- **Overall System Status Banner** — Automatically calculates canal-wide safety using a worst-case rule (`Unsafe` > `Caution` > `Safe`).
- **3 Live Station Cards** — Displays latest metrics for **Dow's Lake**, **Fifth Avenue**, and **NAC** with color-coded safety badges and timestamps formatted in local Ottawa time (`America/Toronto`).
- **1-Hour Multi-Line Trend Charts** — Plots Average Ice Thickness and Average Surface Temperature over the latest 12 five-minute tumbling windows.
- **Automatic & Manual Refresh** — Polls the backend every **30 seconds** while also providing an on-demand **Refresh Now** button.

### Technologies Used
- **Backend:** Node.js (18+), Express 4, `@azure/cosmos`, `dotenv`, `cors`
- **Frontend:** Vanilla HTML5, CSS3 (Responsive Grid), Vanilla ES6 JavaScript (`fetch`, `async/await`), and **Chart.js v4** loaded via CDN (no bundler, TypeScript, or build step required)
- **Data Store & Hosting:** Azure Cosmos DB (NoSQL API) and Azure App Service (Linux)

---

## Prerequisites

- **Node.js 18 or higher** and **npm**
- An **Azure Cosmos DB (NoSQL API)** account containing:
  - Database: `RideauCanalDB`
  - Container: `SensorAggregations` (Partition key: `/location`)
  - Aggregated documents written by Azure Stream Analytics for `"Dow's Lake"`, `"Fifth Avenue"`, and `"NAC"`
- An **Azure App Service (Linux, Node 18/20 LTS)** web app (for cloud deployment)

---

## Installation

1. **Clone the repository:**
   ```bash
   git clone <your-dashboard-repo-url>
   cd <your-dashboard-repo-folder>
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables** (see [Configuration](#configuration) below).

4. **Start the server locally:**
   ```bash
   npm start
   ```

5. Open `http://localhost:3000` in your browser (or verify `http://localhost:3000/api/health`).

---

## Configuration

Copy `.env.example` to `.env` for local development:

```powershell
# Windows (PowerShell)
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

Fill in the following environment variables in `.env` (or in **Azure App Service → Settings → Environment variables** when deployed):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `COSMOS_ENDPOINT` | Yes | — | Azure Cosmos DB account URI (e.g., `https://<account>.documents.azure.com:443/`) |
| `COSMOS_KEY` | Yes | — | Primary or Read-Only key from Cosmos DB → Settings → Keys |
| `COSMOS_DATABASE` | No | `RideauCanalDB` | Cosmos DB database name |
| `COSMOS_CONTAINER` | No | `SensorAggregations` | Cosmos DB container name (partitioned by `/location`) |
| `PORT` | No | `3000` | HTTP listening port (injected automatically by Azure App Service) |

> **Security Note:** `.env` is ignored by `.gitignore`. Never commit Cosmos DB keys to GitHub.

---

## API Endpoints

Full endpoint specifications are also available in [`docs/api-documentation.md`](docs/api-documentation.md).

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Simple health check returning server status and current UTC timestamp (ideal for verifying Azure App Service deployment). |
| `GET` | `/api/latest` | Queries the single most recent aggregated document (`SELECT TOP 1 ... ORDER BY c.windowEnd DESC`) in parallel across all 3 `/location` partitions and computes `overallStatus`. |
| `GET` | `/api/history` | Queries the latest 12 five-minute windows (`SELECT TOP 12 ... ORDER BY c.windowEnd DESC`) per location and reverses them oldest-to-newest for charting. Using the latest 12 windows instead of `Date.now() - 1 hour` ensures charts still populate if Stream Analytics was paused between test runs. |

### Example Requests & Responses

#### `GET /api/health`
```bash
curl http://localhost:3000/api/health
```
```json
{
  "status": "ok",
  "timestamp": "2026-12-12T16:12:24.167Z"
}
```

#### `GET /api/latest`
```bash
curl http://localhost:3000/api/latest
```
```json
{
  "overallStatus": "Unsafe",
  "generatedAt": "2026-12-12T16:12:24.167Z",
  "locations": [
    {
      "id": "Dow's Lake-2026-12-12T16:10:00.0000000Z",
      "location": "Dow's Lake",
      "windowEnd": "2026-12-12T16:10:00.0000000Z",
      "avgIceThickness": 32.8,
      "minIceThickness": 30.2,
      "maxIceThickness": 35.9,
      "avgSurfaceTemperature": -4.9,
      "minSurfaceTemperature": -7.8,
      "maxSurfaceTemperature": -2.7,
      "maxSnowAccumulation": 9.4,
      "avgExternalTemperature": -7.4,
      "readingCount": 28,
      "safetyStatus": "Safe"
    },
    {
      "id": "Fifth Avenue-2026-12-12T16:10:00.0000000Z",
      "location": "Fifth Avenue",
      "windowEnd": "2026-12-12T16:10:00.0000000Z",
      "avgIceThickness": 28.5,
      "minIceThickness": 25.1,
      "maxIceThickness": 31.8,
      "avgSurfaceTemperature": -1.4,
      "minSurfaceTemperature": -2.9,
      "maxSurfaceTemperature": 0.3,
      "maxSnowAccumulation": 10.0,
      "avgExternalTemperature": -5.9,
      "readingCount": 28,
      "safetyStatus": "Caution"
    },
    {
      "id": "NAC-2026-12-12T16:10:00.0000000Z",
      "location": "NAC",
      "windowEnd": "2026-12-12T16:10:00.0000000Z",
      "avgIceThickness": 24.2,
      "minIceThickness": 20.3,
      "maxIceThickness": 27.9,
      "avgSurfaceTemperature": 0.3,
      "minSurfaceTemperature": -0.8,
      "maxSurfaceTemperature": 2.0,
      "maxSnowAccumulation": 10.0,
      "avgExternalTemperature": -6.5,
      "readingCount": 28,
      "safetyStatus": "Unsafe"
    }
  ]
}
```

#### `GET /api/history`
```bash
curl http://localhost:3000/api/history
```
```json
{
  "windowCount": 12,
  "generatedAt": "2026-12-12T16:12:24.248Z",
  "history": {
    "Dow's Lake": [
      {
        "id": "Dow's Lake-2026-12-12T16:05:00.0000000Z",
        "location": "Dow's Lake",
        "windowEnd": "2026-12-12T16:05:00.0000000Z",
        "avgIceThickness": 32.7,
        "minIceThickness": 30.0,
        "maxIceThickness": 35.9,
        "avgSurfaceTemperature": -5.2,
        "minSurfaceTemperature": -7.6,
        "maxSurfaceTemperature": -2.8,
        "maxSnowAccumulation": 9.4,
        "avgExternalTemperature": -7.5,
        "readingCount": 29,
        "safetyStatus": "Safe"
      }
    ],
    "Fifth Avenue": [],
    "NAC": []
  }
}
```

---

## Deployment to Azure App Service

Because this app uses plain Node.js + static files with **no build step**, it deploys directly to **Azure App Service (Linux)**.

### Step-by-Step Deployment Guide

1. **Create the Web App in Azure Portal:**
   - Navigate to **App Services → Create → Web App**.
   - **Publish:** `Code`
   - **Runtime stack:** `Node 20 LTS` (or `Node 18 LTS`)
   - **Operating System:** `Linux`
   - **Region & Pricing Plan:** Choose your region (e.g., `Canada Central`) and tier (e.g., `F1 Free` or `B1 Basic`).

2. **Configure Application Settings:**
   - Open your new Web App → **Settings → Environment variables → App settings**.
   - Add the required Cosmos DB settings from the table below and click **Apply** (this restarts the app).

3. **Deploy Your Code (choose one method):**
   - **Option A — GitHub Deployment Center (Recommended):**
     1. Go to **Deployment → Deployment Center** in the Web App.
     2. Choose **Source: GitHub**, authorize your account, and select your dashboard repository and branch (`main`).
     3. Save — Azure generates a GitHub Actions workflow that runs `npm install` and deploys automatically on every push.
   - **Option B — Azure CLI (`az webapp up`):**
     ```bash
     az login
     az webapp up --name <your-app-name> --resource-group <your-rg> --runtime "NODE:20-lts" --os-type Linux
     ```

4. **Verify the Deployment:**
   - Visit `https://<your-app-name>.azurewebsites.net/api/health` and confirm `{"status":"ok",...}`.
   - Open `https://<your-app-name>.azurewebsites.net` to verify live station cards and charts load.

### Azure App Service Configuration Settings

| Setting Name | Value | Notes |
| --- | --- | --- |
| `COSMOS_ENDPOINT` | `https://<account>.documents.azure.com:443/` | From Cosmos DB → Keys |
| `COSMOS_KEY` | `<your-read-only-or-primary-key>` | Read-only key is sufficient for the dashboard |
| `COSMOS_DATABASE` | `RideauCanalDB` | Must match Stream Analytics output |
| `COSMOS_CONTAINER` | `SensorAggregations` | Must match Stream Analytics output |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | `true` | Ensures Oryx runs `npm install` on deploy |
| Startup Command | *(leave default or `npm start`)* | Azure runs `npm start` (`node server.js`) automatically |

> Do **not** hardcode `PORT` in Azure App Service settings — Azure injects `process.env.PORT` dynamically, and `server.js` listens on `process.env.PORT || 3000`.

---

## Dashboard Features

### Real-Time Updates
- On page load, `public/app.js` fetches `/api/latest` and `/api/history` in parallel via `Promise.all` and then repeats every **30 seconds** using `setInterval`.
- A **Refresh Now** button lets presenters trigger an immediate update during demos while preventing duplicate overlapping requests.
- All timestamps are formatted in local Ottawa time (`America/Toronto`) using `Intl.DateTimeFormat`.
- If an API request fails, a non-blocking alert banner appears at the top of the page while automatic retries continue.

### Charts and Visualizations
- Powered by **Chart.js v4** (loaded from jsDelivr CDN) with two side-by-side responsive multi-line charts:
  1. **Average Ice Thickness (cm)** across Dow's Lake, Fifth Avenue, and NAC.
  2. **Average Surface Temperature (°C)** across all three stations.
- Timestamps across all three stations are aligned onto a shared chronological X-axis (latest 12 windows).
- Existing `Chart` instances (`iceChart` and `tempChart`) are updated in place (`chart.update()`) on every refresh so canvases are never duplicated or leaked.

### Safety Status Indicators
- **Color-Coded Badges & Card Accents:**
  - **Green (`Safe`)** — Optimal ice thickness and freezing surface conditions.
  - **Yellow / Amber (`Caution`)** — Borderline conditions requiring attention.
  - **Red (`Unsafe`)** — Thin ice or thawing surface conditions.
- **Overall System Status Banner:** Located in the page header, summarizing the entire canal using worst-case precedence (`Unsafe` > `Caution` > `Safe`).

---

## Troubleshooting

| Issue | Likely Cause | Fix |
| --- | --- | --- |
| `500 Internal Server Error`: `Missing COSMOS_ENDPOINT or COSMOS_KEY` | `.env` is missing locally, or App Settings were not added on Azure App Service. | Verify `COSMOS_ENDPOINT` and `COSMOS_KEY` in `.env` (locally) or **Settings → Environment variables** (Azure), then restart the server. |
| History charts are empty or card window shows `Window: --` | Cosmos DB document field names do not match the SQL projection (e.g., `windowEnd` vs `timestamp` or `avgSurfaceTemperature` vs `avgSurfaceTemp`). | Inspect one document in Cosmos DB **Data Explorer** and verify field names match `server.js` (`windowEnd`, `avgIceThickness`, `avgSurfaceTemperature`, `avgExternalTemperature`). |
| Station cards show `No Data` | Cosmos DB container is empty, Stream Analytics is not writing documents, or the `location` values differ in spelling/casing. | Ensure the sensor simulator and Stream Analytics job are running and that documents use exact `/location` values: `"Dow's Lake"`, `"Fifth Avenue"`, `"NAC"`. |
| Azure App Service returns `502 Bad Gateway` or `503 Service Unavailable` | App failed to install dependencies or crashed on startup. | Check **Monitoring → Log stream** in Azure Portal, verify Node runtime is `18+`, ensure `SCM_DO_BUILD_DURING_DEPLOYMENT=true`, and confirm `server.js` binds to `process.env.PORT`. |
| UI changes do not appear after editing `public/` files | Browser cached the previous `app.js` or `styles.css`. | Perform a hard refresh (`Ctrl+Shift+R` on Windows/Linux or `Cmd+Shift+R` on macOS) and restart `npm start` if `server.js` was modified. |
