import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  RefreshCw,
  Layers,
  TrendingUp,
  CheckCircle2,
} from "lucide-react";

import API_BASE_URL from "../../config/api";

const API_URL = `${API_BASE_URL}/workouts`;

// ==========================================
// DATE UTILITIES
// ==========================================

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function shiftDate(dateString, days) {
  const [year, month, day] = dateString.split("-").map(Number);

  const date = new Date(year, month - 1, day);

  date.setDate(date.getDate() + days);

  return getLocalDateString(date);
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-IN",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }
  );
}

// ==========================================
// WORKOUT UTILITIES
// ==========================================

function formatSet(set, measurementType) {
  const parts = [];

  if (measurementType === "WEIGHT_REPS") {
    if (set.weightKg != null) {
      parts.push(`${set.weightKg} kg`);
    }

    if (set.reps != null) {
      parts.push(`${set.reps} reps`);
    }
  } else if (measurementType === "BODYWEIGHT_REPS") {
    if (set.reps != null) {
      parts.push(`${set.reps} reps`);
    }
  } else if (measurementType === "DURATION") {
    if (set.durationSeconds != null) {
      parts.push(`${set.durationSeconds} sec`);
    }
  } else if (measurementType === "DISTANCE") {
    if (set.distanceMeters != null) {
      parts.push(`${set.distanceMeters} m`);
    }
  }

  return parts.length
    ? parts.join(" × ")
    : "No measurements recorded";
}

// Returns only sets that were actually performed.

function getPerformedSets(workoutExercise) {
  return (workoutExercise.sets ?? []).filter(
    (set) => set.isCompleted === true
  );
}

// Calculates recorded-load volume for a weighted set.
// Bodyweight, duration and distance exercises are excluded.

function calculateSetVolume(set, measurementType) {
  if (
    !set.isCompleted ||
    measurementType !== "WEIGHT_REPS"
  ) {
    return null;
  }

  if (
    !Number.isFinite(set.weightKg) ||
    !Number.isFinite(set.reps) ||
    set.weightKg < 0 ||
    set.reps <= 0
  ) {
    return null;
  }

  return set.weightKg * set.reps;
}

// Calculates total volume for one exercise.

function calculateExerciseVolume(workoutExercise) {
  const measurementType =
    workoutExercise.exercise?.measurementType;

  const performedSets =
    getPerformedSets(workoutExercise);

  const volumes = performedSets
    .map((set) =>
      calculateSetVolume(set, measurementType)
    )
    .filter((volume) => volume !== null);

  if (volumes.length === 0) {
    return null;
  }

  return volumes.reduce(
    (total, volume) => total + volume,
    0
  );
}

function formatVolume(volume) {
  return volume.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
}

// ==========================================
// WORKOUT LOG COMPONENT
// ==========================================

