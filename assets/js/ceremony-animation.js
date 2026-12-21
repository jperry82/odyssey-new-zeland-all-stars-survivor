
"use strict";

/* ==========================================
   ODYSSEY SURVIVOR
   Cinematic Animation Engine
   Version 0.1.0
========================================== */

const CeremonyAnimation = (() => {

    const TIMING = Object.freeze({

        opening: 5000,
        contestant: 2500,
        selection: 750,
        reveal: 1500,
        placement: 2000,
        finale: 5000,
        roulette: 90

    });

    let frameId = null;
    let running = false;
    let paused = false;
    let startedAt = 0;
    let pausedAt = 0;
    let results = [];
    let callbacks = {};
    let lastIndex = -1;
    let lastPhase = "";
    let lastRoulette = -1;
    let placed = 0;

    function tick(now) {

        if (!running || paused) return;

        const elapsed = now - startedAt;

        const sequenceEnd =
            TIMING.opening +
            results.length * TIMING.contestant;

        const finishTime =
            sequenceEnd + TIMING.finale;

        if (elapsed < TIMING.opening) {

            if (lastPhase !== "opening") {

                lastPhase = "opening";
                callbacks.onOpening?.();

            }

        } else if (elapsed < sequenceEnd) {

            const activeTime =
                elapsed - TIMING.opening;

            const index = Math.floor(
                activeTime / TIMING.contestant
            );

            const position =
                activeTime % TIMING.contestant;

            const current = results[index];

            /*
             * Catch up on any missed placements.
             */

            while (placed < index) {

                callbacks.onPlacement?.(
                    results[placed]
                );

                placed++;

            }

            if (index !== lastIndex) {

                lastIndex = index;
                lastPhase = "";
                lastRoulette = -1;

            }

            if (position < TIMING.selection) {

                const remaining =
                    results.slice(index);

                const cycle = Math.floor(
                    position / TIMING.roulette
                );

                if (cycle !== lastRoulette) {

                    lastRoulette = cycle;

                    const name =
                        remaining[
                            cycle % remaining.length
                        ].name;

                    callbacks.onRoulette?.(name);

                }

                lastPhase = "roulette";

            } else if (
                position < TIMING.reveal
            ) {

                if (lastPhase !== "selected") {

                    lastPhase = "selected";
                    callbacks.onSelected?.(current);

                }

            } else if (
                position < TIMING.placement
            ) {

                if (lastPhase !== "reveal") {

                    lastPhase = "reveal";
                    callbacks.onReveal?.(current);

                }

            } else {

                if (lastPhase !== "placement") {

                    lastPhase = "placement";

                    if (placed <= index) {

                        callbacks.onPlacement?.(
                            current
                        );

                        placed = index + 1;

                    }

                }

            }

        } else {

            while (placed < results.length) {

                callbacks.onPlacement?.(
                    results[placed]
                );

                placed++;

            }

            if (lastPhase !== "finale") {

                lastPhase = "finale";
                callbacks.onFinale?.();

            }

            if (elapsed >= finishTime) {

                running = false;
                paused = false;
                frameId = null;

                callbacks.onComplete?.();

                return;

            }

        }

        frameId = requestAnimationFrame(tick);

    }

    function start(assignments, handlers) {

        if (running) {

            throw new Error(
                "A ceremony is already running."
            );

        }

        results = [...assignments];
        callbacks = handlers;

        lastIndex = -1;
        lastPhase = "";
        lastRoulette = -1;
        placed = 0;

        running = true;
        paused = false;

        startedAt = performance.now();

        frameId = requestAnimationFrame(tick);

    }

    function pause() {

        if (!running || paused) return;

        paused = true;
        pausedAt = performance.now();

        cancelAnimationFrame(frameId);

        frameId = null;

    }

    function resume() {

        if (!running || !paused) return;

        startedAt +=
            performance.now() - pausedAt;

        paused = false;

        frameId = requestAnimationFrame(tick);

    }

    function stop() {

        cancelAnimationFrame(frameId);

        frameId = null;
        running = false;
        paused = false;

    }

    return Object.freeze({

        start,
        pause,
        resume,
        stop,

        isRunning: () => running,

        isPaused: () => paused

    });

})();
