"""python -m backend.matboss_hero <command>

  scan [--limit N] [--no-sync]   process new calls (the timer runs this)
  publish                        publish the approved pairs
  sync-sheet                     read the spreadsheet again
  reprocess <CallSid>            re-scan one call
  status                         counts, as JSON
  headlines <file> [--count 19]  homepage headlines written by the Ollama model from a notes file
"""

from __future__ import annotations

import argparse
import json
import logging
import sys

from . import pipeline, publish, sheet, store


def recut_all(statuses: tuple[str, ...]) -> dict:
    """Cut every pick of these statuses again with the current cutter (clips.render), keeping each reviewer's
    caption and cutting the words they deleted. One pick at a time; a failure is listed and the rest go on."""
    done, failed = 0, []
    for status in statuses:
        ids = [p["id"] for p in store.list_picks(status, 5000, 0)]
        for pick_id in ids:
            try:
                pipeline.recut(pick_id)
                done += 1
            except Exception as error:  # noqa: BLE001
                failed.append(f"{pick_id}: {error}"[:200])
    return {"recut": done, "failed": failed}


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    # httpx logs every request URL at INFO, and Cloudflare URLs carry the account id.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser(prog="python -m backend.matboss_hero")
    sub = parser.add_subparsers(dest="cmd", required=True)
    scan = sub.add_parser("scan")
    scan.add_argument("--limit", type=int, default=30)
    scan.add_argument("--no-sync", action="store_true")
    sub.add_parser("publish")
    sub.add_parser("sync-sheet")
    again = sub.add_parser("reprocess")
    again.add_argument("call_id")
    sub.add_parser("status")
    heads = sub.add_parser("headlines", help="homepage headlines from a notes file, by the Ollama model")
    heads.add_argument("path")
    heads.add_argument("--count", type=int, default=19)
    heads.add_argument("--limit", type=int, default=None, help="read at most this many pieces (a test run)")
    sub.add_parser("fill-numbers", help="look up the dialed number of every call that has none (needs Twilio)")
    recut = sub.add_parser("recut", help="cut a pick's clips again (current cutter, the reviewer's caption)")
    recut.add_argument("pick_id")
    recut.add_argument("--roles", default="question,answer")
    every = sub.add_parser("recut-all", help="cut every pick again (pending by default)")
    every.add_argument("--status", default="pending", help="comma-separated: pending,approved,rejected")
    music = sub.add_parser("music", help="set the background track (then publish)")
    music.add_argument("file")
    music.add_argument("--end", type=float, default=132.0, help="seconds kept from the start; the site loops them")
    music.add_argument("--volume", type=float, default=0.26, help="level between statements, 0-1")
    music.add_argument("--title", default="")
    args = parser.parse_args(argv)

    if args.cmd == "scan":
        try:
            result = pipeline.run(limit=args.limit, sync=not args.no_sync)
        except pipeline.Busy as error:
            print(json.dumps({"skipped": str(error)}))
            return 0
    elif args.cmd == "headlines":
        from . import headlines
        result = headlines.generate(args.path, args.count, args.limit)
    elif args.cmd == "publish":
        result = publish.publish()
    elif args.cmd == "sync-sheet":
        result = {**sheet.sync(), "schools": pipeline.rematch_all()}
        for book in result.get("workbooks", []):
            book.pop("tab_info", None)
    elif args.cmd == "music":
        from pathlib import Path  # noqa: PLC0415
        result = publish.set_music(Path(args.file), end=args.end, volume=args.volume, title=args.title)
        result["published"] = publish.publish()
    elif args.cmd == "reprocess":
        result = pipeline.reprocess(args.call_id)
    elif args.cmd == "fill-numbers":
        from . import twilio  # noqa: PLC0415
        result = twilio.fill_numbers(limit=100000)
    elif args.cmd == "recut":
        result = pipeline.recut(args.pick_id, tuple(r for r in args.roles.split(",") if r in ("question", "answer")))
    elif args.cmd == "recut-all":
        result = recut_all(tuple(x for x in args.status.split(",") if x))
    else:
        result = {"calls": store.call_counts(), "picks": store.pick_counts(), "last_run": store.kv_get("last_run"),
                  "last_publish": store.kv_get("last_publish")}
    print(json.dumps(result, indent=2, ensure_ascii=False, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
