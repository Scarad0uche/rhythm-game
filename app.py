"""
Flask web server for Rhythm Game
Serves the web interface and provides API for game logic
"""

from flask import Flask, render_template, jsonify, request
from flask_cors import CORS
import json
import math
import pygame
import time
from main import GameState, Difficulty, JudgmentType, LANE_KEYS, Note

app = Flask(__name__, template_folder='templates', static_folder='static')
CORS(app)

# Store active game sessions
game_sessions = {}
session_counter = 0

# Countdown duration before notes start (in seconds)
GAME_START_COUNTDOWN = 5.0
# Time it takes a note to travel from the top of the lanes to the hit zone.
# At 120 BPM this is four beats.
INITIAL_NOTE_LEAD_BEATS = 4
HOLD_TICK_BEATS = 1 / 8
HOLD_POINTS_PER_TICK = 6
SONG_PATTERNS = {
    'static-hearts': {
        'lane_map': (0, 1, 2, 3),
        'echo_phases': (),
        'echo_lane_offset': 1,
    },
    'violet-afterimage': {
        'lane_map': (1, 0, 3, 2),
        'echo_phases': (1,),
        'echo_lane_offset': 2,
    },
    'offline-forever': {
        'lane_map': (2, 1, 3, 0),
        'echo_phases': (0, 2),
        'echo_lane_offset': 3,
    },
    'chrome-angel': {
        'lane_map': (1, 0, 3, 2),
        'echo_phases': (2,),
        'echo_lane_offset': 2,
    },
    'velvet-riot': {
        'lane_map': (2, 0, 1, 3),
        'echo_phases': (1, 3),
        'echo_lane_offset': 1,
    },
    'leather-lightning': {
        'lane_map': (3, 1, 0, 2),
        'echo_phases': (0, 2),
        'echo_lane_offset': 3,
    },
    'starlight-signal': {
        'lane_map': (2, 3, 0, 1),
        'echo_phases': (0, 1),
        'echo_lane_offset': 1,
    },
    'neon-halo': {
        'lane_map': (1, 3, 2, 0),
        'echo_phases': (0, 3),
        'echo_lane_offset': 2,
    },
    'pixel-heartbeat': {
        'lane_map': (3, 0, 2, 1),
        'echo_phases': (1, 2),
        'echo_lane_offset': 3,
    },
    'sugar-reverie': {
        'lane_map': (3, 2, 1, 0),
        'echo_phases': (3,),
        'echo_lane_offset': 1,
    },
    'porcelain-parade': {
        'lane_map': (0, 2, 1, 3),
        'echo_phases': (1,),
        'echo_lane_offset': 3,
    },
    'ribbon-waltz': {
        'lane_map': (1, 3, 0, 2),
        'echo_phases': (0, 2),
        'echo_lane_offset': 2,
    },
}


def _apply_song_pattern(beatmap, song_id):
    profile = SONG_PATTERNS[song_id]
    notes = beatmap.notes
    for note in notes:
        note.lane = profile['lane_map'][note.lane]

    occupied = {(float(note.beat), note.lane) for note in notes}
    echoes = []
    for note in notes:
        beat = float(note.beat)
        if (
            not beat.is_integer()
            or int(beat) % 4 not in profile['echo_phases']
        ):
            continue

        echo_beat = beat + 0.5
        echo_lane = (note.lane + profile['echo_lane_offset']) % len(LANE_KEYS)
        if (echo_beat, echo_lane) in occupied:
            continue
        occupied.add((echo_beat, echo_lane))
        echoes.append(Note(lane=echo_lane, beat=echo_beat))

    notes.extend(echoes)
    notes.sort(key=lambda note: note.beat)


def _hold_note_end_beats(notes, difficulty):
    duration = 1.0 if difficulty == Difficulty.HARD else 2.0
    hold_ends = {}
    for note_id, note in enumerate(notes):
        if note.beat % 16 != 8:
            continue
        next_same_lane = next(
            (later.beat for later in notes[note_id + 1:] if later.lane == note.lane),
            None,
        )
        if next_same_lane is None or next_same_lane - note.beat >= duration + 0.3:
            hold_ends[note_id] = note.beat + duration
    return hold_ends


