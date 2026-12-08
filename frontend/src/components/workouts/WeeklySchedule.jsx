
import { useEffect, useMemo, useState } from "react";
import {
    ChevronLeft,
    ChevronRight,
    Dumbbell,
    Plus,
    RotateCcw,
    CalendarDays,
    Minus,
    Check,
    LoaderCircle,
} from "lucide-react";
import "./workouts.css";
import API_BASE_URL from "../../config/api";
import WeeklyPlanEditor from "./WeeklyPlanEditor";

const API_URL = `${API_BASE_URL}/training-plans`;
const WORKOUTS_API_URL = `${API_BASE_URL}/workouts`;

const DAYS = [
    { name: "Monday", value: 1 },
    { name: "Tuesday", value: 2 },
    { name: "Wednesday", value: 3 },
    { name: "Thursday", value: 4 },
    { name: "Friday", value: 5 },
    { name: "Saturday", value: 6 },
    { name: "Sunday", value: 0 },
];

const SUPPORTED_MEASUREMENT_TYPES = new Set([
    "WEIGHT_REPS",
    "BODYWEIGHT_REPS",
]);

function getCurrentDay() {
    return new Date().getDay();
}

// Returns a local calendar date as YYYY-MM-DD.
// This intentionally avoids toISOString(), which converts to UTC.
function formatLocalDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// Returns the date for a weekday in the current Monday-Sunday week.
function getDateForDay(dayOfWeek) {
    const today = new Date();
    const currentDay = today.getDay();

    // Monday = 0, Tuesday = 1, ..., Sunday = 6.
    const offsetFromMonday = (currentDay + 6) % 7;
    const monday = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - offsetFromMonday
    );

    const targetOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

    monday.setDate(monday.getDate() + targetOffset);

    return formatLocalDate(monday);
}

function getPlannedSets(item) {
    const value = item.targetSets ?? item.sets;

    if (value == null || !Number.isFinite(Number(value))) {
        return 0;
    }

    return Math.max(0, Math.floor(Number(value)));
}

function isSetTracked(item) {
    const exercise = item.exercise ?? item;

    return SUPPORTED_MEASUREMENT_TYPES.has(
        exercise.measurementType
    );
}

function getExerciseId(item) {
    const exercise = item.exercise ?? item;

    return item.exerciseId ?? exercise.id;
}

function getExerciseSetsFromSession(session) {
    const result = {};

    for (const workoutExercise of session?.exercises ?? []) {
        const exerciseId =
            workoutExercise.exerciseId ??
            workoutExercise.exercise?.id;

        if (!exerciseId) continue;

        result[exerciseId] = (workoutExercise.sets ?? []).map(
            (set) => ({
                setNumber: set.setNumber,
                weightKg: set.weightKg ?? "",
                reps: set.reps ?? "",
                isCompleted: set.isCompleted,
            })
        );
    }

    return result;
}

function createInitialSets(item) {
    const plannedSets = Math.min(50, getPlannedSets(item));
    const exercise = item.exercise ?? item;

    const isBodyweight =
        exercise.measurementType === "BODYWEIGHT_REPS";

    return Array.from(
        { length: plannedSets },
        (_, index) => ({
            setNumber: index + 1,
            weightKg: isBodyweight
                ? ""
                : item.targetWeightKg ?? "",
            reps: item.targetReps ?? "",
            isCompleted: false,
        })
    );
}

function getCurrentSets(item, exerciseSets) {
    const exerciseId = getExerciseId(item);

    return (
        exerciseSets[exerciseId] ??
        createInitialSets(item)
    );
}



async function readJsonResponse(response, fallbackMessage) {
    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error(fallbackMessage);
    }

    if (!response.ok) {
        throw new Error(
            result.error || result.message || fallbackMessage
        );
    }

    return result;
}

