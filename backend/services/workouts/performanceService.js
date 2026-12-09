import prisma from "../../prisma.js";

import {
    estimateOneRepMax,
    getBestEstimatedOneRepMax,
    DEFAULT_ESTIMATION_METHOD,
    MAX_ESTIMATION_REPS,
} from "../../utils/strengthUtils.js";
console.log("[PerformanceService V2] MODULE LOADED", {
    file: import.meta.url,
    estimationMethod: DEFAULT_ESTIMATION_METHOD,
    estimationMaxReps: MAX_ESTIMATION_REPS,
    pid: process.pid,
});

// ==========================================
// MEASUREMENT UTILITIES
// ==========================================

function isValidWeight(value) {
    return (
        Number.isFinite(value) &&
        value >= 0
    );
}

function isValidReps(value) {
    return (
        Number.isInteger(value) &&
        value > 0
    );
}

// ==========================================
// CALCULATE SET VOLUME
// ==========================================

function calculateSetVolume(
    set,
    measurementType
) {
    if (measurementType !== "WEIGHT_REPS") {
        return null;
    }

    if (
        !isValidWeight(set.weightKg) ||
        !isValidReps(set.reps)
    ) {
        return null;
    }

    return set.weightKg * set.reps;
}

// ==========================================
// GET MAXIMUM VALUE
// ==========================================

function getMaximum(values) {
    return values.reduce(
        (maximum, value) =>
            maximum === null || value > maximum
                ? value
                : maximum,
        null
    );
}

// ==========================================
// SUM AVAILABLE MEASUREMENTS
// ==========================================

function sumMeasurements(values) {
    if (values.length === 0) {
        return null;
    }

    return values.reduce(
        (total, value) => total + value,
        0
    );
}

// ==========================================
// CALCULATE PERCENTAGE CHANGE
// ==========================================

function calculatePercentageChange(
    initialValue,
    latestValue
) {
    if (
        !Number.isFinite(initialValue) ||
        !Number.isFinite(latestValue) ||
        initialValue <= 0
    ) {
        return null;
    }

    return (
        (latestValue - initialValue) /
        initialValue
    ) * 100;
}

// ==========================================
// CALCULATE INDIVIDUAL SESSION PERFORMANCE
// ==========================================

function calculateSessionPerformance(
    session,
    sets,
    measurementType
) {
    const isWeighted =
        measurementType === "WEIGHT_REPS";

    // Only performed sets contribute
    // to performance calculations.

    const performedSets = sets.filter(
        (set) => set.isCompleted === true
    );

    // ------------------------------------------
    // WEIGHTS
    // ------------------------------------------

    const weights = performedSets
        .map((set) => set.weightKg)
        .filter(isValidWeight);

    const maxWeightKg = isWeighted
        ? getMaximum(weights)
        : null;

    // ------------------------------------------
    // REPETITIONS
    // ------------------------------------------

    const repetitions = performedSets
        .map((set) => set.reps)
        .filter(isValidReps);

    const totalReps =
        sumMeasurements(repetitions);

    // ------------------------------------------
    // TRAINING VOLUME
    // ------------------------------------------

    const volumes = performedSets
        .map((set) =>
            calculateSetVolume(
                set,
                measurementType
            )
        )
        .filter((volume) => volume !== null);

    const totalVolumeKg =
        sumMeasurements(volumes);

    // ------------------------------------------
    // ESTIMATED ONE-REP MAX
    // ------------------------------------------

    const bestEstimatedOneRepMax = isWeighted
        ? getBestEstimatedOneRepMax(
            performedSets
        )
        : null;

    const estimatedOneRepMaxKg =
        bestEstimatedOneRepMax
            ?.estimatedOneRepMaxKg ?? null;

    // ------------------------------------------
    // SESSION RESPONSE
    // ------------------------------------------

    return {
        sessionId: session.id,

        date: session.performedAt
            .toISOString()
            .slice(0, 10),

        performedSets: performedSets.length,

        maxWeightKg,

        totalReps,

        totalVolumeKg,

        estimatedOneRepMaxKg,

        bestEstimatedOneRepMax,

        // Return individual performed sets
        // alongside their estimated 1RM.

        sets: performedSets.map((set) => ({
            id: set.id,

            setNumber: set.setNumber,

            weightKg: set.weightKg,

            reps: set.reps,

            durationSeconds:
                set.durationSeconds,

            distanceMeters:
                set.distanceMeters,

            estimatedOneRepMaxKg: isWeighted
                ? estimateOneRepMax(
                    set.weightKg,
                    set.reps
                )
                : null,
        })),
    };
}

