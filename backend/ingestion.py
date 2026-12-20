"""
Chunked INSAT-3D / 3DR HDF5 & NetCDF4 Ingestion Engine.

Reads metadata, geolocation bounds, downsampled 2D channel slices, histograms,
and single-pixel telemetry using chunk-aware strided/windowed HDF5 indexing so
multi-GB Level-1B / Level-2B granules never need to be loaded fully into RAM.

Also includes a realistic synthetic INSAT-3D granule generator for testing and
educational demos when real MOSDAC files are not mounted.
"""

from __future__ import annotations

import io
import math
import os
from pathlib import Path
from typing import Any, Optional

import h5py
import numpy as np
from PIL import Image

from .calibration import (
    DEFAULT_FILL_VALUES,
    INSAT_CHANNEL_SPECS,
    active_flag_names,
    apply_lut_calibration,
    decode_quality_flags,
    dn_to_radiance,
    mask_fill_values,
    radiance_to_reflectance,
    radiance_wn_to_tb,
)

# Optional xarray / netCDF4 support when installed
try:
    import xarray as xr  # type: ignore

    HAS_XARRAY = True
except ImportError:
    xr = None  # type: ignore
    HAS_XARRAY = False

try:
    import netCDF4  # type: ignore

    HAS_NETCDF4 = True
except ImportError:
    netCDF4 = None  # type: ignore
    HAS_NETCDF4 = False


SUPPORTED_EXTENSIONS = (".h5", ".hdf5", ".nc", ".nc4")
DEFAULT_DATA_DIR = Path(__file__).resolve().parent / "data"
REAL_INSAT_DATA_DIR = Path(r"D:\Projects\@GeoVision\Insat_data\Selected_L1C")
SAMPLE_FILENAME = "3DIMG_08NOV2026_0900_L1B_L2B_SAMPLE.h5"

# Channels exposed as inspectable 2D grids
DATA_CHANNEL_CANDIDATES = (
    "IMG_TIR1",
    "IMG_TIR2",
    "IMG_WV",
    "IMG_MIR",
    "IMG_VIS",
    "IMG_SWIR",
    "HEM_RainRate",
    "GPI_RainRate",
    "IMSRA_RainRate",
)

# Root-level 1024-entry LUTs used in MOSDAC L1C_SGP HDF5 files
L1C_LUT_MAP: dict[str, tuple[str, str]] = {
    "IMG_TIR1": ("IMG_TIR1_TEMP", "K"),
    "IMG_TIR2": ("IMG_TIR2_TEMP", "K"),
    "IMG_WV": ("IMG_WV_TEMP", "K"),
    "IMG_MIR": ("IMG_MIR_TEMP", "K"),
    "IMG_VIS": ("IMG_VIS_ALBEDO", "%"),
    "IMG_SWIR": ("IMG_SWIR_RADIANCE", "mW.cm-2.sr-1.micron-1"),
}


def _decode_attr(val: Any) -> Any:
    if isinstance(val, bytes):
        return val.decode("utf-8", errors="replace")
    if isinstance(val, np.ndarray):
        if val.size == 1:
            return _decode_attr(val.item())
        return [_decode_attr(v) for v in val.tolist()]
    if isinstance(val, (np.floating, np.integer)):
        return val.item()
    return val


def _find_dataset(h5f: h5py.File, candidates: tuple[str, ...]) -> Optional[str]:
    for name in candidates:
        if name in h5f and isinstance(h5f[name], h5py.Dataset):
            return name
    return None


def _get_lat_lon_names(h5f: h5py.File) -> tuple[Optional[str], Optional[str]]:
    lat_name = _find_dataset(h5f, ("Latitude", "latitude", "lat", "LAT"))
    lon_name = _find_dataset(h5f, ("Longitude", "longitude", "lon", "LON"))
    return lat_name, lon_name


def _get_fill_value(dset: h5py.Dataset) -> float:
    for key in ("_FillValue", "missing_value", "fill_value"):
        if key in dset.attrs:
            val = _decode_attr(dset.attrs[key])
            if isinstance(val, (int, float)):
                return float(val)
    return -999.0


def _get_mercator_params(h5f: h5py.File) -> Optional[dict[str, float]]:
    """Extract CF Mercator projection parameters from Projection_Information if present."""
    if "Projection_Information" not in h5f or "X" not in h5f or "Y" not in h5f:
        return None
    proj = h5f["Projection_Information"]
    grid_name = str(_decode_attr(proj.attrs.get("grid_mapping_name", ""))).strip().lower()
    if grid_name != "mercator":
        return None
    return {
        "a": float(_decode_attr(proj.attrs.get("semi_major_axis", 6378137.0))),
        "b": float(_decode_attr(proj.attrs.get("semi_minor_axis", 6356752.3142))),
        "lon0": float(_decode_attr(proj.attrs.get("longitude_of_projection_origin", 75.0))),
        "lat_ts": float(_decode_attr(proj.attrs.get("standard_parallel", 0.0))),
        "fe": float(_decode_attr(proj.attrs.get("false_easting", 0.0))),
        "fn": float(_decode_attr(proj.attrs.get("false_northing", 0.0))),
    }


