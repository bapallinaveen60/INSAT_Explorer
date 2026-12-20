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


def test_mercator_forward_inverse_roundtrip():
    params = {
        "a": 6378137.0,
        "b": 6356752.3142,
        "lon0": 75.0,
        "lat_ts": 0.0,
        "fe": 0.0,
        "fn": 0.0,
    }
    x, y = ingestion.mercator_forward(50.0, 20.0, params)
    assert x == pytest.approx(-6122571.99363, rel=1e-6)
    assert y == pytest.approx(6413524.594094, rel=1e-6)

    lat_rt, lon_rt = ingestion.mercator_inverse(x, y, params)
    assert lat_rt == pytest.approx(50.0, abs=1e-6)
    assert lon_rt == pytest.approx(20.0, abs=1e-6)


def test_synthetic_l1c_sgp_mercator_and_lut(tmp_path: Path):
    h5_path = tmp_path / "3RIMG_TEST_L1C_SGP.h5"
    params = {"a": 6378137.0, "b": 6356752.3142, "lon0": 75.0, "lat_ts": 0.0, "fe": 0.0, "fn": 0.0}
    x0, y0 = ingestion.mercator_forward(5.0, 66.0, params)
    x1, y1 = ingestion.mercator_forward(38.0, 98.0, params)
    x_arr = np.linspace(x0, x1, 16, dtype=np.float64)
    y_arr = np.linspace(y1, y0, 16, dtype=np.float64)  # descending north-to-south

    tir1_dn = np.full((1, 16, 16), 500, dtype=np.uint16)
    tir1_dn[0, 0, 0] = 1023  # _FillValue
    tir1_dn[0, 0, 1] = 1022  # points to 999.0 in LUT

    vis_dn = np.full((1, 16, 16), 400, dtype=np.uint16)
    vis_dn[0, 0, 0] = 0  # _FillValue

    tir1_lut = np.linspace(340.0, 180.0, 1024, dtype=np.float32)
    tir1_lut[1022] = 999.0
    vis_lut = np.linspace(0.0, 100.0, 1024, dtype=np.float32)

    with h5py.File(h5_path, "w") as f:
        f.attrs["Processing_Level"] = b"L1C"
        f.create_dataset("X", data=x_arr)
        f.create_dataset("Y", data=y_arr)
        proj = f.create_dataset("Projection_Information", data=np.array([1], dtype=np.int32))
        proj.attrs["grid_mapping_name"] = b"mercator"
        proj.attrs["longitude_of_projection_origin"] = np.array([75.0])
        proj.attrs["semi_major_axis"] = np.array([6378137.0])
        proj.attrs["semi_minor_axis"] = np.array([6356752.3142])

        ds_tir = f.create_dataset("IMG_TIR1", data=tir1_dn)
        ds_tir.attrs["_FillValue"] = np.uint16(1023)
        ds_tir.attrs["central_wavelength"] = np.float32(10.8)

        ds_vis = f.create_dataset("IMG_VIS", data=vis_dn)
        ds_vis.attrs["_FillValue"] = np.uint16(0)
        ds_vis.attrs["central_wavelength"] = np.float32(0.65)

        lt = f.create_dataset("IMG_TIR1_TEMP", data=tir1_lut)
        lt.attrs["_FillValue"] = np.float32(999.0)
        lt.attrs["units"] = b"K"

        lv = f.create_dataset("IMG_VIS_ALBEDO", data=vis_lut)
        lv.attrs["units"] = b"%"

    meta = ingestion.get_metadata(h5_path, "3RIMG_TEST_L1C_SGP")
    assert meta["projection"] == "mercator"
    assert meta["dimensions"] == [16, 16]
    assert meta["bounds"]["min_lat"] == pytest.approx(5.0, abs=0.1)
    assert meta["bounds"]["max_lat"] == pytest.approx(38.0, abs=0.1)

    sl = ingestion.read_channel_slice(
        h5_path, "IMG_TIR1", stride=1, bbox=(10.0, 30.0, 70.0, 90.0)
    )
    assert sl["units"] == "K"
    assert sl["shape"][0] < 16 and sl["shape"][1] < 16
    assert 180.0 <= sl["min"] <= 340.0

    # Verify 1023 and 999.0 fill values are masked in full slice
    sl_full = ingestion.read_channel_slice(h5_path, "IMG_TIR1", stride=1)
    assert sl_full["grid"][0][0] is None
    assert sl_full["grid"][0][1] is None

    px = ingestion.inspect_pixel(h5_path, lat=21.5, lon=78.9)
    assert abs(px["matched"]["lat"] - 21.5) < 2.5
    assert abs(px["matched"]["lon"] - 78.9) < 2.5
    assert px["channels"]["IMG_TIR1"]["units"] == "K"
    assert px["channels"]["IMG_VIS"]["units"] == "%"


