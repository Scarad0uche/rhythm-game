"""
Flask web server for Rhythm Game
Serves the web interface and provides API for game logic
"""

from flask import Flask, render_template, jsonify, request
from flask_cors import CORS
import json
from main import BeatMap, GameState, Difficulty, JudgmentType

app = Flask(__name__, template_folder='templates', static_folder='static')
CORS(app)

# Store active game sessions
game_sessions = {}
session_counter = 0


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
    game_sessions[session_id] = game_state
    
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
    })


@app.route('/api/game/<session_id>/hit', methods=['POST'])
def handle_hit(session_id):
    """Handle a note hit/miss"""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404
    
    game_state = game_sessions[session_id]
    data = request.json
    
    lane = data.get('lane')
    current_beat = data.get('current_beat')
    
    # Temporarily set current beat for hit detection
    game_state.current_beat = current_beat
    
    # Map lane to pygame key (D=0, F=1, J=2, K=3)
    lane_keys = [1073741904, 1073741905, 1073741906, 1073741907]  # Dummy keys
    game_state.handle_key_press(lane_keys[lane] if lane < 4 else 0)
    
    return jsonify({
        'score': game_state.score,
        'combo': game_state.combo,
        'judgment': game_state.judgment_text,
    })


@app.route('/api/game/<session_id>/update', methods=['POST'])
def update_game(session_id):
    """Update game state"""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404
    
    game_state = game_sessions[session_id]
    data = request.json
    
    dt = data.get('dt', 0.016)  # Delta time in seconds
    game_state.update(dt)
    
    return jsonify({
        'combo': game_state.combo,
        'score': game_state.score,
        'game_over': game_state.game_over,
    })


@app.route('/api/game/<session_id>/results', methods=['GET'])
def get_results(session_id):
    """Get final game results"""
    if session_id not in game_sessions:
        return jsonify({'error': 'Session not found'}), 404
    
    game_state = game_sessions[session_id]
    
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