def mercator_forward(lat_deg: Any, lon_deg: Any, params: dict[str, float]) -> tuple[Any, Any]:
    """Convert geographic (lat, lon) in degrees to ellipsoidal Mercator (X, Y) in meters."""
    a = params["a"]
    b = params["b"]
    e = math.sqrt(max(0.0, 1.0 - (b * b) / (a * a)))
    lat_ts = math.radians(params["lat_ts"])
    k0 = math.cos(lat_ts) / math.sqrt(1.0 - (e * math.sin(lat_ts)) ** 2) if lat_ts != 0.0 else 1.0

    lat_r = np.deg2rad(np.clip(lat_deg, -89.9, 89.9))
    lon_r = np.deg2rad(lon_deg)
    lon0_r = math.radians(params["lon0"])

    sin_lat = np.sin(lat_r)
    con = ((1.0 - e * sin_lat) / (1.0 + e * sin_lat)) ** (0.5 * e)
    x = params["fe"] + a * k0 * (lon_r - lon0_r)
    y = params["fn"] + a * k0 * np.log(np.tan(math.pi / 4.0 + 0.5 * lat_r) * con)
    return x, y


def mercator_inverse(x: Any, y: Any, params: dict[str, float]) -> tuple[Any, Any]:
    """Convert ellipsoidal Mercator (X, Y) in meters to geographic (lat, lon) in degrees."""
    a = params["a"]
    b = params["b"]
    e = math.sqrt(max(0.0, 1.0 - (b * b) / (a * a)))
    lat_ts = math.radians(params["lat_ts"])
    k0 = math.cos(lat_ts) / math.sqrt(1.0 - (e * math.sin(lat_ts)) ** 2) if lat_ts != 0.0 else 1.0

    lon0_r = math.radians(params["lon0"])
    lon_r = lon0_r + (np.asarray(x, dtype=np.float64) - params["fe"]) / (a * k0)

    t = np.exp(-(np.asarray(y, dtype=np.float64) - params["fn"]) / (a * k0))
    phi = (math.pi / 2.0) - 2.0 * np.arctan(t)
    for _ in range(7):
        sin_phi = np.sin(phi)
        con = ((1.0 - e * sin_phi) / (1.0 + e * sin_phi)) ** (0.5 * e)
        phi = (math.pi / 2.0) - 2.0 * np.arctan(t * con)

    return np.rad2deg(phi), np.rad2deg(lon_r)


def _is_2d_or_3d_channel(obj: Any) -> bool:
    return isinstance(obj, h5py.Dataset) and (obj.ndim == 2 or (obj.ndim == 3 and obj.shape[0] == 1))


def _read_raw_slice(dset: h5py.Dataset, row_slice: slice, col_slice: slice) -> np.ndarray:
    if dset.ndim == 3 and dset.shape[0] == 1:
        return dset[0, row_slice, col_slice]
    return dset[row_slice, col_slice]


def _resolve_bbox_slices(
    h5f: h5py.File,
    stride: int,
    bbox: Optional[tuple[float, float, float, float]],
) -> tuple[slice, slice]:
    """Resolve (row_slice, col_slice) for an optional (min_lat, max_lat, min_lon, max_lon) bbox."""
    if bbox is None:
        return slice(None, None, stride), slice(None, None, stride)

    min_lat, max_lat, min_lon, max_lon = bbox
    merc = _get_mercator_params(h5f)
    if merc is not None:
        x_arr = h5f["X"][:]
        y_arr = h5f["Y"][:]
        x0, y0 = mercator_forward(min_lat, min_lon, merc)
        x1, y1 = mercator_forward(max_lat, max_lon, merc)
        col_idx = np.where((x_arr >= min(x0, x1)) & (x_arr <= max(x0, x1)))[0]
        row_idx = np.where((y_arr >= min(y0, y1)) & (y_arr <= max(y0, y1)))[0]
        if row_idx.size > 0 and col_idx.size > 0:
            return (
                slice(int(row_idx[0]), int(row_idx[-1]) + 1, stride),
                slice(int(col_idx[0]), int(col_idx[-1]) + 1, stride),
            )
        return slice(None, None, stride), slice(None, None, stride)

    lat_name, lon_name = _get_lat_lon_names(h5f)
    if lat_name and lon_name and h5f[lat_name].ndim == 2:
        lat_arr = mask_fill_values(h5f[lat_name][:])
        lon_arr = mask_fill_values(h5f[lon_name][:])
        mask = (
            np.isfinite(lat_arr)
            & np.isfinite(lon_arr)
            & (lat_arr >= min_lat)
            & (lat_arr <= max_lat)
            & (lon_arr >= min_lon)
            & (lon_arr <= max_lon)
        )
        rows, cols = np.where(mask)
        if rows.size > 0 and cols.size > 0:
            return (
                slice(int(rows.min()), int(rows.max()) + 1, stride),
                slice(int(cols.min()), int(cols.max()) + 1, stride),
            )

    return slice(None, None, stride), slice(None, None, stride)


