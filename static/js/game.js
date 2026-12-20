/**
 * Rhythm Game - Web Frontend
 * Handles UI, rendering, and game logic
 */

// Game constants
const SCREEN_WIDTH = 1200;
const SCREEN_HEIGHT = 800;
const MAX_HYPE = 100;
const LANE_COUNT = 4;
const LANE_KEYS = ['d', 'f', 'j', 'k'];
const TITLE_ERAS = [
    {
        id: 'emo',
        primary: '2000s',
        secondary: 'EMO',
        tagline: 'Black eyeliner. Loud guitars. Everything feels too much.',
        coverTitle: 'BRIGHT LIGHTS\nFADE',
        coverCaption: 'SECRETS KEPT IN SUICIDE · SIDE A',
        coverNote: 'POST-HARDCORE / KEEP IT LOUD',
    },
    {
        id: 'lolita',
        primary: 'SUGAR',
        secondary: 'REVERIE',
        tagline: 'Lace, ribbons, and a sweet little dream with a beat.',
        coverTitle: 'SUGAR\nREVERIE',
        coverCaption: 'LOLITA POP · SIDE A',
        coverNote: 'LACE / RIBBONS / DAYDREAMS',
    },
    {
        id: 'glam',
        primary: 'GLAM',
        secondary: 'METAL',
        tagline: 'Big hair, bigger riffs, and a spotlight that never lets go.',
        coverTitle: 'CHROME\nANGEL',
        coverCaption: 'GLAM METAL · SIDE A',
        coverNote: 'LOUD RIFFS / BIG HAIR',
    },
];
const GAME_PALETTES = {
    emo: {
        accent: '#a51f20',
        hot: '#dc3434',
        pale: '#f5a8a8',
        lanes: ['#b52a2a', '#8f302f', '#d4cbb9', '#6f302f'],
        keyFlash: ['#ffe2e2', '#f2555f', '#921c31'],
    },
    lolita: {
        accent: '#c54d80',
        hot: '#f080ad',
        pale: '#ffd6e5',
        lanes: ['#ed8fb6', '#bd4778', '#ffe2ed', '#93325c'],
        keyFlash: ['#fff0f7', '#fa9bc2', '#a63c6c'],
    },
    glam: {
        accent: '#a97728',
        hot: '#e0ad49',
        pale: '#ffe0a0',
        lanes: ['#d6a64c', '#a87932', '#f3d9a1', '#7c4c28'],
        keyFlash: ['#fff0c8', '#f0bd55', '#8e5c21'],
    },
};
const LANE_TOP_Y = 105;
const HIT_ZONE_Y = SCREEN_HEIGHT - 125;
const LANE_TOP_WIDTH = 390;
const LANE_BOTTOM_WIDTH = 980;
const KEY_BAR_HEIGHT = 54;
const NOTE_FADE_DISTANCE = 30;
const SLOWEST_NOTE_LEAD_BEATS = 5;
const FASTEST_NOTE_LEAD_BEATS = 2;
const JUDGMENT_DISPLAY_MS = 1000;

// Colors
const COLOR_PERFECT = '#00ff64';
const COLOR_GOOD = '#64c8ff';
const COLOR_BAD = '#ff9600';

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
    hype: MAX_HYPE,
    playerMood: 'chill',
    playerMoodUntil: 0,
    gameOver: false,
    hitNotes: new Set(),
    fadingMisses: new Set(),
    noteJudgments: new Map(),
    activeHolds: new Map(),
    heldLanes: new Set(),
    activePointers: new Map(),
    isPaused: false,
    isResumeCountdown: false,
    resumeCountdownEndsAt: 0,
    resumeRequestPending: false,
    pauseRequestFailed: false,
    pausedBeat: 0,
    judgmentText: '',
    judgmentTimer: 0,
    resultsRequested: false,
    titleThemeAuto: false,
    noteSpeed: 1,
    lanePressTime: [0, 0, 0, 0],
    inCountdown: false,
    countdownRemaining: 5,
    countdownDuration: 5,
    backingTrackStarted: false,
    backingTrackFailed: false,
    audioOffsetSeconds: 0,
};
let updatePending = false;

// UI Elements
const canvas = document.getElementById('game-canvas');
let ctx = canvas.getContext('2d');
const finaleCanvas = document.getElementById('finale-canvas');
const finaleCtx = finaleCanvas.getContext('2d');
const drummerImage = new Image();
drummerImage.src = '/static/images/drummer-cutout.png';
const bassistImage = new Image();
bassistImage.src = '/static/images/bassist-cutout.png';
const titleScreen = document.getElementById('title-screen');
const libraryScreen = document.getElementById('library-screen');
const tutorialScreen = document.getElementById('tutorial-screen');
const settingsScreen = document.getElementById('settings-screen');
const menuScreens = [titleScreen, libraryScreen, tutorialScreen, settingsScreen];
const gameScreen = document.getElementById('game-screen');
const resultsScreen = document.getElementById('results-screen');
const finaleScreen = document.getElementById('finale-screen');
const endedScreen = document.getElementById('ended-screen');
const finaleTitle = document.getElementById('finale-title');
const finaleMessage = document.getElementById('finale-message');
const finaleContinueBtn = document.getElementById('finale-continue-btn');
const hypeMeter = document.querySelector('.hype-meter');
const hypeFill = document.getElementById('hype-fill');
const hypeValue = document.getElementById('hype-value');
const moodDarkness = document.getElementById('mood-darkness');
const pauseOverlay = document.getElementById('pause-overlay');
const pauseActions = document.getElementById('pause-actions');
const resumeCountdown = document.getElementById('resume-countdown');
const pauseError = document.getElementById('pause-error');
const startBtn = document.getElementById('start-btn');
const customAudioFile = document.getElementById('custom-audio-file');
const customAudioStatus = document.getElementById('custom-audio-status');
const customAudioBpm = document.getElementById('custom-audio-bpm');
const audioPlaybackStatus = document.getElementById('audio-playback-status');
const backingTrack = new Audio();
backingTrack.preload = 'auto';
let backingTrackUrl = null;
let customBackingTrackUrl = null;
let judgmentAudioContext = null;
const startTutorialBtn = document.getElementById('start-tutorial-btn');
const recordStage = document.getElementById('record-stage');
const recordDisc = document.getElementById('record-disc');
const titleEraNumber = document.getElementById('title-era-number');
const titleEraLabel = document.getElementById('title-era-label');
const titleEraTagline = document.getElementById('title-era-tagline');
const sleeveEraName = document.getElementById('sleeve-era-name');
const sleeveEraCaption = document.getElementById('sleeve-era-caption');
const sleeveEraNote = document.getElementById('sleeve-era-note');
const autoCycleSetting = document.getElementById('setting-auto-cycle');
const reducedMotionSetting = document.getElementById('setting-reduced-motion');
const noteSpeedSetting = document.getElementById('setting-note-speed');
const noteSpeedValue = document.getElementById('setting-note-speed-value');
const noteSpeedAdjustButtons = document.querySelectorAll('.note-speed-adjustments button');
const playAgainBtn = document.getElementById('play-again-btn');
const pauseBtn = document.getElementById('pause-btn');
const resumeBtn = document.getElementById('resume-btn');
const quitBtn = document.getElementById('quit-btn');
const endedMenuBtn = document.getElementById('ended-menu-btn');
const difficultyBtns = document.querySelectorAll('.difficulty-btn');
const trackCards = document.querySelectorAll('.track-card');
const themeButtons = document.querySelectorAll('.theme-button');
const libraryEraButtons = document.querySelectorAll('.library-era-button');
const libraryEraKicker = document.getElementById('library-era-kicker');
const shelfNote = document.getElementById('shelf-note');
const selectedTrackArt = document.getElementById('selected-track-art');
const selectedTrackNumber = document.getElementById('selected-track-number');
const selectedTrackGenre = document.getElementById('selected-track-genre');
const selectedTrackTitle = document.getElementById('selected-track-title');
const selectedTrackDescription = document.getElementById('selected-track-description');
const selectedTrackStatus = document.getElementById('selected-track-status');
let selectedSongId = 'bright-lights-fade';
let selectedEraId = 'emo';
let titleEraIndex = 0;
const selectedSongsByEra = {
    emo: 'bright-lights-fade',
    lolita: 'sugar-reverie',
    glam: 'chrome-angel',
};
let endedScreenTimeout = null;
let finaleScreenTimeout = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    requestAnimationFrame(gameLoop);
});

