"""Load and validate external song beatmaps."""

import json
import math
import re
from pathlib import Path


BEATMAP_DIR = Path(__file__).with_name("beatmaps")
DIFFICULTIES = ("EASY", "NORMAL", "HARD")
NOTE_TYPES = {"tap", "hold", "flick", "slide"}
SONG_ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


class BeatmapError(ValueError):
    """Raised when a beatmap is missing or has invalid data."""


def _finite_number(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise BeatmapError(f"{name} must be a number")
    try:
        value = float(value)
    except OverflowError as error:
        raise BeatmapError(f"{name} must be finite") from error
    if not math.isfinite(value):
        raise BeatmapError(f"{name} must be finite")
    return value


def _lane_for(note, pitch_range, name):
    if "pitch" in note:
        pitch = _finite_number(note["pitch"], f"{name}.pitch")
        low, high = pitch_range
        return min(3, max(0, int((pitch - low) / (high - low) * 4)))

    lane = note.get("lane")
    if isinstance(lane, bool) or not isinstance(lane, int) or not 0 <= lane < 4:
        raise BeatmapError(f"{name}.lane must be an integer from 0 to 3")
    return lane


def _normalize_note(raw_note, pitch_range, name):
    if not isinstance(raw_note, dict):
        raise BeatmapError(f"{name} must be an object")

    beat = _finite_number(raw_note.get("beat"), f"{name}.beat")
    if beat < 0:
        raise BeatmapError(f"{name}.beat cannot be negative")

    note_type = raw_note.get("type", "tap")
    if not isinstance(note_type, str) or note_type not in NOTE_TYPES:
        raise BeatmapError(f"{name}.type must be tap, hold, flick, or slide")

    note = {
        "beat": beat,
        "lane": _lane_for(raw_note, pitch_range, name),
        "type": note_type,
    }
    if "pitch" in raw_note:
        note["pitch"] = _finite_number(raw_note["pitch"], f"{name}.pitch")

    if note_type in {"hold", "slide"}:
        end_beat = _finite_number(raw_note.get("end_beat"), f"{name}.end_beat")
        if end_beat <= beat:
            raise BeatmapError(f"{name}.end_beat must be after its start beat")
        note["end_beat"] = end_beat

    if note_type == "flick":
        direction = raw_note.get("direction")
        if not isinstance(direction, str) or direction not in {"left", "right"}:
            raise BeatmapError(f"{name}.direction must be left or right")
        note["direction"] = direction

    if note_type == "slide":
        raw_path = raw_note.get("path")
        if not isinstance(raw_path, list) or len(raw_path) < 2:
            raise BeatmapError(f"{name}.path must contain at least two points")
        path = []
        for point_index, raw_point in enumerate(raw_path):
            point_name = f"{name}.path[{point_index}]"
            if not isinstance(raw_point, dict):
                raise BeatmapError(f"{point_name} must be an object")
            point_beat = _finite_number(raw_point.get("beat"), f"{point_name}.beat")
            point = {
                "beat": point_beat,
                "lane": _lane_for(raw_point, pitch_range, point_name),
            }
            if point_index and point_beat <= path[-1]["beat"]:
                raise BeatmapError(f"{point_name}.beat must increase along the path")
            path.append(point)
        if (
            path[0]["beat"] != beat
            or path[0]["lane"] != note["lane"]
            or path[-1]["beat"] != note["end_beat"]
            or path[-1]["beat"] <= beat
        ):
            raise BeatmapError(f"{name}.path must begin and end at the slide note endpoints")
        note["path"] = path

    return note


def _alternate_fast_hands(notes):
    previous = None
    for note in notes:
        if (
            previous is not None
            and note["beat"] - previous["beat"] <= 0.5
            and note["lane"] // 2 == previous["lane"] // 2
        ):
            desired_side = 1 - previous["lane"] // 2
            new_lane = desired_side * 2 + note["lane"] % 2
            lane_shift = new_lane - note["lane"]
            note["lane"] = new_lane
            for point in note.get("path", []):
                point["lane"] = min(3, max(0, point["lane"] + lane_shift))
        previous = note
    notes.sort(key=lambda note: (note["beat"], note["lane"]))


def load_beatmap(song_id):
    """Return a validated song definition, including normalized chart notes."""
    if not isinstance(song_id, str) or not SONG_ID_PATTERN.fullmatch(song_id):
        raise BeatmapError("Invalid song id")

    path = BEATMAP_DIR / f"{song_id}.json"
    try:
        with path.open(encoding="utf-8") as beatmap_file:
            song = json.load(beatmap_file)
    except FileNotFoundError as error:
        raise BeatmapError(f"No beatmap found for {song_id}") from error
    except json.JSONDecodeError as error:
        raise BeatmapError(f"Beatmap {song_id} contains invalid JSON") from error

    if not isinstance(song, dict) or song.get("id") != song_id:
        raise BeatmapError(f"Beatmap {song_id} has an invalid id")

    bpm = _finite_number(song.get("bpm"), "bpm")
    if not 40 <= bpm <= 240:
        raise BeatmapError("bpm must be between 40 and 240")
    song["bpm"] = bpm
    song["audio_offset_seconds"] = _finite_number(
        song.get("audio_offset_seconds", 0), "audio_offset_seconds"
    )
    if not isinstance(song.get("title"), str) or not song["title"].strip():
        raise BeatmapError("title must be a non-empty string")

    duration_seconds = _finite_number(song.get("duration_seconds"), "duration_seconds")
    if duration_seconds <= 0:
        raise BeatmapError("duration_seconds must be positive")
    song["duration_seconds"] = duration_seconds
    song["duration_beats"] = _finite_number(
        song.get("duration_beats", duration_seconds * bpm / 60),
        "duration_beats",
    )
    if song["duration_beats"] <= 0:
        raise BeatmapError("duration_beats must be positive")

    pitch_range = song.get("pitch_range_midi", [36, 84])
    if not isinstance(pitch_range, list) or len(pitch_range) != 2:
        raise BeatmapError("pitch_range_midi must contain increasing finite MIDI pitches")
    pitch_range = [
        _finite_number(value, f"pitch_range_midi[{index}]")
        for index, value in enumerate(pitch_range)
    ]
    if pitch_range[0] >= pitch_range[1]:
        raise BeatmapError("pitch_range_midi must contain increasing finite MIDI pitches")
    song["pitch_range_midi"] = pitch_range

    audio_file = song.get("audio_file")
    if audio_file is not None and (
        not isinstance(audio_file, str)
        or Path(audio_file).name != audio_file
        or "/" in audio_file
        or "\\" in audio_file
        or not audio_file
    ):
        raise BeatmapError("audio_file must be a file name")
    if audio_file and not (
        Path(__file__).with_name("static") / "audio" / audio_file
    ).is_file():
        raise BeatmapError(f"Audio file {audio_file} is missing from static/audio")

    charts = song.get("charts")
    if not isinstance(charts, dict):
        raise BeatmapError("charts must be an object")
    for difficulty in DIFFICULTIES:
        chart = charts.get(difficulty)
        if not isinstance(chart, dict) or not isinstance(chart.get("notes"), list):
            raise BeatmapError(f"charts.{difficulty}.notes must be an array")
        alternate_fast_hands = chart.get("alternate_fast_hands", True)
        if not isinstance(alternate_fast_hands, bool):
            raise BeatmapError(
                f"charts.{difficulty}.alternate_fast_hands must be a boolean"
            )
        if len(chart["notes"]) > 20000:
            raise BeatmapError(f"charts.{difficulty}.notes has too many notes")
        normalized = [
            _normalize_note(raw_note, pitch_range, f"charts.{difficulty}.notes[{index}]")
            for index, raw_note in enumerate(chart["notes"])
        ]
        normalized.sort(key=lambda note: (note["beat"], note["lane"]))
        if alternate_fast_hands:
            _alternate_fast_hands(normalized)
        chart["notes"] = normalized

    if audio_file:
        song["audio_file"] = audio_file
    return song