def _read_channel_array_calibrated(
    h5f: h5py.File,
    channel: str,
    row_slice: slice,
    col_slice: slice,
    apply_calibration: bool = True,
) -> tuple[np.ndarray, str]:
    """
    Read only the requested [row_slice, col_slice] from HDF5 without loading
    the full dataset, mask fill values, and apply LUT or Planck calibration.
    """
    if channel not in h5f or not _is_2d_or_3d_channel(h5f[channel]):
        raise KeyError(f"Channel '{channel}' not found in dataset")

    dset = h5f[channel]
    raw = _read_raw_slice(dset, row_slice, col_slice)
    fill_val = _get_fill_value(dset)
    fill_values = tuple({fill_val, *DEFAULT_FILL_VALUES})
    units = str(_decode_attr(dset.attrs.get("units", "")))

    if not apply_calibration:
        arr = mask_fill_values(raw, fill_values=fill_values)
        return arr, units or "raw"

    # Check if dataset has an associated MOSDAC LUT in CALIBRATION/ (L1B/sample)
    lut_map = {
        "IMG_TIR1": "CALIBRATION/TIR1_TEMP_LUT",
        "IMG_TIR2": "CALIBRATION/TIR2_TEMP_LUT",
        "IMG_WV": "CALIBRATION/WV_TEMP_LUT",
        "IMG_MIR": "CALIBRATION/MIR_TEMP_LUT",
        "IMG_VIS": "CALIBRATION/VIS_ALBEDO_LUT",
        "IMG_SWIR": "CALIBRATION/SWIR_ALBEDO_LUT",
    }

    min_dn_arg: Optional[int] = 0 if fill_val == 0 else None
    sat_dn_arg: Optional[int] = 1023 if fill_val == 1023 else None

    if channel in lut_map and lut_map[channel] in h5f:
        lut_dset = h5f[lut_map[channel]]
        lut = lut_dset[:]
        lut_fills = tuple({*fill_values, _get_fill_value(lut_dset), 999.0})
        calibrated = apply_lut_calibration(
            raw, lut, saturated_dn=sat_dn_arg, min_dn=min_dn_arg, fill_values=lut_fills
        )
        default_unit = "%" if channel in ("IMG_VIS", "IMG_SWIR") else "K"
        return calibrated, units or default_unit

    # Check root-level MOSDAC L1C_SGP LUTs (e.g., IMG_TIR1_TEMP, IMG_VIS_ALBEDO, IMG_SWIR_RADIANCE)
    if channel in L1C_LUT_MAP:
        lut_name, default_unit = L1C_LUT_MAP[channel]
        if lut_name in h5f and isinstance(h5f[lut_name], h5py.Dataset):
            lut_dset = h5f[lut_name]
            lut = lut_dset[:]
            lut_fills = tuple({*fill_values, _get_fill_value(lut_dset), 999.0})
            lut_units = str(_decode_attr(lut_dset.attrs.get("units", default_unit)))
            calibrated = apply_lut_calibration(
                raw, lut, saturated_dn=sat_dn_arg, min_dn=min_dn_arg, fill_values=lut_fills
            )
            return calibrated, units or lut_units or default_unit

    # Fallback: linear gain/offset + Planck inverse for thermal channels
    if channel in INSAT_CHANNEL_SPECS and np.issubdtype(dset.dtype, np.integer):
        spec = INSAT_CHANNEL_SPECS[channel]
        gain = float(_decode_attr(dset.attrs.get("scale_factor", spec.gain)))
        offset = float(_decode_attr(dset.attrs.get("add_offset", spec.offset)))
        rad = dn_to_radiance(raw, gain=gain, offset=offset, saturated_dn=1023, min_dn=0)
        if spec.band_type == "thermal":
            tb = radiance_wn_to_tb(rad, spec.central_wavenumber_cm1)
            return tb, "K"
        refl = radiance_to_reflectance(rad, esun_wm2_um=spec.esun_wm2_um or 1550.0)
        return refl, "%"

    # Physical product (e.g., HEM_RainRate) already in physical units
    arr = mask_fill_values(
        raw,
        fill_values=fill_values,
        mask_negative=("Rain" in channel),
    )
    return arr, units or ("mm/h" if "Rain" in channel else "units")


