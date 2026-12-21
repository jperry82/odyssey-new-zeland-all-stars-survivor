
"use strict";

/* ==================================================
   ODYSSEY SURVIVOR
   NEW ZEALAND — ALL STARS

   Initial Tribe Selection Ceremony
   Version 1.0.1
   Release — results, replay and recovery
================================================== */


/* ==================================================
   CEREMONY CONFIGURATION
================================================== */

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


const TRIBE_COLORS = Object.freeze({

    kararea: "#A5E45D",

    whai: "#F5F57A",

    puru: "#F39764"

});


/* ==================================================
   DOM ELEMENTS
================================================== */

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


/* ==================================================
   CEREMONY STATE
================================================== */

let validatedRoster = [];

let assignments = [];

let ceremonyState = "standby";

let completedAt = null;

let storageAvailable = true;

let pauseTransition = false;

let startupInProgress = false;
let resultBusy = false;
let storageConflict = false;
const resultsPanel = document.getElementById("resultsPanel");
const resultMessage = document.getElementById("resultMessage");
const restoreButton = document.getElementById("restoreButton");
const backupFile = document.getElementById("backupFile");
const replayButton = document.getElementById("replayButton");
const backupButton = document.getElementById("backupButton");
const fullscreenOnStart = document.getElementById("fullscreenOnStart");
fullscreenOnStart.disabled = !document.fullscreenEnabled;
function startPresentationFullscreen() {
    if (fullscreenOnStart.checked && document.fullscreenEnabled && !document.fullscreenElement) {
        // Request while still handling the initiating user gesture; failure is nonfatal.
        presentation.requestFullscreen().catch(error => {
            console.warn("Start fullscreen was not available:", error);
            setResultMessage("Fullscreen was blocked. Ceremony continues in the normal page.", true);
        });
    }
}
const clipboardFallback = document.getElementById("clipboardFallback");
const individualButtons = {
    kararea: document.getElementById("downloadKararea"),
    whai: document.getElementById("downloadWhai"),
    puru: document.getElementById("downloadPuru")
};
function setResultMessage(message, error = false) {
    resultMessage.textContent = message;
    resultMessage.style.color = error ? "#f39764" : "#a5e45d";
}
function validateRosterForSheet(raw) {
    // Google Sheets copies adjacent columns as tab-separated values. Accept
    // one name column or First Name + optional Last Name, preserving row order.
    const rows = raw.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
    const names = [];
    const errors = [];
    rows.forEach((row, index) => {
        const rowNumber = index + 12;
        const cells = row.split("\t");
        if (cells.length > 2) {
            errors.push(`Worksheet row ${rowNumber}: select only First Name and Last Name.`);
            return;
        }
        if (/[\u0000-\u0008\u000B-\u001F\u007F]/.test(row)) {
            errors.push(`Worksheet row ${rowNumber}: unsupported control character.`);
            return;
        }
        const firstName = cells[0].trim();
        const lastName = (cells[1] || "").trim();
        if (!firstName) {
            errors.push(`Worksheet row ${rowNumber}: a first name is required; do not include blank rows.`);
            return;
        }
        names.push(lastName ? firstName + " " + lastName : firstName);
    });
    const validation = RandomizationEngine.validateRoster(
        names.join("\n"), CEREMONY_CONFIG.totalContestants
    );
    validation.errors.push(...errors);
    validation.valid = validation.errors.length === 0;
    return validation;
}
function refreshResultsTable() {
    const body = document.getElementById("resultsTable");
    body.replaceChildren();
    if (assignments.length !== 30) return;
    for (const entry of CeremonyResults.inRosterOrder(assignments)) {
        const row = document.createElement("tr");
        for (const value of [entry.originalIndex + 12, entry.name, CeremonyResults.title(entry.tribe)]) {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.append(cell);
        }
        body.append(row);
    }
}


/* ==================================================
   STATUS AND FEEDBACK
================================================== */

function setStatus(message, color = "") {

    ceremonyStatus.textContent = message;

    ceremonyStatus.style.color = color;

}


