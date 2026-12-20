"""
INSAT-3D / 3DR Radiometric Calibration & Quality Flag Utilities.

Provides:
- Missing-value masking (-999.0, _FillValue, 10-bit saturation counts)
- DN-to-Radiance linear conversion
- Planck inverse Radiance-to-Brightness-Temperature (Tb) conversion
- Solar Reflectance (%) conversion for VIS / SWIR bands
- Lookup-table (LUT) inversion matching MOSDAC L1B HDF5 calibration groups
- Bitwise quality flag decoding
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Optional, Sequence
import numpy as np

# Physical constants (CODATA 2018)
PLANCK_H = 6.62607015e-34  # J*s
SPEED_OF_LIGHT = 2.99792458e8  # m/s
BOLTZMANN_K = 1.380649e-23  # J/K

# Spectral radiance constants in wavenumber units:
# L_nu in mW / (m^2 * sr * cm^-1), nu in cm^-1
C1_WN = 1.19104297e-5  # mW / (m^2 * sr * cm^-4)
C2_WN = 1.43877688  # cm * K

DEFAULT_FILL_VALUES = (-999.0, -9999.0, -32768.0)


@dataclass(frozen=True)
class ChannelSpec:
    name: str
    central_wavelength_um: float
    central_wavenumber_cm1: float
    band_type: str  # "thermal" or "solar"
    units: str
    gain: float
    offset: float
    esun_wm2_um: Optional[float] = None  # Exo-atmospheric solar irradiance for solar bands


# Nominal INSAT-3D Imager channel specifications for educational/calibration fallback
INSAT_CHANNEL_SPECS: dict[str, ChannelSpec] = {
    "IMG_VIS": ChannelSpec(
        name="IMG_VIS",
        central_wavelength_um=0.65,
        central_wavenumber_cm1=15384.6,
        band_type="solar",
        units="%",
        gain=0.105,
        offset=-1.5,
        esun_wm2_um=1550.0,
    ),
    "IMG_SWIR": ChannelSpec(
        name="IMG_SWIR",
        central_wavelength_um=1.62,
        central_wavenumber_cm1=6172.8,
        band_type="solar",
        units="%",
        gain=0.095,
        offset=-0.8,
        esun_wm2_um=235.0,
    ),
    "IMG_MIR": ChannelSpec(
        name="IMG_MIR",
        central_wavelength_um=3.90,
        central_wavenumber_cm1=2564.1,
        band_type="thermal",
        units="K",
        gain=0.0022,
        offset=0.01,
    ),
    "IMG_WV": ChannelSpec(
        name="IMG_WV",
        central_wavelength_um=6.80,
        central_wavenumber_cm1=1470.6,
        band_type="thermal",
        units="K",
        gain=0.035,
        offset=0.5,
    ),
    "IMG_TIR1": ChannelSpec(
        name="IMG_TIR1",
        central_wavelength_um=10.80,
        central_wavenumber_cm1=925.9,
        band_type="thermal",
        units="K",
        gain=0.145,
        offset=1.2,
    ),
    "IMG_TIR2": ChannelSpec(
        name="IMG_TIR2",
        central_wavelength_um=12.00,
        central_wavenumber_cm1=833.3,
        band_type="thermal",
        units="K",
        gain=0.160,
        offset=1.5,
    ),
}


QUALITY_FLAG_BITS: dict[int, str] = {
    0x01: "valid_pixel",
    0x02: "cloud_contaminated",
    0x04: "land_surface",
    0x08: "solar_glint_or_daytime_mir",
    0x10: "high_zenith_angle",
    0x20: "sensor_saturation",
}


def mask_fill_values(
    data: np.ndarray,
    fill_values: Sequence[float] = DEFAULT_FILL_VALUES,
    mask_negative: bool = False,
    saturated_dn: Optional[int] = None,
    min_dn: Optional[int] = None,
) -> np.ndarray:
    """
    Convert fill values, saturated counts, and invalid entries to np.nan.

    Handles the classic INSAT-3D MOSDAC -999.0 fill value trap and 10-bit
    sensor saturation (DN >= 1023 or DN <= 0) before statistics or calibration.
    """
    arr = np.asarray(data, dtype=np.float64).copy()

    for fv in fill_values:
        arr[np.isclose(arr, fv, atol=1e-6, equal_nan=False)] = np.nan

    if mask_negative:
        arr[arr < 0.0] = np.nan

    if saturated_dn is not None:
        arr[arr >= float(saturated_dn)] = np.nan

    if min_dn is not None:
        arr[arr <= float(min_dn)] = np.nan

    return arr


def dn_to_radiance(
    dn: np.ndarray,
    gain: float,
    offset: float,
    saturated_dn: int = 1023,
    min_dn: int = 0,
) -> np.ndarray:
    """
    Convert raw 10-bit Digital Numbers (DN) to spectral radiance.

    L = gain * DN + offset
    Pixels <= min_dn or >= saturated_dn or non-positive radiance are masked to NaN.
    """
    masked = mask_fill_values(dn, saturated_dn=saturated_dn, min_dn=min_dn)
    radiance = gain * masked + offset
    radiance[radiance <= 0.0] = np.nan
    return radiance


def radiance_wn_to_tb(
    radiance: np.ndarray,
    wavenumber_cm1: float,
    band_corr_a: float = 0.0,
    band_corr_b: float = 1.0,
) -> np.ndarray:
    """
    Invert Planck's function from spectral radiance L_nu [mW/(m^2 sr cm^-1)]
    at wavenumber nu [cm^-1] to Brightness Temperature Tb [K].

    Tb = (c2 * nu) / ln(1 + (c1 * nu^3) / L_nu)
    T_eff = band_corr_a + band_corr_b * Tb
    """
    rad = np.asarray(radiance, dtype=np.float64)
    tb = np.full_like(rad, np.nan, dtype=np.float64)

    valid = np.isfinite(rad) & (rad > 0.0)
    if np.any(valid):
        nu = float(wavenumber_cm1)
        denom = np.log1p((C1_WN * (nu ** 3)) / rad[valid])
        tb_raw = (C2_WN * nu) / denom
        tb[valid] = band_corr_a + band_corr_b * tb_raw

    return tb


def radiance_um_to_tb(radiance_wm2_sr_um: np.ndarray, wavelength_um: float) -> np.ndarray:
    """
    Invert Planck's function from spectral radiance [W/(m^2 sr um)]
    at wavelength lambda [um] to Brightness Temperature Tb [K].
    """
    rad = np.asarray(radiance_wm2_sr_um, dtype=np.float64)
    tb = np.full_like(rad, np.nan, dtype=np.float64)

    valid = np.isfinite(rad) & (rad > 0.0)
    if np.any(valid):
        lam_m = float(wavelength_um) * 1e-6
        rad_si = rad[valid] * 1e6  # W / (m^2 sr m)
        c1_si = 2.0 * PLANCK_H * (SPEED_OF_LIGHT ** 2)
        c2_si = (PLANCK_H * SPEED_OF_LIGHT) / BOLTZMANN_K
        tb[valid] = c2_si / (lam_m * np.log1p(c1_si / ((lam_m ** 5) * rad_si)))

    return tb


def radiance_to_reflectance(
    radiance_wm2_sr_um: np.ndarray,
    esun_wm2_um: float,
    solar_zenith_deg: float = 30.0,
    earth_sun_dist_au: float = 1.0,
) -> np.ndarray:
    """
    Convert solar-band radiance [W/(m^2 sr um)] to Top-of-Atmosphere reflectance (%).

    rho(%) = 100 * (pi * L * d^2) / (E_sun * cos(theta_s))
    """
    rad = np.asarray(radiance_wm2_sr_um, dtype=np.float64)
    cos_sza = max(np.cos(np.deg2rad(solar_zenith_deg)), 0.05)
    refl = 100.0 * (np.pi * rad * (earth_sun_dist_au ** 2)) / (esun_wm2_um * cos_sza)
    return np.clip(refl, 0.0, 120.0)


def apply_lut_calibration(
    dn: np.ndarray,
    lut: np.ndarray,
    saturated_dn: Optional[int] = 1023,
    min_dn: Optional[int] = 0,
    fill_values: Sequence[float] = DEFAULT_FILL_VALUES,
) -> np.ndarray:
    """
    Apply a 1D MOSDAC-style calibration lookup table (LUT) to integer DN counts.
    """
    dn_arr = np.asarray(dn)
    out = np.full(dn_arr.shape, np.nan, dtype=np.float64)

    valid = (dn_arr >= 0) & (dn_arr < len(lut))
    if min_dn is not None:
        valid &= dn_arr > min_dn
    if saturated_dn is not None:
        valid &= dn_arr < saturated_dn
    if np.any(valid):
        vals = np.asarray(lut, dtype=np.float64)[dn_arr[valid].astype(np.int64)]
        vals = mask_fill_values(vals, fill_values=fill_values)
        out[valid] = vals

    return out


def decode_quality_flags(flag_value: int) -> dict[str, bool]:
    """Decode an integer quality bitmask into named boolean flags."""
    fv = int(flag_value)
    return {name: bool(fv & bit) for bit, name in QUALITY_FLAG_BITS.items()}


def has_quality_flag(flags: np.ndarray, bitmask: int) -> np.ndarray:
    """Vectorized bitwise check: (flags & bitmask) != 0."""
    return (np.asarray(flags, dtype=np.int64) & int(bitmask)) != 0


def active_flag_names(flag_value: int) -> list[str]:
    """Return list of active flag names for a single pixel bitmask."""
    fv = int(flag_value)
    return [name for bit, name in QUALITY_FLAG_BITS.items() if (fv & bit) != 0]