// ==========================================
// CALCULATE OVERALL PERFORMANCE SUMMARY
// ==========================================

function calculatePerformanceSummary(sessions) {
    // ------------------------------------------
    // WEIGHTS
    // ------------------------------------------

    const weights = sessions
        .map((session) =>
            session.maxWeightKg
        )
        .filter((weight) =>
            Number.isFinite(weight)
        );

    // ------------------------------------------
    // TRAINING VOLUME
    // ------------------------------------------

    const volumes = sessions
        .map((session) =>
            session.totalVolumeKg
        )
        .filter((volume) =>
            Number.isFinite(volume)
        );

    // ------------------------------------------
    // REPETITIONS
    // ------------------------------------------

    const repetitions = sessions
        .map((session) =>
            session.totalReps
        )
        .filter((reps) =>
            Number.isFinite(reps)
        );

    // ------------------------------------------
    // BEST ESTIMATED ONE-REP MAX
    // ------------------------------------------

    const bestEstimatedOneRepMax =
        sessions.reduce(
            (best, session) => {
                const candidate =
                    session.bestEstimatedOneRepMax;

                if (!candidate) {
                    return best;
                }

                if (
                    best === null ||
                    candidate.estimatedOneRepMaxKg >
                    best.estimatedOneRepMaxKg
                ) {
                    return {
                        ...candidate,

                        date: session.date,

                        sessionId:
                            session.sessionId,
                    };
                }

                return best;
            },
            null
        );

    // ------------------------------------------
    // VALID ESTIMATED 1RM SESSIONS
    // ------------------------------------------

    const estimatedSessions =
        sessions.filter((session) =>
            Number.isFinite(
                session.estimatedOneRepMaxKg
            )
        );

    // Sessions are already sorted chronologically.

    const firstEstimatedSession =
        estimatedSessions[0] ?? null;

    const latestEstimatedSession =
        estimatedSessions[
        estimatedSessions.length - 1
        ] ?? null;

    const firstEstimatedOneRepMaxKg =
        firstEstimatedSession
            ?.estimatedOneRepMaxKg ?? null;

    const latestEstimatedOneRepMaxKg =
        latestEstimatedSession
            ?.estimatedOneRepMaxKg ?? null;

    // ------------------------------------------
    // ESTIMATED STRENGTH CHANGE
    // ------------------------------------------

    const estimatedStrengthChangeKg =
        estimatedSessions.length >= 2
            ? latestEstimatedOneRepMaxKg -
            firstEstimatedOneRepMaxKg
            : null;

    const estimatedStrengthChangePercentage =
        estimatedSessions.length >= 2
            ? calculatePercentageChange(
                firstEstimatedOneRepMaxKg,
                latestEstimatedOneRepMaxKg
            )
            : null;

    // ------------------------------------------
    // RETURN SUMMARY
    // ------------------------------------------

    return {
        // General performance.

        totalSessions: sessions.length,

        totalPerformedSets: sessions.reduce(
            (total, session) =>
                total + session.performedSets,
            0
        ),

        heaviestWeightKg:
            getMaximum(weights),

        highestSessionVolumeKg:
            getMaximum(volumes),

        totalVolumeKg:
            sumMeasurements(volumes),

        totalReps:
            sumMeasurements(repetitions),

        // Historical dates.

        firstPerformedAt:
            sessions[0]?.date ?? null,

        lastPerformedAt:
            sessions[
                sessions.length - 1
            ]?.date ?? null,

        // Estimated strength.

        estimatedSessionsCount:
            estimatedSessions.length,

        firstEstimatedOneRepMaxKg,

        firstEstimatedOneRepMaxDate:
            firstEstimatedSession?.date ?? null,

        latestEstimatedOneRepMaxKg,

        latestEstimatedOneRepMaxDate:
            latestEstimatedSession?.date ?? null,

        bestEstimatedOneRepMaxKg:
            bestEstimatedOneRepMax
                ?.estimatedOneRepMaxKg ?? null,

        bestEstimatedOneRepMax,

        estimatedStrengthChangeKg,

        estimatedStrengthChangePercentage,
    };
}

