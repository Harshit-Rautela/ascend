import { Router } from "express";
import { randomUUID } from "node:crypto";
import prisma from "../prisma.js";
// import {
//     getExercisePerformance,
// } from "../services/workouts/performance.service.js";
import {
    getExercisePerformance,
} from "../services/workouts/performanceService.js";
const router = Router();

// Temporary diagnostics.
const WORKOUT_ROUTE_VERSION = "workouts-sets-debug-v1";

console.info(`[workouts:${WORKOUT_ROUTE_VERSION}] Router loaded`, {
    module: import.meta.url,
    commit: process.env.RENDER_GIT_COMMIT ?? "unknown",
});

// Request-level diagnostic middleware.
router.use((req, res, next) => {
    const requestId = randomUUID();
    const startedAt = Date.now();
    const prefix = `[workouts:${WORKOUT_ROUTE_VERSION}:${requestId}]`;

    res.locals.workoutDebugPrefix = prefix;

    res.setHeader(
        "X-Workout-Route-Version",
        WORKOUT_ROUTE_VERSION
    );

    res.setHeader(
        "X-Workout-Request-Id",
        requestId
    );

    console.info(`${prefix} Request received`, {
        method: req.method,
        path: req.path,
        hasDate: req.query.date !== undefined,
    });

    res.once("finish", () => {
        console.info(`${prefix} Response sent`, {
            status: res.statusCode,
            elapsedMs: Date.now() - startedAt,
        });
    });

    next();
});

// Validate YYYY-MM-DD and interpret it consistently
// as a calendar date.
function parseDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return null;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
    ) {
        return null;
    }

    return date;
}

function getDateRange(date) {
    const start = new Date(date);
    const end = new Date(date);

    end.setUTCDate(end.getUTCDate() + 1);

    return {
        gte: start,
        lt: end,
    };
}

// ==========================================
// GET WORKOUT BY DATE
// GET /api/workouts?date=YYYY-MM-DD
// ==========================================

router.get("/", async (req, res) => {
    try {
        const date = parseDate(req.query.date);

        if (!date) {
            return res.status(400).json({
                error: "Provide a valid date using YYYY-MM-DD.",
            });
        }

        const session = await prisma.workoutSession.findFirst({
            where: {
                performedAt: getDateRange(date),
            },

            include: {
                exercises: {
                    orderBy: {
                        sortOrder: "asc",
                    },

                    include: {
                        exercise: true,

                        sets: {
                            orderBy: {
                                setNumber: "asc",
                            },
                        },
                    },
                },
            },
        });

        return res.json({ session });

    } catch (error) {
        console.error("Error fetching workout:", error);

        return res.status(500).json({
            error: "Failed to fetch workout.",
        });
    }
});

// ==========================================
// GET WORKOUT HISTORY
// GET /api/workouts/history
// ==========================================

router.get("/history", async (req, res) => {
    try {
        const rawLimit = req.query.limit ?? "50";
        const limit = Number(rawLimit);

        if (
            typeof rawLimit !== "string" ||
            !/^\d+$/.test(rawLimit) ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                error: "Limit must be an integer between 1 and 100.",
            });
        }

        const sessions = await prisma.workoutSession.findMany({
            orderBy: [
                { performedAt: "desc" },
                { createdAt: "desc" },
            ],

            take: limit,

            include: {
                exercises: {
                    orderBy: {
                        sortOrder: "asc",
                    },

                    include: {
                        exercise: true,

                        sets: {
                            orderBy: {
                                setNumber: "asc",
                            },
                        },
                    },
                },
            },
        });

        return res.json({ sessions });

    } catch (error) {
        console.error("Error fetching workout history:", error);

        return res.status(500).json({
            error: "Failed to fetch workout history.",
        });
    }
});

// ==========================================
// SAVE OR FINISH WORKOUT
// PUT /api/workouts?date=YYYY-MM-DD
//
// Expected body:
// {
//   exercises: [
//     {
//       exerciseId: "...",
//       sets: [
//         {
//           setNumber: 1,
//           weightKg: 40,
//           reps: 12,
//           isCompleted: true
//         }
//       ]
//     }
//   ],
//   finishWorkout: false
// }
// ==========================================

