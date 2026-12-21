
"use strict";

/* ==========================================
   ODYSSEY SURVIVOR
   Initial Tribe Selection Controller
   Version 0.2.0
========================================== */

const CEREMONY_CONFIG = Object.freeze({

    totalContestants: 30,

    tribeCapacity: 10,

    tribes: Object.freeze([
        "kararea",
        "whai",
        "puru"
    ]),

    storageKey:
        "odyssey-nz-all-stars-initial-ceremony-v1"

});

/* ==========================================
   INTERFACE ELEMENTS
========================================== */

const presentation =
    document.getElementById("presentation");

const audio =
    document.getElementById("ceremonyAudio");

const rosterInput =
    document.getElementById("contestantRoster");

const rosterFeedback =
    document.getElementById("rosterFeedback");

const ceremonyStatus =
    document.getElementById("ceremonyStatus");

const validateButton =
    document.getElementById("validateButton");

const startButton =
    document.getElementById("startButton");

const pauseButton =
    document.getElementById("pauseButton");

const fullscreenButton =
    document.getElementById("fullscreenButton");

const musicButton =
    document.getElementById("musicButton");

const effectsButton =
    document.getElementById("effectsButton");

const copyButton =
    document.getElementById("copyButton");

const downloadButton =
    document.getElementById("downloadButton");

const resetButton =
    document.getElementById("resetButton");

const contestantName =
    document.getElementById("contestantName");

const assignmentText =
    document.getElementById("assignmentText");

const revealLabel =
    document.getElementById("revealLabel");

const assignedCount =
    document.getElementById("assignedCount");

const ceremonyProgress =
    document.getElementById("ceremonyProgress");

/* ==========================================
   CEREMONY STATE
========================================== */

let validatedRoster = [];

let assignments = [];

let ceremonyState = "standby";

let completedAt = null;

let storageAvailable = true;

/* ==========================================
   STATUS MANAGEMENT
========================================== */

function setStatus(message, color = "") {

    ceremonyStatus.textContent = message;

    ceremonyStatus.style.color = color;

}

function setFeedback(message, color = "") {

    rosterFeedback.textContent = message;

    rosterFeedback.style.color = color;

}

/* ==========================================
   TRIBE PANEL INITIALIZATION
========================================== */