function setupEventListeners() {
    applyTitleEra(titleEraIndex);
    setInterval(() => {
        if (
            titleScreen.classList.contains('active') &&
            gameState.titleThemeAuto
        ) {
            titleEraIndex = (titleEraIndex + 1) % TITLE_ERAS.length;
            applyTitleEra(titleEraIndex);
        }
    }, 5000);

    document.querySelectorAll('[data-screen]').forEach(button => {
        button.addEventListener('click', () => {
            showMenuScreen(button.dataset.screen);
        });
    });

    recordDisc.addEventListener('click', () => {
        const isOpen = recordStage.classList.toggle('is-open');
        recordDisc.setAttribute('aria-expanded', String(isOpen));
    });

    recordStage.addEventListener('pointerenter', updateRecordDisclosure);
    recordStage.addEventListener('pointerleave', updateRecordDisclosure);
    recordStage.addEventListener('focusin', updateRecordDisclosure);
    recordStage.addEventListener('focusout', updateRecordDisclosure);

    themeButtons.forEach(button => {
        button.addEventListener('click', () => {
            selectTheme(button.dataset.era);
        });
    });
    libraryEraButtons.forEach(button => {
        button.addEventListener('click', () => {
            selectTheme(button.dataset.era);
        });
    });

    autoCycleSetting.addEventListener('change', () => {
        gameState.titleThemeAuto = autoCycleSetting.checked;
    });
    reducedMotionSetting.addEventListener('change', () => {
        document.body.classList.toggle('reduce-motion', reducedMotionSetting.checked);
    });
    noteSpeedSetting.addEventListener('input', () => {
        setNoteSpeed(Number(noteSpeedSetting.value));
    });
    noteSpeedAdjustButtons.forEach(button => {
        button.addEventListener('click', () => {
            setNoteSpeed(gameState.noteSpeed + Number(button.dataset.speedDelta));
        });
    });

    trackCards.forEach(card => {
        card.addEventListener('click', () => {
            selectTrack(card);
        });
    });

    customAudioFile.addEventListener('change', selectCustomAudio);
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', event => handlePointerEnd(event, true));
    canvas.addEventListener('pointercancel', event => handlePointerEnd(event, false));
    backingTrack.addEventListener('error', () => {
        const message = 'Could not load this audio file. Try an MP3, WAV, or OGG file.';
        customAudioStatus.textContent = message;
        audioPlaybackStatus.textContent = message;
        gameState.backingTrackFailed = true;
    });

    // Difficulty selection
    difficultyBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            difficultyBtns.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            gameState.difficulty = e.currentTarget.dataset.difficulty;
        });
    });

    // Start game
    startBtn.addEventListener('click', () => startGame(false));
    startTutorialBtn.addEventListener('click', () => startGame(true));
    playAgainBtn.addEventListener('click', () => {
        returnToMenu();
    });
    pauseBtn.addEventListener('click', pauseGame);
    resumeBtn.addEventListener('click', beginResumeCountdown);
    quitBtn.addEventListener('click', quitGame);
    endedMenuBtn.addEventListener('click', returnToMenu);
    finaleContinueBtn.addEventListener('click', showScoreResults);

    // Keyboard input
    document.addEventListener('keydown', handleKeyPress);
    document.addEventListener('keyup', handleKeyRelease);
    window.addEventListener('blur', () => {
        gameState.heldLanes.clear();
        gameState.activePointers.clear();
        if (gameState.isPaused || gameState.isResumeCountdown) return;
        for (const [lane, hold] of gameState.activeHolds) {
            if (hold.type === 'hold') releaseHold(lane);
        }
    });
}

function setNoteSpeed(speed) {
    gameState.noteSpeed = Math.min(10, Math.max(1, Math.round(speed * 2) / 2));
    noteSpeedSetting.value = gameState.noteSpeed;
    const formattedSpeed = gameState.noteSpeed.toFixed(1);
    noteSpeedValue.textContent = formattedSpeed;
    noteSpeedSetting.setAttribute('aria-valuetext', `${formattedSpeed} out of 10`);
}

function selectCustomAudio(event) {
    const file = event.currentTarget.files[0];
    if (!file) return;
    if (file.type && !file.type.startsWith('audio/')) {
        customAudioStatus.textContent = 'Choose an audio file to use as your backing track.';
        customAudioFile.value = '';
        return;
    }

    if (customBackingTrackUrl) URL.revokeObjectURL(customBackingTrackUrl);
    customBackingTrackUrl = URL.createObjectURL(file);
    setBackingTrackSource(customBackingTrackUrl);
    customAudioBpm.disabled = false;
    customAudioStatus.textContent = `Selected: ${file.name}. It will play during the game.`;
    selectedTrackStatus.textContent = 'CUSTOM AUDIO · EXTERNAL BEATMAP';
    audioPlaybackStatus.textContent = '';
}

function setBackingTrackSource(source) {
    if (backingTrackUrl === source) return;
    backingTrack.pause();
    backingTrackUrl = source;
    backingTrack.removeAttribute('src');
    if (source) backingTrack.src = source;
    backingTrack.load();
    gameState.backingTrackStarted = false;
    gameState.backingTrackFailed = false;
}

function stopBackingTrack() {
    backingTrack.pause();
    if (backingTrack.readyState > 0) backingTrack.currentTime = 0;
    gameState.backingTrackStarted = false;
}

function syncBackingTrack(elapsed) {
    if (!backingTrackUrl || gameState.backingTrackFailed || backingTrack.ended) return;
    if (elapsed < gameState.countdownDuration || backingTrack.readyState < 1) return;

    const songTime = elapsed - gameState.countdownDuration;
    if (!gameState.backingTrackStarted || backingTrack.paused) {
        backingTrack.currentTime = songTime;
        gameState.backingTrackStarted = true;
        backingTrack.play().then(() => {
            audioPlaybackStatus.textContent = '';
        }).catch(error => {
            gameState.backingTrackFailed = true;
            gameState.backingTrackStarted = false;
            audioPlaybackStatus.textContent =
                'Audio playback was blocked. Return to the library and try again.';
            console.error('Could not play selected audio:', error);
        });
        return;
    }

    if (Math.abs(backingTrack.currentTime - songTime) > 0.25) {
        backingTrack.currentTime = songTime;
    }
}

function applyTitleEra(index) {
    const era = TITLE_ERAS[index];
    if (!era) return;

    titleScreen.dataset.era = era.id;
    libraryScreen.dataset.era = era.id;
    titleEraNumber.textContent =
        `${String(index + 1).padStart(2, '0')} / ${String(TITLE_ERAS.length).padStart(2, '0')}`;
    titleEraLabel.textContent = `${era.primary} ${era.secondary} · SELECTED THEME`;
    titleEraTagline.textContent = era.tagline;
    sleeveEraName.textContent = era.coverTitle;
    sleeveEraCaption.textContent = era.coverCaption;
    sleeveEraNote.textContent = era.coverNote;
    libraryEraKicker.textContent = `${era.primary} ${era.secondary} SETLIST`;
    themeButtons.forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.era === era.id));
    });
    libraryEraButtons.forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.era === era.id));
    });
    const eraTracks = Array.from(trackCards).filter(card => card.dataset.era === era.id);
    trackCards.forEach(card => {
        card.hidden = card.dataset.era !== era.id;
    });
    shelfNote.textContent = `${eraTracks.length} TRACKS · GENERATED BEATMAPS · AUDIO VARIES`;
    const selectedTrack = eraTracks.find(
        card => card.dataset.songId === selectedSongsByEra[era.id],
    ) || eraTracks[0];
    if (selectedTrack) selectTrack(selectedTrack);
}

function selectTheme(eraId) {
    const eraIndex = TITLE_ERAS.findIndex(era => era.id === eraId);
    if (eraIndex === -1) return;

    titleEraIndex = eraIndex;
    applyTitleEra(titleEraIndex);
}

function selectTrack(card) {
    if (card.hidden) return;

    const era = TITLE_ERAS.find(item => item.id === card.dataset.era);
    const title = card.querySelector('.track-info b');
    const description = card.dataset.description;
    if (!era || !title || !description) return;

    trackCards.forEach(track => {
        const isSelected = track === card;
        track.classList.toggle('active', isSelected);
        track.setAttribute('aria-pressed', String(isSelected));
    });
    selectedSongId = card.dataset.songId;
    applyGameplayTheme(era.id);
    selectedSongsByEra[era.id] = selectedSongId;
    selectedTrackArt.className = `selected-track-art track-art-${era.id}`;
    selectedTrackNumber.textContent = card.dataset.number;
    selectedTrackGenre.textContent = card.querySelector('.track-info small').textContent.split(' · ')[0];
    selectedTrackTitle.textContent = title.textContent;
    selectedTrackDescription.textContent = description;
    customAudioBpm.disabled = !customBackingTrackUrl;
    if (customBackingTrackUrl) {
        setBackingTrackSource(customBackingTrackUrl);
        customAudioStatus.textContent = 'Your selected audio will play with this track.';
        selectedTrackStatus.textContent = 'CUSTOM AUDIO · EXTERNAL BEATMAP';
    } else {
        setBackingTrackSource('');
        customAudioStatus.textContent = 'This song reads its tempo and chart from its beatmap file.';
        selectedTrackStatus.textContent = 'EXTERNAL BEATMAP';
    }
}

function applyGameplayTheme(eraId) {
    selectedEraId = eraId;
    [gameScreen, resultsScreen, finaleScreen].forEach(screen => {
        screen.dataset.era = eraId;
    });
}

function updateRecordDisclosure() {
    const isOpen = recordStage.classList.contains('is-open') ||
        recordStage.matches(':hover') ||
        recordStage.matches(':focus-within');
    recordDisc.setAttribute('aria-expanded', String(isOpen));
}