def _hold_waypoints(lane, start_beat, end_beat):
    center = lane + 0.5
    midpoint = (start_beat + end_beat) / 2
    return [
        {'time': start_beat, 'x': center, 'width': 0.46},
        {'time': midpoint, 'x': center + 0.045, 'width': 0.52},
        {'time': end_beat, 'x': center, 'width': 0.46},
    ]


def _judgment_for_timing(diff):
    if diff < 0.1:
        return JudgmentType.PERFECT
    if diff < 0.2:
        return JudgmentType.GOOD
    if diff < 0.3:
        return JudgmentType.BAD
    return JudgmentType.MISS


def _apply_judgment(game_state, judgment):
    if judgment == JudgmentType.MISS:
        game_state.miss_count += 1
        game_state.combo = 0
        return

    game_state.score += judgment.value
    if judgment == JudgmentType.PERFECT:
        game_state.perfect_count += 1
    elif judgment == JudgmentType.GOOD:
        game_state.good_count += 1
    else:
        game_state.bad_count += 1
    game_state.combo += 1
    game_state.max_combo = max(game_state.max_combo, game_state.combo)


def _process_hold_ticks(game_state, hold, current_beat):
    hits = 0
    misses = 0
    while (
        hold['next_tick_beat'] < hold['end_beat']
        and hold['next_tick_beat'] <= current_beat
    ):
        if hold['pressed']:
            game_state.score += HOLD_POINTS_PER_TICK
            game_state.perfect_count += 1
            game_state.combo += 1
            game_state.max_combo = max(game_state.max_combo, game_state.combo)
            hits += 1
        else:
            game_state.miss_count += 1
            game_state.combo = 0
            misses += 1
        hold['next_tick_beat'] += HOLD_TICK_BEATS
    return hits, misses


def _finish_hold(game_state, hold, current_beat):
    note = game_state.beatmap.notes[hold['note_id']]
    timing_diff = abs(hold['end_beat'] - current_beat)
    judgment = _judgment_for_timing(timing_diff)
    _apply_judgment(game_state, judgment)

    note.is_hit = True
    note.judgment = judgment
    game_state.judgment_text = judgment.name
    game_state.judgment_timer = 0.3
    return {
        'lane': hold['lane'],
        'note_id': hold['note_id'],
        'judgment': judgment.name,
    }


def _session_elapsed(session_data):
    now = session_data['paused_at']
    if now is None:
        now = time.time()
    return max(
        0,
        now - session_data['creation_time'] - session_data['paused_seconds'],
    )


def _advance_game_session(session_data, dt):
    game_state = session_data['state']
    elapsed = _session_elapsed(session_data)
    in_countdown = elapsed < GAME_START_COUNTDOWN
    active_hold_note_ids = {
        hold['note_id'] for hold in session_data['active_holds'].values()
    }
    unplayed_before_update = {
        note_id for note_id, note in enumerate(game_state.beatmap.notes)
        if not note.is_hit and note_id not in active_hold_note_ids
    }
    if not in_countdown:
        target_beat = (
            elapsed - GAME_START_COUNTDOWN
        ) / game_state.beatmap.beat_duration
        game_state.start_time = (
            pygame.time.get_ticks() / 1000
            - target_beat * game_state.beatmap.beat_duration
        )
        for note_id in active_hold_note_ids:
            game_state.beatmap.notes[note_id].is_hit = True
        game_state.update(dt)
        for note_id in active_hold_note_ids:
            game_state.beatmap.notes[note_id].is_hit = False

    completed_holds = []
    hold_tick_hits = 0
    hold_tick_misses = 0
    if not in_countdown:
        for lane, hold in list(session_data['active_holds'].items()):
            tick_hits, tick_misses = _process_hold_ticks(
                game_state,
                hold,
                game_state.current_beat,
            )
            hold_tick_hits += tick_hits
            hold_tick_misses += tick_misses

            if game_state.current_beat >= hold['end_beat'] + 0.3:
                completed_holds.append(
                    _finish_hold(game_state, hold, game_state.current_beat)
                )
                del session_data['active_holds'][lane]

    missed_note_ids = [
        note_id for note_id in unplayed_before_update
        if game_state.beatmap.notes[note_id].judgment == JudgmentType.MISS
    ]
    return {
        'combo': game_state.combo,
        'score': game_state.score,
        'game_over': game_state.game_over and not session_data['active_holds'],
        'missed_note_ids': missed_note_ids,
        'completed_holds': completed_holds,
        'hold_tick_hits': hold_tick_hits,
        'hold_tick_misses': hold_tick_misses,
        'in_countdown': in_countdown,
        'countdown_remaining': max(0, GAME_START_COUNTDOWN - elapsed),
        'elapsed_seconds': elapsed,
        'current_beat': game_state.current_beat,
        'paused': False,
    }


