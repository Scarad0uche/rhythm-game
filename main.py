"""
Rhythm Game - A Python pygame-based rhythm game inspired by Project Sekai
Players press keys (D, F, J, K) to hit notes coming down 4 lanes in sync with the beat.
"""

import pygame
import numpy as np
import math
import sys
from enum import Enum
from dataclasses import dataclass
from typing import List, Tuple

# Constants
SCREEN_WIDTH = 1200
SCREEN_HEIGHT = 800
FPS = 60
LANE_COUNT = 4
LANE_KEYS = [pygame.K_d, pygame.K_f, pygame.K_j, pygame.K_k]
LANE_KEY_NAMES = ['D', 'F', 'J', 'K']

# Colors
BLACK = (0, 0, 0)
WHITE = (255, 255, 255)
GRAY = (128, 128, 128)
LIGHT_GRAY = (200, 200, 200)
DARK_GRAY = (64, 64, 64)
LANE_COLORS = [
    (255, 100, 100),  # Red
    (100, 150, 255),  # Blue
    (100, 255, 150),  # Green
    (255, 200, 100),  # Orange
]
PERFECT_COLOR = (0, 255, 100)
GOOD_COLOR = (100, 200, 255)
BAD_COLOR = (255, 150, 0)
MISS_COLOR = (200, 50, 50)


class Difficulty(Enum):
    EASY = 1
    NORMAL = 2
    HARD = 3


class JudgmentType(Enum):
    PERFECT = 100
    GOOD = 50
    BAD = 10
    MISS = 0


@dataclass
class Note:
    """A note that falls down a lane"""
    lane: int
    beat: float  # Beat number (0, 1, 1.5, 2, etc.)
    is_hit: bool = False
    judgment: JudgmentType = None


