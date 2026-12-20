
"use strict";

/* ==========================================
   ODYSSEY SURVIVOR
   Randomization Engine
   Version 0.1.0
========================================== */

const RandomizationEngine = (() => {

    /*
     * Generate an unbiased random integer.
     * Uses the browser's cryptographic
     * random number generator.
     */

    function randomInteger(max) {

        const range = 2 ** 32;

        if (
            !Number.isInteger(max) ||
            max <= 0 ||
            max > range
        ) {
            throw new Error(
                "Invalid random number range."
            );
        }

        const limit = range - (range % max);

        const buffer = new Uint32Array(1);

        do {

            crypto.getRandomValues(buffer);

        } while (buffer[0] >= limit);

        return buffer[0] % max;

    }

    /*
     * Fisher-Yates shuffle.
     * Preserves the original array.
     */

    function shuffle(items) {

        const shuffled = [...items];

        for (
            let i = shuffled.length - 1;
            i > 0;
            i--
        ) {

            const j = randomInteger(i + 1);

            [shuffled[i], shuffled[j]] =
                [shuffled[j], shuffled[i]];

        }

        return shuffled;

    }

    /*
     * Validate the contestant roster.
     */

    function validateRoster(
        rawRoster,
        expectedCount
    ) {

        const names = rawRoster

            .split(/\r?\n/)

            .map(name => name.trim())

            .filter(Boolean);

        const errors = [];

        if (names.length !== expectedCount) {

            errors.push(
                `Expected ${expectedCount} contestants. ` +
                `Received ${names.length}.`
            );

        }

        const seen = new Set();
        const duplicates = new Set();

        names.forEach(name => {

            const normalized = name

                .normalize("NFC")

                .replace(/\s+/g, " ")

                .toLowerCase();

            if (seen.has(normalized)) {

                duplicates.add(name);

            }

            seen.add(normalized);

        });

        if (duplicates.size > 0) {

            errors.push(
                "Duplicate names detected: " +
                [...duplicates].join(", ")
            );

        }

        return {

            valid: errors.length === 0,

            names,

            count: names.length,

            errors

        };

    }

    /*
     * Generate balanced tribe assignments.
     */

    function generateAssignments(
        names,
        tribes
    ) {

        const totalCapacity = tribes.reduce(
            (total, tribe) =>
                total + tribe.capacity,
            0
        );

        const validation = validateRoster(
            names.join("\n"),
            totalCapacity
        );

        if (!validation.valid) {

            throw new Error(
                validation.errors.join(" ")
            );

        }

        const tribeSlots = [];

        tribes.forEach(tribe => {

            if (
                !Number.isInteger(tribe.capacity) ||
                tribe.capacity <= 0
            ) {

                throw new Error(
                    "Invalid tribe capacity."
                );

            }

            for (
                let i = 0;
                i < tribe.capacity;
                i++
            ) {

                tribeSlots.push(tribe.id);

            }

        });

        const contestants = shuffle(

            validation.names.map(
                (name, index) => ({

                    name,

                    originalIndex: index

                })
            )

        );

        const randomizedSlots =
            shuffle(tribeSlots);

        const assignments = contestants.map(
            (contestant, index) => ({

                name: contestant.name,

                originalIndex:
                    contestant.originalIndex,

                tribe: randomizedSlots[index],

                revealOrder: index + 1

            })
        );

        return assignments;

    }

    return Object.freeze({

        validateRoster,

        generateAssignments,

        shuffle

    });

})();
