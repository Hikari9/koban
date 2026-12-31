#!/bin/bash
# Draws the app icon and the logo into res/. Needs rsvg-convert (Ubuntu: librsvg2-bin). Only when the drawing changes.
set -euo pipefail
cd "$(dirname "$0")/../res"
face='<circle cx="54" cy="54" r="22" fill="#ffc433" stroke="#15121f" stroke-width="4"/><path d="M44 57q10 10 20 0" fill="none" stroke="#15121f" stroke-width="4.4" stroke-linecap="round"/>'
echo "<svg xmlns='http://www.w3.org/2000/svg' viewBox='18 18 72 72'><rect x='18' y='18' width='72' height='72' fill='#2b4bff'/>$face</svg>" > /tmp/koban-icon.svg
for s in 2 3; do
  rsvg-convert -w $((60 * s)) -h $((60 * s)) /tmp/koban-icon.svg -o AppIcon60x60@${s}x.png
  rsvg-convert -w $((72 * s)) -h $((72 * s)) ../../public/icon.svg -o logo@${s}x.png
done