function showMenuScreen(screenId) {
    const target = menuScreens.find(screen => screen.id === screenId);
    if (!target) return;

    menuScreens.forEach(screen => screen.classList.toggle('active', screen === target));
    if (target === titleScreen) {
        recordStage.classList.remove('is-open');
        recordDisc.setAttribute('aria-expanded', 'false');
    }

    const firstControl = target === titleScreen
        ? target.querySelector('.title-layout')
        : target.querySelector('button');
    if (firstControl) firstControl.focus();
}

async function startGame(tutorial = false) {
    try {
        if (customBackingTrackUrl && !customAudioBpm.reportValidity()) return;
        unlockJudgmentAudio();
        if (tutorial) {
            selectedEraId = 'emo';
            selectedSongId = 'static-hearts';
            gameState.difficulty = 'EASY';
        }
        applyGameplayTheme(selectedEraId);
        // Create new game session
        const requestBody = {
            difficulty: gameState.difficulty,
            song_id: selectedSongId,
            tutorial,
        };
        if (customBackingTrackUrl) {
            requestBody.bpm_override = Number(customAudioBpm.value);
        }
        const response = await fetch('/api/game/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
        });

        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || `Game creation failed: ${response.status}`);
        }
        if (!customBackingTrackUrl) setBackingTrackSource(data.audio_url || '');
        gameState.audioOffsetSeconds = data.audio_offset_seconds || 0;
        customAudioBpm.value = data.bpm;
        selectedTrackStatus.textContent = customBackingTrackUrl
            ? `CUSTOM AUDIO · ${data.bpm} BPM · EXTERNAL BEATMAP`
            : `${data.bpm} BPM · EXTERNAL BEATMAP`;
        gameState.sessionId = data.session_id;
        gameState.beatmap = data;
        gameState.startTime = performance.now();
        gameState.currentBeat = 0;
        gameState.isPlaying = true;
        gameState.inCountdown = true;
        gameState.countdownRemaining = data.countdown_duration;
        gameState.countdownDuration = data.countdown_duration;
        gameState.backingTrackStarted = false;
        gameState.backingTrackFailed = false;
        stopBackingTrack();
        audioPlaybackStatus.textContent = '';
        gameState.hitNotes.clear();
        gameState.fadingMisses.clear();
        gameState.noteJudgments.clear();
        gameState.activeHolds.clear();
        gameState.heldLanes.clear();
        gameState.activePointers.clear();
        gameState.isPaused = false;
        gameState.isResumeCountdown = false;
        gameState.resumeRequestPending = false;
        gameState.pauseRequestFailed = false;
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
        gameState.hype = MAX_HYPE;
        gameState.playerMood = 'chill';
        gameState.playerMoodUntil = 0;
        gameState.gameOver = false;
        gameState.resultsRequested = false;
        pauseOverlay.classList.remove('active');
        pauseOverlay.classList.remove('countdown-active');
        pauseActions.hidden = false;
        resumeCountdown.hidden = true;
        pauseError.textContent = '';
        resumeBtn.disabled = false;
        quitBtn.disabled = false;
        endedScreen.classList.remove('active');
        finaleScreen.classList.remove('active');
        if (finaleScreenTimeout) clearTimeout(finaleScreenTimeout);
        finaleScreenTimeout = null;

        // Switch to game screen
        libraryScreen.classList.remove('active');
        gameScreen.classList.add('active');
        updateGameUI();
    } catch (error) {
        console.error('Error starting game:', error);
        const message = error instanceof Error ? error.message : String(error);
        selectedTrackStatus.textContent = `START FAILED · ${message}`;
    }
}

async function pauseGame(retry = false) {
    if (
        !gameState.isPlaying ||
        gameState.gameOver ||
        (gameState.isPaused && !retry)
    ) return;

    if (!gameState.isPaused) {
        gameState.isPaused = true;
        gameState.pausedBeat = gameState.currentBeat;
        backingTrack.pause();
        pauseOverlay.classList.add('active');
    }
    pauseError.textContent = '';
    pauseActions.hidden = false;
    resumeCountdown.hidden = true;
    resumeBtn.disabled = true;
    quitBtn.disabled = true;

    try {
        while (updatePending) {
            await new Promise(resolve => setTimeout(resolve, 16));
        }
        const response = await fetch(`/api/game/${gameState.sessionId}/pause`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ current_beat: gameState.currentBeat }),
        });
        if (!response.ok) throw new Error(`Pause failed: ${response.status}`);

        const data = await response.json();
        applyGameUpdate(data);
        gameState.startTime = performance.now() - data.elapsed_seconds * 1000;
        gameState.currentBeat = data.current_beat;
        gameState.pausedBeat = gameState.currentBeat;
        gameState.countdownRemaining = data.countdown_remaining;
        gameState.inCountdown = data.in_countdown;
        gameState.pauseRequestFailed = false;
        resumeBtn.textContent = 'RESUME';
        resumeBtn.disabled = false;
        quitBtn.disabled = false;
    } catch (error) {
        console.error('Error pausing game:', error);
        gameState.pauseRequestFailed = true;
        pauseError.textContent = 'Pause failed. Retry or quit the show.';
        resumeBtn.textContent = 'RETRY PAUSE';
        resumeBtn.disabled = false;
        quitBtn.disabled = false;
    }
}

function beginResumeCountdown() {
    if (!gameState.isPaused || gameState.resumeRequestPending || resumeBtn.disabled) return;
    if (gameState.pauseRequestFailed) {
        pauseGame(true);
        return;
    }
    pauseActions.hidden = true;
    pauseError.textContent = '';
    resumeCountdown.hidden = false;
    pauseOverlay.classList.add('countdown-active');
    gameState.isResumeCountdown = true;
    gameState.resumeCountdownEndsAt = performance.now() + 3000;
}