class BeatMap:
    """Represents a song's beatmap with notes"""
    
    def __init__(self, difficulty: Difficulty):
        self.difficulty = difficulty
        self.notes: List[Note] = []
        self.bpm = 120
        self.beat_duration = 60 / self.bpm  # seconds per beat
        self._generate_notes()
    
    def _generate_notes(self):
        """Generate a simple beatmap pattern based on difficulty"""
        num_measures = 32  # ~16 seconds at 120 BPM (4 beats per measure)
        
        if self.difficulty == Difficulty.EASY:
            # Simple pattern: one note every beat in alternating lanes
            for measure in range(num_measures):
                for beat in range(4):
                    beat_num = measure * 4 + beat
                    lane = beat % LANE_COUNT
                    self.notes.append(Note(lane=lane, beat=beat_num))
        
        elif self.difficulty == Difficulty.NORMAL:
            # Medium pattern: more varied, some streams
            for measure in range(num_measures):
                base_beat = measure * 4
                if measure % 2 == 0:
                    # Pattern 1: Alternating lanes on each beat
                    for beat in range(4):
                        lane = (beat + measure // 2) % LANE_COUNT
                        self.notes.append(Note(lane=lane, beat=base_beat + beat))
                else:
                    # Pattern 2: Double notes (two notes per beat)
                    for beat in range(4):
                        for offset in [0, 0.5]:
                            lane = (beat * 2 + beat + measure // 2) % LANE_COUNT
                            self.notes.append(Note(lane=lane, beat=base_beat + beat + offset))
        
        elif self.difficulty == Difficulty.HARD:
            # Complex pattern: fast streams, trills
            for measure in range(num_measures):
                base_beat = measure * 4
                # Triplet streams and fast patterns
                for beat in range(4):
                    for offset in [0, 1/3, 2/3]:
                        lane = ((beat * 3 + int(offset * 3)) + measure) % LANE_COUNT
                        self.notes.append(Note(lane=lane, beat=base_beat + beat + offset))
        
        self.notes.sort(key=lambda n: n.beat)


class GameState:
    """Main game state manager"""
    
    def __init__(self, difficulty: Difficulty):
        self.difficulty = difficulty
        self.beatmap = BeatMap(difficulty)
        self.combo = 0
        self.max_combo = 0
        self.score = 0
        self.perfect_count = 0
        self.good_count = 0
        self.bad_count = 0
        self.miss_count = 0
        self.start_time = pygame.time.get_ticks() / 1000.0
        self.current_beat = 0.0
        self.game_over = False
        self.note_index = 0  # Index of next note to check
        self.judgment_text = None
        self.judgment_timer = 0
        self.lane_press_time = [0] * LANE_COUNT  # Visual feedback for key presses
    
    def update(self, dt: float):
        """Update game state"""
        elapsed = pygame.time.get_ticks() / 1000.0 - self.start_time
        self.current_beat = elapsed / self.beatmap.beat_duration
        
        # Fade out key press visual feedback
        for i in range(LANE_COUNT):
            if self.lane_press_time[i] > 0:
                self.lane_press_time[i] -= dt
        
        # Update judgment text display
        if self.judgment_timer > 0:
            self.judgment_timer -= dt
        
        # Check for missed notes (notes that have passed the hit zone)
        while self.note_index < len(self.beatmap.notes):
            note = self.beatmap.notes[self.note_index]
            if note.is_hit:
                self.note_index += 1
                continue

            # If note is more than 0.3 beats past the current beat, it's missed
            if note.beat + 0.3 < self.current_beat:
                self.miss_count += 1
                self.combo = 0
                note.is_hit = True
                note.judgment = JudgmentType.MISS
                self.judgment_text = "MISS"
                self.judgment_timer = 0.3
                self.note_index += 1
            else:
                break
        
        # Check if all notes have been processed
        if self.note_index >= len(self.beatmap.notes):
            self.game_over = True
    
    def handle_key_press(self, key: int):
        """Handle a key press from the player"""
        if key not in LANE_KEYS:
            return
        
        lane = LANE_KEYS.index(key)
        self.lane_press_time[lane] = 0.1  # Visual feedback duration
        
        # Find the closest unplayed note in this lane
        best_note = None
        best_diff = float('inf')
        
        for note in self.beatmap.notes:
            if note.is_hit or note.lane != lane:
                continue
            
            diff = abs(note.beat - self.current_beat)
            if diff < best_diff and diff < 0.3:  # Hit window: ±0.3 beats
                best_note = note
                best_diff = diff
        
        if best_note:
            best_note.is_hit = True
            # Determine judgment based on accuracy
            if best_diff < 0.1:  # ±0.1 beats
                judgment = JudgmentType.PERFECT
                self.score += 100
                self.perfect_count += 1
                self.combo += 1
                self.judgment_text = "PERFECT"
            elif best_diff < 0.2:  # ±0.2 beats
                judgment = JudgmentType.GOOD
                self.score += 50
                self.good_count += 1
                self.combo += 1
                self.judgment_text = "GOOD"
            else:  # ±0.3 beats
                judgment = JudgmentType.BAD
                self.score += 10
                self.bad_count += 1
                self.combo += 1
                self.judgment_text = "BAD"
            
            best_note.judgment = judgment
            self.max_combo = max(self.max_combo, self.combo)
            self.judgment_timer = 0.3


class RhythmGame:
    """Main game class"""
    
    def __init__(self):
        pygame.init()
        self.screen = pygame.display.set_mode((SCREEN_WIDTH, SCREEN_HEIGHT))
        pygame.display.set_caption("Rhythm Game")
        self.clock = pygame.time.Clock()
        self.font_large = pygame.font.Font(None, 48)
        self.font_medium = pygame.font.Font(None, 36)
        self.font_small = pygame.font.Font(None, 24)
        
        self.game_state = None
        self.start_screen = True
        self.selected_difficulty = 0
        
        # Create a simple beep sound for audio feedback
        self.create_audio_feedback()
    
    def create_audio_feedback(self):
        """Create a simple beep sound using numpy"""
        try:
            sample_rate = 22050
            duration = 0.1
            frequency = 440
            frames = int(sample_rate * duration)
            arr = np.sin(2.0 * np.pi * frequency * np.linspace(0, duration, frames))
            arr = (arr * 32767).astype(np.int16)
            arr = np.repeat(arr.reshape(frames, 1), 2, axis=1)
            self.beep_sound = pygame.sndarray.make_sound(arr)
        except:
            self.beep_sound = None
    
    def show_start_screen(self):
        """Display the difficulty selection screen"""
        difficulties = [Difficulty.EASY, Difficulty.NORMAL, Difficulty.HARD]
        difficulty_names = ["EASY", "NORMAL", "HARD"]
        
        self.screen.fill(BLACK)
        
        # Title
        title = self.font_large.render("RHYTHM GAME", True, WHITE)
        self.screen.blit(title, (SCREEN_WIDTH // 2 - title.get_width() // 2, 50))
        
        # Instructions
        inst1 = self.font_small.render("Press D, F, J, K to hit notes", True, LIGHT_GRAY)
        inst2 = self.font_small.render("Hit notes on the beat to build a combo!", True, LIGHT_GRAY)
        self.screen.blit(inst1, (SCREEN_WIDTH // 2 - inst1.get_width() // 2, 150))
        self.screen.blit(inst2, (SCREEN_WIDTH // 2 - inst2.get_width() // 2, 190))
        
        # Difficulty selection
        select_text = self.font_medium.render("Select Difficulty:", True, WHITE)
        self.screen.blit(select_text, (SCREEN_WIDTH // 2 - select_text.get_width() // 2, 280))
        
        for i, name in enumerate(difficulty_names):
            color = PERFECT_COLOR if i == self.selected_difficulty else LIGHT_GRAY
            text = self.font_medium.render(name, True, color)
            x = SCREEN_WIDTH // 2 - 300 + i * 300
            y = 360
            self.screen.blit(text, (x - text.get_width() // 2, y))
            
            if i == self.selected_difficulty:
                pygame.draw.rect(self.screen, PERFECT_COLOR, 
                               (x - text.get_width() // 2 - 10, y - 10, 
                                text.get_width() + 20, text.get_height() + 20), 3)
        
        # Start instruction
        start_text = self.font_small.render("Press SPACE to start, LEFT/RIGHT arrows to change difficulty", True, GRAY)
        self.screen.blit(start_text, (SCREEN_WIDTH // 2 - start_text.get_width() // 2, 500))
        
        pygame.display.flip()
    
    def show_game_screen(self):
        """Render the game screen during gameplay"""
        self.screen.fill(BLACK)
        
        # Calculate lane positions
        lane_width = SCREEN_WIDTH // LANE_COUNT
        lane_x_positions = [i * lane_width + lane_width // 2 for i in range(LANE_COUNT)]
        
        # Hit zone position (top of the screen)
        hit_zone_y = 100
        note_size = 40
        
        # Draw lanes and hit zones
        for i in range(LANE_COUNT):
            x = i * lane_width
            # Lane background
            color = LANE_COLORS[i]
            brightness = 0.3 if self.game_state.lane_press_time[i] <= 0 else 0.6
            lane_color = tuple(int(c * brightness) for c in color)
            pygame.draw.rect(self.screen, lane_color, (x, 0, lane_width, SCREEN_HEIGHT))
            
            # Hit zone indicator line
            pygame.draw.line(self.screen, LIGHT_GRAY, (x, hit_zone_y), (x + lane_width, hit_zone_y), 2)
            
            # Key label
            key_label = self.font_small.render(LANE_KEY_NAMES[i], True, WHITE)
            self.screen.blit(key_label, (x + lane_width // 2 - key_label.get_width() // 2, 20))
        
        # Draw notes
        for note in self.game_state.beatmap.notes:
            # Calculate note position based on current beat
            beats_until_hit = note.beat - self.game_state.current_beat
            # Notes travel from bottom to top
            # At -4 beats: y = SCREEN_HEIGHT
            # At 0 beats: y = hit_zone_y
            note_y = hit_zone_y + beats_until_hit * (SCREEN_HEIGHT - hit_zone_y) / 4
            
            # Only draw notes that are visible
            if note_y < SCREEN_HEIGHT and note_y > -100:
                x = lane_x_positions[note.lane]
                
                if note.is_hit:
                    # Draw judgment text at hit location
                    if note.judgment == JudgmentType.PERFECT:
                        color = PERFECT_COLOR
                    elif note.judgment == JudgmentType.GOOD:
                        color = GOOD_COLOR
                    elif note.judgment == JudgmentType.BAD:
                        color = BAD_COLOR
                    else:
                        color = MISS_COLOR
                else:
                    color = LANE_COLORS[note.lane]
                
                pygame.draw.circle(self.screen, color, (int(x), int(note_y)), note_size // 2)
        
        # Draw UI
        # Score
        score_text = self.font_medium.render(f"Score: {self.game_state.score}", True, WHITE)
        self.screen.blit(score_text, (20, 20))
        
        # Combo
        combo_color = PERFECT_COLOR if self.game_state.combo > 0 else LIGHT_GRAY
        combo_text = self.font_large.render(f"Combo: {self.game_state.combo}", True, combo_color)
        self.screen.blit(combo_text, (SCREEN_WIDTH // 2 - combo_text.get_width() // 2, 20))
        
        # Judgment display
        if self.game_state.judgment_timer > 0:
            if self.game_state.judgment_text == "PERFECT":
                color = PERFECT_COLOR
            elif self.game_state.judgment_text == "GOOD":
                color = GOOD_COLOR
            elif self.game_state.judgment_text == "BAD":
                color = BAD_COLOR
            else:
                color = MISS_COLOR
            
            judgment_text = self.font_large.render(self.game_state.judgment_text, True, color)
            self.screen.blit(judgment_text, 
                           (SCREEN_WIDTH // 2 - judgment_text.get_width() // 2, 
                            SCREEN_HEIGHT // 2 - judgment_text.get_height() // 2))
        
        # Stats
        stats_text = self.font_small.render(
            f"Perfect: {self.game_state.perfect_count}  Good: {self.game_state.good_count}  "
            f"Bad: {self.game_state.bad_count}  Miss: {self.game_state.miss_count}",
            True, LIGHT_GRAY
        )
        self.screen.blit(stats_text, (20, SCREEN_HEIGHT - 40))
        
        pygame.display.flip()
    
    def show_results_screen(self):
        """Display results after game ends"""
        self.screen.fill(BLACK)
        
        # Calculate accuracy
        total_notes = self.game_state.perfect_count + self.game_state.good_count + \
                     self.game_state.bad_count + self.game_state.miss_count
        if total_notes > 0:
            accuracy = (self.game_state.perfect_count * 100 + self.game_state.good_count * 50) / (total_notes * 100) * 100
        else:
            accuracy = 0
        
        # Title
        title = self.font_large.render("RESULTS", True, WHITE)
        self.screen.blit(title, (SCREEN_WIDTH // 2 - title.get_width() // 2, 50))
        
        y_pos = 150
        line_spacing = 50
        
        # Results
        results = [
            (f"Final Score: {self.game_state.score}", WHITE),
            (f"Max Combo: {self.game_state.max_combo}", WHITE),
            (f"Accuracy: {accuracy:.1f}%", WHITE),
            ("", WHITE),
            (f"Perfect: {self.game_state.perfect_count}", PERFECT_COLOR),
            (f"Good: {self.game_state.good_count}", GOOD_COLOR),
            (f"Bad: {self.game_state.bad_count}", BAD_COLOR),
            (f"Miss: {self.game_state.miss_count}", MISS_COLOR),
        ]
        
        for text, color in results:
            if text:
                result_text = self.font_medium.render(text, True, color)
                self.screen.blit(result_text, (SCREEN_WIDTH // 2 - result_text.get_width() // 2, y_pos))
            y_pos += line_spacing
        
        # Return to menu
        return_text = self.font_small.render("Press SPACE to return to menu", True, GRAY)
        self.screen.blit(return_text, (SCREEN_WIDTH // 2 - return_text.get_width() // 2, SCREEN_HEIGHT - 100))
        
        pygame.display.flip()
    
    def run(self):
        """Main game loop"""
        running = True
        in_game = False
        show_results = False
        
        while running:
            dt = self.clock.tick(FPS) / 1000.0
            
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    running = False
                
                if event.type == pygame.KEYDOWN:
                    if self.start_screen:
                        if event.key == pygame.K_SPACE:
                            difficulty = [Difficulty.EASY, Difficulty.NORMAL, Difficulty.HARD][self.selected_difficulty]
                            self.game_state = GameState(difficulty)
                            self.start_screen = False
                            in_game = True
                        elif event.key == pygame.K_LEFT:
                            self.selected_difficulty = (self.selected_difficulty - 1) % 3
                        elif event.key == pygame.K_RIGHT:
                            self.selected_difficulty = (self.selected_difficulty + 1) % 3
                    
                    elif in_game and not show_results:
                        self.game_state.handle_key_press(event.key)
                    
                    elif show_results:
                        if event.key == pygame.K_SPACE:
                            self.start_screen = True
                            in_game = False
                            show_results = False
            
            if self.start_screen:
                self.show_start_screen()
            elif in_game:
                self.game_state.update(dt)
                if self.game_state.game_over:
                    in_game = False
                    show_results = True
                self.show_game_screen()
            elif show_results:
                self.show_results_screen()
        
        pygame.quit()
        sys.exit()


if __name__ == "__main__":
    game = RhythmGame()
    game.run()