@app.route('/')
def index():
    """Serve the main game page"""
    return render_template('index.html')


@app.route('/api/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({'status': 'ok'})


@app.route('/api/game/create', methods=['POST'])
def create_game():
    """Create a new game session"""
    global session_counter
    
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'error': 'Expected a JSON request body'}), 400

    difficulty = data.get('difficulty', 'NORMAL')
    song_id = data.get('song_id', 'static-hearts')
    if song_id not in SONG_PATTERNS:
        return jsonify({'error': 'Invalid song'}), 400
    
    # Map difficulty string to enum
    difficulty_map = {
        'EASY': Difficulty.EASY,
        'NORMAL': Difficulty.NORMAL,
        'HARD': Difficulty.HARD,
    }
    
    session_id = str(session_counter)
    session_counter += 1
    
    game_state = GameState(difficulty_map.get(difficulty, Difficulty.NORMAL))
    _apply_song_pattern(game_state.beatmap, song_id)
    hold_end_beats = _hold_note_end_beats(
        game_state.beatmap.notes,
        game_state.difficulty,
    )
    for note in game_state.beatmap.notes:
        note.beat += INITIAL_NOTE_LEAD_BEATS
    game_sessions[session_id] = {
        'state': game_state,
        'creation_time': time.time(),
        'paused_at': None,
        'paused_seconds': 0,
        'hold_end_beats': hold_end_beats,
        'active_holds': {},
    }
    
    # Serialize beatmap notes
    notes = []
    for note_id, note in enumerate(game_state.beatmap.notes):
        serialized_note = {
            'lane': note.lane,
            'beat': note.beat,
            'id': note_id,
        }
        if note_id in hold_end_beats:
            hold_end_beat = hold_end_beats[note_id] + INITIAL_NOTE_LEAD_BEATS
            serialized_note['hold_end_beat'] = (
                hold_end_beat
            )
            serialized_note['hold_waypoints'] = _hold_waypoints(
                note.lane,
                note.beat,
                hold_end_beat,
            )
        notes.append(serialized_note)
    
    return jsonify({
        'session_id': session_id,
        'song_id': song_id,
        'notes': notes,
        'bpm': game_state.beatmap.bpm,
        'beat_duration': game_state.beatmap.beat_duration,
        'total_beats': max([n['beat'] for n in notes]) if notes else 0,
        'countdown_duration': GAME_START_COUNTDOWN,
    })