async function finishResumeCountdown() {
    if (gameState.resumeRequestPending) return;
    gameState.resumeRequestPending = true;

    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/resume`, {
            method: 'POST',
        });
        if (!response.ok) throw new Error(`Resume failed: ${response.status}`);

        const data = await response.json();
        const now = performance.now();
        gameState.startTime = now - data.elapsed_seconds * 1000;
        gameState.currentBeat = Math.max(
            0,
            (data.elapsed_seconds - gameState.countdownDuration) /
                gameState.beatmap.beat_duration,
        );
        gameState.inCountdown = data.elapsed_seconds < gameState.countdownDuration;
        gameState.countdownRemaining = Math.max(
            0,
            gameState.countdownDuration - data.elapsed_seconds,
        );
        const resumedHolds = Array.from(gameState.activeHolds.entries())
            .filter(([lane, hold]) => hold.type === 'hold' && gameState.heldLanes.has(lane))
            .map(([lane]) => lane);
        await Promise.all(resumedHolds.map(resumeHold));
        gameState.isPaused = false;
        gameState.isResumeCountdown = false;
        pauseOverlay.classList.remove('active');
        pauseOverlay.classList.remove('countdown-active');
        resumeCountdown.hidden = true;
        pauseActions.hidden = false;
    } catch (error) {
        console.error('Error resuming game:', error);
        pauseError.textContent = 'Could not resume. Please try again.';
        gameState.isResumeCountdown = false;
        pauseOverlay.classList.remove('countdown-active');
        resumeCountdown.hidden = true;
        pauseActions.hidden = false;
        try {
            const response = await fetch(`/api/game/${gameState.sessionId}/pause`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ current_beat: gameState.currentBeat }),
            });
            if (!response.ok) throw new Error(`Pause recovery failed: ${response.status}`);
            const data = await response.json();
            applyGameUpdate(data);
            gameState.startTime = performance.now() - data.elapsed_seconds * 1000;
            gameState.currentBeat = data.current_beat;
            gameState.pausedBeat = gameState.currentBeat;
        } catch (recoveryError) {
            console.error('Error restoring pause after failed resume:', recoveryError);
            pauseError.textContent = 'Resume failed. The game may be out of sync; quit the show.';
        }
    } finally {
        gameState.resumeRequestPending = false;
    }
}

function quitGame() {
    if (!gameState.isPlaying || quitBtn.disabled) return;
    gameState.isPlaying = false;
    stopBackingTrack();
    gameState.isPaused = false;
    gameState.isResumeCountdown = false;
    pauseOverlay.classList.remove('active');
    pauseOverlay.classList.remove('countdown-active');
    gameScreen.classList.remove('active');
    endedScreen.classList.add('active');
    if (endedScreenTimeout) clearTimeout(endedScreenTimeout);
    endedScreenTimeout = setTimeout(returnToMenu, 2200);
}

function returnToMenu() {
    if (endedScreenTimeout) clearTimeout(endedScreenTimeout);
    if (finaleScreenTimeout) clearTimeout(finaleScreenTimeout);
    endedScreenTimeout = null;
    finaleScreenTimeout = null;
    gameState.isPlaying = false;
    stopBackingTrack();
    gameState.isPaused = false;
    gameState.isResumeCountdown = false;
    gameScreen.classList.remove('active');
    pauseOverlay.classList.remove('active');
    pauseOverlay.classList.remove('countdown-active');
    resultsScreen.classList.remove('active');
    finaleScreen.classList.remove('active');
    endedScreen.classList.remove('active');
    showMenuScreen('title-screen');
}

function handleKeyPress(e) {
    if (!gameState.isPlaying) return;
    const key = e.key.toLowerCase();
    if (key === 'escape' || key === 'p') {
        e.preventDefault();
        if (!gameState.isPaused) pauseGame();
        return;
    }
    if (key === 'arrowleft' || key === 'arrowright') {
        e.preventDefault();
        if (gameState.isPaused || gameState.isResumeCountdown ||
            gameState.inCountdown || e.repeat) return;
        handleFlick(key === 'arrowleft' ? 'left' : 'right');
        return;
    }
    const laneIndex = LANE_KEYS.indexOf(key);
    if (laneIndex !== -1 && !e.repeat) {
        gameState.lanePressTime[laneIndex] = 0.14;
    }
    if (gameState.isPaused || gameState.isResumeCountdown ||
        gameState.inCountdown || e.repeat) {
        if ((gameState.isPaused || gameState.isResumeCountdown) && laneIndex !== -1) {
            e.preventDefault();
            gameState.heldLanes.add(laneIndex);
        }
        return;
    }

    if (laneIndex !== -1) {
        e.preventDefault();
        gameState.heldLanes.add(laneIndex);
        const activeHold = gameState.activeHolds.get(laneIndex);
        if (activeHold?.type === 'hold') {
            resumeHold(laneIndex);
            return;
        }
        handleNoteHit(laneIndex);
    }
}

function handleKeyRelease(e) {
    const laneIndex = LANE_KEYS.indexOf(e.key.toLowerCase());
    if (laneIndex === -1) return;
    gameState.heldLanes.delete(laneIndex);
    if (gameState.isPaused || gameState.isResumeCountdown) return;
    if (
        laneIndex !== -1
        && gameState.activeHolds.get(laneIndex)?.type === 'hold'
    ) {
        e.preventDefault();
        releaseHold(laneIndex);
    }
}

async function resumeHold(lane) {
    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/hit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                lane,
                current_beat: gameState.currentBeat,
            })
        });
        if (!response.ok) throw new Error(`Hold press failed: ${response.status}`);
        const data = await response.json();
        gameState.score = data.score;
        gameState.combo = data.combo;
        updateGameUI();
    } catch (error) {
        console.error('Error resuming hold note:', error);
    }
}

async function handleNoteHit(lane, action = 'tap', direction = null) {
    if (action === 'flick' && !gameState.beatmap.notes.some(note =>
        note.type === 'flick' &&
        note.lane === lane &&
        note.direction === direction &&
        !gameState.hitNotes.has(note.id) &&
        Math.abs(note.beat - gameState.currentBeat) < 0.3
    )) return;
    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/hit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                lane: lane,
                current_beat: gameState.currentBeat,
                action,
                direction,
            })
        });

        if (!response.ok) throw new Error(`Note hit failed: ${response.status}`);
        const data = await response.json();
        gameState.score = data.score;
        gameState.combo = data.combo;
        if (data.slide_checkpoint !== undefined && data.slide_checkpoint !== null) {
            if (data.judgment) updateJudgmentCount(data.judgment);
            updateGameUI();
            return;
        }
        if (data.completed_hold) {
            for (const [holdLane, hold] of gameState.activeHolds) {
                if (hold.noteId === data.completed_hold.note_id) {
                    gameState.activeHolds.delete(holdLane);
                    break;
                }
            }
        }
        if (data.hit_note_id !== null) {
            if (data.hold_started) {
                gameState.hitNotes.add(data.hit_note_id);
                gameState.activeHolds.set(lane, {
                    lane,
                    noteId: data.hit_note_id,
                    endBeat: data.hold_end_beat,
                    waypoints: data.hold_waypoints,
                    type: data.note_type,
                });
                recordNoteJudgment(data.hit_note_id, data.judgment);
                updateJudgmentCount(data.judgment);
            } else {
                gameState.hitNotes.add(data.hit_note_id);
                recordNoteJudgment(data.hit_note_id, data.judgment);
                updateJudgmentCount(data.judgment);
            }
        }

        gameState.maxCombo = Math.max(gameState.maxCombo, gameState.combo);
        updateGameUI();
    } catch (error) {
        console.error('Error handling hit:', error);
    }
}

function handleFlick(direction) {
    const target = gameState.beatmap.notes
        .filter(note => note.type === 'flick' &&
            note.direction === direction &&
            !gameState.hitNotes.has(note.id))
        .map(note => ({ note, diff: Math.abs(note.beat - gameState.currentBeat) }))
        .filter(item => item.diff < 0.3)
        .sort((a, b) => a.diff - b.diff)[0];
    if (target) handleNoteHit(target.note.lane, 'flick', direction);
}

function laneAtClientX(clientX) {
    const bounds = canvas.getBoundingClientRect();
    const x = (clientX - bounds.left) * SCREEN_WIDTH / bounds.width;
    for (let lane = 0; lane < LANE_COUNT; lane++) {
        const laneBounds = laneBoundsAt(lane, HIT_ZONE_Y);
        if (x >= laneBounds.left && x < laneBounds.right) return lane;
    }
    return null;
}

function handlePointerDown(event) {
    if (!gameState.isPlaying || gameState.isPaused ||
        gameState.isResumeCountdown || gameState.inCountdown) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const lane = laneAtClientX(event.clientX);
    if (lane === null) return;

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    gameState.activePointers.set(event.pointerId, {
        lane,
        startLane: lane,
        startX: event.clientX,
    });
    gameState.heldLanes.add(lane);
    gameState.lanePressTime[lane] = 0.14;
    const flickAtLane = gameState.beatmap.notes.some(note =>
        note.type === 'flick' &&
        note.lane === lane &&
        !gameState.hitNotes.has(note.id) &&
        Math.abs(note.beat - gameState.currentBeat) < 0.3
    );
    if (!flickAtLane) handleNoteHit(lane);
}

function handlePointerMove(event) {
    const pointer = gameState.activePointers.get(event.pointerId);
    if (!pointer) return;
    const lane = laneAtClientX(event.clientX);
    if (lane === null || lane === pointer.lane) return;

    const followingSlide = Array.from(gameState.activeHolds.values())
        .some(hold => hold.type === 'slide');
    const previousLane = pointer.lane;
    pointer.lane = lane;
    if (followingSlide) {
        if (!Array.from(gameState.activePointers.values()).some(
            item => item !== pointer && item.lane === previousLane
        )) {
            gameState.heldLanes.delete(previousLane);
        }
        gameState.heldLanes.add(lane);
        handleNoteHit(lane);
    }
}

function handlePointerEnd(event, allowFlick) {
    const pointer = gameState.activePointers.get(event.pointerId);
    if (!pointer) return;
    gameState.activePointers.delete(event.pointerId);
    if (!Array.from(gameState.activePointers.values()).some(item => item.lane === pointer.lane)) {
        gameState.heldLanes.delete(pointer.lane);
    }
    if (pointer.startLane !== pointer.lane &&
        !Array.from(gameState.activePointers.values()).some(item => item.lane === pointer.startLane)) {
        gameState.heldLanes.delete(pointer.startLane);
    }

    if (gameState.activeHolds.get(pointer.startLane)?.type === 'hold') {
        releaseHold(pointer.startLane);
    }
    if (allowFlick && Math.abs(event.clientX - pointer.startX) >= 30) {
        handleFlick(event.clientX < pointer.startX ? 'left' : 'right');
    }
}

async function releaseHold(lane) {
    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/release`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                lane,
                current_beat: gameState.currentBeat,
            })
        });
        if (!response.ok) throw new Error(`Hold release failed: ${response.status}`);

        const data = await response.json();
        gameState.score = data.score;
        gameState.combo = data.combo;
        gameState.maxCombo = Math.max(gameState.maxCombo, data.max_combo);
        applyHoldTickJudgments(data.hold_tick_hits, data.hold_tick_misses);
        const completedHold = data.completed_hold;
        if (completedHold) {
            gameState.activeHolds.delete(lane);
            gameState.hitNotes.add(completedHold.note_id);
            updateJudgmentCount(completedHold.judgment);
            recordNoteJudgment(completedHold.note_id, completedHold.judgment);
        }
        updateGameUI();
    } catch (error) {
        console.error('Error releasing hold note:', error);
    }
}

function updateJudgmentCount(judgment) {
    if (judgment === 'PERFECT') gameState.perfectCount++;
    else if (judgment === 'GOOD') gameState.goodCount++;
    else if (judgment === 'BAD') gameState.badCount++;
    else if (judgment === 'MISS') gameState.missCount++;

    const hypeChange = {
        PERFECT: 0.2,
        GOOD: 0.1,
        BAD: -8,
        MISS: -15,
    }[judgment] || 0;
    adjustHype(hypeChange);
}

function applyHoldTickJudgments(hits, misses) {
    gameState.perfectCount += hits;
    gameState.missCount += misses;
    adjustHype(hits * 0.05 - misses * 1.5);
}

function adjustHype(amount) {
    gameState.hype = Math.max(0, Math.min(MAX_HYPE, gameState.hype + amount));
    updateHypeUI();
}

function updateHypeUI() {
    const hype = Math.round(gameState.hype);
    hypeMeter.setAttribute('aria-valuenow', hype);
    hypeFill.style.width = `${hype}%`;
    hypeValue.textContent = `${hype}%`;
    moodDarkness.style.opacity = `${0.62 * (1 - gameState.hype / MAX_HYPE)}`;
}

