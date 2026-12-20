"""
FastAPI Service for Real INSAT-3D / 3DR HDF5 & NetCDF4 Data Inspection.

Run from backend/:
    uvicorn main:app --reload --port 8000
Or from repository root:
    uvicorn backend.main:app --reload --port 8000
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware

# Support running both as `uvicorn main:app` (inside backend/) and `uvicorn backend.main:app` (from root)
if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from backend.ingestion import (  # type: ignore
        DatasetRegistry,
        compute_stats,
        get_metadata,
        inspect_pixel,
        read_channel_slice,
        render_slice_png,
    )
else:
    from .ingestion import (
        DatasetRegistry,
        compute_stats,
        get_metadata,
        inspect_pixel,
        read_channel_slice,
        render_slice_png,
    )

app = FastAPI(
    title="INSAT-3D/3DR Real Data Backend",
    description="Chunked HDF5/NetCDF4 ingestion, Planck calibration, and pixel telemetry API for Rain from Orbit.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

registry = DatasetRegistry()


def _resolve_or_404(dataset_id: str) -> Path:
    try:
        return registry.resolve(dataset_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/health")
def health() -> dict:
    datasets = registry.list_datasets()
    return {
        "status": "ok",
        "service": "insat-3d-backend",
        "datasets_available": len(datasets),
    }


@app.get("/api/datasets")
def list_datasets() -> dict:
    return {"datasets": registry.list_datasets()}


@app.get("/api/dataset/{dataset_id}/metadata")
def dataset_metadata(dataset_id: str) -> dict:
    path = _resolve_or_404(dataset_id)
    return get_metadata(path, dataset_id)


@app.get("/api/dataset/{dataset_id}/slice")
def dataset_slice(
    dataset_id: str,
    channel: str = Query("IMG_TIR1", description="Channel or product name (e.g. IMG_TIR1, IMG_VIS, HEM_RainRate)"),
    stride: int = Query(4, ge=1, le=64, description="Spatial downsampling stride"),
    format: Literal["json", "png"] = Query("json", description="Output format: json grid or png image tile"),
    cmap: Literal["thermal", "rain", "vis"] = Query("thermal", description="Colormap for PNG rendering"),
    calibrated: bool = Query(True, description="Apply LUT / Planck calibration and fill-value masking"),
    min_lat: Optional[float] = Query(None, ge=-90.0, le=90.0, description="Optional bounding box min latitude"),
    max_lat: Optional[float] = Query(None, ge=-90.0, le=90.0, description="Optional bounding box max latitude"),
    min_lon: Optional[float] = Query(None, ge=-180.0, le=360.0, description="Optional bounding box min longitude"),
    max_lon: Optional[float] = Query(None, ge=-180.0, le=360.0, description="Optional bounding box max longitude"),
):
    path = _resolve_or_404(dataset_id)
    bbox = (
        (min_lat, max_lat, min_lon, max_lon)
        if None not in (min_lat, max_lat, min_lon, max_lon)
        else None
    )
    try:
        if format == "png":
            png_bytes = render_slice_png(path, channel=channel, stride=stride, cmap=cmap, bbox=bbox)
            return Response(content=png_bytes, media_type="image/png")
        return read_channel_slice(
            path, channel=channel, stride=stride, apply_calibration=calibrated, bbox=bbox
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/dataset/{dataset_id}/pixel")
def dataset_pixel(
    dataset_id: str,
    lat: float = Query(..., ge=-90.0, le=90.0, description="Target latitude in degrees North"),
    lon: float = Query(..., ge=-180.0, le=360.0, description="Target longitude in degrees East"),
) -> dict:
    path = _resolve_or_404(dataset_id)
    try:
        return inspect_pixel(path, lat=lat, lon=lon)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/dataset/{dataset_id}/stats")
def dataset_stats(
    dataset_id: str,
    channel: str = Query("IMG_TIR1", description="Channel or product name"),
    bins: int = Query(20, ge=5, le=64, description="Number of histogram bins"),
    stride: int = Query(2, ge=1, le=32, description="Chunk sampling stride"),
) -> dict:
    path = _resolve_or_404(dataset_id)
    try:
        return compute_stats(path, channel=channel, bins=bins, sample_stride=stride)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
