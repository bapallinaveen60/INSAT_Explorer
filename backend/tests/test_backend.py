"""Unit and API tests for the INSAT-3D/3DR FastAPI backend."""

from __future__ import annotations

import asyncio
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import h5py
import httpx
import numpy as np
import pytest

from backend import calibration, ingestion, main


def test_mask_fill_values_handles_minus_999_and_saturation():
    raw = np.array([-999.0, 0.0, 250.5, 1023.0, -9999.0])
    masked = calibration.mask_fill_values(raw, saturated_dn=1023, min_dn=0)
    assert np.isnan(masked[0])
    assert np.isnan(masked[1])
    assert masked[2] == pytest.approx(250.5)
    assert np.isnan(masked[3])
    assert np.isnan(masked[4])


def test_dn_to_radiance_and_planck_inverse_tb():
    # Known 10.8 um (925.9 cm^-1) radiance around 300 K
    # L_nu ~ 95-105 mW/(m^2 sr cm^-1) corresponds to ~295-305 K
    dn = np.array([0, 650, 1023], dtype=np.uint16)
    rad = calibration.dn_to_radiance(dn, gain=0.15, offset=2.5, saturated_dn=1023, min_dn=0)
    assert np.isnan(rad[0])
    assert np.isnan(rad[2])
    assert rad[1] == pytest.approx(100.0)

    tb = calibration.radiance_wn_to_tb(rad, wavenumber_cm1=925.9)
    assert np.isnan(tb[0])
    assert np.isnan(tb[2])
    assert 290.0 < tb[1] < 310.0


def test_radiance_um_to_tb_and_reflectance():
    # At 10.8 um, Tb ~ 300 K -> radiance ~ 9.6 W/(m^2 sr um)
    tb = calibration.radiance_um_to_tb(np.array([9.6]), wavelength_um=10.8)
    assert 295.0 < tb[0] < 305.0

    refl = calibration.radiance_to_reflectance(np.array([250.0]), esun_wm2_um=1550.0, solar_zenith_deg=0.0)
    expected = 100.0 * math.pi * 250.0 / 1550.0
    assert refl[0] == pytest.approx(expected, rel=1e-4)


def test_quality_flag_bitmask_utilities():
    # valid (0x01) + cloud (0x02) + land (0x04) = 0x07
    decoded = calibration.decode_quality_flags(0x07)
    assert decoded["valid_pixel"] is True
    assert decoded["cloud_contaminated"] is True
    assert decoded["land_surface"] is True
    assert decoded["sensor_saturation"] is False

    arr = np.array([0x01, 0x03, 0x20])
    cloudy = calibration.has_quality_flag(arr, 0x02)
    assert cloudy.tolist() == [False, True, False]


def test_chunked_ingestion_and_sample_generator(tmp_path: Path):
    sample_file = tmp_path / "test_insat.h5"
    ingestion.generate_sample_insat_file(sample_file, rows=64, cols=64)
    assert sample_file.exists()

    meta = ingestion.get_metadata(sample_file, "test_insat")
    assert meta["dimensions"] == [64, 64]
    assert meta["bounds"]["min_lat"] is not None
    assert meta["bounds"]["max_lon"] > 90.0
    ch_names = {c["name"] for c in meta["channels"]}
    assert {"IMG_TIR1", "IMG_VIS", "HEM_RainRate"}.issubset(ch_names)

    # Check -999.0 masking in HEM_RainRate stats (no negative min!)
    stats = ingestion.compute_stats(sample_file, "HEM_RainRate", bins=10, sample_stride=1)
    assert stats["masked_count"] > 0
    assert stats["stats"]["min"] >= 0.0

    # Check pixel inspection at cyclone center (16.5 N, 86.5 E)
    px = ingestion.inspect_pixel(sample_file, lat=16.5, lon=86.5)
    assert abs(px["matched"]["lat"] - 16.5) < 1.0
    assert abs(px["matched"]["lon"] - 86.5) < 1.0
    assert px["channels"]["IMG_TIR1"]["units"] == "K"
    assert px["quality"]["flags"]["valid_pixel"] is True


def test_fastapi_endpoints():
    async def _run():
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            r_health = await client.get("/health")
            assert r_health.status_code == 200
            assert r_health.json()["status"] == "ok"
            assert r_health.json()["datasets_available"] >= 1

            r_ds = await client.get("/api/datasets")
            assert r_ds.status_code == 200
            datasets = r_ds.json()["datasets"]
            assert len(datasets) >= 1
            ds_id = datasets[0]["id"]

            r_meta = await client.get(f"/api/dataset/{ds_id}/metadata")
            assert r_meta.status_code == 200
            assert len(r_meta.json()["channels"]) >= 5

            r_slice = await client.get(
                f"/api/dataset/{ds_id}/slice", params={"channel": "IMG_TIR1", "stride": 8}
            )
            assert r_slice.status_code == 200
            sl = r_slice.json()
            assert sl["channel"] == "IMG_TIR1"
            assert sl["units"] == "K"
            assert sl["min"] is not None and sl["min"] > 170.0

            r_png = await client.get(
                f"/api/dataset/{ds_id}/slice",
                params={"channel": "IMG_TIR1", "stride": 8, "format": "png", "cmap": "thermal"},
            )
            assert r_png.status_code == 200
            assert r_png.headers["content-type"] == "image/png"
            assert r_png.content[:8] == b"\x89PNG\r\n\x1a\n"

            r_px = await client.get(
                f"/api/dataset/{ds_id}/pixel", params={"lat": 16.5, "lon": 86.5}
            )
            assert r_px.status_code == 200
            px = r_px.json()
            assert "IMG_TIR1" in px["channels"]
            assert "quality" in px

            r_stats = await client.get(
                f"/api/dataset/{ds_id}/stats", params={"channel": "HEM_RainRate", "bins": 12}
            )
            assert r_stats.status_code == 200
            st = r_stats.json()
            assert len(st["histogram"]) == 12
            assert st["stats"]["min"] >= 0.0

            r_404 = await client.get("/api/dataset/nonexistent_file/metadata")
            assert r_404.status_code == 404

    asyncio.run(_run())
