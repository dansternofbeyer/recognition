# Recognition — Gallery guide

Two parts: a one-time setup (for whoever installs the piece) and the daily routine
(for docents and curators).

---

## Daily: turning Recognition on and off

**On**
1. Turn on the projector.
2. Turn on the Mac mini (power button on the back).
3. Wait about a minute. The face appears on the sculpture by itself.

**Off**
1. On the Mac mini: Apple menu  → **Shut Down**. (Or press Cmd+Q to quit the show, then shut down.)
2. Turn off the projector.

**If something looks wrong**
- *Black sculpture, nobody being tracked:* stand in front of the camera. When nobody is there,
  the piece shows the room (or black, depending on the setup).
- *A message in the bottom-left corner:* it says what's wrong (camera unplugged, no internet).
  The show keeps retrying on its own. Check the camera's USB cable and the privacy shutter.
- *Anything else:* shut down and turn on again.

---

## One-time setup

### 1. Plan the layout (any computer)
1. Open the 3D layout page: `layout.html` (online at the project's GitHub Pages address, or
   from this folder).
2. Set the gallery size, then move the sculpture, projector and webcam to their real positions.
   Enter the projector's throw ratio from its spec sheet; press *MX Brio 90° / 78° / 65°* to match
   the camera's field of view.
3. Check with the test grid that TOP reads upright on the sculpture and the red eye crosshairs
   sit on the sculpture's eyes. Press *Start live webcam* to try the tracking.

### 2. Make the Gallery Mode link
- **Start Gallery Mode** opens the show with these settings in a new tab (click once for full screen).
- **Copy link** copies a link that starts the show with these settings on any computer.
- **Save gallery-link.txt** saves that link as a file for the gallery computer.

The link holds everything: framing, eye targets, the sculpture-outline mask, output turn,
camera resolution. If you change the layout later, save a new gallery-link.txt.

### 3. Prepare the gallery computer (Mac mini)
1. Install Google Chrome.
2. Copy this project folder to the Mac mini and put `gallery-link.txt` inside it.
3. Double-click `Start Recognition.command` once to test (macOS may ask: right-click → Open).
   Quit with Cmd+Q.
4. Make it start by itself: System Settings → General → Login Items → **+** →
   choose `Start Recognition.command`.
5. Make the Mac log in by itself: System Settings → Users & Groups → *Automatically log in as*.
6. Turn off sleep and screen savers: System Settings → Lock Screen (never turn off display,
   never start screen saver) and Energy (prevent automatic sleeping). Do the same on the projector.
7. Camera (Logitech MX Brio): in Logi Options+, pick the field of view you used in the layout
   page, leave digital zoom at 1×, and check the privacy shutter is open.

### Optional: switch on and off by itself
macOS can power the Mac mini on and off at set times. In Terminal (asks for the admin password):

```bash
sudo pmset repeat wakeorpoweron MTWRFSU 09:45:00 shutdown MTWRFSU 18:15:00
```

Change the times to the gallery's hours (`MTWRFSU` = every day). Many projectors can also be
scheduled, or put on a smart plug.

### Online or offline?
- A Gallery Mode link to the GitHub Pages site needs internet when the show starts (the face
  detector downloads then). The launcher waits up to two minutes for the network after start-up.
- Without reliable internet, use the copy of the folder on the Mac mini: open `layout.html` from
  the folder on that Mac and press *Start Gallery Mode* there, or save a gallery-link.txt made
  from that local page. The face detector still downloads from the internet at start-up for
  now; a fully offline version is possible as a later step.
