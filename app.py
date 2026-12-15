"""
Flask web server for Rhythm Game
Serves the web interface and provides API for game logic
"""

from flask import Flask, render_template, jsonify, request
from flask_cors import CORS
import json
import time
from main import BeatMap, GameState, Difficulty, JudgmentType, LANE_KEYS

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
    
    data = request.json
    difficulty = data.get('difficulty', 'NORMAL')
    
    # Map difficulty string to enum
    difficulty_map = {
        'EASY': Difficulty.EASY,
        'NORMAL': Difficulty.NORMAL,
        'HARD': Difficulty.HARD,
    }
    
    session_id = str(session_counter)
    session_counter += 1
    
    game_state = GameState(difficulty_map.get(difficulty, Difficulty.NORMAL))
    game_state.start_time += GAME_START_COUNTDOWN
    for note in game_state.beatmap.notes:
        note.beat += INITIAL_NOTE_LEAD_BEATS
    game_sessions[session_id] = {
        'state': game_state,
        'creation_time': time.time()
    }
    
    # Serialize beatmap notes
    notes = []
    for note in game_state.beatmap.notes:
        notes.append({
            'lane': note.lane,
            'beat': note.beat,
            'id': game_state.beatmap.notes.index(note)
        })
    
    return jsonify({
        'session_id': session_id,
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
    
    # Calculate elapsed time since game creation
    elapsed = time.time() - session_data['creation_time']
    
    # Ignore hits during countdown
    if elapsed < GAME_START_COUNTDOWN:
        return jsonify({
            'score': game_state.score,
            'combo': game_state.combo,
            'judgment': 'MISS',
            'in_countdown': True,
        })
    
    data = request.json
    
    lane = data.get('lane')
    current_beat = data.get('current_beat')
    
    if not isinstance(lane, int) or not 0 <= lane < len(LANE_KEYS):
        return jsonify({'error': 'Invalid lane'}), 400

    # Temporarily set current beat for hit detection
    game_state.current_beat = current_beat

    hit_note_id = None
    best_note = None
    best_diff = 0.3
    for note_id, note in enumerate(game_state.beatmap.notes):
        if note.is_hit or note.lane != lane:
            continue
        diff = abs(note.beat - current_beat)
        if diff < best_diff:
            best_note = note
            best_diff = diff

    game_state.handle_key_press(LANE_KEYS[lane])
    if best_note and best_note.is_hit:
        hit_note_id = game_state.beatmap.notes.index(best_note)
    
    return jsonify({
        'score': game_state.score,
        'combo': game_state.combo,
        'judgment': game_state.judgment_text if hit_note_id is not None else None,
        'hit_note_id': hit_note_id,
        'in_countdown': False,
    })


@app.route('/api/game/<session_id>/update', methods=['POST'])
def update_game(session_id):
    """Update game state"""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404
    
    session_data = game_sessions[session_id]
    game_state = session_data['state']
    
    # Calculate elapsed time since game creation
    elapsed = time.time() - session_data['creation_time']
    in_countdown = elapsed < GAME_START_COUNTDOWN
    
    data = request.json
    
    dt = data.get('dt', 0.016)  # Delta time in seconds
    
    # Only update game state after countdown finishes
    unplayed_before_update = {
        note_id for note_id, note in enumerate(game_state.beatmap.notes)
        if not note.is_hit
    }
    if not in_countdown:
        game_state.update(dt)
    missed_note_ids = [
        note_id for note_id in unplayed_before_update
        if game_state.beatmap.notes[note_id].judgment == JudgmentType.MISS
    ]
    
    return jsonify({
        'combo': game_state.combo,
        'score': game_state.score,
        'game_over': game_state.game_over,
        'missed_note_ids': missed_note_ids,
        'in_countdown': in_countdown,
        'countdown_remaining': max(0, GAME_START_COUNTDOWN - elapsed),
    })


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
