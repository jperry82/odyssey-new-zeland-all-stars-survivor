
"use strict";

/* ==========================================
   ODYSSEY SURVIVOR
   Soundtrack Synchronized Animation Engine
   Version 0.2.0
========================================== */

const CeremonyAnimation = (() => {

    const TIMING = Object.freeze({

        duration: 88.800,

        contestantStarts: Object.freeze([

             5.02127,
             7.51435,
            10.01033,
            12.50648,
            15.00337,
            17.50004,
            19.99750,
            22.48981,
            24.97850,
            27.47012,
            29.96396,
            32.45471,
            34.94356,
            37.43640,
            39.92898,
            42.41954,
            44.90888,
            47.38683,
            49.86467,
            52.34442,
            54.82271,
            57.29958,
            59.77985,
            62.25892,
            64.73210,
            67.20496,
            69.67783,
            72.14875,
            74.61750,
            77.08421

        ]),

        finaleStart: 79.55023,

        selectionRatio: 0.30,

        revealRatio: 0.50,

        placementRatio: 0.80,

        rouletteInterval: 0.09

    });

    let frameId = null;
    let running = false;
    let paused = false;
    let soundtrack = null;
    let results = [];
    let callbacks = {};

    let lastIndex = -1;
    let lastPhase = "";
    let lastRoulette = -1;
    let placed = 0;

    function changePhase(phase, callback) {

        if (lastPhase === phase) return;

        lastPhase = phase;

        callback?.();

    }

    function complete() {

        if (!running) return;

        while (placed < results.length) {

            callbacks.onPlacement?.(
                results[placed]
            );

            placed++;

        }

        running = false;
        paused = false;

        cancelAnimationFrame(frameId);

        frameId = null;

        callbacks.onComplete?.();

    }

    function tick() {

        if (!running || paused) return;

        const elapsed =
            soundtrack.currentTime;

        if (soundtrack.error) {

            stop();

            callbacks.onError?.(
                new Error("Soundtrack playback failed.")
            );

            return;

        }

        if (soundtrack.ended) {

            complete();

            return;

        }

        if (
            elapsed <
            TIMING.contestantStarts[0]
        ) {

            changePhase(
                "opening",
                callbacks.onOpening
            );

        } else if (
            elapsed < TIMING.finaleStart
        ) {

            let index =
                TIMING.contestantStarts.length - 1;

            while (
                index > 0 &&
                elapsed <
                TIMING.contestantStarts[index]
            ) {

                index--;

            }

            const start =
                TIMING.contestantStarts[index];

            const end =

                TIMING.contestantStarts[index + 1]
                ?? TIMING.finaleStart;

            const position =
                elapsed - start;

            const progress =
                position / (end - start);

            const current = results[index];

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

            if (
                progress < TIMING.selectionRatio
            ) {

                const remaining =
                    results.slice(index);

                const cycle = Math.floor(

                    position /
                    TIMING.rouletteInterval

                );

                if (cycle !== lastRoulette) {

                    lastRoulette = cycle;

                    const name = remaining[

                        cycle % remaining.length

                    ].name;

                    callbacks.onRoulette?.(name);

                }

                lastPhase = "roulette";

            } else if (
                progress < TIMING.revealRatio
            ) {

                changePhase("selected", () => {

                    callbacks.onSelected?.(
                        current
                    );

                });

            } else if (
                progress < TIMING.placementRatio
            ) {

                changePhase("reveal", () => {

                    callbacks.onReveal?.(
                        current
                    );

                });

            } else {

                changePhase("placement", () => {

                    if (placed <= index) {

                        callbacks.onPlacement?.(
                            current
                        );

                        placed = index + 1;

                    }

                });

            }

        } else {

            while (placed < results.length) {

                callbacks.onPlacement?.(
                    results[placed]
                );

                placed++;

            }

            changePhase(
                "finale",
                callbacks.onFinale
            );

        }

        if (running && !paused) {

            frameId =
                requestAnimationFrame(tick);

        }

    }

    function start(
        assignments,
        handlers,
        audioElement
    ) {

        if (running) {

            throw new Error(
                "A ceremony is already running."
            );

        }

        if (
            assignments.length !==
            TIMING.contestantStarts.length
        ) {

            throw new Error(
                "Assignment count does not match timing map."
            );

        }

        if (
            !audioElement ||
            !Number.isFinite(audioElement.duration) ||
            Math.abs(
                audioElement.duration - TIMING.duration
            ) > 0.25
        ) {

            throw new Error(
                "Soundtrack duration does not match timing map."
            );

        }

        soundtrack = audioElement;

        results = [...assignments];

        callbacks = handlers;

        lastIndex = -1;
        lastPhase = "";
        lastRoulette = -1;
        placed = 0;

        running = true;
        paused = false;

        frameId =
            requestAnimationFrame(tick);

    }

    function pause() {

        if (!running || paused) return;

        paused = true;

        soundtrack.pause();

        cancelAnimationFrame(frameId);

        frameId = null;

    }

    async function resume() {

        if (!running || !paused) return;

        await soundtrack.play();

        if (!running || document.hidden) {

            soundtrack.pause();

            return;

        }

        paused = false;

        frameId =
            requestAnimationFrame(tick);

    }

    function stop() {

        cancelAnimationFrame(frameId);

        soundtrack?.pause();

        frameId = null;
        running = false;
        paused = false;

    }

    return Object.freeze({

        start,
        pause,
        resume,
        stop,

        timing: TIMING,

        isRunning: () => running,

        isPaused: () => paused

    });

})();
