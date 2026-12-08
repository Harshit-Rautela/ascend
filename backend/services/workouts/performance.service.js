import prisma from "../../prisma.js";

// ==========================================
// MEASUREMENT UTILITIES
// ==========================================

function isValidWeight(value) {
    return Number.isFinite(value) && value >= 0;
}

function isValidReps(value) {
    return Number.isInteger(value) && value > 0;
}

function calculateSetVolume(set, measurementType) {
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
// SESSION PERFORMANCE
// ==========================================

function calculateSessionPerformance(
    session,
    sets,
    measurementType
) {
    const weights = sets
        .map((set) => set.weightKg)
        .filter(isValidWeight);

    const repetitions = sets
        .map((set) => set.reps)
        .filter(isValidReps);

    const volumes = sets
        .map((set) =>
            calculateSetVolume(set, measurementType)
        )
        .filter((volume) => volume !== null);

    const maxWeightKg =
        measurementType === "WEIGHT_REPS"
            ? getMaximum(weights)
            : null;

    const totalReps =
        repetitions.length > 0
            ? repetitions.reduce(
                (total, reps) => total + reps,
                0
            )
            : null;

    const totalVolumeKg =
        volumes.length > 0
            ? volumes.reduce(
                (total, volume) => total + volume,
                0
            )
            : null;

    return {
        sessionId: session.id,

        date: session.performedAt
            .toISOString()
            .slice(0, 10),

        performedSets: sets.length,

        maxWeightKg,

        totalReps,

        totalVolumeKg,

        sets: sets.map((set) => ({
            id: set.id,
            setNumber: set.setNumber,
            weightKg: set.weightKg,
            reps: set.reps,
            durationSeconds: set.durationSeconds,
            distanceMeters: set.distanceMeters,
        })),
    };
}

// ==========================================
// OVERALL PERFORMANCE SUMMARY
// ==========================================

function calculatePerformanceSummary(sessions) {
    const weights = sessions
        .map((session) => session.maxWeightKg)
        .filter((weight) => weight !== null);

    const volumes = sessions
        .map((session) => session.totalVolumeKg)
        .filter((volume) => volume !== null);

    const repetitions = sessions
        .map((session) => session.totalReps)
        .filter((reps) => reps !== null);

    return {
        totalSessions: sessions.length,

        totalPerformedSets: sessions.reduce(
            (total, session) =>
                total + session.performedSets,
            0
        ),

        heaviestWeightKg: getMaximum(weights),

        highestSessionVolumeKg: getMaximum(volumes),

        totalVolumeKg:
            volumes.length > 0
                ? volumes.reduce(
                    (total, volume) => total + volume,
                    0
                )
                : null,

        totalReps:
            repetitions.length > 0
                ? repetitions.reduce(
                    (total, reps) => total + reps,
                    0
                )
                : null,

        firstPerformedAt:
            sessions[0]?.date ?? null,

        lastPerformedAt:
            sessions[sessions.length - 1]?.date ?? null,
    };
}

// ==========================================
// AVAILABLE HISTORICAL WEIGHTS
// ==========================================

function getAvailableWeights(sessions, measurementType) {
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

    return [...weights].sort((a, b) => a - b);
}

// ==========================================
// MAIN PERFORMANCE SERVICE
// ==========================================

export async function getExercisePerformance({
    exerciseId,
    from = null,
    toExclusive = null,
}) {
    // Verify that the exercise exists.

    const exercise = await prisma.exercise.findUnique({
        where: {
            id: exerciseId,
        },
    });

    if (!exercise) {
        return null;
    }

    // Build optional date filters.

    const dateFilter = {};

    if (from) {
        dateFilter.gte = from;
    }

    if (toExclusive) {
        dateFilter.lt = toExclusive;
    }

    // Retrieve actual completed sets from
    // completed workout sessions.

    const workoutExercises =
        await prisma.workoutExercise.findMany({
            where: {
                exerciseId,

                workoutSession: {
                    status: "COMPLETED",

                    ...(Object.keys(dateFilter).length > 0
                        ? {
                            performedAt: dateFilter,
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

    // Group by workout session to avoid counting
    // the same session more than once.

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

    // Arrange sessions chronologically.

    const groupedSessions = [
        ...sessionsById.values(),
    ].sort(
        (a, b) =>
            a.session.performedAt -
            b.session.performedAt ||
            a.session.id.localeCompare(b.session.id)
    );

    // Calculate the metrics for each session.

    const sessions = groupedSessions.map(
        ({ session, sets }) =>
            calculateSessionPerformance(
                session,
                sets,
                exercise.measurementType
            )
    );

    const summary =
        calculatePerformanceSummary(sessions);

    const availableWeights =
        getAvailableWeights(
            sessions,
            exercise.measurementType
        );

    return {
        exercise: {
            id: exercise.id,
            name: exercise.name,
            measurementType: exercise.measurementType,
        },

        summary,

        availableWeights,

        sessions,
    };
}