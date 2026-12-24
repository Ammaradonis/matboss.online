"""Hook the MatBoss hero routes into /opt/rumble-intelligence/backend/api/app.py. Idempotent: run it as often as you
like; it changes nothing when the current block is already there, and replaces only its own older block (other
sessions edit this file too: nothing outside the block is touched). Run with the app's venv python on the server."""

from pathlib import Path

APP = Path("/opt/rumble-intelligence/backend/api/app.py")
MARK = "# MatBoss call-proof hero"
ANCHOR = "    app.include_router(publishing_routes.public_router)\n"
BLOCK_V1 = '''    # MatBoss call-proof hero (backend/matboss_hero; source in the matboss.online repository, hero-pipeline/): the
    # dashboard at /matboss and its API at /api/matboss, loopback only. If it fails to import, the app still starts.
    try:
        from backend.matboss_hero import routes as matboss_routes  # noqa: PLC0415

        app.include_router(matboss_routes.router, prefix=f"{prefix}/matboss")
        app.include_router(matboss_routes.page_router)
    except Exception:  # noqa: BLE001
        logger.exception("matboss hero routes not loaded")
'''
BLOCK = '''    # MatBoss call-proof hero (backend/matboss_hero; source in the matboss.online repository, hero-pipeline/): the
    # dashboard at /matboss and its API at /api/matboss, loopback only. If it fails to import, the app still starts.
    try:
        from backend.matboss_hero import routes as matboss_routes  # noqa: PLC0415

        matboss_routes.install(app, prefix)
    except Exception:  # noqa: BLE001
        logger.exception("matboss hero routes not loaded")
'''

text = APP.read_text(encoding="utf-8")
if BLOCK in text:
    print("app.py: already hooked")
elif BLOCK_V1 in text:
    APP.write_text(text.replace(BLOCK_V1, BLOCK, 1), encoding="utf-8")
    print("app.py: hook updated")
elif MARK in text:
    raise SystemExit("app.py: a MatBoss block is there but not one this script wrote; update it by hand")
elif text.count(ANCHOR) != 1:
    raise SystemExit("app.py: anchor line not found exactly once; hook the routes by hand")
else:
    APP.write_text(text.replace(ANCHOR, BLOCK + ANCHOR), encoding="utf-8")
    print("app.py: hooked")