// ==========================================
// GET AVAILABLE HISTORICAL WEIGHTS
// ==========================================

function getAvailableWeights(
    sessions,
    measurementType
) {
    if (measurementType !== "WEIGHT_REPS") {
        return [];
    }

    const weights = new Set();

    for (const session of sessions) {
        for (const set of session.sets) {
            if (
                isValidWeight(set.weightKg) &&
                isValidReps(set.reps)
            ) {
                weights.add(set.weightKg);
            }
        }
    }

    return [...weights].sort(
        (a, b) => a - b
    );
}

// ==========================================
// MAIN EXERCISE PERFORMANCE SERVICE
// ==========================================

export async function getExercisePerformance({
    exerciseId,
    from = null,
    toExclusive = null,
}) {
    // ------------------------------------------
    // VERIFY EXERCISE
    // ------------------------------------------

    const exercise =
        await prisma.exercise.findUnique({
            where: {
                id: exerciseId,
            },
        });

    if (!exercise) {
        return null;
    }

    // ------------------------------------------
    // BUILD DATE FILTER
    // ------------------------------------------

    const dateFilter = {};

    if (from) {
        dateFilter.gte = from;
    }

    if (toExclusive) {
        dateFilter.lt = toExclusive;
    }

    // ------------------------------------------
    // FETCH HISTORICAL WORKOUT PERFORMANCE
    // ------------------------------------------

    const workoutExercises =
        await prisma.workoutExercise.findMany({
            where: {
                exerciseId,

                workoutSession: {
                    status: "COMPLETED",

                    ...(Object.keys(dateFilter).length > 0
                        ? {
                            performedAt:
                                dateFilter,
                        }
                        : {}),
                },

                sets: {
                    some: {
                        isCompleted: true,
                    },
                },
            },

            include: {
                workoutSession: {
                    select: {
                        id: true,

                        performedAt: true,
                    },
                },

                sets: {
                    where: {
                        isCompleted: true,
                    },

                    orderBy: {
                        setNumber: "asc",
                    },
                },
            },
        });

    // ------------------------------------------
    // GROUP EXERCISES BY WORKOUT SESSION
    // ------------------------------------------

    const sessionsById = new Map();

    for (const item of workoutExercises) {
        const session = item.workoutSession;

        if (!sessionsById.has(session.id)) {
            sessionsById.set(session.id, {
                session,

                sets: [],
            });
        }

        sessionsById
            .get(session.id)
            .sets.push(...item.sets);
    }

    // ------------------------------------------
    // SORT SESSIONS CHRONOLOGICALLY
    // ------------------------------------------

    const groupedSessions = [
        ...sessionsById.values(),
    ].sort(
        (a, b) =>
            a.session.performedAt -
            b.session.performedAt ||
            a.session.id.localeCompare(
                b.session.id
            )
    );

    // ------------------------------------------
    // CALCULATE SESSION PERFORMANCE
    // ------------------------------------------

    const sessions = groupedSessions.map(
        ({ session, sets }) =>
            calculateSessionPerformance(
                session,
                sets,
                exercise.measurementType
            )
    );

    // ------------------------------------------
    // CALCULATE OVERALL SUMMARY
    // ------------------------------------------

    const summary =
        calculatePerformanceSummary(sessions);

    // ------------------------------------------
    // AVAILABLE WEIGHTS
    // ------------------------------------------

    const availableWeights =
        getAvailableWeights(
            sessions,
            exercise.measurementType
        );

    console.log("[PerformanceService V2] RETURNING RESPONSE", {
        estimationMethod: DEFAULT_ESTIMATION_METHOD,
        estimationMaxReps: MAX_ESTIMATION_REPS,
        summary,
        sessionCount: sessions.length,
    });

    // ------------------------------------------
    // RETURN PERFORMANCE DATA
    // ------------------------------------------

    return {
        exercise: {
            id: exercise.id,

            name: exercise.name,

            measurementType:
                exercise.measurementType,
        },

        estimationMethod:
            DEFAULT_ESTIMATION_METHOD,

        estimationMaxReps:
            MAX_ESTIMATION_REPS,

        summary,

        availableWeights,

        sessions,
    };
}