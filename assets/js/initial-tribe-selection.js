
/* ==========================================
   ODYSSEY SURVIVOR
   Initial Tribe Selection Ceremony
   Version 0.1.0
========================================== */

"use strict";

const CEREMONY_CONFIG = Object.freeze({

    totalContestants: 30,

    tribeCapacity: 10,

    tribes: Object.freeze([
        "kararea",
        "whai",
        "puru"
    ])

});

const presentation =
    document.getElementById("presentation");

const audio =
    document.getElementById("ceremonyAudio");

const rosterInput =
    document.getElementById("contestantRoster");

const rosterFeedback =
    document.getElementById("rosterFeedback");

const fullscreenButton =
    document.getElementById("fullscreenButton");

const musicButton =
    document.getElementById("musicButton");

const ceremonyStatus =
    document.getElementById("ceremonyStatus");

/* ==========================================
   INITIALIZE EMPTY TRIBE PANELS
========================================== */

function initializeTribePanels() {

    CEREMONY_CONFIG.tribes.forEach(tribe => {

        const roster =
            document.getElementById(`roster-${tribe}`);

        roster.replaceChildren();

        for (
            let i = 0;
            i < CEREMONY_CONFIG.tribeCapacity;
            i++
        ) {

            const slot =
                document.createElement("li");

            slot.className = "empty-slot";

            slot.textContent =
                `${String(i + 1).padStart(2, "0")} —`;

            roster.appendChild(slot);

        }

    });

}

/* ==========================================
   ROSTER COUNT PREVIEW
========================================== */

rosterInput.addEventListener("input", () => {

    const names = rosterInput.value
        .split(/\r?\n/)
        .map(name => name.trim())
        .filter(Boolean);

    const count = names.length;

    rosterFeedback.textContent =
        `${count} of 30 contestant names entered.`;

    if (count === CEREMONY_CONFIG.totalContestants) {

        rosterFeedback.style.color = "#a5e45d";

    } else if (
        count > CEREMONY_CONFIG.totalContestants
    ) {

        rosterFeedback.style.color = "#f39764";

    } else {

        rosterFeedback.style.color = "";

    }

});

/* ==========================================
   FULLSCREEN PRESENTATION
========================================== */

if (!document.fullscreenEnabled) {

    fullscreenButton.disabled = true;

    fullscreenButton.textContent =
        "Full Screen Unavailable";

}

fullscreenButton.addEventListener(
    "click",
    async () => {

        try {

            if (!document.fullscreenElement) {

                await presentation.requestFullscreen();

            } else {

                await document.exitFullscreen();

            }

        } catch (error) {

            console.error(
                "Fullscreen error:",
                error
            );

            alert(
                "Full-screen mode is unavailable " +
                "in this browser."
            );

        }

    }
);

document.addEventListener(
    "fullscreenchange",
    () => {

        fullscreenButton.textContent =
            document.fullscreenElement
                ? "Exit Full Screen"
                : "Full Screen";

    }
);

/* ==========================================
   MUSIC CONTROL
========================================== */

musicButton.addEventListener("click", () => {

    audio.muted = !audio.muted;

    musicButton.textContent =
        audio.muted
            ? "Music: OFF"
            : "Music: ON";

});

/* ==========================================
   AUDIO ASSET VERIFICATION
========================================== */

function reportAudioMetadata() {

    console.log(
        "Ceremony soundtrack loaded."
    );

    console.log(
        "Soundtrack duration:",
        audio.duration.toFixed(3),
        "seconds"
    );

}

audio.addEventListener(
    "loadedmetadata",
    reportAudioMetadata
);

if (audio.readyState >= 1) {

    reportAudioMetadata();

}

audio.addEventListener("error", () => {

    console.error(
        "Unable to load ceremony soundtrack."
    );

    ceremonyStatus.textContent =
        "AUDIO ERROR";

    ceremonyStatus.style.color =
        "#f39764";

});

/* ==========================================
   APPLICATION INITIALIZATION
========================================== */

initializeTribePanels();

console.log(
    "Odyssey Survivor Ceremony Interface"
);

console.log(
    "Version 0.1.0"
);

console.log(
    "Stage 2.4: Visual interface initialized."
);
