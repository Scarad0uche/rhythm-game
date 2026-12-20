import json
import tempfile
import time
from types import SimpleNamespace
import unittest
from pathlib import Path
from unittest.mock import patch

import beatmap_loader
from beatmap_loader import BeatmapError, load_beatmap


class BeatmapLoaderTests(unittest.TestCase):
    def test_catalog_charts_support_subdivisions_and_note_types(self):
        beatmap_files = sorted(beatmap_loader.BEATMAP_DIR.glob("*.json"))
        self.assertEqual(len(beatmap_files), 9)
        hard_beats = []

        for path in beatmap_files:
            with self.subTest(song=path.stem):
                song = load_beatmap(path.stem)
                self.assertEqual(set(song["charts"]), {"EASY", "NORMAL", "HARD"})
                all_types = {
                    note["type"]
                    for chart in song["charts"].values()
                    for note in chart["notes"]
                }
                self.assertEqual(all_types, {"tap", "hold", "flick", "slide"})
                easy_notes = song["charts"]["EASY"]["notes"]
                self.assertEqual({note["type"] for note in easy_notes}, {"tap"})
                self.assertEqual({note["lane"] for note in easy_notes}, {0, 1, 2, 3})
                self.assertLess(
                    len(easy_notes), len(song["charts"]["NORMAL"]["notes"])
                )
                self.assertLess(
                    len(song["charts"]["NORMAL"]["notes"]),
                    len(song["charts"]["HARD"]["notes"]),
                )
                song_hard_beats = [
                    note["beat"] for note in song["charts"]["HARD"]["notes"]
                ]
                self.assertTrue(any(
                    abs(beat % 1 - 0.25) < 1e-6 for beat in song_hard_beats
                ))
                hard_beats.extend(song_hard_beats)

        self.assertTrue(any(abs(beat % 1 - 1 / 3) < 1e-6 for beat in hard_beats))

    def test_pitch_mapping_and_fast_hand_alternation(self):
        song = {
            "id": "test-song",
            "title": "Test Song",
            "bpm": 120,
            "audio_offset_seconds": 0,
            "duration_seconds": 10,
            "pitch_range_midi": [36, 84],
            "charts": {
                difficulty: {
                    "notes": (
                        [
                            {"beat": 0, "pitch": 36, "type": "tap"},
                            {"beat": 0.5, "pitch": 36, "type": "tap"},
                            {"beat": 1.5, "pitch": 84, "type": "tap"},
                        ]
                        if difficulty == "EASY"
                        else []
                    )
                }
                for difficulty in beatmap_loader.DIFFICULTIES
            },
        }
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "test-song.json").write_text(
                json.dumps(song), encoding="utf-8"
            )
            with patch.object(beatmap_loader, "BEATMAP_DIR", Path(directory)):
                notes = load_beatmap("test-song")["charts"]["EASY"]["notes"]

        self.assertEqual([note["lane"] for note in notes], [0, 2, 3])

    def test_audio_offset_defines_when_chart_beat_zero_occurs(self):
        from app import _session_current_beat

        session = {
            "state": SimpleNamespace(
                beatmap=SimpleNamespace(beat_duration=0.5)
            ),
            "audio_offset_seconds": 1,
        }
        self.assertEqual(_session_current_beat(session, elapsed=6), 0)

    def test_catalog_api_serializes_external_metadata_and_slides(self):
        from app import app, game_sessions

        app.config["TESTING"] = True
        client = app.test_client()
        try:
            for path in beatmap_loader.BEATMAP_DIR.glob("*.json"):
                with self.subTest(song=path.stem):
                    response = client.post(
                        "/api/game/create",
                        json={"song_id": path.stem, "difficulty": "NORMAL"},
                    )
                    self.assertEqual(response.status_code, 200)
                    game = response.get_json()
                    self.assertGreater(game["bpm"], 0)
                    self.assertIn("audio_offset_seconds", game)
                    if path.stem == "static-hearts":
                        slide = next(
                            note for note in game["notes"] if note["type"] == "slide"
                        )
                        self.assertEqual(slide["path"][0]["beat"], slide["beat"])
                        self.assertGreater(slide["end_beat"], slide["beat"])
                        self.assertEqual(
                            len(slide["hold_waypoints"]), len(slide["path"])
                        )
        finally:
            game_sessions.clear()

    def test_flick_requires_the_charted_direction(self):
        from app import GAME_START_COUNTDOWN, app, game_sessions

        app.config["TESTING"] = True
        client = app.test_client()
        try:
            game = client.post(
                "/api/game/create",
                json={"song_id": "static-hearts", "difficulty": "NORMAL"},
            ).get_json()
            session = game_sessions[game["session_id"]]
            session["creation_time"] = time.time() - GAME_START_COUNTDOWN - 1
            flick = next(note for note in game["notes"] if note["type"] == "flick")
            hit_url = f"/api/game/{game['session_id']}/hit"

            missing_direction = client.post(
                hit_url,
                json={
                    "lane": flick["lane"],
                    "current_beat": flick["beat"],
                    "action": "flick",
                },
            )
            self.assertEqual(missing_direction.status_code, 400)
            wrong_direction = "left" if flick["direction"] == "right" else "right"
            ignored = client.post(
                hit_url,
                json={
                    "lane": flick["lane"],
                    "current_beat": flick["beat"],
                    "action": "flick",
                    "direction": wrong_direction,
                },
            ).get_json()
            self.assertIsNone(ignored["hit_note_id"])
            accepted = client.post(
                hit_url,
                json={
                    "lane": flick["lane"],
                    "current_beat": flick["beat"],
                    "action": "flick",
                    "direction": flick["direction"],
                },
            ).get_json()
            self.assertEqual(accepted["hit_note_id"], flick["id"])
        finally:
            game_sessions.clear()

    def test_hold_uses_its_external_end_beat(self):
        from app import GAME_START_COUNTDOWN, app, game_sessions

        app.config["TESTING"] = True
        client = app.test_client()
        try:
            game = client.post(
                "/api/game/create",
                json={"song_id": "static-hearts", "difficulty": "NORMAL"},
            ).get_json()
            session = game_sessions[game["session_id"]]
            session["creation_time"] = time.time() - GAME_START_COUNTDOWN - 1
            hold = next(note for note in game["notes"] if note["type"] == "hold")
            hit_url = f"/api/game/{game['session_id']}/hit"
            started = client.post(
                hit_url,
                json={"lane": hold["lane"], "current_beat": hold["beat"]},
            ).get_json()
            self.assertTrue(started["hold_started"])

            released = client.post(
                f"/api/game/{game['session_id']}/release",
                json={
                    "lane": hold["lane"],
                    "current_beat": hold["end_beat"],
                },
            ).get_json()
            self.assertEqual(released["completed_hold"]["judgment"], "PERFECT")
        finally:
            game_sessions.clear()

    def test_slide_input_follows_its_charted_lane_checkpoints(self):
        from app import GAME_START_COUNTDOWN, app, game_sessions

        app.config["TESTING"] = True
        client = app.test_client()
        try:
            game = client.post(
                "/api/game/create",
                json={"song_id": "static-hearts", "difficulty": "NORMAL"},
            ).get_json()
            session = game_sessions[game["session_id"]]
            session["creation_time"] = time.time() - GAME_START_COUNTDOWN - 1
            slide = next(note for note in game["notes"] if note["type"] == "slide")

            started = client.post(
                f"/api/game/{game['session_id']}/hit",
                json={"lane": slide["lane"], "current_beat": slide["beat"]},
            ).get_json()
            self.assertTrue(started["hold_started"])
            self.assertEqual(started["note_type"], "slide")

            checkpoint = slide["path"][1]
            progress = client.post(
                f"/api/game/{game['session_id']}/hit",
                json={"lane": checkpoint["lane"], "current_beat": checkpoint["beat"]},
            ).get_json()
            self.assertEqual(progress["slide_checkpoint"], 2)

            endpoint = slide["path"][-1]
            completed = client.post(
                f"/api/game/{game['session_id']}/hit",
                json={"lane": endpoint["lane"], "current_beat": endpoint["beat"]},
            ).get_json()
            self.assertEqual(completed["completed_hold"]["judgment"], "PERFECT")
            self.assertFalse(session["active_holds"])
        finally:
            game_sessions.clear()

    def test_invalid_song_id_is_rejected(self):
        with self.assertRaises(BeatmapError):
            load_beatmap("../outside")


if __name__ == "__main__":
    unittest.main()