router.put("/", async (req, res) => {
    const prefix = res.locals.workoutDebugPrefix;

    const log = (stage, details = {}) =>
        console.info(`${prefix} ${stage}`, details);

    const warn = (stage, details = {}) =>
        console.warn(`${prefix} ${stage}`, details);

    let stage = "request validation";

    try {
        // ==========================================
        // REQUEST DIAGNOSTICS
        // ==========================================

        // Log the payload structure without logging
        // actual workout measurements.

        const rawExercises = req.body?.exercises;

        log("PUT handler entered", {
            bodyKeys: Object.keys(req.body ?? {}),

            finishWorkoutType:
                typeof req.body?.finishWorkout,

            exercisesIsArray:
                Array.isArray(rawExercises),

            exerciseCount:
                Array.isArray(rawExercises)
                    ? rawExercises.length
                    : null,

            exerciseShapes:
                Array.isArray(rawExercises)
                    ? rawExercises.slice(0, 100).map(
                        (item, index) => ({
                            index,

                            keys:
                                item &&
                                typeof item === "object"
                                    ? Object.keys(item)
                                    : [],

                            exerciseIdType:
                                typeof item?.exerciseId,

                            hasLegacyCompletedSets:
                                item != null &&
                                Object.hasOwn(
                                    item,
                                    "completedSets"
                                ),

                            setsIsArray:
                                Array.isArray(item?.sets),

                            setCount:
                                Array.isArray(item?.sets)
                                    ? item.sets.length
                                    : null,

                            firstSetKeys:
                                Array.isArray(item?.sets) &&
                                item.sets[0] &&
                                typeof item.sets[0] === "object"
                                    ? Object.keys(item.sets[0])
                                    : [],
                        })
                    )
                    : [],
        });

        // ==========================================
        // DATE VALIDATION
        // ==========================================

        const date = parseDate(req.query.date);

        if (!date) {
            warn("Validation rejected: Invalid date");

            return res.status(400).json({
                error: "Provide a valid date using YYYY-MM-DD.",
            });
        }

        // ==========================================
        // REQUEST BODY VALIDATION
        // ==========================================

        const {
            exercises,
            finishWorkout = false,
        } = req.body ?? {};

        if (typeof finishWorkout !== "boolean") {
            warn(
                "Validation rejected: Invalid finishWorkout"
            );

            return res.status(400).json({
                error: "finishWorkout must be a boolean.",
            });
        }

        if (
            !Array.isArray(exercises) ||
            exercises.length === 0 ||
            exercises.length > 100
        ) {
            warn(
                "Validation rejected: Invalid exercises array"
            );

            return res.status(400).json({
                error: "Exercises must be an array containing at most 100 items.",
            });
        }

        // ==========================================
        // EXERCISE AND SET VALIDATION
        // ==========================================

        const seenIds = new Set();

        for (const item of exercises) {
            if (
                !item ||
                typeof item.exerciseId !== "string" ||
                !item.exerciseId.trim() ||
                seenIds.has(item.exerciseId) ||
                !Array.isArray(item.sets) ||
                item.sets.length === 0 ||
                item.sets.length > 50
            ) {
                warn(
                    "Validation rejected: Invalid exercise or sets"
                );

                return res.status(400).json({
                    error: "Invalid exercise or sets.",
                });
            }

            seenIds.add(item.exerciseId);

            const seenSetNumbers = new Set();

            for (const set of item.sets) {
                // Validate set number and completion status.

                if (
                    !set ||
                    !Number.isInteger(set.setNumber) ||
                    set.setNumber < 1 ||
                    set.setNumber > 50 ||
                    seenSetNumbers.has(set.setNumber) ||
                    typeof set.isCompleted !== "boolean"
                ) {
                    warn(
                        "Validation rejected: Invalid or duplicate set"
                    );

                    return res.status(400).json({
                        error: "Invalid or duplicate set.",
                    });
                }

                seenSetNumbers.add(set.setNumber);

                // Validate weight.

                if (
                    set.weightKg != null &&
                    (
                        typeof set.weightKg !== "number" ||
                        !Number.isFinite(set.weightKg) ||
                        set.weightKg < 0
                    )
                ) {
                    warn(
                        "Validation rejected: Invalid weight"
                    );

                    return res.status(400).json({
                        error: "Weight must be a valid non-negative number.",
                    });
                }

                // Validate repetitions.

                if (
                    set.reps != null &&
                    (
                        !Number.isInteger(set.reps) ||
                        set.reps < 0 ||
                        set.reps > 2147483647
                    )
                ) {
                    warn(
                        "Validation rejected: Invalid repetitions"
                    );

                    return res.status(400).json({
                        error: "Reps must be a non-negative integer.",
                    });
                }

                // A performed set must have positive reps.

                if (
                    set.isCompleted &&
                    !(set.reps > 0)
                ) {
                    warn(
                        "Validation rejected: Completed set has no positive repetitions"
                    );

                    return res.status(400).json({
                        error: "Completed sets require positive repetitions.",
                    });
                }
            }
        }

        log("Payload validation passed", {
            finishWorkout,

            exerciseCount: exercises.length,

            setCount: exercises.reduce(
                (total, item) =>
                    total + item.sets.length,
                0
            ),
        });

        const dayOfWeek = date.getUTCDay();

        // ==========================================
        // DATABASE TRANSACTION
        // ==========================================

        stage = "transaction start";

        const result = await prisma.$transaction(
            async (tx) => {
                log("Transaction started");

                // ==========================================
                // FETCH ACTIVE TRAINING PLAN
                // ==========================================

                stage = "load active plan";

                const plan = await tx.trainingPlan.findFirst({
                    where: {
                        isActive: true,
                    },

                    orderBy: {
                        createdAt: "asc",
                    },

                    include: {
                        days: {
                            where: {
                                dayOfWeek,
                            },

                            include: {
                                exercises: {
                                    orderBy: {
                                        sortOrder: "asc",
                                    },

                                    include: {
                                        exercise: true,
                                    },
                                },
                            },
                        },
                    },
                });

                if (!plan) {
                    throw new Error("NO_ACTIVE_PLAN");
                }

                const planDay = plan.days[0];

                if (!planDay) {
                    throw new Error("NO_PLAN_DAY");
                }

                const plannedByExerciseId = new Map(
                    planDay.exercises.map(
                        (item) => [
                            item.exerciseId,
                            item,
                        ]
                    )
                );

                log("Plan day loaded", {
                    plannedExerciseCount:
                        planDay.exercises.length,
                });

                // ==========================================
                // VALIDATE AGAINST ACTIVE PLAN
                // ==========================================

                stage = "validate exercises against plan";

                for (const item of exercises) {
                    const planned =
                        plannedByExerciseId.get(
                            item.exerciseId
                        );

                    if (!planned) {
                        throw new Error(
                            "EXERCISE_NOT_IN_PLAN"
                        );
                    }

                    if (
                        !Number.isInteger(
                            planned.targetSets
                        ) ||
                        planned.targetSets < 1
                    ) {
                        throw new Error(
                            "INVALID_TARGET_SETS"
                        );
                    }

                    if (
                        ![
                            "WEIGHT_REPS",
                            "BODYWEIGHT_REPS",
                        ].includes(
                            planned.exercise.measurementType
                        )
                    ) {
                        throw new Error(
                            "UNSUPPORTED_MEASUREMENT_TYPE"
                        );
                    }

                    // Weighted exercises require a
                    // recorded weight for completed sets.

                    if (
                        planned.exercise.measurementType ===
                        "WEIGHT_REPS"
                    ) {
                        for (const set of item.sets) {
                            if (
                                set.isCompleted &&
                                set.weightKg == null
                            ) {
                                throw new Error(
                                    "WEIGHT_REQUIRED"
                                );
                            }
                        }
                    }
                }

                log("Plan validation passed");

                // ==========================================
                // FIND OR CREATE WORKOUT SESSION
                // ==========================================

                stage = "find or create workout session";

                const range = getDateRange(date);

                let session =
                    await tx.workoutSession.findFirst({
                        where: {
                            performedAt: range,
                        },

                        orderBy: {
                            createdAt: "asc",
                        },
                    });

                log("Session lookup finished", {
                    found: Boolean(session),

                    status:
                        session?.status ?? null,
                });

                // Completed workouts are read-only.

                if (session?.status === "COMPLETED") {
                    throw new Error(
                        "WORKOUT_ALREADY_COMPLETED"
                    );
                }

                if (!session) {
                    session =
                        await tx.workoutSession.create({
                            data: {
                                performedAt: date,

                                status: "IN_PROGRESS",
                            },
                        });
                }

                log("Workout session ready", {
                    status: session.status,
                });

                // ==========================================
                // DETERMINE EXERCISE SORT ORDER
                // ==========================================

                stage = "calculate exercise sort order";

                const maxSortOrder =
                    await tx.workoutExercise.aggregate({
                        where: {
                            workoutSessionId: session.id,
                        },

                        _max: {
                            sortOrder: true,
                        },
                    });

                let nextSortOrder =
                    (maxSortOrder._max.sortOrder ?? -1) + 1;

                let upsertedSetCount = 0;

                // ==========================================
                // SAVE WORKOUT EXERCISES AND SETS
                // ==========================================

                stage =
                    "persist workout exercises and sets";

                for (const item of exercises) {
                    const planned =
                        plannedByExerciseId.get(
                            item.exerciseId
                        );

                    let workoutExercise =
                        await tx.workoutExercise.findFirst({
                            where: {
                                workoutSessionId:
                                    session.id,

                                exerciseId:
                                    item.exerciseId,
                            },
                        });

                    if (!workoutExercise) {
                        workoutExercise =
                            await tx.workoutExercise.create({
                                data: {
                                    workoutSessionId:
                                        session.id,

                                    exerciseId:
                                        item.exerciseId,

                                    sortOrder:
                                        nextSortOrder++,
                                },
                            });
                    }

                    // Store actual individual set
                    // measurements, including draft sets.

                    for (const set of item.sets) {
                        const isBodyweight =
                            planned.exercise.measurementType ===
                            "BODYWEIGHT_REPS";

                        const setData = {
                            weightKg: isBodyweight
                                ? null
                                : set.weightKg ?? null,

                            reps: set.reps ?? null,

                            isCompleted:
                                set.isCompleted,
                        };

                        await tx.workoutSet.upsert({
                            where: {
                                workoutExerciseId_setNumber: {
                                    workoutExerciseId:
                                        workoutExercise.id,

                                    setNumber:
                                        set.setNumber,
                                },
                            },

                            create: {
                                workoutExerciseId:
                                    workoutExercise.id,

                                setNumber:
                                    set.setNumber,

                                ...setData,
                            },

                            update: setData,
                        });

                        upsertedSetCount += 1;
                    }
                }

                log(
                    "Set upserts finished (transaction not yet committed)",
                    {
                        upsertedSetCount,
                    }
                );

                // ==========================================
                // FINISH WORKOUT
                // ==========================================

                if (finishWorkout) {
                    stage =
                        "validate workout completion";

                    const completedSetCount =
                        await tx.workoutSet.count({
                            where: {
                                isCompleted: true,

                                workoutExercise: {
                                    workoutSessionId:
                                        session.id,
                                },
                            },
                        });

                    log(
                        "Completion eligibility checked",
                        {
                            completedSetCount,
                        }
                    );

                    // At least one set must have been
                    // performed. Planned targets do not
                    // determine workout completion.

                    if (completedSetCount === 0) {
                        throw new Error(
                            "NO_COMPLETED_SETS"
                        );
                    }

                    stage = "mark session completed";

                    await tx.workoutSession.update({
                        where: {
                            id: session.id,
                        },

                        data: {
                            status: "COMPLETED",
                        },
                    });
                }

                // ==========================================
                // RETURN UPDATED WORKOUT SESSION
                // ==========================================

                stage = "read saved session";

                return tx.workoutSession.findUnique({
                    where: {
                        id: session.id,
                    },

                    include: {
                        exercises: {
                            orderBy: {
                                sortOrder: "asc",
                            },

                            include: {
                                exercise: true,

                                sets: {
                                    orderBy: {
                                        setNumber: "asc",
                                    },
                                },
                            },
                        },
                    },
                });
            }
        );

        // The transaction has successfully committed.

        log("Transaction committed", {
            status: result?.status ?? null,

            exerciseCount:
                result?.exercises?.length ?? 0,
        });

        return res.json({
            session: result,
        });

    } catch (error) {
        // ==========================================
        // ERROR HANDLING AND DIAGNOSTICS
        // ==========================================

        const knownErrors = [
            "NO_ACTIVE_PLAN",
            "NO_PLAN_DAY",
            "WEIGHT_REQUIRED",
            "EXERCISE_NOT_IN_PLAN",
            "WORKOUT_ALREADY_COMPLETED",
            "NO_COMPLETED_SETS",
            "INVALID_TARGET_SETS",
            "UNSUPPORTED_MEASUREMENT_TYPE",
        ];

        warn("PUT failed", {
            stage,

            reason:
                knownErrors.includes(error.message)
                    ? error.message
                    : "Unexpected error",

            code: error.code ?? null,
        });

        if (
            error.message === "NO_ACTIVE_PLAN" ||
            error.message === "NO_PLAN_DAY"
        ) {
            return res.status(404).json({
                error: "No active plan or plan day exists for this date.",
            });
        }

        if (error.message === "WEIGHT_REQUIRED") {
            return res.status(400).json({
                error: "Completed weighted sets require a recorded weight.",
            });
        }

        if (
            error.message === "EXERCISE_NOT_IN_PLAN"
        ) {
            return res.status(400).json({
                error: "An exercise is not part of the selected day's plan.",
            });
        }

        if (
            error.message ===
            "WORKOUT_ALREADY_COMPLETED"
        ) {
            return res.status(409).json({
                error: "This workout has already been completed.",
            });
        }

        if (
            error.message === "NO_COMPLETED_SETS"
        ) {
            return res.status(400).json({
                error: "Complete at least one set before finishing your workout.",
            });
        }

        if (
            error.message === "INVALID_TARGET_SETS"
        ) {
            return res.status(400).json({
                error: "Each exercise must have a positive targetSets value.",
            });
        }

        if (
            error.message ===
            "UNSUPPORTED_MEASUREMENT_TYPE"
        ) {
            return res.status(400).json({
                error: "Set counters currently support WEIGHT_REPS and BODYWEIGHT_REPS exercises.",
            });
        }

        console.error(
            `${prefix} Unexpected save error`,
            {
                name: error.name,
                code: error.code ?? null,
            }
        );

        return res.status(500).json({
            error: "Failed to save workout.",
        });
    }
});

