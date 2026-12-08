
import { Router } from "express";
import prisma from "../prisma.js";

const router = Router();

// Validate YYYY-MM-DD and interpret it consistently as a calendar date.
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

    return { gte: start, lt: end };
}

// GET /api/workouts?date=YYYY-MM-DD
// Retrieve saved performance for one calendar date.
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
                    orderBy: { sortOrder: "asc" },
                    include: {
                        exercise: true,
                        sets: {
                            orderBy: { setNumber: "asc" },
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

// PUT /api/workouts?date=YYYY-MM-DD
//
// Body:
// {
//   "exercises": [
//     { "exerciseId": "exercise-id", "completedSets": 2 }
//   ]
// }
//
// The server gets each exercise's targetSets from the saved weekly plan.
// The client cannot override the planned number of sets.


/**
 * GET /api/workouts/history
 *
 * Read-only workout history.
 * Returns the 50 most recent sessions with their exercises and sets.
 */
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
                    orderBy: { sortOrder: "asc" },
                    include: {
                        exercise: true,
                        sets: {
                            orderBy: { setNumber: "asc" },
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

router.put("/", async (req, res) => {
    try {
        const date = parseDate(req.query.date);

        if (!date) {
            return res.status(400).json({
                error: "Provide a valid date using YYYY-MM-DD.",
            });
        }

        const { exercises, finishWorkout = false,
        } = req.body ?? {};
        if (typeof finishWorkout !== "boolean") {
            return res.status(400).json({
                error: "finishWorkout must be a boolean.",
            });
        }

        if (!Array.isArray(exercises) || exercises.length === 0 || exercises.length > 100) {
            return res.status(400).json({
                error: "Exercises must be an array containing at most 100 items.",
            });
        }

        // const seenIds = new Set();

        // for (const item of exercises) {
        //     if (
        //         !item ||
        //         typeof item.exerciseId !== "string" ||
        //         !item.exerciseId.trim() ||
        //         seenIds.has(item.exerciseId) ||
        //         !Number.isInteger(item.completedSets) ||
        //         item.completedSets < 0
        //     ) {
        //         return res.status(400).json({
        //             error:
        //                 "Each exercise needs a unique exerciseId and a non-negative integer completedSets.",
        //         });
        //     }

        //     seenIds.add(item.exerciseId);
        // }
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
                return res.status(400).json({
                    error: "Invalid exercise or sets."
                });
            }

            seenIds.add(item.exerciseId);

            const seenSetNumbers = new Set();

            for (const set of item.sets) {
                if (
                    !set ||
                    !Number.isInteger(set.setNumber) ||
                    set.setNumber < 1 ||
                    set.setNumber > 50 ||
                    seenSetNumbers.has(set.setNumber) ||
                    typeof set.isCompleted !== "boolean"
                ) {
                    return res.status(400).json({
                        error: "Invalid or duplicate set."
                    });
                }

                seenSetNumbers.add(set.setNumber);

                if (
                    set.weightKg != null &&
                    (
                        typeof set.weightKg !== "number" ||
                        !Number.isFinite(set.weightKg) ||
                        set.weightKg < 0
                    )
                ) {
                    return res.status(400).json({
                        error: "Weight must be a valid non-negative number."
                    });
                }

                if (
                    set.reps != null &&
                    (
                        !Number.isInteger(set.reps) ||
                        set.reps < 0 ||
                        set.reps > 2147483647
                    )
                ) {
                    return res.status(400).json({
                        error: "Reps must be a non-negative integer."
                    });
                }

                if (set.isCompleted && !(set.reps > 0)) {
                    return res.status(400).json({
                        error: "Completed sets require positive repetitions."
                    });
                }
            }
        }
        const dayOfWeek = date.getUTCDay();

        const result = await prisma.$transaction(async (tx) => {
            const plan = await tx.trainingPlan.findFirst({
                where: { isActive: true },
                orderBy: { createdAt: "asc" },
                include: {
                    days: {
                        where: { dayOfWeek },
                        include: {
                            exercises: {
                                orderBy: { sortOrder: "asc" },
                                include: { exercise: true },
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
                planDay.exercises.map((item) => [item.exerciseId, item])
            );

            // Validate against the actual plan, not arbitrary client-supplied IDs.
            for (const item of exercises) {
                const planned = plannedByExerciseId.get(item.exerciseId);

                if (!planned) {
                    throw new Error("EXERCISE_NOT_IN_PLAN");
                }

                if (
                    !Number.isInteger(planned.targetSets) ||
                    planned.targetSets < 1
                ) {
                    throw new Error("INVALID_TARGET_SETS");
                }

                // if (item.completedSets > planned.targetSets) {
                //     throw new Error("TOO_MANY_COMPLETED_SETS");
                // }

                if (
                    !["WEIGHT_REPS", "BODYWEIGHT_REPS"].includes(
                        planned.exercise.measurementType
                    )
                ) {
                    throw new Error("UNSUPPORTED_MEASUREMENT_TYPE");
                }
                if (planned.exercise.measurementType === "WEIGHT_REPS") {
                    for (const set of item.sets) {
                        if (set.isCompleted && set.weightKg == null) {
                            throw new Error("WEIGHT_REQUIRED");
                        }
                    }
                }
            }



            const range = getDateRange(date);

            let session = await tx.workoutSession.findFirst({
                where: { performedAt: range },
                orderBy: { createdAt: "asc" },
            });
            if (session?.status === "COMPLETED") {
                throw new Error("WORKOUT_ALREADY_COMPLETED");
            }

            if (!session) {
                session = await tx.workoutSession.create({
                    data: {
                        performedAt: date,
                        status: "IN_PROGRESS",
                    },
                });
            }
            // Find the next available sort order in this workout session.
            const maxSortOrder = await tx.workoutExercise.aggregate({
                where: {
                    workoutSessionId: session.id,
                },
                _max: {
                    sortOrder: true,
                },
            });

            let nextSortOrder = (maxSortOrder._max.sortOrder ?? -1) + 1;

            for (const item of exercises) {
                const planned = plannedByExerciseId.get(item.exerciseId);

                let workoutExercise = await tx.workoutExercise.findFirst({
                    where: {
                        workoutSessionId: session.id,
                        exerciseId: item.exerciseId,
                    },
                });

                if (!workoutExercise) {
                    workoutExercise = await tx.workoutExercise.create({
                        data: {
                            workoutSessionId: session.id,
                            exerciseId: item.exerciseId,
                            sortOrder: nextSortOrder++,
                        },
                    });
                }

                // Keep one record per planned set. Completed sets are the first N sets.
                for (const set of item.sets) {
                    const isBodyweight =
                        planned.exercise.measurementType === "BODYWEIGHT_REPS";

                    const setData = {
                        weightKg: isBodyweight
                            ? null
                            : set.weightKg ?? null,

                        reps: set.reps ?? null,
                        isCompleted: set.isCompleted,
                    };

                    await tx.workoutSet.upsert({
                        where: {
                            workoutExerciseId_setNumber: {
                                workoutExerciseId: workoutExercise.id,
                                setNumber: set.setNumber,
                            },
                        },
                        create: {
                            workoutExerciseId: workoutExercise.id,
                            setNumber: set.setNumber,
                            ...setData,
                        },
                        update: setData,
                    });
                }
            }
            if (finishWorkout) {
                const completedSetCount = await tx.workoutSet.count({
                    where: {
                        isCompleted: true,
                        workoutExercise: {
                            workoutSessionId: session.id,
                        },
                    },
                });

                if (completedSetCount === 0) {
                    throw new Error("NO_COMPLETED_SETS");
                }

                await tx.workoutSession.update({
                    where: {
                        id: session.id,
                    },
                    data: {
                        status: "COMPLETED",
                    },
                });
            }

            return tx.workoutSession.findUnique({
                where: { id: session.id },
                include: {
                    exercises: {
                        orderBy: { sortOrder: "asc" },
                        include: {
                            exercise: true,
                            sets: { orderBy: { setNumber: "asc" } },
                        },
                    },
                },
            });
        });

        return res.json({ session: result });
    } catch (error) {
        if (error.message === "NO_ACTIVE_PLAN" || error.message === "NO_PLAN_DAY") {
            return res.status(404).json({
                error: "No active plan or plan day exists for this date.",
            });
        }
        if (error.message === "WEIGHT_REQUIRED") {
            return res.status(400).json({
                error: "Completed weighted sets require a recorded weight."
            });
        }

        if (error.message === "EXERCISE_NOT_IN_PLAN") {
            return res.status(400).json({
                error: "An exercise is not part of the selected day's plan.",
            });
        }

        if (error.message === "WORKOUT_ALREADY_COMPLETED") {
            return res.status(409).json({
                error: "This workout has already been completed.",
            });
        }

        if (error.message === "NO_COMPLETED_SETS") {
            return res.status(400).json({
                error: "Complete at least one set before finishing your workout.",
            });
        }
        if (error.message === "INVALID_TARGET_SETS") {
            return res.status(400).json({
                error: "Each exercise must have a positive targetSets value.",
            });
        }


        if (error.message === "UNSUPPORTED_MEASUREMENT_TYPE") {
            return res.status(400).json({
                error:
                    "Set counters currently support WEIGHT_REPS and BODYWEIGHT_REPS exercises.",
            });
        }

        console.error("Error saving workout:", error);

        return res.status(500).json({
            error: "Failed to save workout.",
        });
    }
});

export default router;
