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
const LANE_TOP_Y = 105;
const HIT_ZONE_Y = SCREEN_HEIGHT - 125;
const LANE_TOP_WIDTH = 390;
const LANE_BOTTOM_WIDTH = 980;
const NOTE_LEAD_BEATS = 4;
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

    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

    // Keep the stage visible around and through the translucent playfield.
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#d8d3c8';
    for (let y = 11; y < SCREEN_HEIGHT; y += 23) {
        ctx.fillRect((y * 7) % SCREEN_WIDTH, y, 44, 1);
    }
    ctx.globalAlpha = 1;

    drawPerspectiveLane();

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
                drawNote(note);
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
            ctx.fillText(judgment.text, laneCenterAt(note.lane, HIT_ZONE_Y), HIT_ZONE_Y - 50);
            ctx.globalAlpha = 1;
        }
    }
}

function laneWidthAt(y) {
    const depth = Math.max(0, Math.min(1, (y - LANE_TOP_Y) / (HIT_ZONE_Y - LANE_TOP_Y)));
    return LANE_TOP_WIDTH + (LANE_BOTTOM_WIDTH - LANE_TOP_WIDTH) * depth;
}

function laneBoundsAt(lane, y) {
    const width = laneWidthAt(y) / LANE_COUNT;
    const left = (SCREEN_WIDTH - laneWidthAt(y)) / 2 + lane * width;
    return { left, right: left + width, width };
}

function laneCenterAt(lane, y) {
    const bounds = laneBoundsAt(lane, y);
    return (bounds.left + bounds.right) / 2;
}

function projectBeat(beat) {
    const progress = 1 - (beat - gameState.currentBeat) / NOTE_LEAD_BEATS;
    const depth = Math.max(0, Math.min(1, progress));
    return {
        y: LANE_TOP_Y + (HIT_ZONE_Y - LANE_TOP_Y) * progress,
        depth,
    };
}