async function updateGameState(dt) {
    if (!gameState.isPlaying || updatePending) return;
    updatePending = true;

    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/update`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                dt,
                current_beat: gameState.currentBeat,
            })
        });

        applyGameUpdate(await response.json());
    } catch (error) {
        console.error('Error updating game state:', error);
    } finally {
        updatePending = false;
    }
}

function applyGameUpdate(data) {
    gameState.score = data.score;
    gameState.combo = data.combo;
    gameState.gameOver = data.game_over;
    for (const noteId of data.missed_note_ids) {
        gameState.hitNotes.add(noteId);
        gameState.fadingMisses.add(noteId);
        updateJudgmentCount('MISS');
        recordNoteJudgment(noteId, 'MISS');
    }
    applyHoldTickJudgments(data.hold_tick_hits, data.hold_tick_misses);
    for (const hold of data.completed_holds) {
        gameState.activeHolds.delete(hold.lane);
        gameState.hitNotes.add(hold.note_id);
        updateJudgmentCount(hold.judgment);
        recordNoteJudgment(hold.note_id, hold.judgment);
    }
    gameState.maxCombo = Math.max(gameState.maxCombo, gameState.combo);
    updateGameUI();
}

async function showResults() {
    gameState.isPlaying = false;
    stopBackingTrack();
    gameScreen.classList.remove('active');
    const showFailed = gameState.hype <= 0;
    finaleScreen.classList.toggle('defeated', showFailed);
    finaleTitle.textContent = showFailed ? 'SHOW ENDED...' : 'SHOW COMPLETE!';
    finaleMessage.textContent = showFailed
        ? 'The band gave everything they had. Keep practicing for the next show.'
        : 'The band felt your energy. What a show!';
    finaleScreen.classList.add('active');
    drawFinaleBand(showFailed);
    if (finaleScreenTimeout) clearTimeout(finaleScreenTimeout);
    finaleScreenTimeout = setTimeout(showScoreResults, 3200);

    try {
        const response = await fetch(`/api/game/${gameState.sessionId}/results`);
        if (!response.ok) throw new Error(`Results request failed: ${response.status}`);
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

function showScoreResults() {
    if (finaleScreenTimeout) clearTimeout(finaleScreenTimeout);
    finaleScreenTimeout = null;
    finaleScreen.classList.remove('active');
    resultsScreen.classList.add('active');
}

function recordNoteJudgment(noteId, judgment) {
    if (!judgment) return;
    playJudgmentClick();
    gameState.noteJudgments.set(noteId, {
        text: judgment,
        expiresAt: performance.now() + JUDGMENT_DISPLAY_MS,
    });
    gameState.playerMood = {
        PERFECT: 'chill',
        GOOD: 'irked',
        BAD: 'worried',
        MISS: 'frustrated',
    }[judgment] || 'chill';
    gameState.playerMoodUntil = performance.now() + 1400;
}

function unlockJudgmentAudio() {
    if (!judgmentAudioContext) {
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextConstructor) {
            console.error('Web Audio API is unavailable; judgment sounds are disabled.');
            return;
        }
        judgmentAudioContext = new AudioContextConstructor();
    }

    if (judgmentAudioContext.state === 'suspended') {
        judgmentAudioContext.resume().catch(error => {
            console.error('Could not enable judgment sounds:', error);
        });
    }
}

function playJudgmentClick() {
    if (!judgmentAudioContext || judgmentAudioContext.state !== 'running') return;

    const now = judgmentAudioContext.currentTime;
    const oscillator = judgmentAudioContext.createOscillator();
    const gain = judgmentAudioContext.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(1480, now);
    oscillator.frequency.exponentialRampToValueAtTime(720, now + 0.045);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    oscillator.connect(gain);
    gain.connect(judgmentAudioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.06);
}

function updateGameUI() {
    document.getElementById('score-display').textContent = gameState.score;
    document.getElementById('combo-display').textContent = gameState.combo;
    document.getElementById('perfect-count').textContent = gameState.perfectCount;
    document.getElementById('good-count').textContent = gameState.goodCount;
    document.getElementById('bad-count').textContent = gameState.badCount;
    document.getElementById('miss-count').textContent = gameState.missCount;
    updateHypeUI();
}

function gameLoop(now) {
    if (gameState.isResumeCountdown) {
        const remaining = Math.max(0, gameState.resumeCountdownEndsAt - now);
        resumeCountdown.textContent = Math.max(1, Math.ceil(remaining / 1000));
        if (remaining === 0) finishResumeCountdown();
        requestAnimationFrame(gameLoop);
        return;
    }
    if (gameState.isPaused) {
        requestAnimationFrame(gameLoop);
        return;
    }

    if (!gameState.startTime && gameState.isPlaying) {
        gameState.startTime = now;
    }

    if (gameState.isPlaying && gameState.startTime) {
        const elapsed = (now - gameState.startTime) / 1000; // Convert to seconds
        syncBackingTrack(elapsed);
        gameState.inCountdown = elapsed < gameState.countdownDuration;
        gameState.countdownRemaining = Math.max(0, gameState.countdownDuration - elapsed);
        const songSeconds = backingTrackUrl &&
            gameState.backingTrackStarted &&
            !gameState.backingTrackFailed &&
            !backingTrack.ended
            ? backingTrack.currentTime
            : elapsed - gameState.countdownDuration;
        gameState.currentBeat =
            (songSeconds - gameState.audioOffsetSeconds) *
            gameState.beatmap.bpm / 60;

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
            gameState.activeHolds.size === 0 &&
            gameState.fadingMisses.size === 0 &&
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

    drawBandBackground();
    drawPerspectiveLane();

    // Draw countdown if in progress
    if (gameState.inCountdown) {
        for (const note of gameState.beatmap.notes) drawNote(note);
        const countdownNum = Math.ceil(gameState.countdownRemaining);
        
        ctx.fillStyle = 'rgba(9, 9, 9, 0.68)';
        ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
        
        ctx.fillStyle = '#d8d3c8';
        ctx.font = 'bold 120px Impact';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(countdownNum, SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2);
        
        ctx.fillStyle = getGamePalette().accent;
        ctx.font = 'bold 18px Courier New';
        ctx.fillText('STEP UP TO THE LINE', SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 + 92);
    } else {
        // Draw notes only after countdown finishes
        if (gameState.beatmap && gameState.beatmap.notes) {
            for (let i = 0; i < gameState.beatmap.notes.length; i++) {
                const note = gameState.beatmap.notes[i];
                if (gameState.hitNotes.has(note.id) &&
                    !gameState.fadingMisses.has(note.id)) continue;
                drawNote(note);
            }
            for (const hold of gameState.activeHolds.values()) {
                drawHoldTrail(
                    hold.waypoints,
                    gameState.currentBeat,
                    hold.endBeat,
                    true,
                    hold.type,
                );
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
                MISS: getGamePalette().hot,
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
    const progress = 1 - (beat - gameState.currentBeat) / getNoteLeadBeats();
    const depth = Math.max(0, Math.min(1, progress));
    return {
        y: LANE_TOP_Y + (HIT_ZONE_Y - LANE_TOP_Y) * progress,
        depth,
    };
}

function getNoteLeadBeats() {
    const speedProgress = (gameState.noteSpeed - 1) / 9;
    return SLOWEST_NOTE_LEAD_BEATS -
        speedProgress * (SLOWEST_NOTE_LEAD_BEATS - FASTEST_NOTE_LEAD_BEATS);
}

function getGamePalette() {
    return GAME_PALETTES[selectedEraId];
}

function rgbaColor(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawPerspectiveLane() {
    const palette = getGamePalette();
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
    ctx.fillStyle = 'rgba(12, 12, 19, 0.64)';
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
            ctx.fillStyle = rgbaColor(palette.accent, 0.2);
            ctx.fill();
        }

        if (lane > 0) {
            ctx.beginPath();
            ctx.moveTo(top.left, LANE_TOP_Y);
            ctx.lineTo(bottom.left, HIT_ZONE_Y);
            ctx.strokeStyle = rgbaColor(palette.pale, 0.22);
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }

    ctx.save();
    ctx.shadowColor = palette.hot;
    ctx.shadowBlur = 22;
    ctx.strokeStyle = rgbaColor(palette.hot, 0.95);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(topLeft, LANE_TOP_Y);
    ctx.lineTo(bottomLeft, HIT_ZONE_Y);
    ctx.moveTo(topRight, LANE_TOP_Y);
    ctx.lineTo(bottomRight, HIT_ZONE_Y);
    ctx.stroke();

    const barTopY = HIT_ZONE_Y;
    const barBottomY = barTopY + KEY_BAR_HEIGHT;
    const barTopLeft = laneBoundsAt(0, barTopY).left;
    const barTopRight = laneBoundsAt(LANE_COUNT - 1, barTopY).right;
    const barBottomLeft = barTopLeft;
    const barBottomRight = barTopRight;

    ctx.beginPath();
    ctx.moveTo(barTopLeft, barTopY);
    ctx.lineTo(barTopRight, barTopY);
    ctx.lineTo(barBottomRight, barBottomY);
    ctx.lineTo(barBottomLeft, barBottomY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(11, 9, 18, 0.92)';
    ctx.fill();
    ctx.save();
    ctx.shadowColor = palette.hot;
    ctx.shadowBlur = 24;
    ctx.strokeStyle = rgbaColor(palette.pale, 0.98);
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();

    for (let lane = 0; lane < LANE_COUNT; lane++) {
        const topBounds = laneBoundsAt(lane, barTopY);
        const bottomBounds = laneBoundsAt(lane, barBottomY);
        const topLeft = topBounds.left;
        const topRight = topBounds.right;
        const bottomLeft = bottomBounds.left;
        const bottomRight = bottomBounds.right;
        const isPressed = gameState.lanePressTime[lane] > 0 ||
            gameState.heldLanes.has(lane);

        ctx.beginPath();
        ctx.moveTo(topLeft, barTopY);
        ctx.lineTo(topRight, barTopY);
        ctx.lineTo(bottomRight, barBottomY);
        ctx.lineTo(bottomLeft, barBottomY);
        ctx.closePath();

        if (isPressed) {
            const flash = ctx.createLinearGradient(
                (topLeft + bottomLeft) / 2,
                barTopY,
                (topRight + bottomRight) / 2,
                barBottomY,
            );
            flash.addColorStop(0, rgbaColor(palette.keyFlash[0], 0.98));
            flash.addColorStop(0.35, rgbaColor(palette.keyFlash[1], 0.96));
            flash.addColorStop(1, rgbaColor(palette.keyFlash[2], 0.92));
            ctx.fillStyle = flash;
            ctx.save();
            ctx.shadowColor = palette.pale;
            ctx.shadowBlur = 32;
            ctx.fill();
            ctx.restore();
        } else {
            ctx.fillStyle = lane % 2 === 0
                ? rgbaColor(palette.accent, 0.16)
                : rgbaColor(palette.accent, 0.09);
            ctx.fill();
        }

        if (lane > 0) {
            ctx.beginPath();
            ctx.moveTo(topLeft, barTopY);
            ctx.lineTo(bottomLeft, barBottomY);
            ctx.strokeStyle = rgbaColor(palette.pale, 0.92);
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        const center = (topLeft + topRight + bottomLeft + bottomRight) / 4;
        const labelY = (barTopY + barBottomY) / 2 + 2;
        ctx.fillStyle = isPressed ? '#ffffff' : 'rgba(239, 229, 247, 0.88)';
        ctx.font = 'bold 20px Courier New';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = isPressed ? '#ffffff' : palette.hot;
        ctx.shadowBlur = isPressed ? 14 : 6;
        ctx.fillText(LANE_KEYS[lane].toUpperCase(), center, labelY);
        ctx.shadowBlur = 0;
    }

    ctx.save();
    ctx.strokeStyle = rgbaColor(palette.pale, 0.98);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(barTopLeft, barTopY);
    ctx.lineTo(barTopRight, barTopY);
    ctx.moveTo(barBottomLeft, barBottomY);
    ctx.lineTo(barBottomRight, barBottomY);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

}

function drawBandBackground() {
    const palette = getGamePalette();
    ctx.save();
    ctx.fillStyle = 'rgba(5, 5, 8, 0.66)';
    ctx.fillRect(0, 550, SCREEN_WIDTH, 250);
    ctx.strokeStyle = rgbaColor(palette.accent, 0.3);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 550);
    ctx.lineTo(SCREEN_WIDTH, 550);
    ctx.stroke();

    drawBassRig(175, 468);
    drawBassPlayer(310, 510);
    drawDrummer(900, 452, 0.92);
    ctx.restore();
}

function drawFinaleBand(showFailed) {
    const palette = getGamePalette();
    const gameplayCtx = ctx;
    ctx = finaleCtx;
    try {
        ctx.clearRect(0, 0, finaleCanvas.width, finaleCanvas.height);
        ctx.fillStyle = showFailed ? '#160d10' : '#17101d';
        ctx.fillRect(0, 0, finaleCanvas.width, finaleCanvas.height);

        const spotlight = ctx.createRadialGradient(600, 390, 40, 600, 390, 560);
        spotlight.addColorStop(0, rgbaColor(palette.accent, 0.36));
        spotlight.addColorStop(1, 'rgba(8, 8, 12, 0)');
        ctx.fillStyle = spotlight;
        ctx.fillRect(0, 0, finaleCanvas.width, finaleCanvas.height);

        ctx.fillStyle = rgbaColor(palette.accent, 0.12);
        for (let x = 70; x < finaleCanvas.width; x += 150) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x + 95, 0);
            ctx.lineTo(x + 250, 560);
            ctx.lineTo(x + 110, 560);
            ctx.closePath();
            ctx.fill();
        }

        ctx.fillStyle = showFailed ? '#0c0a0c' : '#0b0b10';
        ctx.fillRect(0, 550, finaleCanvas.width, 250);
        ctx.strokeStyle = rgbaColor(palette.accent, 0.52);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 550);
        ctx.lineTo(finaleCanvas.width, 550);
        ctx.stroke();

        drawBassRig(175, 468);
        ctx.save();
        ctx.filter = showFailed ? 'grayscale(.65) brightness(.72)' : 'saturate(1.2)';
        ctx.save();
        ctx.translate(310, 510);
        ctx.rotate(showFailed ? 0.07 : 0);
        ctx.translate(-310, -510);
        drawBassPlayer(310, 510);
        ctx.restore();
        ctx.save();
        ctx.translate(900, 452);
        ctx.rotate(showFailed ? -0.04 : 0);
        ctx.translate(-900, -452);
        drawDrummer(900, 452, 0.92);
        ctx.restore();
        ctx.restore();
        ctx.save();
        ctx.translate(610, 620);
        ctx.rotate(showFailed ? -0.035 : 0);
        drawPlayerGuitarist(0, 0, 1.3, showFailed ? 'defeated' : 'happy');
        ctx.restore();
    } finally {
        ctx = gameplayCtx;
    }
}

function drawBassRig(x, y) {
    ctx.save();

    ctx.fillStyle = '#101015';
    ctx.strokeStyle = '#77717d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 54, y - 12);
    ctx.lineTo(x + 54, y - 12);
    ctx.lineTo(x + 46, y + 82);
    ctx.lineTo(x - 46, y + 82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#29232d';
    ctx.fillRect(x - 43, y - 1, 86, 71);
    ctx.strokeRect(x - 43, y - 1, 86, 71);

    ctx.fillStyle = '#08080b';
    ctx.beginPath();
    ctx.arc(x - 22, y + 22, 15, 0, Math.PI * 2);
    ctx.arc(x + 22, y + 22, 15, 0, Math.PI * 2);
    ctx.arc(x - 22, y + 55, 15, 0, Math.PI * 2);
    ctx.arc(x + 22, y + 55, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#9d829f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x - 22, y + 22, 9, 0, Math.PI * 2);
    ctx.arc(x + 22, y + 22, 9, 0, Math.PI * 2);
    ctx.arc(x - 22, y + 55, 9, 0, Math.PI * 2);
    ctx.arc(x + 22, y + 55, 9, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#70253a';
    ctx.fillRect(x - 35, y + 10, 70, 5);

    ctx.restore();
}

function drawBackingMusician(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#171519';
    ctx.beginPath();
    ctx.moveTo(-26, 5);
    ctx.lineTo(-34, 67);
    ctx.lineTo(-16, 68);
    ctx.lineTo(-4, 28);
    ctx.lineTo(7, 68);
    ctx.lineTo(25, 68);
    ctx.lineTo(18, 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#252128';
    ctx.beginPath();
    ctx.moveTo(-26, -5);
    ctx.lineTo(-37, 12);
    ctx.lineTo(-23, 24);
    ctx.lineTo(-16, 9);
    ctx.lineTo(-12, 39);
    ctx.lineTo(17, 39);
    ctx.lineTo(21, 8);
    ctx.lineTo(35, 18);
    ctx.lineTo(43, 4);
    ctx.lineTo(22, -13);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#c49c91';
    ctx.beginPath();
    ctx.ellipse(2, -31, 18, 23, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111014';
    ctx.beginPath();
    ctx.moveTo(-17, -34);
    ctx.lineTo(-24, -61);
    ctx.lineTo(-6, -52);
    ctx.lineTo(3, -64);
    ctx.lineTo(9, -49);
    ctx.lineTo(25, -57);
    ctx.lineTo(18, -30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#09090c';
    ctx.fillRect(-6, -34, 4, 2);
    ctx.fillRect(8, -34, 4, 2);
    ctx.strokeStyle = '#6f303f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-23, -5);
    ctx.lineTo(20, 42);
    ctx.stroke();
    ctx.fillStyle = '#672538';
    ctx.beginPath();
    ctx.ellipse(22, 38, 22, 28, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d1b2a1';
    ctx.fillRect(-31, 8, 8, 24);
    ctx.fillRect(37, 4, 7, 28);
    ctx.restore();
}

function drawDrummer(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const beat = performance.now() * 0.008;
    const leftHit = Math.sin(beat);
    const rightHit = Math.sin(beat + Math.PI);
    const leftHand = { x: -18, y: 13 };
    const rightHand = { x: 51, y: 13 };
    const leftTip = { x: -18, y: 88 + leftHit * 9 };
    const rightTip = { x: 82, y: 18 + rightHit * 3 };

    // Cymbal stands and cymbals sit behind the player.
    ctx.strokeStyle = '#77717d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-82, 25);
    ctx.lineTo(-82, 105);
    ctx.moveTo(82, 18);
    ctx.lineTo(82, 105);
    ctx.stroke();

    ctx.fillStyle = '#d0c5d7';
    ctx.beginPath();
    ctx.ellipse(-82, 22, 28, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(82, 15, 28, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9d829f';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Stool and snare are in front of the cymbal hardware and behind the character.
    ctx.fillStyle = '#17151b';
    ctx.beginPath();
    ctx.ellipse(0, 88, 31, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#77717d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-13, 96);
    ctx.lineTo(-22, 126);
    ctx.moveTo(13, 96);
    ctx.lineTo(22, 126);
    ctx.stroke();

    ctx.fillStyle = '#27232d';
    ctx.beginPath();
    ctx.ellipse(0, 104, 58, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ad98aa';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#70253a';
    ctx.beginPath();
    ctx.ellipse(0, 101, 47, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#d7ccd9';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftHand.x, leftHand.y);
    ctx.lineTo(leftTip.x, leftTip.y);
    ctx.moveTo(rightHand.x, rightHand.y);
    ctx.lineTo(rightTip.x, rightTip.y);
    ctx.stroke();
    ctx.restore();

    if (drummerImage.complete) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.drawImage(drummerImage, x - 85, y - 124, 170, 205);
        ctx.restore();
    }
}

function drawBassPlayer(x, y) {
    if (!bassistImage.complete || !bassistImage.naturalWidth) return;

    const beat = performance.now() * 0.009;
    const pluck = Math.sin(beat);
    const leftHand = { x: -25, y: -65 };
    const rightHand = { x: 26, y: -62 + pluck * 2 };

    ctx.drawImage(bassistImage, x - 73, y - 230, 146, 230);

    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = '#391722';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-30, -94);
    ctx.lineTo(31, -46);
    ctx.stroke();

    ctx.fillStyle = '#26202c';
    ctx.strokeStyle = '#100f14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-30, -72);
    ctx.lineTo(12, -88);
    ctx.lineTo(19, -94);
    ctx.lineTo(26, -90);
    ctx.lineTo(22, -80);
    ctx.lineTo(15, -75);
    ctx.lineTo(-28, -58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#70253a';
    ctx.beginPath();
    ctx.moveTo(10, -102);
    ctx.quadraticCurveTo(20, -107, 28, -98);
    ctx.lineTo(42, -80);
    ctx.quadraticCurveTo(48, -72, 42, -64);
    ctx.lineTo(31, -48);
    ctx.quadraticCurveTo(25, -41, 17, -47);
    ctx.lineTo(5, -63);
    ctx.lineTo(5, -78);
    ctx.lineTo(1, -92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#241c25';
    ctx.beginPath();
    ctx.ellipse(25, -73, 12, 9, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#d7ccd9';
    ctx.lineWidth = 1.3;
    for (let string = 0; string < 4; string++) {
        const offset = -2.4 + string * 1.6;
        ctx.beginPath();
        ctx.moveTo(-28, -65 + offset);
        ctx.lineTo(39, -78 + offset);
        ctx.stroke();
    }

    ctx.strokeStyle = '#a998a9';
    ctx.lineWidth = 1;
    for (let fret = -20; fret < 8; fret += 7) {
        const fretY = -65 - (fret + 28) * 0.25;
        ctx.beginPath();
        ctx.moveTo(fret - 2, fretY - 5);
        ctx.lineTo(fret + 2, fretY + 5);
        ctx.stroke();
    }

    ctx.fillStyle = '#17131a';
    ctx.strokeStyle = '#100f14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-29, -72);
    ctx.lineTo(-39, -68);
    ctx.lineTo(-39, -59);
    ctx.lineTo(-28, -58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#100f14';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-35, -92);
    ctx.lineTo(-41, -80);
    ctx.lineTo(leftHand.x, leftHand.y);
    ctx.moveTo(35, -92);
    ctx.lineTo(41, -79);
    ctx.lineTo(rightHand.x, rightHand.y);
    ctx.stroke();

    ctx.strokeStyle = '#9b1f2c';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-35, -92);
    ctx.lineTo(-41, -80);
    ctx.moveTo(35, -92);
    ctx.lineTo(41, -79);
    ctx.stroke();

    ctx.strokeStyle = '#dfb47d';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-41, -80);
    ctx.lineTo(leftHand.x, leftHand.y);
    ctx.moveTo(41, -79);
    ctx.lineTo(rightHand.x, rightHand.y);
    ctx.stroke();

    for (const hand of [leftHand, rightHand]) {
        ctx.fillStyle = '#f0c181';
        ctx.strokeStyle = '#100f14';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(hand.x, hand.y, 6, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffe0a0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(hand.x - 3, hand.y - 1);
        ctx.quadraticCurveTo(hand.x, hand.y - 4, hand.x + 3, hand.y - 1);
        ctx.stroke();
    }

    ctx.restore();
}

function drawPlayerGuitarist(x, y, scale, mood) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Legs and ripped band jeans.
    ctx.fillStyle = '#111116';
    ctx.beginPath();
    ctx.moveTo(-24, 25);
    ctx.lineTo(-4, 25);
    ctx.lineTo(-14, 100);
    ctx.lineTo(-33, 100);
    ctx.closePath();
    ctx.moveTo(3, 25);
    ctx.lineTo(25, 25);
    ctx.lineTo(37, 100);
    ctx.lineTo(17, 100);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#766879';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-27, 62);
    ctx.lineTo(-18, 57);
    ctx.moveTo(22, 77);
    ctx.lineTo(31, 72);
    ctx.stroke();
    ctx.fillStyle = '#09090d';
    ctx.fillRect(-39, 98, 29, 8);
    ctx.fillRect(12, 98, 31, 8);

    // Studded jacket torso.
    ctx.fillStyle = '#201c24';
    ctx.beginPath();
    ctx.moveTo(-25, -13);
    ctx.lineTo(-39, 8);
    ctx.lineTo(-29, 34);
    ctx.lineTo(29, 34);
    ctx.lineTo(39, 8);
    ctx.lineTo(24, -13);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8d788f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -9);
    ctx.lineTo(-2, 15);
    ctx.lineTo(8, -9);
    ctx.moveTo(-2, 15);
    ctx.lineTo(-2, 33);
    ctx.stroke();
    ctx.fillStyle = '#c3b4c5';
    for (const [sx, sy] of [[-25, 2], [-28, 12], [-23, 22], [24, 2], [28, 13], [22, 24]]) {
        ctx.fillRect(sx, sy, 2, 2);
    }

    // Guitar strap and body across the chest.
    ctx.strokeStyle = '#8e3147';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-19, -8);
    ctx.lineTo(38, 24);
    ctx.moveTo(18, -10);
    ctx.lineTo(-28, 28);
    ctx.stroke();

    ctx.save();
    ctx.translate(22, 10);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#76243c';
    ctx.beginPath();
    ctx.moveTo(-28, -13);
    ctx.quadraticCurveTo(-42, -2, -29, 14);
    ctx.quadraticCurveTo(-19, 24, -8, 16);
    ctx.quadraticCurveTo(2, 28, 16, 16);
    ctx.quadraticCurveTo(30, 20, 33, 4);
    ctx.quadraticCurveTo(35, -12, 19, -16);
    ctx.lineTo(2, -18);
    ctx.lineTo(-15, -17);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d5b9d1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#17151c';
    ctx.fillRect(-7, -5, 15, 17);
    ctx.fillStyle = '#c5bac8';
    ctx.fillRect(-8, -7, 17, 3);
    ctx.fillRect(-8, 14, 17, 3);
    ctx.strokeStyle = '#e5dbe6';
    ctx.lineWidth = 1;
    for (let string = -3; string <= 3; string += 2) {
        ctx.beginPath();
        ctx.moveTo(-48, string);
        ctx.lineTo(42, string);
        ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(15, 1);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#b7a9ba';
    ctx.fillRect(-76, -5, 82, 10);
    ctx.fillStyle = '#3a303e';
    ctx.fillRect(-72, -4, 76, 8);
    ctx.strokeStyle = '#d6c5d6';
    ctx.lineWidth = 1;
    for (let fret = -68; fret < 0; fret += 9) {
        ctx.beginPath();
        ctx.moveTo(fret, -4);
        ctx.lineTo(fret, 4);
        ctx.stroke();
    }
    ctx.fillStyle = '#c7bac8';
    ctx.fillRect(-82, -7, 12, 14);
    ctx.restore();

    // Arms cross over the guitar at the picking and fretting positions.
    ctx.strokeStyle = '#c59f99';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-30, -3);
    ctx.lineTo(-48, 8);
    ctx.lineTo(-62, 4);
    ctx.moveTo(29, -4);
    ctx.lineTo(26, 12);
    ctx.lineTo(12, 10);
    ctx.stroke();

    // Face and expression.
    ctx.fillStyle = '#d4b1a7';
    ctx.beginPath();
    ctx.ellipse(0, -48, 23, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090d';
    ctx.beginPath();
    ctx.moveTo(-23, -54);
    ctx.lineTo(-31, -84);
    ctx.lineTo(-15, -73);
    ctx.lineTo(-9, -94);
    ctx.lineTo(2, -77);
    ctx.lineTo(19, -88);
    ctx.lineTo(15, -65);
    ctx.lineTo(24, -57);
    ctx.lineTo(13, -56);
    ctx.lineTo(3, -68);
    ctx.lineTo(-8, -58);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#28202a';
    ctx.fillStyle = '#17131a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (mood === 'irked') {
        ctx.moveTo(-14, -58);
        ctx.lineTo(-5, -55);
        ctx.moveTo(5, -55);
        ctx.lineTo(14, -58);
    } else if (mood === 'worried') {
        ctx.moveTo(-14, -59);
        ctx.quadraticCurveTo(-9, -64, -4, -59);
        ctx.moveTo(4, -59);
        ctx.quadraticCurveTo(9, -64, 14, -59);
    } else if (mood === 'frustrated' || mood === 'defeated') {
        ctx.moveTo(-14, -55);
        ctx.lineTo(-5, -61);
        ctx.moveTo(5, -61);
        ctx.lineTo(14, -55);
    }
    ctx.stroke();
    if (mood === 'worried' || mood === 'frustrated') {
        ctx.fillStyle = '#f0d8d4';
        ctx.beginPath();
        ctx.ellipse(-9, -47, 3, 4, 0, 0, Math.PI * 2);
        ctx.ellipse(9, -47, 3, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#251923';
        ctx.beginPath();
        ctx.arc(-9, -47, 1.6, 0, Math.PI * 2);
        ctx.arc(9, -47, 1.6, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.beginPath();
        ctx.moveTo(-13, -49);
        ctx.lineTo(-5, -49);
        ctx.moveTo(5, -49);
        ctx.lineTo(13, -49);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-9, -48, 1.5, 0, Math.PI * 2);
        ctx.arc(9, -48, 1.5, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.strokeStyle = '#754d54';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (mood === 'happy') {
        ctx.moveTo(-6, -34);
        ctx.quadraticCurveTo(0, -26, 6, -34);
    } else if (mood === 'defeated') {
        ctx.moveTo(-6, -34);
        ctx.quadraticCurveTo(0, -41, 6, -34);
    } else if (mood === 'chill') {
        ctx.moveTo(-6, -34);
        ctx.quadraticCurveTo(0, -31, 6, -34);
    } else if (mood === 'irked') {
        ctx.moveTo(-6, -33);
        ctx.quadraticCurveTo(0, -36, 6, -33);
    } else if (mood === 'worried') {
        ctx.moveTo(-6, -32);
        ctx.quadraticCurveTo(0, -38, 6, -32);
    } else {
        ctx.ellipse(0, -33, 5, 4, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.fillStyle = '#d6c4d2';
    ctx.beginPath();
    ctx.arc(-22, -45, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawNote(note) {
    const palette = getGamePalette();
    const head = projectBeat(note.beat);
    const noteHeight = KEY_BAR_HEIGHT;
    const fadeStartY = HIT_ZONE_Y + KEY_BAR_HEIGHT + noteHeight / 2;
    const fadeEndY = fadeStartY + NOTE_FADE_DISTANCE;
    if (head.y < LANE_TOP_Y - noteHeight / 2) return;
    if (head.y >= fadeEndY) {
        gameState.fadingMisses.delete(note.id);
        return;
    }

    const holdEndBeat = note.hold_end_beat ?? note.end_beat ??
        (note.hold_duration ? note.beat + note.hold_duration : null);
    if (holdEndBeat && holdEndBeat > note.beat) {
        drawHoldTrail(note.hold_waypoints, note.beat, holdEndBeat, false, note.type);
    }

    const topY = head.y - noteHeight / 2;
    const bottomY = head.y + noteHeight / 2;
    const topBounds = laneBoundsAt(note.lane, topY);
    const bottomBounds = laneBoundsAt(note.lane, bottomY);

    const fadeProgress = Math.max(
        0,
        Math.min(1, (head.y - fadeStartY) / NOTE_FADE_DISTANCE),
    );
    const smoothFade = fadeProgress * fadeProgress * (3 - 2 * fadeProgress);
    ctx.save();
    ctx.globalAlpha = 1 - smoothFade;
    ctx.beginPath();
    ctx.moveTo(topBounds.left, topY);
    ctx.lineTo(topBounds.right, topY);
    ctx.lineTo(bottomBounds.right, bottomY);
    ctx.lineTo(bottomBounds.left, bottomY);
    ctx.closePath();
    const noteColor = note.type === 'flick'
        ? palette.hot
        : holdEndBeat && holdEndBeat > note.beat
            ? palette.accent
            : palette.lanes[note.lane];
    ctx.fillStyle = noteColor;
    ctx.shadowColor = noteColor;
    ctx.shadowBlur = 8 + head.depth * 10;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 245, 255, 0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (note.type === 'flick') {
        const centerX = laneCenterAt(note.lane, head.y);
        const direction = note.direction === 'left' ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(centerX - direction * 13, head.y);
        ctx.lineTo(centerX + direction * 13, head.y);
        ctx.lineTo(centerX + direction * 5, head.y - 7);
        ctx.moveTo(centerX + direction * 13, head.y);
        ctx.lineTo(centerX + direction * 5, head.y + 7);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
    }
    ctx.restore();
}

function interpolateHoldWaypoint(waypoints, time) {
    let segment = 0;
    while (
        segment < waypoints.length - 2 &&
        time > waypoints[segment + 1].time
    ) {
        segment++;
    }

    const p0 = waypoints[Math.max(0, segment - 1)];
    const p1 = waypoints[segment];
    const p2 = waypoints[segment + 1];
    const p3 = waypoints[Math.min(waypoints.length - 1, segment + 2)];
    const span = p2.time - p1.time || 1;
    const t = Math.max(0, Math.min(1, (time - p1.time) / span));
    const interpolate = key => 0.5 * (
        2 * p1[key] +
        (-p0[key] + p2[key]) * t +
        (2 * p0[key] - 5 * p1[key] + 4 * p2[key] - p3[key]) * t ** 2 +
        (-p0[key] + 3 * p1[key] - 3 * p2[key] + p3[key]) * t ** 3
    );

    return {
        time,
        x: interpolate('x'),
        width: 1,
    };
}

function drawHoldTrail(waypoints, startBeat, endBeat, isActive = false, noteType = 'hold') {
    if (!waypoints || waypoints.length < 2) return;

    const palette = getGamePalette();
    const visibleStart = Math.max(startBeat, gameState.currentBeat);
    const visibleEnd = Math.min(endBeat, gameState.currentBeat + getNoteLeadBeats());
    if (visibleStart >= visibleEnd) return;

    ctx.save();
    const sampleCount = Math.max(8, Math.ceil((visibleEnd - visibleStart) * 16));
    const leftEdge = [];
    const rightEdge = [];
    for (let i = 0; i <= sampleCount; i++) {
        const time = visibleStart + (visibleEnd - visibleStart) * i / sampleCount;
        const point = interpolateHoldWaypoint(waypoints, time);
        const y = projectBeat(time).y;
        const laneWidth = laneWidthAt(y) / LANE_COUNT;
        const x = (SCREEN_WIDTH - laneWidthAt(y)) / 2 +
            point.x / LANE_COUNT * laneWidthAt(y);
        const halfWidth = point.width * laneWidth / 2;
        leftEdge.push([x - halfWidth, y]);
        rightEdge.push([x + halfWidth, y]);
    }

    ctx.beginPath();
    leftEdge.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    for (let i = rightEdge.length - 1; i >= 0; i--) {
        ctx.lineTo(rightEdge[i][0], rightEdge[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = rgbaColor(palette.accent, 0.42);
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgbaColor(palette.pale, 0.8);
    ctx.lineWidth = 1;
    ctx.stroke();

    if (isActive) {
        const end = interpolateHoldWaypoint(waypoints, endBeat);
        const endY = projectBeat(endBeat).y;
        if (endY >= LANE_TOP_Y && endY <= HIT_ZONE_Y) {
            const laneWidth = laneWidthAt(endY) / LANE_COUNT;
            const endCenter = (SCREEN_WIDTH - laneWidthAt(endY)) / 2 +
                end.x / LANE_COUNT * laneWidthAt(endY);
            const markerWidth = end.width * laneWidth;
            const pulse = 1 + Math.sin(performance.now() * 0.012) * 0.12;

            ctx.save();
            ctx.translate(endCenter, endY);
            ctx.scale(pulse, pulse);
            ctx.fillStyle = Math.abs(endBeat - gameState.currentBeat) < 0.3
                ? rgbaColor(palette.pale, 0.95)
                : rgbaColor(palette.accent, 0.95);
            ctx.shadowColor = palette.hot;
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.moveTo(-markerWidth / 2, 0);
            ctx.lineTo(markerWidth / 2, 0);
            ctx.lineTo(markerWidth * 0.34, 15);
            ctx.lineTo(-markerWidth * 0.34, 15);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            ctx.fillStyle = 'rgba(216, 211, 200, 0.9)';
            ctx.font = 'bold 10px Courier New';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(noteType === 'slide' ? 'SLIDE' : 'RELEASE', endCenter, endY - 10);
        }
    }
    ctx.restore();
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
}
