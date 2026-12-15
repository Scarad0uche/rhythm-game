/**
 * Rhythm Game - Web Frontend
 * Handles UI, rendering, and game logic
 */

// Game constants
const SCREEN_WIDTH = 1200;
const SCREEN_HEIGHT = 800;
const LANE_COUNT = 4;
const LANE_KEYS = ['d', 'f', 'j', 'k'];
const LANE_COLORS = [
    '#b52a2a',
    '#8f302f',
    '#d4cbb9',
    '#6f302f',
];
const HIT_ZONE_Y = SCREEN_HEIGHT - 110;
const NOTE_SIZE = 40;
const NOTE_SPEED = HIT_ZONE_Y / 4; // pixels per beat
const JUDGMENT_DISPLAY_MS = 1000;

// Colors
const COLOR_PERFECT = '#00ff64';
const COLOR_GOOD = '#64c8ff';
const COLOR_BAD = '#ff9600';
const COLOR_MISS = '#ff3232';

// Game state
let gameState = {
    sessionId: null,
    difficulty: 'NORMAL',
    beatmap: null,
    isPlaying: false,
    startTime: null,
    currentBeat: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    goodCount: 0,
    badCount: 0,
    missCount: 0,
    gameOver: false,
    hitNotes: new Set(),
    noteJudgments: new Map(),
    judgmentText: '',
    judgmentTimer: 0,
    resultsRequested: false,
    lanePressTime: [0, 0, 0, 0],
    inCountdown: false,
    countdownRemaining: 5,
    countdownDuration: 5,
};
let updatePending = false;

// UI Elements
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const menuScreen = document.getElementById('menu-screen');
const gameScreen = document.getElementById('game-screen');
const resultsScreen = document.getElementById('results-screen');
const startBtn = document.getElementById('start-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const difficultyBtns = document.querySelectorAll('.difficulty-btn');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    requestAnimationFrame(gameLoop);
});

function setupEventListeners() {
    // Difficulty selection
    difficultyBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            difficultyBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            gameState.difficulty = e.target.dataset.difficulty;
        });
    });

    // Start game
    startBtn.addEventListener('click', startGame);
    playAgainBtn.addEventListener('click', () => {
        menuScreen.classList.add('active');
        resultsScreen.classList.remove('active');
    });

    // Keyboard input
    document.addEventListener('keydown', handleKeyPress);
}

async function startGame() {
    try {
        // Create new game session
        const response = await fetch('/api/game/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ difficulty: gameState.difficulty })
        });

        const data = await response.json();
        gameState.sessionId = data.session_id;
        gameState.beatmap = data;
        gameState.startTime = performance.now();
        gameState.currentBeat = 0;
        gameState.isPlaying = true;
        gameState.inCountdown = true;
        gameState.countdownRemaining = data.countdown_duration;
        gameState.countdownDuration = data.countdown_duration;
        gameState.hitNotes.clear();
        gameState.noteJudgments.clear();
        gameState.lanePressTime = [0, 0, 0, 0];
        gameState.judgmentText = '';
        gameState.judgmentTimer = 0;
        gameState.inCountdown = true;
        gameState.countdownRemaining = data.countdown_duration;
        gameState.score = 0;
        gameState.combo = 0;
        gameState.maxCombo = 0;
        gameState.perfectCount = 0;
        gameState.goodCount = 0;
        gameState.badCount = 0;
        gameState.missCount = 0;
        gameState.gameOver = false;
        gameState.resultsRequested = false;

        // Switch to game screen
        menuScreen.classList.remove('active');
        gameScreen.classList.add('active');
    } catch (error) {
        console.error('Error starting game:', error);
    }
}

function handleKeyPress(e) {
    if (!gameState.isPlaying || gameState.inCountdown || e.repeat) return;

    const key = e.key.toLowerCase();
    const laneIndex = LANE_KEYS.indexOf(key);

    if (laneIndex !== -1) {
        e.preventDefault();
        gameState.lanePressTime[laneIndex] = 0.1;
        handleNoteHit(laneIndex);
    }
}