function WorkoutLog() {
  const [selectedDate, setSelectedDate] =
    useState(getLocalDateString);

  const [session, setSession] = useState(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const requestController = useRef(null);

  // ==========================================
  // FETCH WORKOUT
  // ==========================================

  const fetchWorkout = useCallback(
    async (isRefresh = false) => {
      // Cancel any previous unfinished request.

      requestController.current?.abort();

      const controller = new AbortController();

      requestController.current = controller;

      setError("");

      if (isRefresh) {
        setRefreshing(true);
        setLoading(false);
      } else {
        setLoading(true);
        setRefreshing(false);
        setSession(null);
      }

      try {
        const response = await fetch(
          `${API_URL}?date=${encodeURIComponent(
            selectedDate
          )}`,
          {
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to load workout."
          );
        }

        if (controller.signal.aborted) return;

        setSession(result.session ?? null);

      } catch (err) {
        if (
          controller.signal.aborted ||
          err.name === "AbortError"
        ) {
          return;
        }

        setSession(null);

        setError(
          err.message || "Unable to load workout."
        );

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [selectedDate]
  );

  useEffect(() => {
    fetchWorkout();

    return () => {
      requestController.current?.abort();
    };
  }, [fetchWorkout]);

  // ==========================================
  // DERIVED WORKOUT STATISTICS
  // ==========================================

  const workoutExercises = session?.exercises ?? [];

  // Only include exercises with at least one performed set.

  const performedExercises = workoutExercises.filter(
    (exercise) => getPerformedSets(exercise).length > 0
  );

  const exerciseCount = performedExercises.length;

  const performedSetCount = performedExercises.reduce(
    (total, exercise) =>
      total + getPerformedSets(exercise).length,
    0
  );

  // Exclude exercises for which volume is unavailable.

  const exerciseVolumes = performedExercises
    .map(calculateExerciseVolume)
    .filter((volume) => volume !== null);

  const totalVolume =
    exerciseVolumes.length > 0
      ? exerciseVolumes.reduce(
          (total, volume) => total + volume,
          0
        )
      : null;

  const isCompleted = session?.status === "COMPLETED";

  const isInProgress =
    session?.status === "IN_PROGRESS";

  const statusLabel = isCompleted
    ? "Completed"
    : isInProgress
      ? "In progress"
      : session?.status ?? "Unknown";

  const isBusy = loading || refreshing;

  // ==========================================
  // DATE NAVIGATION
  // ==========================================

  function selectDate(date) {
    if (isBusy || !date) return;

    if (date > getLocalDateString()) return;

    if (date === selectedDate) return;

    setLoading(true);
    setSession(null);
    setError("");
    setSelectedDate(date);
  }

  function changeDate(days) {
    const nextDate = shiftDate(selectedDate, days);

    selectDate(nextDate);
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <section className="workout-log">

      {/* PAGE HEADER */}

      <header className="workout-log-header">
        <div>
          <h2>Workout Log</h2>

          <p>
            Review your actual training performance
            for any date.
          </p>
        </div>

        <button
          type="button"
          className="workout-log-refresh"
          onClick={() => fetchWorkout(true)}
          disabled={isBusy}
        >
          <RefreshCw
            size={16}
            className={
              refreshing ? "workout-log-spinning" : ""
            }
          />

          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      {/* DATE NAVIGATION */}

      <div className="workout-log-date-picker">
        <button
          type="button"
          aria-label="Previous day"
          onClick={() => changeDate(-1)}
          disabled={isBusy}
        >
          <ChevronLeft size={20} />
        </button>

        <label>
          <CalendarDays size={18} />

          <input
            type="date"
            value={selectedDate}
            max={getLocalDateString()}
            disabled={isBusy}
            onChange={(event) =>
              selectDate(event.target.value)
            }
            aria-label="Select workout date"
          />
        </label>

        <button
          type="button"
          aria-label="Next day"
          onClick={() => changeDate(1)}
          disabled={
            isBusy ||
            selectedDate >= getLocalDateString()
          }
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <p className="workout-log-selected-date">
        {formatDate(selectedDate)}
      </p>

      {/* LOADING STATE */}

      {loading ? (
        <div
          className="workout-log-state"
          role="status"
        >
          Loading workout...
        </div>

      ) : error ? (

        /* ERROR STATE */

        <div
          className="workout-log-error"
          role="alert"
        >
          <p>{error}</p>

          <button
            type="button"
            onClick={() => fetchWorkout()}
          >
            Try again
          </button>
        </div>

      ) : !session ? (

        /* NO WORKOUT FOUND */

        <div className="workout-log-empty">
          <CalendarDays size={30} />

          <h3>No workout recorded</h3>

          <p>
            There is no saved workout for this date.
            Choose another date to review your
            training history.
          </p>
        </div>

      ) : (
        <>

          {/* WORKOUT SUMMARY CARDS */}

          <div className="workout-log-summary workout-log-summary-expanded">

            <div className="workout-log-stat">
              <Dumbbell size={21} />

              <div>
                <strong>{exerciseCount}</strong>

                <span>Exercises performed</span>
              </div>
            </div>

            <div className="workout-log-stat">
              <Layers size={21} />

              <div>
                <strong>{performedSetCount}</strong>

                <span>Performed sets</span>
              </div>
            </div>

            <div className="workout-log-stat">
              <TrendingUp size={21} />

              <div>
                <strong>
                  {totalVolume !== null
                    ? formatVolume(totalVolume)
                    : "—"}
                </strong>

                <span>Recorded volume (kg)</span>
              </div>
            </div>

          </div>

          {/* WORKOUT SESSION */}

          <article className="workout-log-session">

            <header className="workout-log-session-header">
              <div>
                <h3>{formatDate(selectedDate)}</h3>

                <p>
                  {exerciseCount}{" "}
                  {exerciseCount === 1
                    ? "exercise"
                    : "exercises"}

                  {" · "}

                  {performedSetCount}{" "}
                  {performedSetCount === 1
                    ? "set"
                    : "sets"}{" "}
                  performed
                </p>
              </div>

              <span
                className={`workout-log-status ${
                  isCompleted
                    ? "is-completed"
                    : isInProgress
                      ? "is-in-progress"
                      : ""
                }`}
              >
                {statusLabel}
              </span>
            </header>

            {/* UNFINISHED WORKOUT NOTICE */}

            {isInProgress && (
              <div className="workout-log-draft-notice">
                This workout is still in progress.
                Only performed sets are shown below.
              </div>
            )}

            {/* EMPTY SESSION */}

            {performedExercises.length === 0 ? (
              <div className="workout-log-no-performance">
                <Dumbbell size={25} />

                <h3>No performed sets yet</h3>

                <p>
                  Completed sets will appear here
                  once they are saved.
                </p>
              </div>

            ) : (

              /* PERFORMED EXERCISES */

              performedExercises.map((exercise) => {
                const performedSets =
                  getPerformedSets(exercise);

                const measurementType =
                  exercise.exercise?.measurementType;

                const exerciseVolume =
                  calculateExerciseVolume(exercise);

                return (
                  <div
                    className="workout-log-exercise"
                    key={exercise.id}
                  >

                    {/* EXERCISE HEADER */}

                    <div className="workout-log-exercise-title">
                      <Dumbbell size={18} />

                      <strong>
                        {exercise.exercise?.name ||
                          "Unknown exercise"}
                      </strong>

                      <span className="workout-log-exercise-set-count">
                        {performedSets.length}{" "}
                        {performedSets.length === 1
                          ? "set"
                          : "sets"}
                      </span>
                    </div>

                    {/* INDIVIDUAL SETS */}

                    <div className="workout-log-sets">
                      {performedSets.map((set) => {
                        const setVolume =
                          calculateSetVolume(
                            set,
                            measurementType
                          );

                        return (
                          <div
                            className="workout-log-set"
                            key={set.id}
                          >
                            <span>
                              Set {set.setNumber}
                            </span>

                            <div className="workout-log-set-measurements">
                              <span className="workout-log-set-value">
                                {formatSet(
                                  set,
                                  measurementType
                                )}
                              </span>

                              {setVolume !== null && (
                                <span className="workout-log-set-volume">
                                  Volume:{" "}
                                  {formatVolume(setVolume)} kg
                                </span>
                              )}
                            </div>

                            <span className="workout-log-set-status is-done">
                              <CheckCircle2 size={13} />
                              Performed
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* EXERCISE VOLUME */}

                    {exerciseVolume !== null && (
                      <div className="workout-log-exercise-summary">
                        <span>Exercise volume</span>

                        <strong>
                          {formatVolume(exerciseVolume)} kg
                        </strong>
                      </div>
                    )}

                  </div>
                );
              })
            )}

            {/* SESSION VOLUME */}

            {totalVolume !== null && (
              <div className="workout-log-session-footer">
                <div>
                  <span>
                    Total recorded-load volume
                  </span>

                  <p>
                    Based on performed weighted sets.
                  </p>
                </div>

                <strong>
                  {formatVolume(totalVolume)} kg
                </strong>
              </div>
            )}

          </article>
        </>
      )}
    </section>
  );
}

export default WorkoutLog;