#!/usr/bin/env python3
"""Read-only browser capture for the advanced CareGanga recovery batch.
Run against an isolated, locally built CareGanga web/backend and synthetic DB only.
This produces route/render evidence, never automatic screenshot/workflow acceptance.
"""
import argparse
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROUTES = [
    ("002", "members", "/admin/membership?view=members"),
    ("003", "volunteers", "/admin/volunteers"),
    ("004", "foundation", "/admin/foundation"),
    ("005", "impact", "/admin/website?view=impact"),
    ("006", "ngo", "/admin/website?view=ngo"),
    ("006", "pan", "/admin/website?view=pan"),
    ("006", "registration", "/admin/website?view=registration-certificates"),
    ("006", "annual", "/admin/website?view=annual-reports"),
    ("006", "financial", "/admin/website?view=financial-reports"),
    ("006", "transparency", "/admin/website?view=transparency"),
    ("007", "activities", "/admin/activities"),
    ("008", "campaigns", "/admin/campaigns"),
    ("008", "campaign-create", "/admin/campaigns?view=create"),
    ("009", "donations", "/admin/donations"),
    ("010", "csr-partners", "/admin/csr?view=partners"),
    ("010", "csr-funds", "/admin/csr?view=funds"),
    ("011", "membership", "/admin/membership"),
    ("012", "referrals", "/admin/referrals?view=programme"),
    ("013", "rewards", "/admin/referrals?view=rewards"),
    ("015", "vouchers", "/admin/finance/vouchers"),
    ("015", "voucher-reviews", "/admin/finance/voucher-approvals"),
    ("016", "cms", "/admin/website"),
    ("016", "hero", "/admin/website?view=hero"),
    ("016", "team", "/admin/website?view=team"),
    ("016", "upcoming-projects", "/admin/website?view=upcoming-projects"),
    ("016", "gallery", "/admin/website?view=gallery"),
    ("016", "media", "/admin/website?view=media"),
    ("016", "blog", "/admin/website?view=blog"),
    ("018,019,020", "dashboard", "/admin/dashboard"),
    ("021", "consultations", "/admin/health-network/my-clinical-activity"),
    ("022", "hr", "/admin/hr"),
]
SIZES = [(390, 844), (768, 1024), (1440, 900)]


def inspect_workspace(page, path):
    if not page.locator("main.workspace").count():
        return None
    page.locator("main.workspace").first.wait_for(state="visible", timeout=10000)
    return {
        "overflow": page.evaluate("document.documentElement.scrollWidth > innerWidth + 2"),
        "active_link": page.locator('nav[aria-label="Foundation navigation"] a[aria-current="page"]').evaluate_all("(links, path) => links.some(a => a.getAttribute('href') === path)", path),
    }


def run(args):
    base = urlsplit(args.base)
    if base.scheme != "http" or base.hostname not in ("localhost", "127.0.0.1") or base.username or base.password or base.path not in ("", "/") or base.query or base.fragment:
        raise SystemExit("Use an isolated HTTP loopback application origin only.")
    if not re.fullmatch(r"[0-9a-f]{40}", args.revision):
        raise SystemExit("Supply the actual tested Git revision (40 hex characters).")
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,40}", args.actor):
        raise SystemExit("Use a non-identifying actor label.")
    if not args.confirm_disposable or not args.state.is_file():
        raise SystemExit("Confirm disposable synthetic data and supply private Playwright storage state.")
    selected = [r for r in ROUTES if not args.issue or set(r[0].split(",")) & set(args.issue)]
    if not selected:
        raise SystemExit("No matching issue IDs.")
    args.output.mkdir(mode=0o700, parents=True, exist_ok=False)
    results = []
    origin = f"{base.scheme}://{base.netloc}"
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium, headless=True)
        for width, height in SIZES:
            ctx = browser.new_context(storage_state=str(args.state), viewport={"width": width, "height": height}, service_workers="block", reduced_motion="reduce")
            def restrict(route):
                target = urlsplit(route.request.url)
                if target.scheme == base.scheme and target.netloc == base.netloc and route.request.method in ("GET", "HEAD"):
                    route.continue_()
                else:
                    route.abort()
            ctx.route("**/*", restrict)
            for issue, label, path in selected:
                page = ctx.new_page()
                errors, failed = [], []
                page.on("pageerror", lambda _: errors.append(1))
                page.on("response", lambda r: failed.append(r.status) if urlsplit(r.url).netloc == base.netloc and r.status >= 400 else None)
                row = {"issues": issue.split(","), "route": label, "width": width, "status": "NOT_RUN", "workflow": "NOT_RUN", "visual_comparison": "NOT_RUN"}
                try:
                    response = page.goto(origin + path, wait_until="domcontentloaded", timeout=15000)
                    row["http"] = response.status if response else None
                    if urlsplit(page.url).path == "/admin/login":
                        row["status"] = "SESSION_REQUIRED"
                    elif not response or response.status >= 400:
                        row["status"] = "HTTP_FAILURE"
                    elif page.locator("main.workspace").count() == 0:
                        row["status"] = "DESTINATION_UNCONFIRMED"
                    else:
                        page.wait_for_timeout(700)
                        row.update(inspect_workspace(page, path))
                        row["expected_location"] = page.url == origin + path
                        screenshot = f"{label}-{width}.png"
                        page.screenshot(path=str(args.output / screenshot), full_page=True, timeout=10000)
                        row["capture"] = screenshot
                        row["status"] = "CAPTURED_FOR_REVIEW" if row["expected_location"] and row["active_link"] and not row["overflow"] and not errors and not failed else "REVIEW_REQUIRED"
                except Exception as exc:
                    row["status"] = "CAPTURE_FAILED"
                    row["failure_type"] = type(exc).__name__
                finally:
                    row["page_errors"] = len(errors)
                    row["http_errors"] = failed
                    page.close()
                    results.append(row)
                    (args.output / "results.json").write_text(json.dumps({"revision": args.revision, "actor": args.actor, "results": results}, indent=2), encoding="utf-8")
                    print(f"{label} {width}: {row['status']}", flush=True)
            ctx.close()
        browser.close()
    return int(any(r["status"] != "CAPTURED_FOR_REVIEW" for r in results))


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3000")
    parser.add_argument("--state", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--actor", required=True)
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    parser.add_argument("--issue", action="append", help="Three-digit ID, repeatable; omit for complete batch")
    parser.add_argument("--confirm-disposable", action="store_true")
    raise SystemExit(run(parser.parse_args()))


if __name__ == "__main__":
    main()