async function handleNoteHit(lane) {
    let targetNote = null;
    let bestDiff = 0.3;
    for (const note of gameState.beatmap.notes) {
        if (gameState.hitNotes.has(note.id) || note.lane !== lane) continue;
        const diff = Math.abs(note.beat - gameState.currentBeat);
        if (diff < bestDiff) {
            targetNote = note;
            bestDiff = diff;
        }
    }
    if (targetNote) gameState.hitNotes.add(targetNote.id);

    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/hit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                lane: lane,
                current_beat: gameState.currentBeat
            })
        });

        const data = await response.json();
        gameState.score = data.score;
        gameState.combo = data.combo;
        if (targetNote && targetNote.id !== data.hit_note_id) {
            gameState.hitNotes.delete(targetNote.id);
        }
        if (data.hit_note_id !== null) {
            gameState.hitNotes.add(data.hit_note_id);
            recordNoteJudgment(data.hit_note_id, data.judgment);
        }

        // Update counts (we need to track this client-side)
        if (data.hit_note_id !== null && data.judgment === 'PERFECT') {
            gameState.perfectCount++;
        } else if (data.hit_note_id !== null && data.judgment === 'GOOD') {
            gameState.goodCount++;
        } else if (data.hit_note_id !== null && data.judgment === 'BAD') {
            gameState.badCount++;
        }

        gameState.maxCombo = Math.max(gameState.maxCombo, gameState.combo);
        updateGameUI();
    } catch (error) {
        if (targetNote) gameState.hitNotes.delete(targetNote.id);
        console.error('Error handling hit:', error);
    }
}

async function updateGameState(dt) {
    if (!gameState.isPlaying || updatePending) return;
    updatePending = true;

    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/update`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dt: dt })
        });

        const data = await response.json();
        gameState.score = data.score;
        gameState.combo = data.combo;
        gameState.gameOver = data.game_over;
        for (const noteId of data.missed_note_ids) {
            gameState.hitNotes.add(noteId);
            gameState.missCount++;
            recordNoteJudgment(noteId, 'MISS');
        }

        updateGameUI();
    } catch (error) {
        console.error('Error updating game state:', error);
    } finally {
        updatePending = false;
    }
}

async function showResults() {
    gameState.isPlaying = false;
    gameScreen.classList.remove('active');
    resultsScreen.classList.add('active');

    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/results`);
        const results = await response.json();

        document.getElementById('final-score').textContent = results.score;
        document.getElementById('final-combo').textContent = results.max_combo;
        document.getElementById('final-accuracy').textContent = results.accuracy.toFixed(1) + '%';
        document.getElementById('result-perfect').textContent = results.perfect;
        document.getElementById('result-good').textContent = results.good;
        document.getElementById('result-bad').textContent = results.bad;
        document.getElementById('result-miss').textContent = results.miss;
    } catch (error) {
        console.error('Error getting results:', error);
    }
}

function recordNoteJudgment(noteId, judgment) {
    if (!judgment) return;
    gameState.noteJudgments.set(noteId, {
        text: judgment,
        expiresAt: performance.now() + JUDGMENT_DISPLAY_MS,
    });
}

function updateGameUI() {
    document.getElementById('score-display').textContent = gameState.score;
    document.getElementById('combo-display').textContent = gameState.combo;
    document.getElementById('perfect-count').textContent = gameState.perfectCount;
    document.getElementById('good-count').textContent = gameState.goodCount;
    document.getElementById('bad-count').textContent = gameState.badCount;
    document.getElementById('miss-count').textContent = gameState.missCount;

}

function gameLoop(now) {
    if (!gameState.startTime && gameState.isPlaying) {
        gameState.startTime = now;
    }

    if (gameState.isPlaying && gameState.startTime) {
        const elapsed = (now - gameState.startTime) / 1000; // Convert to seconds
        gameState.inCountdown = elapsed < gameState.countdownDuration;
        gameState.countdownRemaining = Math.max(0, gameState.countdownDuration - elapsed);
        gameState.currentBeat = Math.max(0, elapsed - gameState.countdownDuration) /
            gameState.beatmap.beat_duration;

        // Poll less often, without overlapping requests.
        if (now - (gameState.lastUpdateTime || 0) >= 100) {
            gameState.lastUpdateTime = now;
            updateGameState(0.1);
        }

        // Update judgment timer
        if (gameState.judgmentTimer > 0) {
            gameState.judgmentTimer -= 1 / 60;
        }
        for (const [noteId, judgment] of gameState.noteJudgments) {
            if (judgment.expiresAt <= now) {
                gameState.noteJudgments.delete(noteId);
            }
        }

        // Update lane press times
        for (let i = 0; i < LANE_COUNT; i++) {
            if (gameState.lanePressTime[i] > 0) {
                gameState.lanePressTime[i] -= 1 / 60;
            }
        }

        // Render game
        renderGame();

        if (gameState.gameOver && gameState.noteJudgments.size === 0 &&
            !gameState.resultsRequested) {
            gameState.resultsRequested = true;
            showResults();
        }
    }

    requestAnimationFrame(gameLoop);
}