function drawPerspectiveLane() {
    const topLeft = (SCREEN_WIDTH - LANE_TOP_WIDTH) / 2;
    const topRight = topLeft + LANE_TOP_WIDTH;
    const bottomLeft = (SCREEN_WIDTH - LANE_BOTTOM_WIDTH) / 2;
    const bottomRight = bottomLeft + LANE_BOTTOM_WIDTH;
    const laneShape = [
        [topLeft, LANE_TOP_Y],
        [topRight, LANE_TOP_Y],
        [bottomRight, HIT_ZONE_Y],
        [bottomLeft, HIT_ZONE_Y],
    ];

    ctx.beginPath();
    laneShape.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(12, 12, 19, 0.72)';
    ctx.fill();

    for (let lane = 0; lane < LANE_COUNT; lane++) {
        const top = laneBoundsAt(lane, LANE_TOP_Y);
        const bottom = laneBoundsAt(lane, HIT_ZONE_Y);
        if (gameState.lanePressTime[lane] > 0) {
            ctx.beginPath();
            ctx.moveTo(top.left, LANE_TOP_Y);
            ctx.lineTo(top.right, LANE_TOP_Y);
            ctx.lineTo(bottom.right, HIT_ZONE_Y);
            ctx.lineTo(bottom.left, HIT_ZONE_Y);
            ctx.closePath();
            ctx.fillStyle = 'rgba(165, 31, 32, 0.2)';
            ctx.fill();
        }

        if (lane > 0) {
            ctx.beginPath();
            ctx.moveTo(top.left, LANE_TOP_Y);
            ctx.lineTo(bottom.left, HIT_ZONE_Y);
            ctx.strokeStyle = 'rgba(205, 190, 225, 0.22)';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }

    ctx.save();
    ctx.shadowColor = '#a95cff';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = 'rgba(192, 133, 255, 0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(topLeft, LANE_TOP_Y);
    ctx.lineTo(bottomLeft, HIT_ZONE_Y);
    ctx.moveTo(topRight, LANE_TOP_Y);
    ctx.lineTo(bottomRight, HIT_ZONE_Y);
    ctx.stroke();

    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#d9a8ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bottomLeft, HIT_ZONE_Y);
    ctx.lineTo(bottomRight, HIT_ZONE_Y);
    ctx.stroke();
    ctx.restore();

    for (let lane = 0; lane < LANE_COUNT; lane++) {
        const center = laneCenterAt(lane, HIT_ZONE_Y + 45);
        const padWidth = laneWidthAt(HIT_ZONE_Y + 45) / LANE_COUNT * 0.48;
        const padHeight = 42;
        const padY = HIT_ZONE_Y + 18;
        ctx.fillStyle = gameState.lanePressTime[lane] > 0
            ? 'rgba(165, 31, 32, 0.88)'
            : 'rgba(9, 9, 14, 0.9)';
        ctx.strokeStyle = 'rgba(192, 133, 255, 0.65)';
        ctx.lineWidth = 1;
        ctx.fillRect(center - padWidth / 2, padY, padWidth, padHeight);
        ctx.strokeRect(center - padWidth / 2, padY, padWidth, padHeight);
        ctx.fillStyle = '#eee5f5';
        ctx.font = 'bold 22px Courier New';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(LANE_KEYS[lane].toUpperCase(), center, padY + padHeight / 2);
    }
}

function drawNote(note) {
    const head = projectBeat(note.beat);
    if (head.y < LANE_TOP_Y - 24 || head.y > HIT_ZONE_Y + 18) return;

    const holdEndBeat = note.hold_end_beat ?? note.end_beat ??
        (note.hold_duration ? note.beat + note.hold_duration : null);
    if (holdEndBeat && holdEndBeat > note.beat) {
        drawHoldTrail(note.lane, note.beat, holdEndBeat);
    }

    const bounds = laneBoundsAt(note.lane, head.y);
    const noteWidth = bounds.width * (0.72 + head.depth * 0.12);
    const noteHeight = 8 + head.depth * 16;
    const center = (bounds.left + bounds.right) / 2;
    const skew = 3 + head.depth * 6;

    ctx.beginPath();
    ctx.moveTo(center - noteWidth / 2 + skew, head.y - noteHeight / 2);
    ctx.lineTo(center + noteWidth / 2 + skew, head.y - noteHeight / 2);
    ctx.lineTo(center + noteWidth / 2 - skew, head.y + noteHeight / 2);
    ctx.lineTo(center - noteWidth / 2 - skew, head.y + noteHeight / 2);
    ctx.closePath();
    ctx.fillStyle = LANE_COLORS[note.lane];
    ctx.shadowColor = LANE_COLORS[note.lane];
    ctx.shadowBlur = 8 + head.depth * 10;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 245, 255, 0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
}

function drawHoldTrail(lane, startBeat, endBeat) {
    const start = projectBeat(startBeat);
    const end = projectBeat(endBeat);
    const nearY = Math.max(LANE_TOP_Y, Math.min(HIT_ZONE_Y, start.y));
    const farY = Math.max(LANE_TOP_Y, Math.min(HIT_ZONE_Y, end.y));
    if (nearY <= farY || start.y < LANE_TOP_Y && end.y < LANE_TOP_Y ||
        start.y > HIT_ZONE_Y && end.y > HIT_ZONE_Y) return;

    const nearBounds = laneBoundsAt(lane, nearY);
    const farBounds = laneBoundsAt(lane, farY);
    const nearWidth = nearBounds.width * 0.42;
    const farWidth = farBounds.width * 0.42;
    const nearCenter = (nearBounds.left + nearBounds.right) / 2;
    const farCenter = (farBounds.left + farBounds.right) / 2;
    ctx.beginPath();
    ctx.moveTo(farCenter - farWidth / 2, farY);
    ctx.lineTo(farCenter + farWidth / 2, farY);
    ctx.lineTo(nearCenter + nearWidth / 2, nearY);
    ctx.lineTo(nearCenter - nearWidth / 2, nearY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(190, 137, 255, 0.48)';
    ctx.shadowColor = '#b974ff';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(235, 208, 255, 0.88)';
    ctx.lineWidth = 1;
    ctx.stroke();
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
}