// ==========================================
// GET EXERCISE PERFORMANCE
//
// GET /api/workouts/exercises/:exerciseId/performance
// ==========================================

router.get(
    "/exercises/:exerciseId/performance",
    async (req, res) => {
        try {
            const { exerciseId } = req.params;

            const {
                from: rawFrom,
                to: rawTo,
            } = req.query;

            if (
                typeof exerciseId !== "string" ||
                !exerciseId.trim()
            ) {
                return res.status(400).json({
                    error: "A valid exercise ID is required.",
                });
            }

            const from =
                rawFrom !== undefined
                    ? parseDate(rawFrom)
                    : null;

            const to =
                rawTo !== undefined
                    ? parseDate(rawTo)
                    : null;

            if (
                rawFrom !== undefined &&
                !from
            ) {
                return res.status(400).json({
                    error:
                        "Invalid from date. Use YYYY-MM-DD.",
                });
            }

            if (
                rawTo !== undefined &&
                !to
            ) {
                return res.status(400).json({
                    error:
                        "Invalid to date. Use YYYY-MM-DD.",
                });
            }

            if (from && to && from > to) {
                return res.status(400).json({
                    error:
                        "The from date cannot be after the to date.",
                });
            }

            // Include the entirety of the end date.

            const toExclusive = to
                ? getDateRange(to).lt
                : null;

            console.info(
                "[Performance] Fetching exercise performance",
                {
                    hasFromDate: Boolean(from),
                    hasToDate: Boolean(to),
                }
            );

            const performance =
                await getExercisePerformance({
                    exerciseId,
                    from,
                    toExclusive,
                });

            if (!performance) {
                return res.status(404).json({
                    error: "Exercise not found.",
                });
            }

            console.info(
                "[Performance] Performance loaded",
                {
                    sessionCount:
                        performance.summary.totalSessions,
                }
            );

            return res.json({
                performance,
            });

        } catch (error) {
            console.error(
                "[Performance] Failed to load performance:",
                error.name,
                error.code ?? ""
            );

            return res.status(500).json({
                error:
                    "Failed to load exercise performance.",
            });
        }
    }
);

export default router;