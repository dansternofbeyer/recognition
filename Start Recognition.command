#!/bin/bash
# Start Recognition.command
# Opens the Recognition page full screen in Google Chrome, ready for an unattended show.
# Double-click this file in Finder. Quit with Cmd+Q.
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

open -na "Google Chrome" --args \
  --user-data-dir="$CHROME_PROFILE" \
  --kiosk \
  --use-fake-ui-for-media-stream \
  --no-first-run \
  --disable-session-crashed-bubble \
  --noerrdialogs \
  "$PROJECT_FOLDER/index.html"