function setFeedback(message, color = "") {

    rosterFeedback.textContent = message;

    rosterFeedback.style.color = color;

}


/* ==================================================
   INITIALIZE TRIBE PANELS
================================================== */

function initializeTribePanels() {

    CEREMONY_CONFIG.tribes.forEach(tribe => {

        const roster =
            document.getElementById(
                `roster-${tribe}`
            );

        const count =
            document.getElementById(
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


/* ==================================================
   HOST CONTROL MANAGEMENT
================================================== */

function updateControls() {

    const completed =
        ceremonyState === "completed";

    const validated =
        ceremonyState === "validated";

    const active =
        CeremonyAnimation.isRunning();

    const paused =
        CeremonyAnimation.isPaused();

    const busy =
        active || startupInProgress || resultBusy;

    rosterInput.disabled =
        completed || busy || storageConflict;

    validateButton.disabled =

        completed ||
        busy || storageConflict ||
        rosterInput.value.trim() === "";

    startButton.disabled =

        busy ||
        !validated ||
        !storageAvailable || storageConflict;

    resetButton.disabled =

        busy || storageConflict ||
        (
            !completed && storageAvailable &&
            rosterInput.value.trim() === ""
        );

    pauseButton.disabled =

        !active ||
        pauseTransition ||
        startupInProgress;

    pauseButton.textContent =

        paused
            ? "Resume Ceremony"
            : "Pause Ceremony";

    musicButton.disabled = storageConflict;

    effectsButton.disabled = storageConflict;

    const resultsReady = completed && !busy &&
        validateSavedAssignments(assignments, validatedRoster);
    resultsPanel.hidden = !(completed && !active && !startupInProgress && assignments.length === 30);
    copyButton.disabled = !resultsReady || storageConflict || !validateRosterForSheet(rosterInput.value).valid;
    downloadButton.disabled = !resultsReady;
    backupButton.disabled = !resultsReady;
    replayButton.disabled = !resultsReady || storageConflict;
    restoreButton.disabled = busy || storageConflict;
    fullscreenOnStart.disabled = busy || !document.fullscreenEnabled;
    for (const button of Object.values(individualButtons)) button.disabled = !resultsReady;
    if (!resultsReady) clipboardFallback.hidden = true;
    if (resultsReady) {
        refreshResultsTable();
        if (copyButton.disabled && !resultMessage.textContent) {
            setResultMessage("Roster contained blank rows or unsupported columns. Copy to Sheets is disabled; use the name/tribe table to transfer safely.", true);
        }
    }

}


/* ==================================================
   LOCAL STORAGE
================================================== */

function saveCeremony() {

    if (!storageAvailable || storageConflict) {

        return false;

    }

    try {

        const data = {

            version: 1,

            roster: rosterInput.value,

            assignments,

            state: ceremonyState,

            completedAt,

            musicMuted: audio.muted,

            effectsEnabled:
                CeremonyAudio.isEnabled()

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


/* ==================================================
   ASSIGNMENT INTEGRITY VALIDATION
================================================== */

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

            Number.isInteger(
                entry.originalIndex
            ) &&

            entry.originalIndex >= 0 &&

            entry.originalIndex < names.length &&

            entry.name ===
                names[entry.originalIndex] &&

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


/* ==================================================
   ROSTER VALIDATION
================================================== */

function validateContestants() {

    if (

        ceremonyState === "completed" ||

        startupInProgress ||

        CeremonyAnimation.isRunning()

    ) {

        return;

    }

    const validation =
        validateRosterForSheet(rosterInput.value);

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

    // Canonicalize the valid pasted roster so older saved-result and backup
    // readers continue to receive one complete display name per worksheet row.
    // Never remove or skip any row from a successful validation.
    rosterInput.value = validation.names.join("\n");

    validatedRoster = [
        ...validation.names
    ];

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


/* ==================================================
   ROSTER INPUT MONITORING
================================================== */

rosterInput.addEventListener("input", () => {

    if (

        ceremonyState === "completed" ||

        startupInProgress ||

        CeremonyAnimation.isRunning()

    ) {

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


/* ==================================================
   CLEAR CINEMATIC VISUAL EFFECTS
================================================== */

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


/* ==================================================
   RENDER COMPLETED ASSIGNMENTS
================================================== */

function renderAssignments() {

    clearVisualEffects();

    initializeTribePanels();

    CEREMONY_CONFIG.tribes.forEach(tribe => {

        const members =
            assignments.filter(

                entry => entry.tribe === tribe

            );

        const roster =
            document.getElementById(
                `roster-${tribe}`
            );

        const count =
            document.getElementById(
                `count-${tribe}`
            );

        members.forEach((member, index) => {

            const slot =
                roster.children[index];

            slot.classList.remove(
                "empty-slot"
            );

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
        (storageAvailable ? "Results are saved in this browser. Save a backup now." :
            "Local storage unavailable. Save a backup before closing."),

        "#a5e45d"

    );

    updateControls();

}


/* ==================================================
   INDIVIDUAL CONTESTANT PLACEMENT
================================================== */

function placeContestant(entry) {

    const roster =
        document.getElementById(
            `roster-${entry.tribe}`
        );

    const count =
        document.getElementById(
            `count-${entry.tribe}`
        );

    const currentCount =
        Number(count.textContent);

    const slot =
        roster.children[currentCount];

    if (!slot) {

        return;

    }

    slot.classList.remove(
        "empty-slot"
    );

    slot.classList.add(
        "new-member"
    );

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


/* ==================================================
   CINEMATIC PRESENTATION CONTROLLER
================================================== */

function beginCinematicCeremony() {

    initializeTribePanels();

    clearVisualEffects();

    presentation.classList.remove(
        "is-paused"
    );

    CeremonyAnimation.start(assignments, {


        /* ------------------------------------------
           OPENING SEQUENCE
        ------------------------------------------ */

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


        /* ------------------------------------------
           CONTESTANT ROULETTE
        ------------------------------------------ */

        onRoulette(name) {

            CeremonyAudio.roulette();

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


        /* ------------------------------------------
           CONTESTANT SELECTED
        ------------------------------------------ */

        onSelected(entry) {

            CeremonyAudio.selected();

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

                    const count = Number(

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


        /* ------------------------------------------
           TRIBE REVEAL
        ------------------------------------------ */

        onReveal(entry) {

            CeremonyAudio.reveal();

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


        /* ------------------------------------------
           ROSTER PLACEMENT
        ------------------------------------------ */

        onPlacement(entry) {

            CeremonyAudio.placement();

            placeContestant(entry);

        },


        /* ------------------------------------------
           FINAL CELEBRATION
        ------------------------------------------ */

        onFinale() {

            CeremonyAudio.finale();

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


        /* ------------------------------------------
           CEREMONY COMPLETE
        ------------------------------------------ */

        onComplete() {

            CeremonyAudio.stopAll();

            audio.pause();

            clearVisualEffects();

            presentation.classList.remove(
                "is-paused"
            );

            ceremonyState = "completed";

            completedAt ||= new Date().toISOString();

            const saved = saveCeremony();

            renderAssignments();

            if (!saved) {

                setStatus(

                    "COMPLETE — STORAGE WARNING",

                    "#f39764"

                );

                setFeedback(

                    "Assignments are displayed, but " +
                    "the final storage update failed. " +
                    "Preserve the results before closing.",

                    "#f39764"

                );

            }

            updateControls();

            console.log(
                "Ceremony completed successfully."
            );

            // Contestant names are not logged to the console.

        },


        /* ------------------------------------------
           SOUNDTRACK ERROR
        ------------------------------------------ */

        onError(error) {

            CeremonyAudio.stopAll();

            audio.pause();

            clearVisualEffects();

            presentation.classList.remove(
                "is-paused"
            );

            renderAssignments();

            setStatus(

                "AUDIO ERROR — RESULTS SAVED",

                "#f39764"

            );

            setFeedback(

                error.message +

                " Original assignments have been preserved.",

                "#f39764"

            );

            updateControls();

        }

    }, audio);

    updateControls();

}


/* ==================================================
   START CEREMONY
================================================== */

async function startCeremony() {

    if (

        ceremonyState !== "validated" ||

        !storageAvailable ||

        startupInProgress ||

        CeremonyAnimation.isRunning()

    ) {

        return;

    }

    const validation =
        validateRosterForSheet(rosterInput.value);

    if (

        !validation.valid ||

        JSON.stringify(validation.names) !==
        JSON.stringify(validatedRoster)

    ) {

        validateContestants();

        return;

    }


    /* ----------------------------------------------
       VERIFY SOUNDTRACK COMPATIBILITY
    ---------------------------------------------- */

    if (

        audio.error ||

        !Number.isFinite(audio.duration) ||

        Math.abs(

            audio.duration -

            CeremonyAnimation.timing.duration

        ) > 0.25 ||

        audio.readyState < 2

    ) {

        setStatus(

            "AUDIO NOT READY",

            "#f39764"

        );

        setFeedback(

            "The soundtrack is unavailable or " +
            "does not match the timing map. " +
            "Refresh the page and try again.",

            "#f39764"

        );

        return;

    }


    /* ----------------------------------------------
       HOST CONFIRMATION
    ---------------------------------------------- */

    const confirmed = window.confirm(

        "Start the tribe selection ceremony?\n\n" +

        "All 30 contestants will be randomly " +
        "assigned to three tribes of 10.\n\n" +

        "The ceremony will run automatically " +
        "for approximately 89 seconds.\n\n" +

        "Results will remain saved until reset."

    );

    if (!confirmed) {

        return;

    }

    startupInProgress = true;
    startButton.blur();

    ceremonyState = "starting";

    updateControls();

    let resultsSaved = false;

    try {


        /* ------------------------------------------
           GENERATE RANDOM ASSIGNMENTS
        ------------------------------------------ */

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


        /* ------------------------------------------
           VERIFY ASSIGNMENT INTEGRITY
        ------------------------------------------ */

        if (!validateSavedAssignments(

            assignments,

            validatedRoster

        )) {

            throw new Error(

                "Assignment integrity check failed."

            );

        }


        /* ------------------------------------------
           PRESERVE ORIGINAL RANDOMIZATION OUTCOME
        ------------------------------------------ */

        ceremonyState = "completed";

        completedAt =
            new Date().toISOString();

        if (!saveCeremony()) {

            throw new Error(

                "Unable to persist ceremony results."

            );

        }

        resultsSaved = true;


        /* ------------------------------------------
           AUTOMATIC PRESENTATION SCROLLING
        ------------------------------------------ */

        presentation.scrollIntoView({

            behavior: "smooth",

            block: "start",

            inline: "nearest"

        });


        /* ------------------------------------------
           INITIALIZE OPTIONAL SOUND EFFECTS
        ------------------------------------------ */

        CeremonyAudio.initialize().catch(error => {

            console.warn(

                "Sound effects unavailable:",

                error

            );

        });


        /* ------------------------------------------
           PREPARE SOUNDTRACK
        ------------------------------------------ */

        audio.pause();

        audio.currentTime = 0;

        audio.playbackRate = 1;

        audio.loop = false;

        setStatus(

            "STARTING CEREMONY",

            "#d4b477"

        );


        /* ------------------------------------------
           BEGIN SOUNDTRACK PLAYBACK
        ------------------------------------------ */

        const playback = audio.play();
        startPresentationFullscreen();
        await playback;


        /* ------------------------------------------
           BEGIN SYNCHRONIZED ANIMATION
        ------------------------------------------ */

        beginCinematicCeremony();


        /* ------------------------------------------
           HANDLE INACTIVE BROWSER TAB
        ------------------------------------------ */

        if (document.hidden) {

            CeremonyAnimation.pause();

            CeremonyAudio.stopAll();

            presentation.classList.add(
                "is-paused"
            );

            setStatus(

                "CEREMONY PAUSED",

                "#f39764"

            );

        }

        console.log(

            "Soundtrack synchronized ceremony started."

        );

    } catch (error) {

        CeremonyAnimation.stop();

        CeremonyAudio.stopAll();

        audio.pause();

        clearVisualEffects();

        presentation.classList.remove(
            "is-paused"
        );

        console.error(

            "Ceremony startup failed:",

            error

        );

        if (resultsSaved) {

            ceremonyState = "completed";

            renderAssignments();

            setStatus(

                "PLAYBACK ERROR — RESULTS SAVED",

                "#f39764"

            );

            setFeedback(

                "Playback failed. Original assignments " +

                "have been preserved. Do not reset " +

                "an official ceremony.",

                "#f39764"

            );

        } else {

            assignments = [];

            completedAt = null;

            ceremonyState = "validated";

            setStatus(

                "CEREMONY ERROR",

                "#f39764"

            );

            setFeedback(

                error.message,

                "#f39764"

            );

        }

    } finally {

        startupInProgress = false;

        updateControls();

    }

}


/* ==================================================
   PAUSE AND RESUME
================================================== */

async function toggleCeremonyPause() {

    if (

        !CeremonyAnimation.isRunning() ||

        pauseTransition ||

        startupInProgress

    ) {

        return;

    }

    pauseTransition = true;
    pauseButton.blur();

    updateControls();

    try {

        if (CeremonyAnimation.isPaused()) {

            await CeremonyAnimation.resume();

            if (!CeremonyAnimation.isPaused()) {

                presentation.classList.remove(

                    "is-paused"

                );

                setStatus(

                    "CEREMONY IN PROGRESS",

                    "#d4b477"

                );

            }

        } else {

            CeremonyAnimation.pause();

            CeremonyAudio.stopAll();

            presentation.classList.add(

                "is-paused"

            );

            setStatus(

                "CEREMONY PAUSED",

                "#f39764"

            );

        }

    } catch (error) {

        console.error(

            "Unable to resume ceremony:",

            error

        );

        setStatus(

            "RESUME FAILED — PAUSED",

            "#f39764"

        );

    } finally {

        pauseTransition = false;

        updateControls();

    }

}


/* ==================================================
   RESET CEREMONY
================================================== */

function resetCeremony() {

    if (

        startupInProgress ||

        CeremonyAnimation.isRunning()

    ) {

        return;

    }

    const confirmed = window.confirm(

        "RESET CEREMONY?\n\n" +

        "All existing tribe assignments will be " +

        "permanently cleared from this browser.\n\n" +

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
    setResultMessage("");
    clipboardFallback.value = "";
    clipboardFallback.hidden = true;

    validatedRoster = [];

    completedAt = null;

    ceremonyState = "standby";

    pauseTransition = false;

    startupInProgress = false;

    CeremonyAnimation.stop();

    CeremonyAudio.stopAll();

    audio.pause();

    audio.currentTime = 0;

    clearVisualEffects();

    presentation.classList.remove(
        "is-paused"
    );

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

    if (!saveCeremony()) {

        setStatus(

            "STORAGE ERROR",

            "#f39764"

        );

        setFeedback(

            "The ceremony was reset, but the roster " +

            "could not be saved.",

            "#f39764"

        );

    }

    updateControls();

}


/* ==================================================
   RESTORE SAVED CEREMONY
================================================== */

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

        rosterInput.value =
            saved.roster;


        /* ------------------------------------------
           RESTORE MUSIC PREFERENCE
        ------------------------------------------ */

        audio.muted =
            Boolean(saved.musicMuted);

        musicButton.textContent =

            audio.muted

                ? "Music: OFF"

                : "Music: ON";


        /* ------------------------------------------
           RESTORE SOUND EFFECTS PREFERENCE
        ------------------------------------------ */

        CeremonyAudio.setEnabled(

            saved.effectsEnabled !== false

        );

        effectsButton.textContent =

            CeremonyAudio.isEnabled()

                ? "Sound Effects: ON"

                : "Sound Effects: OFF";


        /* ------------------------------------------
           RESTORE COMPLETED ASSIGNMENTS
        ------------------------------------------ */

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

            ceremonyState =
                "standby";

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

            "Saved ceremony data could not be restored. " +

            "Do not start a new ceremony until " +

            "the issue is resolved.",

            "#f39764"

        );

    }

}


/* ==================================================
   FULLSCREEN CONTROLS
================================================== */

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


/* ==================================================
   MUSIC CONTROLS
================================================== */

musicButton.addEventListener(

    "click",

    () => {

        audio.muted =
            !audio.muted;

        musicButton.textContent =

            audio.muted

                ? "Music: OFF"

                : "Music: ON";

        if (!startupInProgress) {

            saveCeremony();

        }

    }

);


/* ==================================================
   SOUND EFFECTS CONTROLS
================================================== */

effectsButton.addEventListener(

    "click",

    () => {

        CeremonyAudio.setEnabled(

            !CeremonyAudio.isEnabled()

        );

        effectsButton.textContent =

            CeremonyAudio.isEnabled()

                ? "Sound Effects: ON"

                : "Sound Effects: OFF";

        if (CeremonyAudio.isEnabled()) {

            CeremonyAudio.initialize().catch(

                error => {

                    console.warn(

                        "Sound effects unavailable:",

                        error

                    );

                }

            );

        }

        if (!startupInProgress) {

            saveCeremony();

        }

    }

);


/* ==================================================
   SOUNDTRACK MONITORING
================================================== */

function reportAudioMetadata() {

    console.log(

        "Ceremony soundtrack loaded."

    );

    console.log(

        "Soundtrack duration:",

        audio.duration.toFixed(3),

        "seconds"

    );

    console.log(

        "Expected soundtrack duration:",

        CeremonyAnimation.timing.duration,

        "seconds"

    );

    if (

        Math.abs(

            audio.duration -

            CeremonyAnimation.timing.duration

        ) > 0.25

    ) {

        console.warn(

            "Soundtrack duration does not match " +

            "the configured timing map."

        );

    }

}


audio.addEventListener(

    "loadedmetadata",

    reportAudioMetadata

);


audio.addEventListener(

    "error",

    () => {

        console.error(

            "Ceremony soundtrack failed to load."

        );

        if (CeremonyAnimation.isRunning()) {

            CeremonyAnimation.stop();

            CeremonyAudio.stopAll();

            audio.pause();

            presentation.classList.remove(
                "is-paused"
            );

            renderAssignments();

            setStatus(

                "AUDIO ERROR — RESULTS SAVED",

                "#f39764"

            );

            setFeedback(

                "Soundtrack playback failed. " +

                "Original assignments have been preserved.",

                "#f39764"

            );

            updateControls();

        } else if (

            ceremonyState !== "completed"

        ) {

            setStatus(

                "AUDIO ERROR",

                "#f39764"

            );

        }

    }

);


audio.addEventListener(

    "waiting",

    () => {

        if (

            CeremonyAnimation.isRunning() &&

            !CeremonyAnimation.isPaused()

        ) {

            CeremonyAudio.stopAll();

            presentation.classList.add(
                "is-paused"
            );

            setStatus(

                "BUFFERING AUDIO",

                "#d4b477"

            );

        }

    }

);


audio.addEventListener(

    "playing",

    () => {

        if (

            CeremonyAnimation.isRunning() &&

            !CeremonyAnimation.isPaused() &&

            !document.hidden

        ) {

            presentation.classList.remove(
                "is-paused"
            );

            setStatus(

                "CEREMONY IN PROGRESS",

                "#d4b477"

            );

        }

    }

);


if (audio.readyState >= 1) {

    reportAudioMetadata();

}


/* ==================================================
   KEYBOARD CONTROLS
================================================== */

document.addEventListener(

    "keydown",

    event => {

        if (

            event.code !== "Space" ||

            event.repeat ||

            !CeremonyAnimation.isRunning()

        ) {

            return;

        }

        const target =
            event.target;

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

    }

);


/* ==================================================
   BROWSER VISIBILITY MONITORING
================================================== */

document.addEventListener(

    "visibilitychange",

    () => {

        if (

            document.hidden &&

            CeremonyAnimation.isRunning() &&

            !CeremonyAnimation.isPaused()

        ) {

            CeremonyAnimation.pause();

            CeremonyAudio.stopAll();

            presentation.classList.add(
                "is-paused"
            );

            setStatus(

                "CEREMONY PAUSED",

                "#f39764"

            );

            updateControls();

        }

    }

);


/* ==================================================
   BUTTON EVENT LISTENERS
================================================== */

validateButton.addEventListener(

    "click",

    validateContestants

);


startButton.addEventListener(

    "click",

    startCeremony

);


pauseButton.addEventListener(

    "click",

    toggleCeremonyPause

);


resetButton.addEventListener(

    "click",

    resetCeremony

);


/* ==================================================
   RESULTS EXPORT / BACKUP / REPLAY
================================================== */
function completedResultsReady() {
    return ceremonyState === "completed" && !startupInProgress &&
        !CeremonyAnimation.isRunning() && !resultBusy &&
        validateSavedAssignments(assignments, validatedRoster);
}

function getBackupData() {
    return {
        version: 1,
        roster: rosterInput.value,
        assignments: assignments.map(({name, originalIndex, tribe, revealOrder}) =>
            ({name, originalIndex, tribe, revealOrder})),
        state: "completed",
        completedAt,
        musicMuted: audio.muted,
        effectsEnabled: CeremonyAudio.isEnabled()
    };
}

copyButton.addEventListener("click", async () => {
    if (!completedResultsReady() || !validateRosterForSheet(rosterInput.value).valid) return;
    if (!window.confirm("Copy 30 rows of tribe names into columns G and H?\n\n" +
        "Verify the Master Roster names are in the same order. Paste as values into G12.")) return;
    const value = CeremonyResults.sheetText(assignments);
    try {
        if (!navigator.clipboard?.writeText) throw Error("Clipboard unavailable");
        await navigator.clipboard.writeText(value);
        clipboardFallback.hidden = true;
        setResultMessage("Copied 30 × 2 cells. Paste values only into Master Roster!G12.");
    } catch {
        clipboardFallback.hidden = false;
        clipboardFallback.value = value;
        clipboardFallback.focus();
        clipboardFallback.select();
        setResultMessage("Automatic clipboard access was blocked. Press Ctrl+C (Mac: Cmd+C), then paste into G12.", true);
    }
});

async function exportGraphic(tribe = null) {
    if (!completedResultsReady()) return;
    resultBusy = true;
    setResultMessage("Preparing your 1920 × 1080 PNG…");
    updateControls();
    try {
        await CeremonyResults.graphic(assignments, tribe);
        setResultMessage("PNG download requested. Check your Downloads folder.");
    } catch (error) {
        console.error("PNG export failed:", error);
        setResultMessage("Could not create the PNG. Check that all logo images are loaded, then try again.", true);
    } finally {
        resultBusy = false;
        updateControls();
    }
}
downloadButton.addEventListener("click", () => exportGraphic());
for (const [tribe, button] of Object.entries(individualButtons)) {
    button.addEventListener("click", () => exportGraphic(tribe));
}
backupButton.addEventListener("click", () => {
    if (!completedResultsReady()) return;
    try {
        CeremonyResults.backup(getBackupData());
        setResultMessage("Backup download requested. Keep the JSON file private.");
    } catch {
        setResultMessage("Unable to download backup. Try again before closing.", true);
    }
});
restoreButton.addEventListener("click", () => {
    if (resultBusy || startupInProgress || CeremonyAnimation.isRunning()) return;
    backupFile.click();
});
backupFile.addEventListener("change", async () => {
    const file = backupFile.files?.[0];
    backupFile.value = "";
    if (!file || resultBusy || startupInProgress || CeremonyAnimation.isRunning()) return;
    resultBusy = true;
    updateControls();
    try {
        if (file.size > 1024 * 1024) throw Error("Backup file is too large.");
        const saved = JSON.parse(await file.text());
        if (!saved || saved.version !== 1 || saved.state !== "completed" ||
            typeof saved.roster !== "string" || typeof saved.completedAt !== "string" ||
            !Number.isFinite(Date.parse(saved.completedAt))) throw Error("Not a valid completed ceremony backup.");
        const validation = RandomizationEngine.validateRoster(saved.roster, 30);
        if (!validation.valid || !validateSavedAssignments(saved.assignments, validation.names))
            throw Error("Backup failed the roster or assignment integrity check.");
        if (!window.confirm("Restore these 30 assignments from the selected backup?\n\n" +
            "This replaces any roster and results currently open in this browser. No reshuffle will occur.")) return;
        rosterInput.value = saved.roster;
        validatedRoster = validation.names;
        assignments = saved.assignments.map(({name, originalIndex, tribe, revealOrder}) =>
            ({name, originalIndex, tribe, revealOrder}));
        ceremonyState = "completed";
        completedAt = saved.completedAt;
        audio.muted = Boolean(saved.musicMuted);
        musicButton.textContent = audio.muted ? "Music: OFF" : "Music: ON";
        CeremonyAudio.setEnabled(saved.effectsEnabled !== false);
        effectsButton.textContent = CeremonyAudio.isEnabled() ? "Sound Effects: ON" : "Sound Effects: OFF";
        storageAvailable = true;
        const persisted = saveCeremony();
        renderAssignments();
        setResultMessage(persisted ? "Backup restored. Original assignments retained." :
            "Backup restored in this window only. Keep the backup; browser storage is unavailable.", !persisted);
    } catch (error) {
        setResultMessage("Restore failed: " + error.message + " Existing results have not been changed.", true);
    } finally {
        resultBusy = false;
        updateControls();
    }
});
replayButton.addEventListener("click", async () => {
    if (!completedResultsReady()) return;
    if (audio.error || audio.readyState < 2 || !Number.isFinite(audio.duration) ||
        Math.abs(audio.duration - CeremonyAnimation.timing.duration) > 0.25) {
        setResultMessage("Soundtrack not ready. Refresh the page and try again.", true);
        return;
    }
    if (!window.confirm("Replay the same 30 assignments?\n\nNo new randomization will occur.")) return;
    replayButton.blur();
    startupInProgress = true;
    setResultMessage("");
    updateControls();
    try {
        presentation.scrollIntoView({behavior:"smooth",block:"start"});
        CeremonyAudio.initialize().catch(console.warn);
        audio.pause();
        audio.currentTime = 0;
        audio.playbackRate = 1;
        audio.loop = false;
        const playback = audio.play();
        startPresentationFullscreen();
        await playback;
        beginCinematicCeremony();
        if (document.hidden) {
            CeremonyAnimation.pause();
            CeremonyAudio.stopAll();
            presentation.classList.add("is-paused");
            setStatus("CEREMONY PAUSED", "#f39764");
        }
    } catch (error) {
        CeremonyAnimation.stop();
        CeremonyAudio.stopAll();
        audio.pause();
        presentation.classList.remove("is-paused");
        renderAssignments();
        setResultMessage("Replay failed. Original results are preserved.", true);
        console.error(error);
    } finally {
        startupInProgress = false;
        updateControls();
    }
});


/* ==================================================
   APPLICATION INITIALIZATION
================================================== */

window.addEventListener("storage", event => {
    if (event.key !== CEREMONY_CONFIG.storageKey && event.key !== null) return;
    storageConflict = true;
    setResultMessage("Ceremony data changed in another tab. Close this tab and reopen the ceremony before editing.", true);
    updateControls();
});

initializeTribePanels();

restoreCeremony();

updateControls();


/* ==================================================
   DEVELOPMENT INFORMATION
================================================== */

console.log(

    "Odyssey Survivor Ceremony Interface"

);

console.log(

    "New Zealand — All Stars"

);

console.log(

    "Version 1.0.1"

);

console.log(

    "Results exports and backup recovery integrated."

);

console.log(

    "Expected ceremony duration: 88.800 seconds"

);