def compute_geobounds(h5f: h5py.File, sample_stride: int = 8) -> dict[str, Optional[float]]:
    """
    Estimate geolocation bounds using strided subsample reads (or Mercator X/Y
    axes for L1C_SGP) so multi-GB arrays are never fully materialized in memory.
    """
    lat_name, lon_name = _get_lat_lon_names(h5f)
    if not lat_name or not lon_name:
        merc = _get_mercator_params(h5f)
        if merc is not None:
            x_arr = h5f["X"][:]
            y_arr = h5f["Y"][:]
            lat_vals, _ = mercator_inverse(np.full_like(y_arr, x_arr[0]), y_arr, merc)
            _, lon_vals = mercator_inverse(x_arr, np.full_like(x_arr, y_arr[0]), merc)
            return {
                "min_lat": round(float(np.min(lat_vals)), 4),
                "max_lat": round(float(np.max(lat_vals)), 4),
                "min_lon": round(float(np.min(lon_vals)), 4),
                "max_lon": round(float(np.max(lon_vals)), 4),
            }
        return {"min_lat": None, "max_lat": None, "min_lon": None, "max_lon": None}

    lat_dset = h5f[lat_name]
    lon_dset = h5f[lon_name]

    if lat_dset.ndim == 2:
        step_r = max(1, min(sample_stride, lat_dset.shape[0] // 16 or 1))
        step_c = max(1, min(sample_stride, lat_dset.shape[1] // 16 or 1))
        lat_sub = mask_fill_values(lat_dset[::step_r, ::step_c], fill_values=(_get_fill_value(lat_dset), *DEFAULT_FILL_VALUES))
        lon_sub = mask_fill_values(lon_dset[::step_r, ::step_c], fill_values=(_get_fill_value(lon_dset), *DEFAULT_FILL_VALUES))
    else:
        lat_sub = mask_fill_values(lat_dset[:], fill_values=(_get_fill_value(lat_dset), *DEFAULT_FILL_VALUES))
        lon_sub = mask_fill_values(lon_dset[:], fill_values=(_get_fill_value(lon_dset), *DEFAULT_FILL_VALUES))

    lat_valid = lat_sub[np.isfinite(lat_sub) & (lat_sub >= -90.0) & (lat_sub <= 90.0)]
    lon_valid = lon_sub[np.isfinite(lon_sub) & (lon_sub >= -180.0) & (lon_sub <= 360.0)]

    if lat_valid.size == 0 or lon_valid.size == 0:
        return {"min_lat": None, "max_lat": None, "min_lon": None, "max_lon": None}

    return {
        "min_lat": round(float(np.min(lat_valid)), 4),
        "max_lat": round(float(np.max(lat_valid)), 4),
        "min_lon": round(float(np.min(lon_valid)), 4),
        "max_lon": round(float(np.max(lon_valid)), 4),
    }


def get_metadata(dataset_path: Path, dataset_id: str) -> dict[str, Any]:
    """Read HDF5/NetCDF4 structural metadata and geolocation bounds."""
    with h5py.File(dataset_path, "r") as h5f:
        global_attrs = {k: _decode_attr(v) for k, v in h5f.attrs.items()}
        channels: list[dict[str, Any]] = []
        shape_2d: Optional[list[int]] = None

        for name in h5f.keys():
            obj = h5f[name]
            if _is_2d_or_3d_channel(obj) and name in DATA_CHANNEL_CANDIDATES:
                h_dim, w_dim = int(obj.shape[-2]), int(obj.shape[-1])
                if shape_2d is None:
                    shape_2d = [h_dim, w_dim]
                spec = INSAT_CHANNEL_SPECS.get(name)
                ch_units = str(_decode_attr(obj.attrs.get("units", "")))
                if not ch_units and name in L1C_LUT_MAP and L1C_LUT_MAP[name][0] in h5f:
                    lut_obj = h5f[L1C_LUT_MAP[name][0]]
                    ch_units = str(_decode_attr(lut_obj.attrs.get("units", L1C_LUT_MAP[name][1])))
                if not ch_units:
                    ch_units = spec.units if spec else ""
                wl_raw = obj.attrs.get(
                    "central_wavelength_um",
                    obj.attrs.get("central_wavelength", spec.central_wavelength_um if spec else 0.0),
                )
                channels.append(
                    {
                        "name": name,
                        "shape": [h_dim, w_dim],
                        "chunks": list(obj.chunks) if obj.chunks else None,
                        "dtype": str(obj.dtype),
                        "units": ch_units,
                        "long_name": str(_decode_attr(obj.attrs.get("long_name", name))),
                        "wavelength_um": round(float(_decode_attr(wl_raw)), 4),
                        "fill_value": _get_fill_value(obj),
                    }
                )

        merc = _get_mercator_params(h5f)
        bounds = compute_geobounds(h5f)
        return {
            "id": dataset_id,
            "filename": dataset_path.name,
            "file_size_bytes": dataset_path.stat().st_size,
            "is_sample": "SAMPLE" in dataset_path.name.upper(),
            "projection": "mercator" if merc is not None else "swath_latlon",
            "dimensions": shape_2d or [0, 0],
            "bounds": bounds,
            "channels": channels,
            "global_attributes": global_attrs,
            "reader_backend": "h5py" + ("+xarray" if HAS_XARRAY else ""),
        }


def read_channel_slice(
    dataset_path: Path,
    channel: str,
    stride: int = 4,
    apply_calibration: bool = True,
    bbox: Optional[tuple[float, float, float, float]] = None,
) -> dict[str, Any]:
    """
    Read a downsampled 2D grid slice directly from HDF5 chunks, optionally
    cropped to a (min_lat, max_lat, min_lon, max_lon) bounding box.
    """
    stride = max(1, min(int(stride), 64))
    with h5py.File(dataset_path, "r") as h5f:
        row_sl, col_sl = _resolve_bbox_slices(h5f, stride, bbox)
        grid, units = _read_channel_array_calibrated(
            h5f, channel, row_sl, col_sl, apply_calibration=apply_calibration
        )
        lat_name, lon_name = _get_lat_lon_names(h5f)
        lat_vals = None
        lon_vals = None
        lat_1d = None
        lon_1d = None
        if lat_name and lon_name and h5f[lat_name].ndim == 2:
            lat_sub = mask_fill_values(h5f[lat_name][row_sl, col_sl])
            lon_sub = mask_fill_values(h5f[lon_name][row_sl, col_sl])
            lat_vals = np.where(np.isfinite(lat_sub), np.round(lat_sub, 3), None).tolist()
            lon_vals = np.where(np.isfinite(lon_sub), np.round(lon_sub, 3), None).tolist()
        else:
            merc = _get_mercator_params(h5f)
            if merc is not None:
                x_sub = h5f["X"][col_sl]
                y_sub = h5f["Y"][row_sl]
                lat_axis, _ = mercator_inverse(np.zeros_like(y_sub), y_sub, merc)
                _, lon_axis = mercator_inverse(x_sub, np.zeros_like(x_sub), merc)
                lat_1d = np.round(lat_axis, 3).tolist()
                lon_1d = np.round(lon_axis, 3).tolist()
                lon_grid, lat_grid = np.meshgrid(lon_axis, lat_axis)
                lat_vals = np.round(lat_grid, 3).tolist()
                lon_vals = np.round(lon_grid, 3).tolist()

        finite = grid[np.isfinite(grid)]
        valid_count = int(finite.size)
        total_count = int(grid.size)

        # Replace NaNs with None for clean JSON serialization
        grid_json = np.where(np.isfinite(grid), np.round(grid, 3), None).tolist()

        return {
            "channel": channel,
            "stride": stride,
            "shape": [int(grid.shape[0]), int(grid.shape[1])],
            "units": units,
            "valid_pixels": valid_count,
            "total_pixels": total_count,
            "min": round(float(np.min(finite)), 3) if valid_count > 0 else None,
            "max": round(float(np.max(finite)), 3) if valid_count > 0 else None,
            "grid": grid_json,
            "lat": lat_vals,
            "lon": lon_vals,
            "lat_1d": lat_1d,
            "lon_1d": lon_1d,
        }


def render_slice_png(
    dataset_path: Path,
    channel: str,
    stride: int = 2,
    cmap: str = "thermal",
    bbox: Optional[tuple[float, float, float, float]] = None,
) -> bytes:
    """
    Render a downsampled 2D channel slice into an RGBA PNG image in memory.
    NaN/missing pixels are rendered transparent.
    """
    stride = max(1, min(int(stride), 32))
    with h5py.File(dataset_path, "r") as h5f:
        row_sl, col_sl = _resolve_bbox_slices(h5f, stride, bbox)
        grid, _ = _read_channel_array_calibrated(
            h5f, channel, row_sl, col_sl, apply_calibration=True
        )

    finite = np.isfinite(grid)
    h, w = grid.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)

    if np.any(finite):
        vmin = float(np.nanpercentile(grid, 2))
        vmax = float(np.nanpercentile(grid, 98))
        if vmax <= vmin:
            vmax = vmin + 1.0
        norm = np.clip((grid - vmin) / (vmax - vmin), 0.0, 1.0)

        if cmap == "rain":
            # Blue -> Cyan -> Yellow -> Red for rainfall
            r = np.clip(2.0 * norm - 0.5, 0.0, 1.0)
            g = np.clip(1.5 - 2.0 * np.abs(norm - 0.5), 0.0, 1.0)
            b = np.clip(1.5 - 2.0 * norm, 0.0, 1.0)
        elif cmap == "vis":
            # Grayscale albedo
            r = g = b = norm
        else:
            # Inverted thermal IR: cold cloud tops (low Tb) = bright white/cyan, warm = dark slate
            inv = 1.0 - norm
            r = np.clip(inv * 1.1, 0.0, 1.0)
            g = np.clip(inv * 0.95 + 0.1 * norm, 0.0, 1.0)
            b = np.clip(0.25 + 0.75 * inv, 0.0, 1.0)

        rgba[finite, 0] = (r[finite] * 255).astype(np.uint8)
        rgba[finite, 1] = (g[finite] * 255).astype(np.uint8)
        rgba[finite, 2] = (b[finite] * 255).astype(np.uint8)
        rgba[finite, 3] = 235

    img = Image.fromarray(rgba, mode="RGBA")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def inspect_pixel(dataset_path: Path, lat: float, lon: float) -> dict[str, Any]:
    """
    Find the nearest pixel to (lat, lon) using either Mercator X/Y projection
    or a coarse-to-fine chunked search on 2D Latitude/Longitude arrays,
    and return calibrated values across all channels plus decoded quality flags.
    """
    with h5py.File(dataset_path, "r") as h5f:
        merc = _get_mercator_params(h5f)
        lat_name, lon_name = _get_lat_lon_names(h5f)

        if merc is not None:
            x_arr = h5f["X"][:]
            y_arr = h5f["Y"][:]
            tx, ty = mercator_forward(lat, lon, merc)
            col = int(np.argmin(np.abs(x_arr - tx)))
            row = int(np.argmin(np.abs(y_arr - ty)))
            actual_lat, actual_lon = mercator_inverse(float(x_arr[col]), float(y_arr[row]), merc)
            actual_lat = float(actual_lat)
            actual_lon = float(actual_lon)
            distance_deg = float(math.hypot(actual_lat - lat, actual_lon - lon))
        elif lat_name and lon_name:
            lat_dset = h5f[lat_name]
            lon_dset = h5f[lon_name]
            n_rows, n_cols = lat_dset.shape

            # Step 1: Coarse strided search
            step_r = max(1, n_rows // 64)
            step_c = max(1, n_cols // 64)
            lat_coarse = mask_fill_values(lat_dset[::step_r, ::step_c])
            lon_coarse = mask_fill_values(lon_dset[::step_r, ::step_c])

            dist_coarse = (lat_coarse - lat) ** 2 + (lon_coarse - lon) ** 2
            if not np.any(np.isfinite(dist_coarse)):
                raise ValueError("No valid geolocation pixels found in dataset")

            cr, cc = np.unravel_index(int(np.nanargmin(dist_coarse)), dist_coarse.shape)
            est_r, est_c = cr * step_r, cc * step_c

            # Step 2: Fine search in a bounded local window around (est_r, est_c)
            r0 = max(0, est_r - step_r - 2)
            r1 = min(n_rows, est_r + step_r + 3)
            c0 = max(0, est_c - step_c - 2)
            c1 = min(n_cols, est_c + step_c + 3)

            lat_win = mask_fill_values(lat_dset[r0:r1, c0:c1])
            lon_win = mask_fill_values(lon_dset[r0:r1, c0:c1])
            dist_win = (lat_win - lat) ** 2 + (lon_win - lon) ** 2

            fr, fc = np.unravel_index(int(np.nanargmin(dist_win)), dist_win.shape)
            row = int(r0 + fr)
            col = int(c0 + fc)

            actual_lat = float(lat_win[fr, fc])
            actual_lon = float(lon_win[fr, fc])
            distance_deg = float(math.sqrt(dist_win[fr, fc]))
        else:
            raise ValueError("Dataset does not contain Latitude/Longitude or Mercator X/Y geolocation")

        # Read single-pixel values across all available channels
        channels_out: dict[str, dict[str, Any]] = {}
        for ch in DATA_CHANNEL_CANDIDATES:
            if ch in h5f and _is_2d_or_3d_channel(h5f[ch]):
                dset = h5f[ch]
                raw_val = dset[0, row, col] if (dset.ndim == 3 and dset.shape[0] == 1) else dset[row, col]
                cal_arr, units = _read_channel_array_calibrated(
                    h5f, ch, slice(row, row + 1), slice(col, col + 1), apply_calibration=True
                )
                cal_val = float(cal_arr[0, 0])
                channels_out[ch] = {
                    "raw": int(raw_val) if np.issubdtype(type(raw_val), np.integer) else round(float(raw_val), 3),
                    "value": round(cal_val, 3) if np.isfinite(cal_val) else None,
                    "units": units,
                    "masked": not bool(np.isfinite(cal_val)),
                }

        quality_info: dict[str, Any] = {"raw_mask": None, "flags": {}, "active": []}
        if "Quality_Flags" in h5f:
            q_val = int(h5f["Quality_Flags"][row, col])
            quality_info = {
                "raw_mask": q_val,
                "flags": decode_quality_flags(q_val),
                "active": active_flag_names(q_val),
            }

        return {
            "requested": {"lat": lat, "lon": lon},
            "matched": {
                "lat": round(actual_lat, 4),
                "lon": round(actual_lon, 4),
                "row": row,
                "col": col,
                "distance_deg": round(distance_deg, 4),
            },
            "channels": channels_out,
            "quality": quality_info,
        }


def compute_stats(
    dataset_path: Path,
    channel: str,
    bins: int = 20,
    sample_stride: int = 2,
) -> dict[str, Any]:
    """
    Compute regional summary statistics and histogram using strided chunk reads
    with -999.0 / _FillValue masking.
    """
    bins = max(5, min(int(bins), 64))
    sample_stride = max(1, min(int(sample_stride), 32))

    with h5py.File(dataset_path, "r") as h5f:
        grid, units = _read_channel_array_calibrated(
            h5f,
            channel,
            slice(None, None, sample_stride),
            slice(None, None, sample_stride),
            apply_calibration=True,
        )

    total_sampled = int(grid.size)
    finite = grid[np.isfinite(grid)]
    valid_count = int(finite.size)
    masked_count = total_sampled - valid_count

    if valid_count == 0:
        return {
            "channel": channel,
            "units": units,
            "sample_stride": sample_stride,
            "total_sampled": total_sampled,
            "valid_count": 0,
            "masked_count": masked_count,
            "stats": None,
            "histogram": [],
        }

    counts, edges = np.histogram(finite, bins=bins)
    histogram = [
        {
            "bin_start": round(float(edges[i]), 3),
            "bin_end": round(float(edges[i + 1]), 3),
            "count": int(counts[i]),
        }
        for i in range(len(counts))
    ]

    return {
        "channel": channel,
        "units": units,
        "sample_stride": sample_stride,
        "total_sampled": total_sampled,
        "valid_count": valid_count,
        "masked_count": masked_count,
        "valid_fraction": round(valid_count / total_sampled, 4),
        "stats": {
            "min": round(float(np.min(finite)), 3),
            "max": round(float(np.max(finite)), 3),
            "mean": round(float(np.mean(finite)), 3),
            "std": round(float(np.std(finite)), 3),
            "p10": round(float(np.percentile(finite, 10)), 3),
            "p50": round(float(np.percentile(finite, 50)), 3),
            "p90": round(float(np.percentile(finite, 90)), 3),
        },
        "histogram": histogram,
    }


def generate_sample_insat_file(
    output_path: Path,
    rows: int = 256,
    cols: int = 256,
) -> Path:
    """
    Generate a realistic, chunked INSAT-3D Level-1B/2B HDF5 granule covering
    India & Bay of Bengal (0..38°N, 60..100°E) with a Bay of Bengal tropical
    cyclone, calibration LUTs, -999.0 fill values, and bitwise quality flags.
    """
    output_path.parent.mkdir(parents=True, exist_ok=True)
    chunk_shape = (min(64, rows), min(64, cols))

    lat_1d = np.linspace(38.0, 0.0, rows, dtype=np.float32)
    lon_1d = np.linspace(60.0, 100.0, cols, dtype=np.float32)
    lon_grid, lat_grid = np.meshgrid(lon_1d, lat_1d)

    # Tropical cyclone centered over Bay of Bengal (16.5 N, 86.5 E)
    cy_lat, cy_lon = 16.5, 86.5
    r_deg = np.sqrt((lat_grid - cy_lat) ** 2 + (lon_grid - cy_lon) ** 2)
    theta = np.arctan2(lat_grid - cy_lat, lon_grid - cy_lon)

    # Spiral rainband modulation
    spiral = 0.5 + 0.5 * np.cos(3.0 * theta - 1.4 * r_deg)
    eyewall = np.exp(-((r_deg - 1.4) ** 2) / 1.8)
    outer_conv = np.exp(-(r_deg ** 2) / 28.0) * (0.45 + 0.55 * spiral)
    cloud_intensity = np.clip(0.95 * eyewall + 0.75 * outer_conv, 0.0, 1.0)

    # Land mask approximation (Indian peninsula + Himalayan north)
    is_land = (
        (lat_grid > 22.0)
        | ((lon_grid < 80.5) & (lat_grid > 8.5) & (lon_grid > 68.5))
        | ((lon_grid >= 80.5) & (lat_grid > 16.0 + 0.6 * (lon_grid - 80.5)))
    )

    # Physical Brightness Temperature TIR1 (10.8 um): 195 K in cold eyewall, ~298 K clear
    surface_tb = np.where(is_land, 304.0 - 0.35 * (lat_grid - 15.0), 299.0 - 0.1 * lat_grid)
    tir1_tb = surface_tb - cloud_intensity * 105.0
    tir1_tb = np.clip(tir1_tb, 190.0, 320.0)

    # TIR2 (12.0 um): slightly cooler by ~1.5 K over humid ocean (split-window signal)
    tir2_tb = tir1_tb - np.where(is_land, 0.8, 1.8) * (1.0 - 0.5 * cloud_intensity)
    tir2_tb = np.clip(tir2_tb, 188.0, 320.0)

    # WV (6.8 um): 215-255 K
    wv_tb = np.clip(252.0 - cloud_intensity * 55.0 - 0.25 * np.abs(lat_grid - 15.0), 195.0, 265.0)

    # MIR (3.9 um): daytime solar + thermal ~ 220-315 K
    mir_tb = np.clip(tir1_tb + np.where(cloud_intensity > 0.3, 14.0, 6.0), 205.0, 325.0)

    # VIS Albedo (%): 8% ocean, 22% land, up to 92% thick cyclone cloud
    vis_pct = np.where(is_land, 22.0, 8.0) + cloud_intensity * 78.0
    vis_pct = np.clip(vis_pct, 2.0, 98.0)

    # HEM Rainfall (mm/h): -999.0 for clear sky, up to 48 mm/h in eyewall
    rain_rate = np.full((rows, cols), -999.0, dtype=np.float32)
    rain_mask = cloud_intensity > 0.28
    rain_rate[rain_mask] = np.round(48.0 * (cloud_intensity[rain_mask] ** 2.2), 2).astype(np.float32)

    # Build 1024-entry MOSDAC-style LUTs (count 0..1023)
    counts = np.arange(1024, dtype=np.float32)
    tir_lut = np.linspace(330.0, 180.0, 1024, dtype=np.float32)  # Inverted count -> Tb (standard IR)
    wv_lut = np.linspace(275.0, 185.0, 1024, dtype=np.float32)
    vis_lut = np.linspace(0.0, 100.0, 1024, dtype=np.float32)

    def _to_dn(val: np.ndarray, lut: np.ndarray) -> np.ndarray:
        if lut[0] > lut[-1]:
            dn = np.interp(val, lut[::-1], counts[::-1])
        else:
            dn = np.interp(val, lut, counts)
        return np.clip(np.round(dn), 1, 1022).astype(np.uint16)

    tir1_dn = _to_dn(tir1_tb, tir_lut)
    tir2_dn = _to_dn(tir2_tb, tir_lut)
    wv_dn = _to_dn(wv_tb, wv_lut)
    mir_dn = _to_dn(mir_tb, tir_lut)
    vis_dn = _to_dn(vis_pct, vis_lut)

    # Inject realistic space corner / saturation edge cases (-999.0 & DN=1023)
    lat_grid[:4, :4] = -999.0
    lon_grid[:4, :4] = -999.0
    tir1_dn[:4, :4] = 1023
    vis_dn[:4, :4] = 0

    # Bitwise Quality Flags
    qflags = np.full((rows, cols), 0x01, dtype=np.uint8)  # bit 0: valid
    qflags[cloud_intensity > 0.25] |= 0x02  # bit 1: cloud
    qflags[is_land] |= 0x04  # bit 2: land
    qflags[:4, :4] = 0x20  # bit 5: saturation, bit 0 cleared

    with h5py.File(output_path, "w") as h5f:
        h5f.attrs["title"] = "INSAT-3D Educational Sample Granule (Bay of Bengal Cyclone)"
        h5f.attrs["satellite"] = "INSAT-3D"
        h5f.attrs["sensor"] = "IMAGER (VHRR)"
        h5f.attrs["processing_level"] = "L1B/L2B Educational Sample"
        h5f.attrs["acquisition_time_utc"] = "2026-11-08T09:00:00Z"
        h5f.attrs["conventions"] = "CF-1.8 / MOSDAC-HDF5"

        for name, arr, attrs in (
            ("Latitude", lat_grid, {"units": "degrees_north", "long_name": "Pixel Latitude", "_FillValue": np.float32(-999.0)}),
            ("Longitude", lon_grid, {"units": "degrees_east", "long_name": "Pixel Longitude", "_FillValue": np.float32(-999.0)}),
            ("IMG_TIR1", tir1_dn, {"units": "K", "long_name": "Thermal Infrared 1 (10.8 um)", "central_wavelength_um": 10.8, "_FillValue": np.uint16(1023)}),
            ("IMG_TIR2", tir2_dn, {"units": "K", "long_name": "Thermal Infrared 2 (12.0 um)", "central_wavelength_um": 12.0, "_FillValue": np.uint16(1023)}),
            ("IMG_WV", wv_dn, {"units": "K", "long_name": "Water Vapour (6.8 um)", "central_wavelength_um": 6.8, "_FillValue": np.uint16(1023)}),
            ("IMG_MIR", mir_dn, {"units": "K", "long_name": "Mid-Wave Infrared (3.9 um)", "central_wavelength_um": 3.9, "_FillValue": np.uint16(1023)}),
            ("IMG_VIS", vis_dn, {"units": "%", "long_name": "Visible Albedo (0.65 um)", "central_wavelength_um": 0.65, "_FillValue": np.uint16(0)}),
            ("HEM_RainRate", rain_rate, {"units": "mm/h", "long_name": "Hydro-Estimator Rainfall Rate", "_FillValue": np.float32(-999.0)}),
            ("Quality_Flags", qflags, {"units": "bitmask", "long_name": "Pixel Quality Bitmask"}),
        ):
            ds = h5f.create_dataset(
                name,
                data=arr,
                chunks=chunk_shape,
                compression="gzip",
                compression_opts=4,
            )
            for ak, av in attrs.items():
                ds.attrs[ak] = av

        cal_grp = h5f.create_group("CALIBRATION")
        cal_grp.create_dataset("TIR1_TEMP_LUT", data=tir_lut)
        cal_grp.create_dataset("TIR2_TEMP_LUT", data=tir_lut)
        cal_grp.create_dataset("WV_TEMP_LUT", data=wv_lut)
        cal_grp.create_dataset("MIR_TEMP_LUT", data=tir_lut)
        cal_grp.create_dataset("VIS_ALBEDO_LUT", data=vis_lut)

    return output_path


class DatasetRegistry:
    """Manages available INSAT-3D/3DR HDF5/NetCDF4 granules on disk."""

    def __init__(self, data_dir: Optional[Path] = None) -> None:
        self.data_dir = data_dir or DEFAULT_DATA_DIR
        self.data_dir.mkdir(parents=True, exist_ok=True)

        self.search_dirs: list[Path] = [self.data_dir]
        env_dir = os.environ.get("INSAT_DATA_DIR")
        extra_dir = Path(env_dir) if env_dir else (REAL_INSAT_DATA_DIR if REAL_INSAT_DATA_DIR.exists() else None)
        if extra_dir is not None and extra_dir.exists():
            try:
                if extra_dir.resolve() != self.data_dir.resolve():
                    self.search_dirs.append(extra_dir)
            except OSError:
                self.search_dirs.append(extra_dir)

        self.ensure_sample_dataset()

    def ensure_sample_dataset(self) -> Path:
        local_files = [
            p
            for p in sorted(self.data_dir.iterdir())
            if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS
        ]
        if not local_files:
            sample_path = self.data_dir / SAMPLE_FILENAME
            generate_sample_insat_file(sample_path)
            return sample_path
        return local_files[0]

    def _scan_files(self) -> list[Path]:
        files: list[Path] = []
        seen_names: set[str] = set()
        for d in self.search_dirs:
            if not d.exists():
                continue
            for p in sorted(d.iterdir()):
                if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS and p.name not in seen_names:
                    files.append(p)
                    seen_names.add(p.name)
        return files

    def list_datasets(self) -> list[dict[str, Any]]:
        self.ensure_sample_dataset()
        out = []
        for p in self._scan_files():
            dataset_id = p.stem
            out.append(
                {
                    "id": dataset_id,
                    "filename": p.name,
                    "size_bytes": p.stat().st_size,
                    "is_sample": "SAMPLE" in p.name.upper(),
                }
            )
        return out

    def resolve(self, dataset_id: str) -> Path:
        self.ensure_sample_dataset()
        for p in self._scan_files():
            if p.stem == dataset_id or p.name == dataset_id:
                return p
        raise FileNotFoundError(f"Dataset '{dataset_id}' not found in {self.data_dir}")
