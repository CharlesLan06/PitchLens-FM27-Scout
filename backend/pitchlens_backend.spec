# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller onedir spec for the PitchLens RPC sidecar.

Build from the repository root with ``scripts/build-sidecar.ps1`` (or
``pyinstaller backend/pitchlens_backend.spec`` from ``backend/``). The output is
``backend/packaging/dist/pitchlens-backend/pitchlens-backend.exe`` and is copied
into the Electron installer as ``resources/sidecar/pitchlens-backend``.

The Alembic assets are shipped as data (not imported modules) because the wheel
does not collect them; see docs/DEVIATIONS.md §9. ``--check-bundle`` on the
frozen executable asserts that both the migration scripts and the nation-name
map resolve through ``sys._MEIPASS``.
"""

from pathlib import Path

from PyInstaller.utils.hooks import collect_submodules, copy_metadata

BACKEND_ROOT = Path(SPECPATH).resolve()

datas = [
    (str(BACKEND_ROOT / "alembic.ini"), "."),
    (str(BACKEND_ROOT / "alembic"), "alembic"),
    (
        str(BACKEND_ROOT / "pitchlens_backend" / "resources" / "nation_name_map.csv"),
        "pitchlens_backend/resources",
    ),
]

# fmsave reads its own version from package metadata; keep the real version
# instead of degrading to 0.0.0+unknown inside the bundle.
for distribution in ("fmsave", "pitchlens-backend", "alembic"):
    try:
        datas += copy_metadata(distribution)
    except Exception:  # pragma: no cover - metadata is present in the release venv
        pass

hiddenimports = [
    "alembic.command",
    "alembic.config",
    "alembic.script",
    "alembic.runtime.migration",
    "alembic.ddl.sqlite",
    "sqlalchemy.dialects.sqlite",
    "openpyxl",
    "et_xmlfile",
]
hiddenimports += collect_submodules("pitchlens_backend")

a = Analysis(
    [str(BACKEND_ROOT / "packaging" / "entry_rpc.py")],
    pathex=[str(BACKEND_ROOT)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        "tkinter",
        "pandas",
        "polars",
        "pyarrow",
        "numpy",
        "matplotlib",
        "pytest",
        "IPython",
        "PyQt5",
        "PySide6",
    ],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="pitchlens-backend",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="pitchlens-backend",
)