@app.route('/api/game/<session_id>/hit', methods=['POST'])
def handle_hit(session_id):
    """Handle a note hit/miss"""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404
    
    session_data = game_sessions[session_id]
    game_state = session_data['state']

    if session_data['paused_at'] is not None:
        return jsonify({'error': 'Game is paused'}), 423
    
    # Calculate elapsed time since game creation
    elapsed = _session_elapsed(session_data)
    
    # Ignore hits during countdown
    if elapsed < GAME_START_COUNTDOWN:
        return jsonify({
            'score': game_state.score,
            'combo': game_state.combo,
            'judgment': 'MISS',
            'in_countdown': True,
        })
    
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'error': 'Expected a JSON request body'}), 400
    lane = data.get('lane')
    current_beat = data.get('current_beat')

    if isinstance(lane, bool) or not isinstance(lane, int) or not 0 <= lane < len(LANE_KEYS):
        return jsonify({'error': 'Invalid lane'}), 400
    if (
        isinstance(current_beat, bool)
        or not isinstance(current_beat, (int, float))
        or not math.isfinite(current_beat)
    ):
        return jsonify({'error': 'Invalid current beat'}), 400

    # Temporarily set current beat for hit detection
    game_state.current_beat = current_beat

    if lane in session_data['active_holds']:
        hold = session_data['active_holds'][lane]
        hold['pressed'] = True
        return jsonify({
            'score': game_state.score,
            'combo': game_state.combo,
            'hit_note_id': None,
            'hold_in_progress': True,
            'hold_started': False,
        })

    hit_note_id = None
    best_note = None
    best_note_id = None
    best_diff = 0.3
    for note_id, note in enumerate(game_state.beatmap.notes):
        if note.is_hit or note.lane != lane:
            continue
        diff = abs(note.beat - current_beat)
        if diff < best_diff:
            best_note = note
            best_note_id = note_id
            best_diff = diff

    hold_end_beat = session_data['hold_end_beats'].get(best_note_id)
    hold_started = best_note is not None and hold_end_beat is not None
    if hold_started:
        judgment = _judgment_for_timing(best_diff)
        _apply_judgment(game_state, judgment)
        game_state.lane_press_time[lane] = 0.1
        end_beat = hold_end_beat + INITIAL_NOTE_LEAD_BEATS
        session_data['active_holds'][lane] = {
            'lane': lane,
            'note_id': best_note_id,
            'start_beat': best_note.beat,
            'end_beat': end_beat,
            'next_tick_beat': (math.floor(best_note.beat / HOLD_TICK_BEATS) + 1)
            * HOLD_TICK_BEATS,
            'pressed': True,
            'waypoints': _hold_waypoints(lane, best_note.beat, end_beat),
        }
        hit_note_id = best_note_id
    else:
        game_state.handle_key_press(LANE_KEYS[lane])
        if best_note and best_note.is_hit:
            hit_note_id = best_note_id
    
    return jsonify({
        'score': game_state.score,
        'combo': game_state.combo,
        'judgment': (
            judgment.name if hold_started else
            game_state.judgment_text if hit_note_id is not None else None
        ),
        'hit_note_id': hit_note_id,
        'hold_started': hold_started,
        'hold_end_beat': (
            end_beat if hold_started else None
        ),
        'hold_waypoints': (
            session_data['active_holds'][lane]['waypoints'] if hold_started else None
        ),
        'in_countdown': False,
    })


@app.route('/api/game/<session_id>/release', methods=['POST'])
def release_hold(session_id):
    """Finish a hold note when its key is released."""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'error': 'Expected a JSON request body'}), 400
    lane = data.get('lane')
    current_beat = data.get('current_beat')
    if isinstance(lane, bool) or not isinstance(lane, int) or not 0 <= lane < len(LANE_KEYS):
        return jsonify({'error': 'Invalid lane'}), 400
    if (
        isinstance(current_beat, bool)
        or not isinstance(current_beat, (int, float))
        or not math.isfinite(current_beat)
    ):
        return jsonify({'error': 'Invalid current beat'}), 400

    session_data = game_sessions[session_id]
    if session_data['paused_at'] is not None:
        return jsonify({'error': 'Game is paused'}), 423
    hold = session_data['active_holds'].get(lane)
    if hold is None:
        return jsonify({'error': 'No active hold in this lane'}), 404

    game_state = session_data['state']
    tick_hits, tick_misses = _process_hold_ticks(game_state, hold, current_beat)
    hold['pressed'] = False
    completed_hold = None
    if current_beat >= hold['end_beat'] - 0.3:
        completed_hold = _finish_hold(game_state, hold, current_beat)
        del session_data['active_holds'][lane]
    return jsonify({
        'score': game_state.score,
        'combo': game_state.combo,
        'max_combo': game_state.max_combo,
        'completed_hold': completed_hold,
        'hold_active': lane in session_data['active_holds'],
        'hold_tick_hits': tick_hits,
        'hold_tick_misses': tick_misses,
    })


