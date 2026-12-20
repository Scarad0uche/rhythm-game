# 🎵 Rhythm Game

A rhythm game inspired by **Project Sekai** where you press keys in sync with the music beat!

## 🎮 Gameplay

- **Notes fall down 4 lanes** from bottom to top
- **Press D, F, J, K** to hit notes when they reach the hit zone (the line at the top)
- **Build a combo** by hitting notes accurately
- **Three difficulty levels**: Easy, Normal, Hard
- **Accuracy-based scoring**: Perfect (100pts), Good (50pts), Bad (10pts), Miss (0pts)

## 🎯 Scoring System

| Judgment | Accuracy Window | Points |
|----------|-----------------|--------|
| **PERFECT** | ±0.1 beats | 100 |
| **GOOD** | ±0.2 beats | 50 |
| **BAD** | ±0.3 beats | 10 |
| **MISS** | > 0.3 beats late | 0 |

## 🎮 Controls

| Key | Action |
|-----|--------|
| **D** | Hit lane 1 (Red) |
| **F** | Hit lane 2 (Blue) |
| **J** | Hit lane 3 (Green) |
| **K** | Hit lane 4 (Orange) |
| **SPACE** | Start game / Return to menu |
| **LEFT/RIGHT ARROWS** | Browser: hit flick notes; Pygame menu: change difficulty |
| **Touch / mouse** | Browser: tap lanes, hold notes, trace slides, or swipe for flicks |

## ⚙️ Installation

### Requirements
- Python 3.7+
- pygame
- numpy

### Setup

```bash
# Install dependencies
pip install pygame numpy

# Run the game
python main.py
```

## 🕹️ How to Play

1. **Start the game**: Run `python main.py`
2. **Select difficulty**: Use LEFT/RIGHT arrows to choose Easy, Normal, or Hard
3. **Start playing**: Press SPACE
4. **Hit notes**: Press D, F, J, K as notes reach the hit zone line
5. **Build your combo**: Hit consecutive notes without missing
6. **View results**: After all notes, see your score, combo, and accuracy

## 📊 Game Features

- **Dynamic difficulty**: Three levels with different note patterns
- **Visual feedback**: Lane brightness changes when you press a key
- **Real-time judgment**: See PERFECT, GOOD, BAD, or MISS as you play
- **Statistics**: Track Perfect/Good/Bad/Miss counts
- **Accuracy calculation**: Final accuracy percentage on results screen

## 🎼 External Beatmaps

Every catalog song loads its BPM, audio offset, audio file (when present), and
Easy/Normal/Hard note lists from `beatmaps/<song-id>.json`. Add or edit a JSON
file there to author a chart; the `id` must match its filename. The Flask API
validates the file before creating a game.

Beat positions are quarter-note beat units: `1` is a quarter note, `0.5` an
eighth, `0.25` a sixteenth, and `0.333333` a triplet eighth. Notes are not
stored as seconds, so changing BPM changes their timing without changing the
chart. The browser uses the playing audio's current position as its beat clock
and applies `audio_offset_seconds` to align the chart. The offset is the audio
time (in seconds) at which chart beat `0` occurs; positive values delay beat 0.

Minimal chart shape:

```json
{
  "id": "example-song",
  "title": "Example Song",
  "bpm": 120,
  "audio_offset_seconds": 0,
  "duration_seconds": 60,
  "pitch_range_midi": [36, 84],
  "charts": {
    "EASY": { "notes": [{ "beat": 0, "lane": 0, "type": "tap" }] },
    "NORMAL": { "notes": [] },
    "HARD": { "notes": [] }
  }
}
```

Each note has a `beat` and either a `lane` (`0`–`3`, mapped to D/F/J/K) or a
MIDI `pitch`. Pitches map from the configured range, low pitches to left lanes
and high pitches to right lanes. Fast same-hand runs within half a beat are
alternated between the left and right lane pairs for comfortable two-hand play;
set `alternate_fast_hands` to `false` on a chart to preserve authored lanes.

Supported note types:

- `tap`: press its lane key at the target beat.
- `hold`: press and keep holding the lane through `end_beat`, then release.
- `flick`: press ← or → (or swipe) at the target beat; include `direction`.
- `slide`: press the first lane, then follow each `{ "beat", "lane" }` point in
  `path`; the first and last points must match the note's start and end.

The included Easy charts are lower-density tap-only charts across the same
four lanes; holds, flicks, and slides are introduced in Normal and Hard.

For songs with an included audio file, set `audio_file` to a filename inside
`static/audio/`. A local audio selection in the library can use a BPM override;
otherwise the beatmap's BPM is used.

## 🛠️ Development Notes

- Combo resets on any miss.
- The game ends when all chart notes are processed.

## 📝 Future Enhancements

- [ ] Leaderboard system
- [ ] Multiplayer mode

---

**Made with ❤️ using pygame**