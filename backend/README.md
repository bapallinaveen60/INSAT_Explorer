# INSAT-3D/3DR Real Data Backend (FastAPI)

Modular Python/FastAPI service for chunked HDF5/NetCDF4 ingestion, radiometric calibration, `-999.0` fill-value masking, and single-pixel telemetry for **Rain from Orbit**.

## Setup

```bash
cd backend
python -m venv .venv
# On Windows:
.venv\Scripts\activate
# On macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

## Run the API Server

From inside `backend/`:

```bash
uvicorn main:app --reload --port 8000
```

Or from the repository root:

```bash
uvicorn backend.main:app --reload --port 8000
```

On startup, if `backend/data/` is empty, the service automatically generates a realistic chunked sample INSAT-3D Level-1B/2B HDF5 granule (`3DIMG_08NOV2026_0900_L1B_L2B_SAMPLE.h5`) containing a Bay of Bengal tropical cyclone, calibration LUTs, `-999.0` fill values, and quality bitmasks.

To inspect your own MOSDAC `.h5` or `.nc` granules, place them in `backend/data/` or set `INSAT_DATA_DIR=/path/to/granules`.

## Endpoints

- `GET /health` — Service health & dataset count
- `GET /api/datasets` — List available HDF5/NetCDF4 granules
- `GET /api/dataset/{id}/metadata` — Channel dimensions, chunk sizes, attributes, and geolocation bounds
- `GET /api/dataset/{id}/slice?channel=IMG_TIR1&stride=4&format=json|png` — Downsampled 2D calibrated grid or RGBA PNG tile
- `GET /api/dataset/{id}/pixel?lat=16.5&lon=86.5` — Nearest-pixel calibrated telemetry across all channels + decoded quality flags
- `GET /api/dataset/{id}/stats?channel=HEM_RainRate&bins=20` — Masked summary statistics and histogram

## Run Tests

From the repository root:

```bash
pytest backend/tests/test_backend.py -v
```