function renderGame() {
    if (!gameState.beatmap || !gameState.isPlaying) return;

    // Asphalt-black stage with a faint printed-paper texture
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#d8d3c8';
    for (let y = 11; y < SCREEN_HEIGHT; y += 23) {
        ctx.fillRect((y * 7) % SCREEN_WIDTH, y, 44, 1);
    }
    ctx.globalAlpha = 1;

    // Draw lanes
    const laneWidth = SCREEN_WIDTH / LANE_COUNT;
    ctx.fillStyle = '#151515';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

    for (let i = 0; i < LANE_COUNT; i++) {
        const x = i * laneWidth;

        ctx.fillStyle = gameState.lanePressTime[i] > 0
            ? 'rgba(165,31,32,.30)'
            : (i % 2 === 0 ? '#111111' : '#0d0d0d');
        ctx.fillRect(x, 0, laneWidth, SCREEN_HEIGHT);

        ctx.strokeStyle = 'rgba(216,211,200,.12)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, SCREEN_HEIGHT);
        ctx.stroke();

        const keyY = SCREEN_HEIGHT - 78;
        ctx.fillStyle = gameState.lanePressTime[i] > 0 ? '#a51f20' : '#090909';
        ctx.strokeStyle = gameState.lanePressTime[i] > 0 ? '#d8d3c8' : '#77736b';
        ctx.lineWidth = 1;
        ctx.fillRect(x + laneWidth / 2 - 34, keyY, 68, 54);
        ctx.strokeRect(x + laneWidth / 2 - 34, keyY, 68, 54);
        ctx.fillStyle = '#d8d3c8';
        ctx.font = 'bold 24px Courier New';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(LANE_KEYS[i].toUpperCase(), x + laneWidth / 2, keyY + 27);
    }

    ctx.strokeStyle = '#d8d3c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, HIT_ZONE_Y);
    ctx.lineTo(SCREEN_WIDTH, HIT_ZONE_Y);
    ctx.stroke();
    ctx.fillStyle = '#a51f20';
    ctx.fillRect(0, HIT_ZONE_Y - 1, SCREEN_WIDTH, 2);

    // Draw countdown if in progress
    if (gameState.inCountdown) {
        const countdownNum = Math.ceil(gameState.countdownRemaining);
        
        ctx.fillStyle = 'rgba(9, 9, 9, 0.68)';
        ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
        
        ctx.fillStyle = '#d8d3c8';
        ctx.font = 'bold 120px Impact';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(countdownNum, SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2);
        
        ctx.fillStyle = '#a51f20';
        ctx.font = 'bold 18px Courier New';
        ctx.fillText('STEP UP TO THE LINE', SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 + 92);
    } else {
        // Draw notes only after countdown finishes
        if (gameState.beatmap && gameState.beatmap.notes) {
            for (let i = 0; i < gameState.beatmap.notes.length; i++) {
                const note = gameState.beatmap.notes[i];
                if (gameState.hitNotes.has(note.id)) continue;
                const beatsUntilHit = note.beat - gameState.currentBeat;
                const noteY = HIT_ZONE_Y - (beatsUntilHit * NOTE_SPEED);

                // Only draw visible notes
                if (noteY < SCREEN_HEIGHT && noteY > -100) {
                    const x = (note.lane + 0.5) * laneWidth;
                    
                    ctx.fillStyle = LANE_COLORS[note.lane];
                    ctx.beginPath();
                    ctx.arc(x, noteY, NOTE_SIZE / 2, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = '#090909';
                    ctx.lineWidth = 5;
                    ctx.stroke();
                    ctx.strokeStyle = '#d8d3c8';
                    ctx.globalAlpha = 0.72;
                    ctx.lineWidth = 1;
                    ctx.stroke();
                    ctx.globalAlpha = 1;
                    ctx.fillStyle = '#090909';
                    ctx.beginPath();
                    ctx.arc(x, noteY, 5, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        const now = performance.now();
        for (const [noteId, judgment] of gameState.noteJudgments) {
            const note = gameState.beatmap.notes[noteId];
            if (!note) continue;

            const remaining = Math.max(0, judgment.expiresAt - now);
            const opacity = Math.min(1, remaining / 200);
            ctx.globalAlpha = opacity;
            ctx.fillStyle = {
                PERFECT: COLOR_PERFECT,
                GOOD: COLOR_GOOD,
                BAD: COLOR_BAD,
                MISS: COLOR_MISS,
            }[judgment.text];
            ctx.font = 'bold 28px Impact';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(judgment.text, (note.lane + 0.5) * laneWidth, HIT_ZONE_Y - 50);
            ctx.globalAlpha = 1;
        }
    }
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
}
