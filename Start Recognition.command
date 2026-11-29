#!/bin/bash
# Start Recognition.command
# Opens the Recognition show full screen in Google Chrome, ready for an unattended show.
# Double-click this file in Finder, or add it to Login Items so it starts with the computer.
# Quit with Cmd+Q.
#
# Copyright (C) 2026 Dan Sternof Beyer / New American Public Art
# SPDX-License-Identifier: GPL-3.0-or-later (see LICENSE)
#
# What it opens:
#   - If gallery-link.txt sits next to this file, the Gallery Mode link inside it
#     (made with "Save gallery-link.txt" in layout.html). That link carries the gallery's
#     whole setup.
#   - Otherwise index.html from this folder, with whatever settings were saved before.
#
# Why these Chrome options:
#   --user-data-dir                 a separate Chrome profile just for the installation,
#                                   so the options below don't affect normal browsing
#   --kiosk                         full screen with no address bar or tabs
#   --use-fake-ui-for-media-stream  allows the camera without asking, so the show can
#                                   start with nobody at the keyboard (this profile only)
#   --no-first-run, --disable-session-crashed-bubble, --noerrdialogs
#                                   skip pop-ups that would cover the projection

PROJECT_FOLDER="$(cd "$(dirname "$0")" && pwd)"
CHROME_PROFILE="$HOME/Library/Application Support/Recognition Chrome Profile"
LINK_FILE="$PROJECT_FOLDER/gallery-link.txt"

if [ -s "$LINK_FILE" ]; then
  START_ADDRESS="$(head -n 1 "$LINK_FILE" | tr -d '\r\n')"
else
  START_ADDRESS="$PROJECT_FOLDER/index.html"
fi

# An online link needs the network. Right after the computer starts, Wi-Fi can take a
# little while, so wait for it (up to two minutes) instead of opening an error page.
if [[ "$START_ADDRESS" == http* ]]; then
  for attempt in $(seq 1 60); do
    if curl --silent --head --max-time 3 "${START_ADDRESS%%#*}" > /dev/null; then break; fi
    sleep 2
  done
fi

open -na "Google Chrome" --args \
  --user-data-dir="$CHROME_PROFILE" \
  --kiosk \
  --use-fake-ui-for-media-stream \
  --no-first-run \
  --disable-session-crashed-bubble \
  --noerrdialogs \
  "$START_ADDRESS"