function WeeklySchedule() {
    const [plan, setPlan] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selectedDay, setSelectedDay] = useState(getCurrentDay());
    const [editingDay, setEditingDay] = useState(false);
    const [creatingPlan, setCreatingPlan] = useState(false);
    const [actionError, setActionError] = useState("");

    // Actual performance, keyed by exercise ID.
    const [exerciseSets, setExerciseSets] = useState({});
    const [sessionStatus, setSessionStatus] = useState(null);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [reloadVersion, setReloadVersion] = useState(0);
    const [finishingWorkout, setFinishingWorkout] = useState(false);
    const [loadedDate, setLoadedDate] = useState(null);
    const [performanceLoading, setPerformanceLoading] = useState(false);
    const [performanceError, setPerformanceError] = useState("");
    const [savingPerformance, setSavingPerformance] = useState(false);
    const [lastSavedDate, setLastSavedDate] = useState(null);

    const selectedDate = useMemo(
        () => getDateForDay(selectedDay),
        [selectedDay]
    );

    const selectedDayName =
        DAYS.find((day) => day.value === selectedDay)?.name ?? "Workout";

    const selectedDayData = plan?.days?.find(
        (day) => day.dayOfWeek === selectedDay
    );
    const isWorkoutCompleted = sessionStatus === "COMPLETED";

    const isWorkoutBusy =
        savingPerformance || finishingWorkout;

    const controlsDisabled =
        performanceLoading ||
        isWorkoutBusy ||
        isWorkoutCompleted ||
        loadedDate !== selectedDate;

    // Load the active weekly plan.
    useEffect(() => {
        let cancelled = false;

        async function fetchPlan() {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(API_URL);

                if (response.status === 404) {
                    if (!cancelled) setPlan(null);
                    return;
                }

                const result = await readJsonResponse(
                    response,
                    "Could not load your training plan."
                );

                if (!cancelled) {
                    setPlan(result.plan ?? result);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.message ||
                        "Unable to connect to the training plan service."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        fetchPlan();

        return () => {
            cancelled = true;
        };
    }, []);

    // Load saved performance for the currently selected date.
    useEffect(() => {
        let cancelled = false;

        async function fetchWorkoutPerformance() {
            setPerformanceLoading(true);
            setPerformanceError("");
            setLoadedDate(null);
            setLastSavedDate(null);
            setExerciseSets({});
            setSessionStatus(null);
            setHasUnsavedChanges(false);

            try {
                const response = await fetch(
                    `${WORKOUTS_API_URL}?date=${encodeURIComponent(
                        selectedDate
                    )}`
                );

                const result = await readJsonResponse(
                    response,
                    "Could not load workout performance."
                );

                if (cancelled) return;

                const session = result.session ?? null;

                setExerciseSets(
                    getExerciseSetsFromSession(session)
                );

                setSessionStatus(session?.status ?? null);
                setLoadedDate(selectedDate);

            } catch (err) {
                if (cancelled) return;

                setPerformanceError(
                    err.message ||
                    "Could not load saved workout performance."
                );
            } finally {
                if (!cancelled) {
                    setPerformanceLoading(false);
                }
            }
        }

        fetchWorkoutPerformance();

        return () => {
            cancelled = true;
        };
    }, [selectedDate, reloadVersion]);

    // Persist performance after the user pauses clicking.
    // Never save while a different date is still loading.
    // 

    function selectWorkoutDay(day) {
        if (isWorkoutBusy || day === selectedDay) return;

        if (
            hasUnsavedChanges &&
            !window.confirm("Discard unsaved workout changes?")
        ) {
            return;
        }

        setSelectedDay(day);
    }

    function moveDay(direction) {
        selectWorkoutDay(
            (selectedDay + direction + 7) % 7
        );
    }

    async function handleCreatePlan() {
        try {
            setCreatingPlan(true);
            setActionError("");

            const response = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ name: "My Weekly Plan" }),
            });

            const result = await readJsonResponse(
                response,
                "Could not create your plan."
            );

            setPlan(result.plan ?? result);
        } catch (err) {
            setActionError(err.message);
        } finally {
            setCreatingPlan(false);
        }
    }

    function handleDaySaved(savedDay) {
        setPlan((current) => {
            if (!current) return current;

            return {
                ...current,
                days: [
                    ...(current.days ?? []).filter(
                        (day) => day.dayOfWeek !== savedDay.dayOfWeek
                    ),
                    savedDay,
                ].sort((a, b) => a.dayOfWeek - b.dayOfWeek),
            };
        });

        setEditingDay(false);
    }

    function updateSet(item, setNumber, field, value) {
        if (controlsDisabled) return;

        const exerciseId = getExerciseId(item);

        setExerciseSets((current) => {
            const sets = getCurrentSets(item, current);

            return {
                ...current,

                [exerciseId]: sets.map((set) =>
                    set.setNumber === setNumber
                        ? { ...set, [field]: value }
                        : set
                ),
            };
        });

        setHasUnsavedChanges(true);
        setPerformanceError("");
        setLastSavedDate(null);
    }

    function addWorkoutSet(item) {
        if (controlsDisabled) return;

        const exerciseId = getExerciseId(item);
        const exercise = item.exercise ?? item;

        const existingSets = getCurrentSets(item, exerciseSets);

        if (
            Math.max(
                0,
                ...existingSets.map((set) => set.setNumber)
            ) >= 50
        ) {
            return;
        }

        setExerciseSets((current) => {
            const sets = getCurrentSets(item, current);

            const nextSetNumber =
                Math.max(
                    0,
                    ...sets.map((set) => set.setNumber)
                ) + 1;

            if (nextSetNumber > 50) return current;

            const lastSet = sets[sets.length - 1];

            const newSet = {
                setNumber: nextSetNumber,

                weightKg:
                    exercise.measurementType === "BODYWEIGHT_REPS"
                        ? ""
                        : lastSet?.weightKg ??
                        item.targetWeightKg ??
                        "",

                reps:
                    lastSet?.reps ??
                    item.targetReps ??
                    "",

                isCompleted: false,
            };

            return {
                ...current,
                [exerciseId]: [...sets, newSet],
            };
        });

        setHasUnsavedChanges(true);
        setPerformanceError("");
        setLastSavedDate(null);
    }
    async function saveWorkoutPerformance(finishWorkout = false) {
        if (
            controlsDisabled ||
            !selectedDayData ||
            selectedDayData.isRestDay
        ) {
            return;
        }

        if (!finishWorkout && !hasUnsavedChanges) {
            return;
        }

        try {
            if (finishWorkout) {
                setFinishingWorkout(true);
            } else {
                setSavingPerformance(true);
            }

            setPerformanceError("");

            const exercises = (
                selectedDayData.exercises ?? []
            )
                .filter(isSetTracked)
                .filter((item) =>
                    Object.hasOwn(
                        exerciseSets,
                        getExerciseId(item)
                    )
                )
                .map((item) => {
                    const exercise = item.exercise ?? item;

                    const isBodyweight =
                        exercise.measurementType ===
                        "BODYWEIGHT_REPS";

                    const sets = getCurrentSets(
                        item,
                        exerciseSets
                    ).map((set) => {
                        const weightKg =
                            isBodyweight ||
                                set.weightKg === "" ||
                                set.weightKg == null
                                ? null
                                : Number(set.weightKg);

                        const reps =
                            set.reps === "" || set.reps == null
                                ? null
                                : Number(set.reps);

                        if (
                            weightKg !== null &&
                            (!Number.isFinite(weightKg) ||
                                weightKg < 0)
                        ) {
                            throw new Error(
                                "Enter a valid weight."
                            );
                        }

                        if (
                            reps !== null &&
                            (!Number.isInteger(reps) ||
                                reps < 0 ||
                                reps > 2147483647)
                        ) {
                            throw new Error(
                                "Enter valid repetitions."
                            );
                        }

                        if (set.isCompleted) {
                            if (reps === null || reps <= 0) {
                                throw new Error(
                                    "Completed sets require positive repetitions."
                                );
                            }

                            if (!isBodyweight && weightKg === null) {
                                throw new Error(
                                    "Completed weighted sets require a weight."
                                );
                            }
                        }

                        return {
                            setNumber: set.setNumber,
                            weightKg,
                            reps,
                            isCompleted: set.isCompleted,
                        };
                    });

                    return {
                        exerciseId: getExerciseId(item),
                        sets,
                    };
                })
                .filter((item) => item.sets.length > 0);

            if (exercises.length === 0) {
                throw new Error("No workout sets to save.");
            }

            if (
                finishWorkout &&
                !Object.values(exerciseSets).some((sets) =>
                    sets.some((set) => set.isCompleted)
                )
            ) {
                throw new Error(
                    "Complete at least one set before finishing."
                );
            }

            const response = await fetch(
                `${WORKOUTS_API_URL}?date=${encodeURIComponent(
                    selectedDate
                )}`,
                {
                    method: "PUT",

                    headers: {
                        "Content-Type": "application/json",
                    },

                    body: JSON.stringify({
                        exercises,
                        finishWorkout,
                    }),
                }
            );

            const result = await readJsonResponse(
                response,
                "Could not save workout performance."
            );

            setExerciseSets(
                getExerciseSetsFromSession(result.session)
            );

            setSessionStatus(result.session.status);
            setHasUnsavedChanges(false);
            setLastSavedDate(selectedDate);

        } catch (err) {
            setPerformanceError(
                err.message ||
                "Could not save workout performance."
            );
        } finally {
            setSavingPerformance(false);
            setFinishingWorkout(false);
        }
    }


    if (loading) {
        return (
            <section className="workouts-page">
                <div className="workouts-loading">
                    <Dumbbell size={26} />
                    <p>Loading your training plan...</p>
                </div>
            </section>
        );
    }

    return (
        <section className="workouts-page">
            <div className="workouts-heading">
                <div>
                    <div className="workouts-eyebrow">
                        <CalendarDays size={15} />
                        YOUR TRAINING
                    </div>

                    <h1>
                        Weekly <span>schedule.</span>
                    </h1>

                    <p>Plan your sessions. Build consistency. Get stronger.</p>
                </div>

                {/* <button
                    className="workout-primary-button"
                    onClick={handleCreatePlan}
                    disabled={creatingPlan}
                >
                    <Plus size={18} />
                    {creatingPlan ? "Creating..." : "Create plan"}
                </button> */}
            </div>

            {error && (
                <div className="workouts-error" role="alert">
                    <strong>Couldn't load your training plan.</strong>
                    <p>{error}</p>
                    <button onClick={() => window.location.reload()}>
                        Try again
                    </button>
                </div>
            )}

            {!error && !plan && (
                <div className="workouts-empty">
                    <div className="workouts-empty-icon">
                        <Dumbbell size={28} />
                    </div>

                    <h2>Your training journey starts here.</h2>

                    <p>
                        Create a weekly plan to organize your workouts, choose
                        exercises, and schedule recovery days.
                    </p>

                    <button
                        className="workout-primary-button"
                        onClick={handleCreatePlan}
                        disabled={creatingPlan}
                    >
                        <Plus size={18} />
                        {creatingPlan ? "Creating..." : "Create your first plan"}
                    </button>
                </div>
            )}

            {plan && (
                <>
                    <div className="workouts-plan-summary">
                        <div>
                            <span className="workouts-muted-label">ACTIVE PLAN</span>
                            <h2>{plan.name || "My training plan"}</h2>
                        </div>

                        <span className="workouts-active-badge">Active</span>
                    </div>

                    <div className="workouts-day-strip">
                        {DAYS.map((day) => {
                            const dayData = plan.days?.find(
                                (item) => item.dayOfWeek === day.value
                            );

                            const isSelected = selectedDay === day.value;
                            const hasExercises = (dayData?.exercises?.length ?? 0) > 0;

                            return (
                                <button
                                    key={day.value}
                                    className={`workouts-day-button ${isSelected ? "selected" : ""
                                        }`}
                                    onClick={() => selectWorkoutDay(day.value)}
                                    aria-pressed={isSelected}
                                >
                                    <span className="workouts-day-short">
                                        {day.name.slice(0, 3)}
                                    </span>

                                    <span className="workouts-day-status">
                                        {dayData?.isRestDay
                                            ? "Rest"
                                            : hasExercises
                                                ? `${dayData.exercises.length} ${dayData.exercises.length === 1
                                                    ? "exercise"
                                                    : "exercises"
                                                }`
                                                : "Not planned"}
                                    </span>

                                    <span
                                        className={`workouts-day-indicator ${dayData?.isRestDay
                                            ? "rest"
                                            : hasExercises
                                                ? "planned"
                                                : ""
                                            }`}
                                    />
                                </button>
                            );
                        })}
                    </div>

                    <article className="workouts-day-panel">
                        <div className="workouts-day-panel-heading">
                            <div>
                                <span className="workouts-muted-label">DAILY PLAN</span>
                                <h2>{selectedDayName}</h2>
                                <p className="workouts-selected-date">{selectedDate}</p>
                            </div>

                            <div className="workouts-day-controls">
                                <button
                                    className="workouts-icon-button"
                                    onClick={() => moveDay(-1)}
                                    aria-label="Previous day"
                                >
                                    <ChevronLeft size={19} />
                                </button>

                                <button
                                    className="workouts-icon-button"
                                    onClick={() => moveDay(1)}
                                    aria-label="Next day"
                                >
                                    <ChevronRight size={19} />
                                </button>
                            </div>
                        </div>

                        {performanceLoading && (
                            <div className="workouts-performance-status">
                                <LoaderCircle size={16} />
                                Loading saved performance...
                            </div>
                        )}

                        {!performanceLoading && isWorkoutBusy && (
                            <div className="workouts-performance-status">
                                <LoaderCircle size={16} />

                                {finishingWorkout
                                    ? "Finishing workout..."
                                    : "Saving progress..."}
                            </div>
                        )}
                        {!performanceLoading &&
                            !isWorkoutBusy &&
                            lastSavedDate === selectedDate &&
                            !performanceError &&
                            !isWorkoutCompleted && (
                                <div className="workouts-performance-status">
                                    <Check size={16} />
                                    Progress saved
                                </div>
                            )}

                        {!selectedDayData?.isRestDay &&
                            selectedDayData?.targetMuscles?.length > 0 && (
                                <section className="workouts-target-muscles">
                                    <div className="workouts-target-muscles-heading">
                                        <span className="workouts-target-muscles-label">
                                            TARGET MUSCLES
                                        </span>
                                        <span className="workouts-target-muscles-count">
                                            {selectedDayData.targetMuscles.length} selected
                                        </span>
                                    </div>

                                    <div className="workouts-target-muscles-list">
                                        {selectedDayData.targetMuscles.map((muscle) => (
                                            <span
                                                key={muscle}
                                                className="workouts-target-muscle-badge"
                                            >
                                                {muscle}
                                            </span>
                                        ))}
                                    </div>
                                </section>
                            )}


                        {performanceError && (
                            <div className="workouts-error" role="alert">
                                <p>{performanceError}</p>
                                <button
                                    onClick={() => {
                                        if (isWorkoutBusy) return;

                                        if (
                                            hasUnsavedChanges &&
                                            !window.confirm("Discard unsaved workout changes?")
                                        ) {
                                            return;
                                        }

                                        setReloadVersion((current) => current + 1);
                                    }}
                                >
                                    Reload performance
                                </button>
                            </div>
                        )}

                        {selectedDayData?.isRestDay ? (
                            <div className="workouts-rest-state">
                                <RotateCcw size={25} />
                                <h3>Recovery day</h3>
                                <p>Rest, recover, and get ready for your next session.</p>
                            </div>
                        ) : selectedDayData?.exercises?.length > 0 ? (
                            <div className="workouts-exercise-list">
                                {selectedDayData.exercises.map((item, index) => {
                                    const exercise = item.exercise ?? item;

                                    const supportsSetTracking = isSetTracked(item);

                                    const isWeighted =
                                        exercise.measurementType === "WEIGHT_REPS";

                                    const sets = supportsSetTracking
                                        ? isWorkoutCompleted
                                            ? (exerciseSets[getExerciseId(item)] ?? [])
                                                .filter((set) => set.isCompleted)
                                            : getCurrentSets(item, exerciseSets)
                                        : [];

                                    const completedSets = sets.filter(
                                        (set) => set.isCompleted
                                    ).length;

                                    return (
                                        <div
                                            className="workouts-exercise-row"
                                            key={item.id ?? exercise.id ?? index}
                                        >
                                            <div className="workouts-exercise-number">
                                                {String(index + 1).padStart(2, "0")}
                                            </div>

                                            <div className="workouts-exercise-info">
                                                <h3>{exercise.name || "Exercise"}</h3>

                                                <p>
                                                    {item.targetSets ?? item.sets ?? "—"} sets
                                                    <span> · </span>
                                                    {item.targetReps ?? item.reps ?? "—"} reps

                                                    {(item.targetWeightKg ?? item.weightKg) != null && (
                                                        <>
                                                            <span> · </span>
                                                            {item.targetWeightKg ?? item.weightKg} kg
                                                        </>
                                                    )}

                                                    {item.targetDurationSeconds != null && (
                                                        <>
                                                            <span> · </span>
                                                            {item.targetDurationSeconds} sec
                                                        </>
                                                    )}

                                                    {item.targetDistanceMeters != null && (
                                                        <>
                                                            <span> · </span>
                                                            {item.targetDistanceMeters} m
                                                        </>
                                                    )}
                                                </p>

                                                {supportsSetTracking ? (
                                                    <div className="workouts-set-tracker">

                                                        <div className="workouts-set-tracker-top">
                                                            <span>
                                                                Sets performed:{" "}
                                                                <strong>{completedSets}</strong>
                                                            </span>
                                                        </div>

                                                        <div
                                                            className={`workouts-set-table ${isWeighted ? "weighted" : "bodyweight"
                                                                }`}
                                                        >
                                                            <div className="workouts-set-table-header">
                                                                <span>Set</span>

                                                                {isWeighted && <span>Weight (kg)</span>}

                                                                <span>Reps</span>
                                                                <span>Done</span>
                                                            </div>

                                                            {sets.map((set) => (
                                                                <div
                                                                    className={`workouts-set-table-row ${set.isCompleted ? "completed" : ""
                                                                        }`}
                                                                    key={set.setNumber}
                                                                >
                                                                    <span className="workouts-set-number">
                                                                        {set.setNumber}
                                                                    </span>

                                                                    {isWeighted && (
                                                                        <input
                                                                            type="number"
                                                                            min="0"
                                                                            step="any"
                                                                            value={set.weightKg}
                                                                            disabled={controlsDisabled}
                                                                            aria-label={`Weight for ${exercise.name}, set ${set.setNumber}`}
                                                                            onChange={(event) =>
                                                                                updateSet(
                                                                                    item,
                                                                                    set.setNumber,
                                                                                    "weightKg",
                                                                                    event.target.value
                                                                                )
                                                                            }
                                                                        />
                                                                    )}

                                                                    <input
                                                                        type="number"
                                                                        min="0"
                                                                        step="1"
                                                                        value={set.reps}
                                                                        disabled={controlsDisabled}
                                                                        aria-label={`Reps for ${exercise.name}, set ${set.setNumber}`}
                                                                        onChange={(event) =>
                                                                            updateSet(
                                                                                item,
                                                                                set.setNumber,
                                                                                "reps",
                                                                                event.target.value
                                                                            )
                                                                        }
                                                                    />

                                                                    <input
                                                                        type="checkbox"
                                                                        className="workouts-set-checkbox"
                                                                        checked={set.isCompleted}
                                                                        disabled={controlsDisabled}
                                                                        aria-label={`Complete ${exercise.name}, set ${set.setNumber}`}
                                                                        onChange={(event) =>
                                                                            updateSet(
                                                                                item,
                                                                                set.setNumber,
                                                                                "isCompleted",
                                                                                event.target.checked
                                                                            )
                                                                        }
                                                                    />
                                                                </div>
                                                            ))}
                                                        </div>

                                                        {isWorkoutCompleted && sets.length === 0 && (
                                                            <p>No sets performed.</p>
                                                        )}

                                                        {!isWorkoutCompleted && (
                                                            <button
                                                                type="button"
                                                                className="workouts-add-button"
                                                                disabled={
                                                                    controlsDisabled ||
                                                                    Math.max(
                                                                        0,
                                                                        ...sets.map((set) => set.setNumber)
                                                                    ) >= 50
                                                                }
                                                                onClick={() => addWorkoutSet(item)}
                                                            >
                                                                <Plus size={16} />
                                                                Add set
                                                            </button>
                                                        )}

                                                    </div>
                                                ) : (
                                                    <p className="workouts-measurement-note">
                                                        Performance tracking for this measurement type
                                                        is not available here yet.
                                                    </p>
                                                )}
                                            </div>

                                            <Dumbbell
                                                className="workouts-exercise-icon"
                                                size={19}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="workouts-unplanned-state">
                                <CalendarDays size={25} />
                                <h3>No session planned</h3>
                                <p>Add exercises to turn this into a training day.</p>
                            </div>
                        )}
                        {!selectedDayData?.isRestDay &&
                            selectedDayData?.exercises?.some(isSetTracked) && (
                                <div className="workouts-session-actions">

                                    {isWorkoutCompleted ? (
                                        <div className="workouts-session-completed">
                                            <Check size={20} />
                                            Workout completed
                                        </div>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                className="workouts-add-button"
                                                disabled={
                                                    controlsDisabled ||
                                                    !hasUnsavedChanges
                                                }
                                                onClick={() =>
                                                    saveWorkoutPerformance(false)
                                                }
                                            >
                                                {savingPerformance ? (
                                                    <LoaderCircle size={17} />
                                                ) : (
                                                    <Check size={17} />
                                                )}

                                                {savingPerformance
                                                    ? "Saving progress..."
                                                    : "Save progress"}
                                            </button>

                                            <button
                                                type="button"
                                                className="workout-primary-button"
                                                disabled={
                                                    controlsDisabled ||
                                                    !Object.values(exerciseSets).some(
                                                        (sets) =>
                                                            sets.some(
                                                                (set) => set.isCompleted
                                                            )
                                                    )
                                                }
                                                onClick={() =>
                                                    saveWorkoutPerformance(true)
                                                }
                                            >
                                                {finishingWorkout ? (
                                                    <LoaderCircle size={17} />
                                                ) : (
                                                    <Check size={17} />
                                                )}

                                                {finishingWorkout
                                                    ? "Finishing workout..."
                                                    : "Finish workout"}
                                            </button>
                                        </>
                                    )}

                                </div>
                            )}
                        <button
                            type="button"
                            className="workouts-add-button"
                            disabled={
                                isWorkoutBusy ||
                                hasUnsavedChanges ||
                                performanceLoading ||
                                loadedDate !== selectedDate
                            }
                            onClick={() => setEditingDay(true)}
                        >
                            <Plus size={17} />
                            Edit {selectedDayName}
                        </button>
                    </article>
                </>
            )}

            {actionError && (
                <div className="workouts-error" role="alert">
                    {actionError}
                </div>
            )}

            {editingDay && selectedDayData && (
                <WeeklyPlanEditor
                    day={selectedDayData}
                    dayName={selectedDayName}
                    onClose={() => setEditingDay(false)}
                    onSaved={handleDaySaved}
                />
            )}
        </section>
    );
}

export default WeeklySchedule;
