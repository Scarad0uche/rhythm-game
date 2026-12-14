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
| **LEFT/RIGHT ARROWS** | Change difficulty |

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

## 🎼 Beatmap Generation

Currently uses procedurally generated beatmaps:
- **Easy**: One note per beat in alternating lanes
- **Normal**: Mixed patterns with occasional double notes
- **Hard**: Fast triplet streams and complex patterns

Future versions can support loading custom songs with `.mp3` or `.wav` files!

## 🛠️ Development Notes

- BPM: 120 (beats per minute)
- Notes spawn 4 beats before the hit zone
- Combo resets on any miss
- Game ends when all notes are processed

## 📝 Future Enhancements

- [ ] Custom song/beatmap support
- [ ] Sound effects and music playback
- [ ] Leaderboard system
- [ ] More complex note patterns
- [ ] Hold notes and special mechanics
- [ ] Multiplayer mode

---

**Made with ❤️ using pygame**