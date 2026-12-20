"""
Export a compact India-cropped (lat 5..38, lon 66..98, ~180x180) real INSAT-3DR
L1C_SGP snapshot into public/data/real_3rimg_15aug2024.json (< 1.5 MB).

Usage:
    python -m backend.export_snapshot
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Optional

import h5py
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.ingestion import (
    INSAT_CHANNEL_SPECS,
    _decode_attr,
    _get_mercator_params,
    _read_channel_array_calibrated,
    _resolve_bbox_slices,
    mercator_inverse,
)

DEFAULT_SOURCE_H5 = Path(
    r"D:\Projects\@GeoVision\Insat_data\Selected_L1C\3RIMG_15AUG2024_0615_L1C_SGP_V01R00.h5"
)
DEFAULT_OUTPUT_JSON = (
    Path(__file__).resolve().parent.parent / "public" / "data" / "real_3rimg_15aug2024.json"
)
INDIA_BBOX = (5.0, 38.0, 66.0, 98.0)
SNAPSHOT_CHANNELS = ("IMG_VIS", "IMG_SWIR", "IMG_MIR", "IMG_WV", "IMG_TIR1", "IMG_TIR2")


def export_india_snapshot(
    source_h5: Path = DEFAULT_SOURCE_H5,
    output_json: Path = DEFAULT_OUTPUT_JSON,
    bbox: tuple[float, float, float, float] = INDIA_BBOX,
    stride: int = 5,
) -> Path:
    if not source_h5.exists():
        raise FileNotFoundError(f"Source HDF5 file not found: {source_h5}")

    with h5py.File(source_h5, "r") as h5f:
        merc = _get_mercator_params(h5f)
        if merc is None:
            raise ValueError("Expected Mercator Projection_Information in L1C_SGP file")

        row_sl, col_sl = _resolve_bbox_slices(h5f, stride=stride, bbox=bbox)
        x_sub = h5f["X"][col_sl]
        y_sub = h5f["Y"][row_sl]
        lat_axis, _ = mercator_inverse(np.zeros_like(y_sub), y_sub, merc)
        _, lon_axis = mercator_inverse(x_sub, np.zeros_like(x_sub), merc)

        channels_out: dict[str, dict] = {}
        shape_2d: Optional[list[int]] = None

        for ch in SNAPSHOT_CHANNELS:
            grid, units = _read_channel_array_calibrated(
                h5f, ch, row_sl, col_sl, apply_calibration=True
            )
            if shape_2d is None:
                shape_2d = [int(grid.shape[0]), int(grid.shape[1])]

            finite = grid[np.isfinite(grid)]
            valid_count = int(finite.size)
            total_count = int(grid.size)
            decimals = 2 if ch == "IMG_SWIR" else 1

            grid_list = np.where(
                np.isfinite(grid), np.round(grid, decimals), None
            ).tolist()

            dset = h5f[ch]
            spec = INSAT_CHANNEL_SPECS.get(ch)
            wl = float(
                _decode_attr(
                    dset.attrs.get(
                        "central_wavelength",
                        spec.central_wavelength_um if spec else 0.0,
                    )
                )
            )

            stats = None
            if valid_count > 0:
                stats = {
                    "min": round(float(np.min(finite)), 2),
                    "max": round(float(np.max(finite)), 2),
                    "mean": round(float(np.mean(finite)), 2),
                    "std": round(float(np.std(finite)), 2),
                    "p10": round(float(np.percentile(finite, 10)), 2),
                    "p50": round(float(np.percentile(finite, 50)), 2),
                    "p90": round(float(np.percentile(finite, 90)), 2),
                    "valid_pixels": valid_count,
                    "total_pixels": total_count,
                }

            channels_out[ch] = {
                "units": units,
                "wavelength_um": round(wl, 3),
                "stats": stats,
                "grid": grid_list,
            }

        payload = {
            "metadata": {
                "id": source_h5.stem,
                "filename": source_h5.name,
                "satellite": str(_decode_attr(h5f.attrs.get("Satellite_Name", "INSAT-3DR"))),
                "sensor": str(_decode_attr(h5f.attrs.get("Sensor_Name", "IMAGER"))),
                "processing_level": str(_decode_attr(h5f.attrs.get("Processing_Level", "L1C"))),
                "projection": "mercator",
                "acquisition_start_time": str(
                    _decode_attr(h5f.attrs.get("Acquisition_Start_Time", ""))
                ),
                "bbox": {
                    "min_lat": bbox[0],
                    "max_lat": bbox[1],
                    "min_lon": bbox[2],
                    "max_lon": bbox[3],
                },
                "stride": stride,
                "shape": shape_2d or [0, 0],
                "lat_1d": np.round(lat_axis, 3).tolist(),
                "lon_1d": np.round(lon_axis, 3).tolist(),
            },
            "channels": channels_out,
        }

    output_json.parent.mkdir(parents=True, exist_ok=True)
    with output_json.open("w", encoding="utf-8") as fh:
        json.dump(payload, fh, separators=(",", ":"))

    return output_json


if __name__ == "__main__":
    out = export_india_snapshot()
    size_kb = out.stat().st_size / 1024.0
    print(f"Exported {out} ({size_kb:.1f} KB)")
