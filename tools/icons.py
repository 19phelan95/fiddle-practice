"""Render src/icon.svg to the PNG icons the installed app needs. Usage: python3 icons.py"""
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
svg = (ROOT / "src" / "icon.svg").read_text()
out = ROOT / "docs"
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
    for size in (180, 192, 512):
        page = browser.new_page(viewport={"width": size, "height": size})
        page.set_content('<html><body style="margin:0">' + svg.replace("<svg ", '<svg width="%d" height="%d" ' % (size, size)) + "</body></html>")
        page.screenshot(path=str(out / ("icon-%d.png" % size)), clip={"x": 0, "y": 0, "width": size, "height": size})
        page.close()
    browser.close()
print("icons written to", out)