function initializeTribePanels() {

    CEREMONY_CONFIG.tribes.forEach(tribe => {

        const roster = document.getElementById(
            `roster-${tribe}`
        );

        const count = document.getElementById(
            `count-${tribe}`
        );

        roster.replaceChildren();

        count.textContent = "0";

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

    assignedCount.textContent = "0";

    ceremonyProgress.style.width = "0%";

}

/* ==========================================
   HOST CONTROL MANAGEMENT
========================================== */


function updateControls() {

    const completed =
        ceremonyState === "completed";

    const validated =
        ceremonyState === "validated";

    const active =
        CeremonyAnimation.isRunning();

    const paused =
        CeremonyAnimation.isPaused();

    rosterInput.disabled =
        completed || active;

    validateButton.disabled =
        completed ||
        active ||
        rosterInput.value.trim() === "";

    startButton.disabled =
        active ||
        !validated ||
        !storageAvailable;

    resetButton.disabled =
        active ||
        (
            !completed &&
            rosterInput.value.trim() === ""
        );

    pauseButton.disabled = !active;

    pauseButton.textContent =
        paused
            ? "Resume Ceremony"
            : "Pause Ceremony";

    effectsButton.disabled = true;

    copyButton.disabled = true;

    downloadButton.disabled = true;

}

/* ==========================================
   LOCAL STORAGE
========================================== */

function saveCeremony() {

    if (!storageAvailable) {

        return false;

    }

    try {

        const data = {

            version: 1,

            roster: rosterInput.value,

            assignments,

            state: ceremonyState,

            completedAt,

            musicMuted: audio.muted

        };

        localStorage.setItem(

            CEREMONY_CONFIG.storageKey,

            JSON.stringify(data)

        );

        return true;

    } catch (error) {

        storageAvailable = false;

        console.error(
            "Unable to save ceremony:",
            error
        );

        return false;

    }

}

/* ==========================================
   SAVED RESULT VALIDATION
========================================== */

function validateSavedAssignments(
    savedAssignments,
    names
) {

    if (
        !Array.isArray(savedAssignments) ||
        savedAssignments.length !==
            CEREMONY_CONFIG.totalContestants
    ) {

        return false;

    }

    const validEntries =
        savedAssignments.every((entry, index) =>

            entry &&
            typeof entry.name === "string" &&
            Number.isInteger(entry.originalIndex) &&
            entry.originalIndex >= 0 &&
            entry.originalIndex < names.length &&
            entry.name === names[entry.originalIndex] &&
            entry.revealOrder === index + 1 &&
            CEREMONY_CONFIG.tribes.includes(
                entry.tribe
            )

        );

    if (!validEntries) {

        return false;

    }

    const uniqueContestants = new Set(

        savedAssignments.map(
            entry => entry.originalIndex
        )

    );

    if (
        uniqueContestants.size !==
        CEREMONY_CONFIG.totalContestants
    ) {

        return false;

    }

    return CEREMONY_CONFIG.tribes.every(
        tribe =>

            savedAssignments.filter(
                entry => entry.tribe === tribe
            ).length ===
            CEREMONY_CONFIG.tribeCapacity

    );

}

/* ==========================================
   ROSTER VALIDATION
========================================== */

function validateContestants() {

    if (ceremonyState === "completed") {

        return;

    }

    const validation =
        RandomizationEngine.validateRoster(

            rosterInput.value,

            CEREMONY_CONFIG.totalContestants

        );

    if (!validation.valid) {

        validatedRoster = [];

        ceremonyState = "standby";

        setFeedback(

            validation.errors.join(" "),

            "#f39764"

        );

        setStatus(
            "INVALID ROSTER",
            "#f39764"
        );

        saveCeremony();

        updateControls();

        return;

    }

    validatedRoster = [...validation.names];

    ceremonyState = "validated";

    setFeedback(

        "Roster validated successfully. " +
        "30 unique contestants confirmed.",

        "#a5e45d"

    );

    setStatus(
        "READY",
        "#a5e45d"
    );

    if (!saveCeremony()) {

        setStatus(
            "STORAGE ERROR",
            "#f39764"
        );

        setFeedback(

            "Local storage is unavailable. " +
            "The ceremony cannot safely start.",

            "#f39764"

        );

    }

    updateControls();

}

/* ==========================================
   ROSTER INPUT MONITORING
========================================== */

rosterInput.addEventListener("input", () => {

    if (ceremonyState === "completed") {

        return;

    }

    validatedRoster = [];

    ceremonyState = "standby";

    const names = rosterInput.value

        .split(/\r?\n/)

        .map(name => name.trim())

        .filter(Boolean);

    const count = names.length;

    let color = "";

    if (
        count ===
        CEREMONY_CONFIG.totalContestants
    ) {

        color = "#a5e45d";

    } else if (
        count >
        CEREMONY_CONFIG.totalContestants
    ) {

        color = "#f39764";

    }

    setFeedback(

        `${count} of ` +
        `${CEREMONY_CONFIG.totalContestants} ` +
        "contestant names entered.",

        color

    );

    setStatus("STANDBY");

    saveCeremony();

    updateControls();

});

/* ==========================================
   RENDER COMPLETED ASSIGNMENTS
========================================== */

function renderAssignments() {

    initializeTribePanels();

    CEREMONY_CONFIG.tribes.forEach(tribe => {

        const members = assignments.filter(
            entry => entry.tribe === tribe
        );

        const roster = document.getElementById(
            `roster-${tribe}`
        );

        const count = document.getElementById(
            `count-${tribe}`
        );

        members.forEach((member, index) => {

            const slot = roster.children[index];

            slot.classList.remove("empty-slot");

            slot.textContent =

                `${String(index + 1).padStart(2, "0")} ` +
                member.name;

        });

        count.textContent =
            String(members.length);

    });

    assignedCount.textContent =
        String(assignments.length);

    ceremonyProgress.style.width =

        `${
            assignments.length /
            CEREMONY_CONFIG.totalContestants *
            100
        }%`;

    revealLabel.textContent =
        "THE TRIBES HAVE BEEN CHOSEN";

    contestantName.textContent =
        "CEREMONY COMPLETE";

    assignmentText.textContent =
        "30 castaways. Three tribes. One Survivor.";

    setStatus(
        "COMPLETE",
        "#a5e45d"
    );

    setFeedback(

        "All contestants have been assigned. " +
        "Results are saved in this browser.",

        "#a5e45d"

    );

    updateControls();

}


/* ==========================================
   CINEMATIC PRESENTATION CONTROLLER
========================================== */

const TRIBE_COLORS = Object.freeze({

    kararea: "#A5E45D",
    whai: "#F5F57A",
    puru: "#F39764"

});

function clearVisualEffects() {

    presentation.classList.remove(

        "is-opening",
        "is-roulette",
        "is-selected",
        "is-reveal",
        "is-finale"

    );

    document.querySelectorAll(
        ".tribe-card"
    ).forEach(card => {

        card.classList.remove(

            "anticipating",
            "highlight",
            "reveal-impact"

        );

    });

}

function placeContestant(entry) {

    const roster = document.getElementById(
        `roster-${entry.tribe}`
    );

    const count = document.getElementById(
        `count-${entry.tribe}`
    );

    const currentCount =
        Number(count.textContent);

    const slot =
        roster.children[currentCount];

    if (!slot) return;

    slot.classList.remove("empty-slot");

    slot.classList.add("new-member");

    slot.textContent =

        `${String(currentCount + 1).padStart(2, "0")} ` +
        entry.name;

    count.textContent =
        String(currentCount + 1);

    const total =
        Number(assignedCount.textContent) + 1;

    assignedCount.textContent =
        String(total);

    ceremonyProgress.style.width =

        `${
            total /
            CEREMONY_CONFIG.totalContestants *
            100
        }%`;

}

function beginCinematicCeremony() {

    initializeTribePanels();

    clearVisualEffects();

    presentation.classList.remove(
        "is-paused"
    );

    CeremonyAnimation.start(assignments, {

        onOpening() {

            clearVisualEffects();

            presentation.classList.add(
                "is-opening"
            );

            revealLabel.textContent =
                "THE TIME HAS COME";

            contestantName.textContent =
                "THE CHOOSING";

            assignmentText.textContent =
                "30 castaways. Three tribes. One Survivor.";

            setStatus(
                "CEREMONY IN PROGRESS",
                "#d4b477"
            );

        },

        onRoulette(name) {

            clearVisualEffects();

            presentation.classList.add(
                "is-roulette"
            );

            revealLabel.textContent =
                "SELECTING CASTAWAY";

            contestantName.textContent =
                name;

            assignmentText.textContent =
                "Who will be chosen next?";

        },

        onSelected(entry) {

            clearVisualEffects();

            presentation.classList.add(
                "is-selected"
            );

            revealLabel.textContent =
                "CASTAWAY SELECTED";

            contestantName.textContent =
                entry.name;

            assignmentText.textContent =
                "The tribes await...";

            CEREMONY_CONFIG.tribes.forEach(
                tribe => {

                    const count =
                        Number(
                            document.getElementById(
                                `count-${tribe}`
                            ).textContent
                        );

                    if (
                        count <
                        CEREMONY_CONFIG.tribeCapacity
                    ) {

                        document.getElementById(
                            `tribe-${tribe}`
                        ).classList.add(
                            "anticipating"
                        );

                    }

                }
            );

        },

        onReveal(entry) {

            clearVisualEffects();

            presentation.style.setProperty(

                "--reveal-color",

                TRIBE_COLORS[entry.tribe]

            );

            presentation.classList.add(
                "is-reveal"
            );

            revealLabel.textContent =
                "YOUR TRIBE IS";

            contestantName.textContent =
                entry.name;

            assignmentText.textContent =
                entry.tribe.toUpperCase();

            document.getElementById(
                `tribe-${entry.tribe}`
            ).classList.add(

                "highlight",
                "reveal-impact"

            );

        },

        onPlacement(entry) {

            placeContestant(entry);

        },

        onFinale() {

            clearVisualEffects();

            presentation.classList.add(
                "is-finale"
            );

            revealLabel.textContent =
                "THE TRIBES HAVE BEEN CHOSEN";

            contestantName.textContent =
                "CEREMONY COMPLETE";

            assignmentText.textContent =
                "Your Survivor journey begins now.";

        },

        onComplete() {

            clearVisualEffects();

            presentation.classList.remove(
                "is-paused"
            );

            renderAssignments();

            updateControls();

        }

    });

    updateControls();

}


/* ==========================================
   START CEREMONY
========================================== */

function startCeremony() {

    if (
        ceremonyState !== "validated" ||
        !storageAvailable
    ) {

        return;

    }

    const validation =
        RandomizationEngine.validateRoster(

            rosterInput.value,

            CEREMONY_CONFIG.totalContestants

        );

    if (
        !validation.valid ||
        JSON.stringify(validation.names) !==
        JSON.stringify(validatedRoster)
    ) {

        validateContestants();

        return;

    }

    const confirmed = window.confirm(

        "Start the tribe selection ceremony?\n\n" +

        "All 30 contestants will be randomly " +
        "assigned to three tribes of 10.\n\n" +

        "The results will remain saved until " +
        "the ceremony is reset."

    );

    if (!confirmed) {

        return;

    }

   /*
    * Automatically scroll to the presentation
    * after the host confirms the ceremony.
    */

   presentation.scrollIntoView({

       behavior: "smooth",

       block: "start",

       inline: "nearest"

   });

    try {

        const tribes =
            CEREMONY_CONFIG.tribes.map(
                tribe => ({

                    id: tribe,

                    capacity:
                        CEREMONY_CONFIG.tribeCapacity

                })
            );

        assignments =
            RandomizationEngine.generateAssignments(

                validatedRoster,

                tribes

            );

        if (!validateSavedAssignments(
            assignments,
            validatedRoster
        )) {

            throw new Error(
                "Assignment integrity check failed."
            );

        }

        ceremonyState = "completed";

        completedAt =
            new Date().toISOString();

        /*
         * Save results before displaying them.
         */

        if (!saveCeremony()) {

            throw new Error(
                "Unable to persist ceremony results."
            );

        }

        beginCinematicCeremony();

        console.log(
            "Cinematic ceremony started."
         );

        console.table(assignments);

    } catch (error) {

        assignments = [];

        completedAt = null;

        ceremonyState = "validated";

        console.error(
            "Ceremony failed:",
            error
        );

        setStatus(
            "CEREMONY ERROR",
            "#f39764"
        );

        setFeedback(
            error.message,
            "#f39764"
        );

        updateControls();

    }

}

/* ==========================================
   RESET CEREMONY
========================================== */

function resetCeremony() {

    const confirmed = window.confirm(

        "RESET CEREMONY?\n\n" +

        "All existing tribe assignments will " +
        "be permanently cleared from this browser.\n\n" +

        "The contestant roster will be retained " +
        "for revalidation."

    );

    if (!confirmed) {

        return;

    }

    try {

        localStorage.removeItem(
            CEREMONY_CONFIG.storageKey
        );

        storageAvailable = true;

    } catch (error) {

        console.error(
            "Reset failed:",
            error
        );

        setFeedback(

            "Unable to clear saved results.",

            "#f39764"

        );

        return;

    }

    assignments = [];

    validatedRoster = [];

    completedAt = null;

    ceremonyState = "standby";

    audio.pause();

    audio.currentTime = 0;

    initializeTribePanels();

    revealLabel.textContent =
        "THE NEXT CASTAWAY";

    contestantName.textContent =
        "AWAITING CEREMONY";

    assignmentText.textContent =
        "30 castaways. Three tribes. One Survivor.";

    setStatus("STANDBY");

    setFeedback(

        "Ceremony reset. Validate the roster " +
        "before starting again.",

        "#a5e45d"

    );

    saveCeremony();

    updateControls();

}

/* ==========================================
   RESTORE SAVED CEREMONY
========================================== */

function restoreCeremony() {

    try {

        const raw = localStorage.getItem(
            CEREMONY_CONFIG.storageKey
        );

        if (!raw) {

            return;

        }

        const saved = JSON.parse(raw);

        if (
            saved.version !== 1 ||
            typeof saved.roster !== "string"
        ) {

            throw new Error(
                "Invalid saved ceremony format."
            );

        }

        rosterInput.value = saved.roster;

        audio.muted =
            Boolean(saved.musicMuted);

        musicButton.textContent =

            audio.muted
                ? "Music: OFF"
                : "Music: ON";

        if (saved.state === "completed") {

            const validation =
                RandomizationEngine.validateRoster(

                    saved.roster,

                    CEREMONY_CONFIG.totalContestants

                );

            if (
                !validation.valid ||
                !validateSavedAssignments(
                    saved.assignments,
                    validation.names
                )
            ) {

                throw new Error(
                    "Saved assignment integrity check failed."
                );

            }

            validatedRoster =
                validation.names;

            assignments =
                saved.assignments;

            completedAt =
                saved.completedAt;

            ceremonyState =
                "completed";

            renderAssignments();

            console.log(
                "Saved ceremony restored."
            );

        } else {

            ceremonyState = "standby";

            setFeedback(

                "Saved roster restored. " +
                "Please validate before starting."

            );

        }

    } catch (error) {

        storageAvailable = false;

        console.error(
            "Unable to restore ceremony:",
            error
        );

        setStatus(
            "STORAGE ERROR",
            "#f39764"
        );

        setFeedback(

            "Saved ceremony data could not be " +
            "restored. Do not start a new ceremony " +
            "until the issue is resolved.",

            "#f39764"

        );

    }

}

/* ==========================================
   FULLSCREEN CONTROLS
========================================== */

fullscreenButton.disabled =
    !document.fullscreenEnabled;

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

            window.alert(
                "Fullscreen mode is unavailable."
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
   MUSIC CONTROLS
========================================== */

musicButton.addEventListener("click", () => {

    audio.muted = !audio.muted;

    musicButton.textContent =

        audio.muted

            ? "Music: OFF"

            : "Music: ON";

    saveCeremony();

});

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

audio.addEventListener("error", () => {

    console.error(
        "Ceremony soundtrack failed to load."
    );

    if (ceremonyState !== "completed") {

        setStatus(
            "AUDIO ERROR",
            "#f39764"
        );

    }

});

if (audio.readyState >= 1) {

    reportAudioMetadata();

}


/* ==========================================
   PAUSE AND RESUME CONTROLS
========================================== */

function toggleCeremonyPause() {

    if (!CeremonyAnimation.isRunning()) {

        return;

    }

    if (CeremonyAnimation.isPaused()) {

        CeremonyAnimation.resume();

        presentation.classList.remove(
            "is-paused"
        );

        setStatus(

            "CEREMONY IN PROGRESS",

            "#d4b477"

        );

    } else {

        CeremonyAnimation.pause();

        presentation.classList.add(
            "is-paused"
        );

        setStatus(

            "CEREMONY PAUSED",

            "#f39764"

        );

    }

    updateControls();

}

pauseButton.addEventListener(

    "click",

    toggleCeremonyPause

);

/*
 * Spacebar allows pause and resume
 * while recording in fullscreen.
 */

document.addEventListener("keydown", event => {

    if (

        event.code !== "Space" ||

        event.repeat ||

        !CeremonyAnimation.isRunning()

    ) {

        return;

    }

    const target = event.target;

    if (

        target instanceof HTMLElement &&

        (

            target.matches(
                "input, textarea, button, select, a"
            ) ||

            target.isContentEditable

        )

    ) {

        return;

    }

    event.preventDefault();

    toggleCeremonyPause();

});

/*
 * Prevent contestants from being skipped
 * when the host switches browser tabs.
 */

document.addEventListener(
    "visibilitychange",
    () => {

        if (

            document.hidden &&

            CeremonyAnimation.isRunning() &&

            !CeremonyAnimation.isPaused()

        ) {

            toggleCeremonyPause();

        }

    }
);


/* ==========================================
   BUTTON EVENT LISTENERS
========================================== */

validateButton.addEventListener(
    "click",
    validateContestants
);

startButton.addEventListener(
    "click",
    startCeremony
);

resetButton.addEventListener(
    "click",
    resetCeremony
);

/* ==========================================
   APPLICATION INITIALIZATION
========================================== */

initializeTribePanels();

restoreCeremony();

updateControls();

console.log(
    "Odyssey Survivor Ceremony Interface"
);

console.log("Version 0.3.0");

console.log(
    "Stage 2.6: Cinematic animation engine integrated."
);
