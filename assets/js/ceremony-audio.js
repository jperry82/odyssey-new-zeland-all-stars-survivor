
"use strict";

/* ==========================================
   ODYSSEY SURVIVOR
   Supplemental Sound Effects Engine
   Version 0.1.0
========================================== */

const CeremonyAudio = (() => {

    let context = null;
    let masterGain = null;

    let enabled = true;

    const activeSounds = new Set();

    const VOLUME = 0.22;

    async function initialize() {

        const AudioContextClass =

            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) {

            return false;

        }

        if (!context) {

            context = new AudioContextClass();

            masterGain =
                context.createGain();

            masterGain.gain.value =
                enabled ? VOLUME : 0;

            masterGain.connect(
                context.destination
            );

        }

        await context.resume();

        return true;

    }

    function tone({

        frequency = 100,
        endFrequency = frequency,
        duration = 0.2,
        volume = 0.2,
        type = "sine",
        delay = 0

    } = {}) {

        if (

            !enabled ||
            !context ||
            context.state !== "running"

        ) {

            return;

        }

        const oscillator =
            context.createOscillator();

        const gain =
            context.createGain();

        const start =
            context.currentTime + delay;

        const end =
            start + duration;

        oscillator.type = type;

        oscillator.frequency.setValueAtTime(
            frequency,
            start
        );

        oscillator.frequency
            .exponentialRampToValueAtTime(

                Math.max(1, endFrequency),

                end

            );

        gain.gain.setValueAtTime(
            0.001,
            start
        );

        gain.gain.linearRampToValueAtTime(

            volume,

            start + Math.min(0.015, duration / 4)

        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            end
        );

        oscillator.connect(gain);

        gain.connect(masterGain);

        activeSounds.add(oscillator);

        oscillator.onended = () => {

            activeSounds.delete(oscillator);

            oscillator.disconnect();

            gain.disconnect();

        };

        oscillator.start(start);

        oscillator.stop(end + 0.01);

    }

    function roulette() {

        tone({

            frequency: 650,
            endFrequency: 400,
            duration: 0.045,
            volume: 0.08,
            type: "triangle"

        });

    }

    function selected() {

        tone({

            frequency: 145,
            endFrequency: 48,
            duration: 0.28,
            volume: 0.45

        });

        tone({

            frequency: 220,
            endFrequency: 440,
            duration: 0.5,
            volume: 0.08,
            type: "triangle"

        });

    }

    function reveal() {

        tone({

            frequency: 110,
            endFrequency: 38,
            duration: 0.55,
            volume: 0.75

        });

        tone({

            frequency: 180,
            endFrequency: 65,
            duration: 0.25,
            volume: 0.18,
            type: "triangle"

        });

    }

    function placement() {

        tone({

            frequency: 330,
            duration: 0.12,
            volume: 0.12

        });

        tone({

            frequency: 440,
            duration: 0.18,
            volume: 0.10,
            delay: 0.06

        });

    }

    function finale() {

        tone({

            frequency: 95,
            endFrequency: 35,
            duration: 1.2,
            volume: 0.65

        });

    }

    function stopAll() {

        activeSounds.forEach(sound => {

            try {

                sound.stop();

            } catch (error) {

                // Sound has already ended.

            }

        });

        activeSounds.clear();

    }

    function setEnabled(value) {

        enabled = Boolean(value);

        if (masterGain) {

            masterGain.gain.value =
                enabled ? VOLUME : 0;

        }

        if (!enabled) {

            stopAll();

        }

    }

    return Object.freeze({

        initialize,
        roulette,
        selected,
        reveal,
        placement,
        finale,
        stopAll,
        setEnabled,

        isEnabled: () => enabled

    });

})();
