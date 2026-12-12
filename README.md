# Fifths · Music Theory Trainer

A music theory trainer built for iPad. It runs in Safari, works offline once you add it to your Home Screen, and saves progress on the device.

**Live app:** https://hmchambe-crypto.github.io/music-theory/

## What's inside

- **Skill map** with 17 topics: piano keys, treble/bass clef, ledger lines, sharps & flats, half/whole steps, major and minor scales, intervals, key signatures, circle of fifths, triads, chords in a key, seventh chords, pentatonic & blues, progressions, and ear training. Each topic has a short lesson.
- **Placement checks.** Jump into any topic. If it builds on things you haven't covered, an 8-question check unlocks it, and anything you miss gets a short refresher.
- **Active recall + spaced repetition.** You answer by playing on the keyboard, not by multiple choice wherever possible. Every fact is scheduled with FSRS-5, and the speed and accuracy of your answer set the grade automatically.
- **Interleaved review.** The daily Review mixes every topic you've learned.
- **Puzzles.** Rated puzzles with an Elo-style rating, Puzzle Rush (3 minutes, 3 strikes), and a daily puzzle with its own streak.
- **Note-reading sprints** that serve the notes you miss or answer slowly more often.
- **Improvise.** Backing grooves with "safe note" highlighting that you can fade out.
- **Play on your real piano.** Microphone pitch detection with per-key calibration, so an out-of-tune piano still works. The on-screen keyboard always stays active as a fallback.

## Tech

Plain HTML/CSS/JavaScript modules with no build step. Music notation uses a small subset of the [Bravura](https://github.com/steinbergmedia/bravura) font (SIL Open Font License), renamed per the license (`fonts/LICENSE-OFL.txt`).

Run locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
