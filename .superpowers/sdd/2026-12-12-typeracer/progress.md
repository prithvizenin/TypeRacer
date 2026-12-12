# SDD ledger — plan: docs/superpowers/plans/2026-12-12-typeracer.md
Pre-flight: shared interfaces checked - pickText, createRaceStats/snapshot/charState, createCar/stepCar, BOT_FIELDS/createBot, createRenderer/draw all consistent across tasks.
Task 1: complete (tests: node --test tests/texts.test.js -> pass 2/2)
Task 2: complete (tests: node --test tests/stats.test.js -> pass)
Task 2: complete (tests: node --test tests/ -> pass 7/7)
Task 3: complete (tests: node --test tests/ -> pass)
Task 3: complete (tests: boosts test lengthened to exceed accel ramp; suite pass)
Task 3: complete (boost test window 80 steps; suite pass)
Task 4: complete (renderer syntax ok; visual check in Task 5 playtest)
Task 5: complete (jsdom smoke: full race wins, results+stats ok; bug fixed: p-key pause removed, Escape-only)
Task 5: Ruling: pause key changed from P to Escape-only — P is a typed character in race text and froze races — cost: keyboard pause less discoverable, button remains.
Task 6: complete (polish in core; smoke pass: pause/resume, quit, mute; colour-save-on-change)
Final: Ruling: confetti deferred — turbo flames + results already signal finish; cost: less celebration flair.
Final: fixed Critical#1 countdown quit (currentRace guard, smoke2 ok), #2 streak farm (backspace undoes streak+rolling credit), #3 backwards car (forward-only nudge, test), #4 pre-type pause (pause() no-op before start, test), #5 visibilitychange auto-pause, #6 veil reset on start/quit. Tests 19/19. Minors deferred: mistakes-vs-accuracy display, key-repeat guard, per-frame re-render, quit-not-saved.
