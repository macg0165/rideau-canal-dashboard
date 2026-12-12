# Rideau Canal Skateway Dashboard — REST API Documentation

Base URL:
- **Local:** `http://localhost:3000`
- **Azure App Service:** `https://<your-app-name>.azurewebsites.net`

All endpoints return `application/json` responses backed by Azure Cosmos DB (`RideauCanalDB` / `SensorAggregations`, partition key `/location`).

---

## 1. Health Check

### `GET /api/health`

Verifies that the Express server is running and reachable (useful right after deploying to Azure App Service).

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "timestamp": "2026-12-11T18:42:10.123Z"
}
```

---

## 2. Latest Station Readings & Overall Safety Status

### `GET /api/latest`

Queries Cosmos DB in parallel for the single most recent 5-minute aggregated document (`SELECT TOP 1 ... ORDER BY c.windowEnd DESC`) inside each station's `/location` partition (`"Dow's Lake"`, `"Fifth Avenue"`, `"NAC"`).

Computes `overallStatus` using a worst-case rule:
- `"Unsafe"` if **any** station has `safetyStatus: "Unsafe"`
- `"Caution"` if no station is Unsafe, but **any** station has `safetyStatus: "Caution"`
- `"Safe"` if all reporting stations have `safetyStatus: "Safe"`
- `"Unknown"` if no documents exist yet

**Response (`200 OK`):**
```json
{
  "overallStatus": "Caution",
  "generatedAt": "2026-12-11T18:42:10.123Z",
  "locations": [
    {
      "id": "Dow's Lake-2026-12-11T18:40:00.0000000Z",
      "location": "Dow's Lake",
      "windowEnd": "2026-12-11T18:40:00.0000000Z",
      "avgIceThickness": 32.1,
      "minIceThickness": 30.1,
      "maxIceThickness": 35.6,
      "avgSurfaceTemperature": -5.2,
      "minSurfaceTemperature": -7.9,
      "maxSurfaceTemperature": -3.3,
      "maxSnowAccumulation": 9.9,
      "avgExternalTemperature": -6.8,
      "readingCount": 30,
      "safetyStatus": "Safe"
    },
    {
      "id": "Fifth Avenue-2026-12-11T18:40:00.0000000Z",
      "location": "Fifth Avenue",
      "windowEnd": "2026-12-11T18:40:00.0000000Z",
      "avgIceThickness": 28.4,
      "minIceThickness": 25.3,
      "maxIceThickness": 31.8,
      "avgSurfaceTemperature": -1.4,
      "minSurfaceTemperature": -2.9,
      "maxSurfaceTemperature": 0.4,
      "maxSnowAccumulation": 8.7,
      "avgExternalTemperature": -6.2,
      "readingCount": 30,
      "safetyStatus": "Caution"
    },
    {
      "id": "NAC-2026-12-11T18:40:00.0000000Z",
      "location": "NAC",
      "windowEnd": "2026-12-11T18:40:00.0000000Z",
      "avgIceThickness": 26.2,
      "minIceThickness": 22.0,
      "maxIceThickness": 27.9,
      "avgSurfaceTemperature": -0.3,
      "minSurfaceTemperature": -1.0,
      "maxSurfaceTemperature": 1.8,
      "maxSnowAccumulation": 9.1,
      "avgExternalTemperature": -5.9,
      "readingCount": 30,
      "safetyStatus": "Caution"
    }
  ]
}
```

---

## 3. Historical Trend Data (Latest 12 Windows per Location)

### `GET /api/history`

Queries the latest **12** aggregated documents per location (`SELECT TOP 12 ... ORDER BY c.windowEnd DESC`) and reverses each array so readings are sorted **oldest-to-newest** for Chart.js.

Because Azure Stream Analytics outputs 5-minute tumbling windows, 12 windows equal 1 hour of live telemetry while still populating charts if Stream Analytics was paused between test runs.

**Response (`200 OK`):**
```json
{
  "windowCount": 12,
  "generatedAt": "2026-12-11T18:42:10.123Z",
  "history": {
    "Dow's Lake": [
      {
        "id": "Dow's Lake-2026-12-11T17:45:00.0000000Z",
        "location": "Dow's Lake",
        "windowEnd": "2026-12-11T17:45:00.0000000Z",
        "avgIceThickness": 32.8,
        "minIceThickness": 30.4,
        "maxIceThickness": 35.9,
        "avgSurfaceTemperature": -5.4,
        "minSurfaceTemperature": -7.8,
        "maxSurfaceTemperature": -2.7,
        "maxSnowAccumulation": 8.4,
        "avgExternalTemperature": -7.1,
        "readingCount": 30,
        "safetyStatus": "Safe"
      },
      {
        "id": "Dow's Lake-2026-12-11T18:40:00.0000000Z",
        "location": "Dow's Lake",
        "windowEnd": "2026-12-11T18:40:00.0000000Z",
        "avgIceThickness": 32.1,
        "minIceThickness": 30.1,
        "maxIceThickness": 35.6,
        "avgSurfaceTemperature": -5.2,
        "minSurfaceTemperature": -7.9,
        "maxSurfaceTemperature": -3.3,
        "maxSnowAccumulation": 9.9,
        "avgExternalTemperature": -6.8,
        "readingCount": 30,
        "safetyStatus": "Safe"
      }
    ],
    "Fifth Avenue": [
      {
        "id": "Fifth Avenue-2026-12-11T18:40:00.0000000Z",
        "location": "Fifth Avenue",
        "windowEnd": "2026-12-11T18:40:00.0000000Z",
        "avgIceThickness": 28.4,
        "minIceThickness": 25.3,
        "maxIceThickness": 31.8,
        "avgSurfaceTemperature": -1.4,
        "minSurfaceTemperature": -2.9,
        "maxSurfaceTemperature": 0.4,
        "maxSnowAccumulation": 8.7,
        "avgExternalTemperature": -6.2,
        "readingCount": 30,
        "safetyStatus": "Caution"
      }
    ],
    "NAC": [
      {
        "id": "NAC-2026-12-11T18:40:00.0000000Z",
        "location": "NAC",
        "windowEnd": "2026-12-11T18:40:00.0000000Z",
        "avgIceThickness": 26.2,
        "minIceThickness": 22.0,
        "maxIceThickness": 27.9,
        "avgSurfaceTemperature": -0.3,
        "minSurfaceTemperature": -1.0,
        "maxSurfaceTemperature": 1.8,
        "maxSnowAccumulation": 9.1,
        "avgExternalTemperature": -5.9,
        "readingCount": 30,
        "safetyStatus": "Caution"
      }
    ]
  }
}
```

---

## Error Responses

If Cosmos DB credentials are missing or a database query fails, `/api/latest` and `/api/history` return `500 Internal Server Error`:

```json
{
  "error": "Failed to fetch latest sensor readings from Cosmos DB.",
  "details": "Missing COSMOS_ENDPOINT or COSMOS_KEY environment variables."
}
```

---

## Cosmos DB Document Schema Reference

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unique document ID (`"<location>-<timestamp>"`) |
| `location` | `string` | Partition key (`/location`): `"Dow's Lake"`, `"Fifth Avenue"`, or `"NAC"` |
| `windowEnd` | `string` | End of the 5-minute tumbling window in UTC ISO 8601 format |
| `avgIceThickness` | `number` | Average ice thickness (cm) |
| `minIceThickness` | `number` | Minimum ice thickness (cm) |
| `maxIceThickness` | `number` | Maximum ice thickness (cm) |
| `avgSurfaceTemperature` | `number` | Average ice surface temperature (°C) |
| `minSurfaceTemperature` | `number` | Minimum ice surface temperature (°C) |
| `maxSurfaceTemperature` | `number` | Maximum ice surface temperature (°C) |
| `maxSnowAccumulation` | `number` | Maximum snow accumulation (cm) |
| `avgExternalTemperature` | `number` | Average external air temperature (°C) |
| `readingCount` | `number` | Number of raw sensor events aggregated in the 5-minute window |
| `safetyStatus` | `string` | Computed safety classification: `"Safe"`, `"Caution"`, or `"Unsafe"` |