@app.route('/api/game/<session_id>/pause', methods=['POST'])
def pause_game(session_id):
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404

    session_data = game_sessions[session_id]
    if session_data['paused_at'] is None:
        update = _advance_game_session(session_data, 0.1)
        session_data['paused_at'] = time.time()
        for hold in session_data['active_holds'].values():
            hold['pressed'] = False
    else:
        game_state = session_data['state']
        elapsed = _session_elapsed(session_data)
        update = {
            'combo': game_state.combo,
            'score': game_state.score,
            'game_over': game_state.game_over and not session_data['active_holds'],
            'missed_note_ids': [],
            'completed_holds': [],
            'hold_tick_hits': 0,
            'hold_tick_misses': 0,
            'in_countdown': elapsed < GAME_START_COUNTDOWN,
            'countdown_remaining': max(0, GAME_START_COUNTDOWN - elapsed),
            'current_beat': game_state.current_beat,
            'paused': True,
        }

    update['paused'] = True
    update['elapsed_seconds'] = _session_elapsed(session_data)
    return jsonify(update)


@app.route('/api/game/<session_id>/resume', methods=['POST'])
def resume_game(session_id):
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404

    session_data = game_sessions[session_id]
    paused_at = session_data['paused_at']
    if paused_at is None:
        return jsonify({'error': 'Game is not paused'}), 409

    pause_duration = max(0, time.time() - paused_at)
    session_data['paused_seconds'] += pause_duration
    session_data['paused_at'] = None
    elapsed = _session_elapsed(session_data)
    return jsonify({
        'paused': False,
        'elapsed_seconds': elapsed,
        'current_beat': max(
            0,
            (elapsed - GAME_START_COUNTDOWN) /
                session_data['state'].beatmap.beat_duration,
        ),
    })


@app.route('/api/game/<session_id>/update', methods=['POST'])
def update_game(session_id):
    """Update game state"""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404
    
    session_data = game_sessions[session_id]
    data = request.json
    dt = data.get('dt', 0.016)
    if session_data['paused_at'] is not None:
        elapsed = _session_elapsed(session_data)
        game_state = session_data['state']
        return jsonify({
            'combo': game_state.combo,
            'score': game_state.score,
            'game_over': game_state.game_over and not session_data['active_holds'],
            'missed_note_ids': [],
            'completed_holds': [],
            'hold_tick_hits': 0,
            'hold_tick_misses': 0,
            'in_countdown': elapsed < GAME_START_COUNTDOWN,
            'countdown_remaining': max(0, GAME_START_COUNTDOWN - elapsed),
            'elapsed_seconds': elapsed,
            'current_beat': game_state.current_beat,
            'paused': True,
        })

    return jsonify(_advance_game_session(session_data, dt))


@app.route('/api/game/<session_id>/results', methods=['GET'])
def get_results(session_id):
    """Get final game results"""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404
    
    session_data = game_sessions[session_id]
    game_state = session_data['state']
    
    total_notes = (game_state.perfect_count + game_state.good_count + 
                   game_state.bad_count + game_state.miss_count)
    
    if total_notes > 0:
        accuracy = (game_state.perfect_count * 100 + game_state.good_count * 50) / (total_notes * 100) * 100
    else:
        accuracy = 0
    
    results = {
        'score': game_state.score,
        'max_combo': game_state.max_combo,
        'accuracy': accuracy,
        'perfect': game_state.perfect_count,
        'good': game_state.good_count,
        'bad': game_state.bad_count,
        'miss': game_state.miss_count,
        'total_notes': total_notes,
    }
    
    # Clean up session
    del game_sessions[session_id]
    
    return jsonify(results)


@app.route('/api/difficulties', methods=['GET'])
def get_difficulties():
    """Get available difficulties"""
    return jsonify({
        'difficulties': ['EASY', 'NORMAL', 'HARD']
    })


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