def test_registry_scans_insat_data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    extra_h5 = tmp_path / "extra_granule.h5"
    ingestion.generate_sample_insat_file(extra_h5, rows=32, cols=32)
    monkeypatch.setenv("INSAT_DATA_DIR", str(tmp_path))

    reg = ingestion.DatasetRegistry()
    ids = {d["id"] for d in reg.list_datasets()}
    assert "extra_granule" in ids
    assert "3DIMG_08NOV2026_0900_L1B_L2B_SAMPLE" in ids


REAL_L1C_FILE = Path(
    r"D:\Projects\@GeoVision\Insat_data\Selected_L1C\3RIMG_15AUG2024_0615_L1C_SGP_V01R00.h5"
)


@pytest.mark.skipif(
    not REAL_L1C_FILE.exists(),
    reason="Real MOSDAC INSAT-3DR L1C_SGP data directory not present on CI",
)
def test_real_l1c_sgp_ingestion_and_api():
    ds_id = REAL_L1C_FILE.stem
    meta = ingestion.get_metadata(REAL_L1C_FILE, ds_id)
    assert meta["projection"] == "mercator"
    assert meta["dimensions"] == [3207, 3062]
    assert meta["bounds"]["min_lat"] == pytest.approx(-50.0, abs=0.1)
    assert meta["bounds"]["max_lat"] == pytest.approx(50.0, abs=0.1)
    assert meta["bounds"]["min_lon"] == pytest.approx(20.0, abs=0.1)
    assert meta["bounds"]["max_lon"] == pytest.approx(130.0, abs=0.1)

    ch_names = {c["name"] for c in meta["channels"]}
    assert {"IMG_VIS", "IMG_SWIR", "IMG_MIR", "IMG_WV", "IMG_TIR1", "IMG_TIR2"}.issubset(ch_names)

    sl = ingestion.read_channel_slice(
        REAL_L1C_FILE, "IMG_TIR1", stride=10, bbox=(5.0, 38.0, 66.0, 98.0)
    )
    assert sl["units"] == "K"
    assert 80 <= sl["shape"][0] <= 120
    assert 70 <= sl["shape"][1] <= 110
    assert 175.0 <= sl["min"] <= sl["max"] <= 345.0

    px = ingestion.inspect_pixel(REAL_L1C_FILE, lat=19.076, lon=72.877)
    assert abs(px["matched"]["lat"] - 19.076) < 0.05
    assert abs(px["matched"]["lon"] - 72.877) < 0.05
    assert 175.0 <= px["channels"]["IMG_TIR1"]["value"] <= 345.0
    assert 0.0 <= px["channels"]["IMG_VIS"]["value"] <= 100.0

    async def _run():
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            r_meta = await client.get(f"/api/dataset/{ds_id}/metadata")
            assert r_meta.status_code == 200
            assert r_meta.json()["projection"] == "mercator"

            r_slice = await client.get(
                f"/api/dataset/{ds_id}/slice",
                params={
                    "channel": "IMG_TIR1",
                    "stride": 12,
                    "min_lat": 5.0,
                    "max_lat": 38.0,
                    "min_lon": 66.0,
                    "max_lon": 98.0,
                },
            )
            assert r_slice.status_code == 200
            assert r_slice.json()["units"] == "K"

            r_px = await client.get(
                f"/api/dataset/{ds_id}/pixel", params={"lat": 28.6139, "lon": 77.209}
            )
            assert r_px.status_code == 200
            assert "IMG_TIR1" in r_px.json()["channels"]

    asyncio.run(_run())
