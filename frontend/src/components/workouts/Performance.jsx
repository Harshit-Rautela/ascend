import { useEffect, useMemo, useState } from "react";

import {
    Dumbbell,
    CalendarDays,
    Layers,
    TrendingUp,
    ChartNoAxesCombined,
    ChevronDown,
    Check,
    RefreshCw,
    LoaderCircle,
} from "lucide-react";

import {
    ResponsiveContainer,
    LineChart,
    Line,
    BarChart,
    Bar,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
} from "recharts";
import ExerciseSelect from "./ExerciseSelect";
import API_BASE_URL from "../../config/api";
import "./workouts.css";

const WORKOUTS_API_URL = `${API_BASE_URL}/workouts`;
const EXERCISES_API_URL = `${API_BASE_URL}/exercise`;

const PERIODS = [
    { label: "30 days", value: "30" },
    { label: "90 days", value: "90" },
    { label: "1 year", value: "365" },
    { label: "All time", value: "all" },
];

// ==========================================
// DATE UTILITIES
// ==========================================

function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getDateRange(period) {
    const today = new Date();

    if (period === "all") {
        return {
            from: null,
            to: getLocalDateString(today),
        };
    }

    const from = new Date(today);

    from.setDate(
        from.getDate() - Number(period) + 1
    );

    return {
        from: getLocalDateString(from),
        to: getLocalDateString(today),
    };
}

function formatDate(dateString, short = false) {
    if (!dateString) return "—";

    const [year, month, day] = dateString
        .split("-")
        .map(Number);

    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString(
        "en-IN",
        short
            ? {
                day: "numeric",
                month: "short",
                year: "2-digit",
            }
            : {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
            }
    );
}

// ==========================================
// FORMATTING UTILITIES
// ==========================================

function formatNumber(value, suffix = "") {
    if (!Number.isFinite(value)) {
        return "—";
    }

    return (
        value.toLocaleString("en-IN", {
            maximumFractionDigits: 2,
        }) + suffix
    );
}

function formatMeasurementType(type) {
    const labels = {
        WEIGHT_REPS: "Weighted exercise",
        BODYWEIGHT_REPS: "Bodyweight exercise",
        DURATION: "Duration-based exercise",
        DISTANCE: "Distance-based exercise",
    };

    return labels[type] ?? "Exercise";
}

function formatSet(set, measurementType) {
    switch (measurementType) {
        case "WEIGHT_REPS": {
            const parts = [];

            if (set.weightKg != null) {
                parts.push(`${set.weightKg} kg`);
            }

            if (set.reps != null) {
                parts.push(`${set.reps} reps`);
            }

            return parts.length
                ? parts.join(" × ")
                : "No measurements recorded";
        }

        case "BODYWEIGHT_REPS":
            return set.reps != null
                ? `${set.reps} reps`
                : "No repetitions recorded";

        case "DURATION":
            return set.durationSeconds != null
                ? `${set.durationSeconds} sec`
                : "No duration recorded";

        case "DISTANCE":
            return set.distanceMeters != null
                ? `${set.distanceMeters} m`
                : "No distance recorded";

        default:
            return "No measurements recorded";
    }
}

// ==========================================
// API UTILITIES
// ==========================================

async function readJsonResponse(
    response,
    fallbackMessage
) {
    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error(fallbackMessage);
    }

    if (!response.ok) {
        throw new Error(
            result?.error ||
            result?.message ||
            fallbackMessage
        );
    }

    return result;
}

// ==========================================
// REPETITION PROGRESSION
// ==========================================

function getRepProgression(
    sessions,
    measurementType,
    selectedWeight
) {
    return sessions
        .map((session) => {
            const matchingSets = (
                session.sets ?? []
            ).filter((set) => {
                if (
                    !Number.isInteger(set.reps) ||
                    set.reps <= 0
                ) {
                    return false;
                }

                if (measurementType === "WEIGHT_REPS") {
                    return (
                        selectedWeight !== "" &&
                        Number.isFinite(set.weightKg) &&
                        set.weightKg === Number(selectedWeight)
                    );
                }

                return (
                    measurementType === "BODYWEIGHT_REPS"
                );
            });

            if (matchingSets.length === 0) {
                return null;
            }

            return {
                sessionId: session.sessionId,

                date: session.date,

                bestReps: Math.max(
                    ...matchingSets.map((set) => set.reps)
                ),

                totalReps: matchingSets.reduce(
                    (total, set) => total + set.reps,
                    0
                ),

                performedSets: matchingSets.length,
            };
        })
        .filter(Boolean);
}

// ==========================================
// REUSABLE SUMMARY CARD
// ==========================================

function PerformanceStat({
    icon: Icon,
    label,
    value,
}) {
    return (
        <div className="performance-stat">
            <div className="performance-stat-icon">
                <Icon size={19} />
            </div>

            <strong>{value}</strong>

            <span>{label}</span>
        </div>
    );
}

// ==========================================
// CUSTOM CHART TOOLTIP
// ==========================================

function PerformanceTooltip({
    active,
    payload,
    label,
    suffix = "",
}) {
    if (!active || !payload?.length) {
        return null;
    }

    const date =
        payload[0]?.payload?.date ?? label;

    return (
        <div className="performance-chart-tooltip">
            <strong>{formatDate(date)}</strong>

            {payload.map((item) => (
                <div
                    key={item.dataKey}
                    className="performance-tooltip-value"
                >
                    <span style={{ color: item.color }}>
                        {item.name}
                    </span>

                    <strong>
                        {formatNumber(item.value, suffix)}
                    </strong>
                </div>
            ))}
        </div>
    );
}

// ==========================================
// REUSABLE CHART COMPONENT
// ==========================================

function PerformanceChart({
    title,
    subtitle,
    data,
    dataKey,
    valueLabel,
    suffix = "",
    type = "line",
    allowDecimals = true,
    children,
}) {
    const validData = data.filter(
        (item) => Number.isFinite(item[dataKey])
    );

    const ChartComponent =
        type === "bar" ? BarChart : LineChart;

    return (
        <section className="performance-chart-card">
            <header className="performance-chart-heading">
                <div>
                    <h3>{title}</h3>
                    <p>{subtitle}</p>
                </div>

                {children}
            </header>

            {validData.length === 0 ? (
                <div className="performance-chart-empty">
                    <ChartNoAxesCombined size={26} />

                    <p>
                        No applicable measurements recorded
                        for this period.
                    </p>
                </div>
            ) : (
                <>
                    <div
                        className="performance-chart"
                        style={{
                            width: "100%",
                            height: 280,
                            minWidth: 0,
                        }}
                    >
                        <ResponsiveContainer
                            width="100%"
                            height="100%"
                        >
                            <ChartComponent
                                data={validData}
                                margin={{
                                    top: 15,
                                    right: 20,
                                    left: 0,
                                    bottom: 5,
                                }}
                            >
                                <CartesianGrid
                                    stroke="#393740"
                                    strokeDasharray="4 4"
                                    vertical={false}
                                />

                                <XAxis
                                    dataKey="date"
                                    tickFormatter={(date) =>
                                        formatDate(date, true)
                                    }
                                    tick={{
                                        fill: "#9CA3AF",
                                        fontSize: 11,
                                    }}
                                    axisLine={false}
                                    tickLine={false}
                                    minTickGap={20}
                                    tickMargin={12}
                                />

                                <YAxis
                                    tick={{
                                        fill: "#9CA3AF",
                                        fontSize: 11,
                                    }}
                                    axisLine={false}
                                    tickLine={false}
                                    allowDecimals={allowDecimals}
                                    domain={[0, "auto"]}
                                    width={55}
                                />

                                <Tooltip
                                    content={
                                        <PerformanceTooltip
                                            suffix={suffix}
                                        />
                                    }
                                />

                                {type === "bar" ? (
                                    <Bar
                                        dataKey={dataKey}
                                        name={valueLabel}
                                        fill="#8B5CF6"
                                        radius={[6, 6, 0, 0]}
                                        maxBarSize={45}
                                        isAnimationActive={false}
                                    />
                                ) : (
                                    <Line
                                        type="linear"
                                        dataKey={dataKey}
                                        name={valueLabel}
                                        stroke="#A78BFA"
                                        strokeWidth={2.5}
                                        dot={{
                                            r: 4,
                                            fill: "#8B5CF6",
                                            stroke: "#DDD6FE",
                                            strokeWidth: 1,
                                        }}
                                        activeDot={{
                                            r: 6,
                                            fill: "#A78BFA",
                                        }}
                                        connectNulls={false}
                                        isAnimationActive={false}
                                    />
                                )}
                            </ChartComponent>
                        </ResponsiveContainer>
                    </div>

                    {validData.length === 1 && (
                        <p className="performance-chart-note">
                            One session recorded. Log more workouts
                            to see your progression over time.
                        </p>
                    )}
                </>
            )}
        </section>
    );
}

// ==========================================
// MAIN PERFORMANCE COMPONENT
// ==========================================

function Performance() {
    // Exercise library.

    const [exercises, setExercises] =
        useState([]);

    const [selectedExerciseId, setSelectedExerciseId] =
        useState("");

    const [exerciseLoading, setExerciseLoading] =
        useState(true);

    const [exerciseError, setExerciseError] =
        useState("");

    const [exerciseReloadVersion, setExerciseReloadVersion] =
        useState(0);

    // Performance data.

    const [performance, setPerformance] =
        useState(null);

    const [performanceLoading, setPerformanceLoading] =
        useState(false);

    const [performanceError, setPerformanceError] =
        useState("");

    const [reloadVersion, setReloadVersion] =
        useState(0);

    // Filters and interface state.

    const [period, setPeriod] =
        useState("90");

    const [selectedWeight, setSelectedWeight] =
        useState("");

    const [expandedSessions, setExpandedSessions] =
        useState({});

    // ==========================================
    // LOAD EXERCISE LIBRARY
    // ==========================================

    useEffect(() => {
        const controller = new AbortController();

        async function fetchExercises() {
            setExerciseLoading(true);
            setExerciseError("");

            try {
                const response = await fetch(
                    EXERCISES_API_URL,
                    {
                        signal: controller.signal,
                    }
                );

                const result = await readJsonResponse(
                    response,
                    "Could not load the exercise library."
                );

                if (controller.signal.aborted) return;

                const list = Array.isArray(result)
                    ? result
                    : result.exercises;

                if (!Array.isArray(list)) {
                    throw new Error(
                        "Unexpected exercise library response."
                    );
                }

                const validExercises = list
                    .filter(
                        (exercise) =>
                            exercise?.id && exercise?.name
                    )
                    .sort((a, b) =>
                        a.name.localeCompare(b.name)
                    );

                setExercises(validExercises);

                setSelectedExerciseId((current) =>
                    validExercises.some(
                        (exercise) => exercise.id === current
                    )
                        ? current
                        : ""
                );

            } catch (err) {
                if (controller.signal.aborted) return;

                setExercises([]);
                setSelectedExerciseId("");

                setExerciseError(
                    err.message ||
                    "Could not load exercises."
                );

            } finally {
                if (!controller.signal.aborted) {
                    setExerciseLoading(false);
                }
            }
        }

        fetchExercises();

        return () => controller.abort();

    }, [exerciseReloadVersion]);

    // ==========================================
    // LOAD EXERCISE PERFORMANCE
    // ==========================================

    useEffect(() => {
        if (!selectedExerciseId) {
            setPerformance(null);
            setPerformanceLoading(false);
            setPerformanceError("");

            return;
        }

        const controller = new AbortController();

        async function fetchPerformance() {
            setPerformanceLoading(true);
            setPerformanceError("");
            setPerformance(null);
            setExpandedSessions({});

            try {
                const { from, to } =
                    getDateRange(period);

                const params = new URLSearchParams();

                if (from) {
                    params.set("from", from);
                }

                if (to) {
                    params.set("to", to);
                }

                const url =
                    `${WORKOUTS_API_URL}/exercises/` +
                    `${encodeURIComponent(selectedExerciseId)}` +
                    `/performance?${params.toString()}`;

                const response = await fetch(url, {
                    signal: controller.signal,
                });

                const result = await readJsonResponse(
                    response,
                    "Could not load exercise performance."
                );

                if (controller.signal.aborted) return;

                const data = result.performance;

                if (
                    !data ||
                    !data.exercise ||
                    !data.summary ||
                    !Array.isArray(data.sessions)
                ) {
                    throw new Error(
                        "Unexpected performance response."
                    );
                }

                const weights = Array.isArray(
                    data.availableWeights
                )
                    ? data.availableWeights
                    : [];

                setPerformance(data);

                setSelectedWeight((current) =>
                    current !== "" &&
                        weights.includes(Number(current))
                        ? current
                        : weights.length > 0
                            ? String(Math.max(...weights))
                            : ""
                );

            } catch (err) {
                if (controller.signal.aborted) return;

                setPerformance(null);

                setPerformanceError(
                    err.message ||
                    "Could not load exercise performance."
                );

            } finally {
                if (!controller.signal.aborted) {
                    setPerformanceLoading(false);
                }
            }
        }

        fetchPerformance();

        return () => controller.abort();

    }, [
        selectedExerciseId,
        period,
        reloadVersion,
    ]);

    // ==========================================
    // DERIVED DATA
    // ==========================================

    const selectedExercise = exercises.find(
        (exercise) =>
            exercise.id === selectedExerciseId
    );

    const measurementType =
        performance?.exercise?.measurementType ??
        selectedExercise?.measurementType;

    const isWeighted =
        measurementType === "WEIGHT_REPS";

    const isBodyweight =
        measurementType === "BODYWEIGHT_REPS";

    const supportsRepProgression =
        isWeighted || isBodyweight;

    const summary = performance?.summary;

    const sessions = useMemo(
        () => performance?.sessions ?? [],
        [performance]
    );

    const availableWeights =
        performance?.availableWeights ?? [];

    const repProgression = useMemo(
        () =>
            getRepProgression(
                sessions,
                measurementType,
                selectedWeight
            ),
        [
            sessions,
            measurementType,
            selectedWeight,
        ]
    );

    const recentSessions = useMemo(
        () => [...sessions].reverse(),
        [sessions]
    );

    const bestSessionReps = sessions.reduce(
        (maximum, session) =>
            Number.isFinite(session.totalReps)
                ? Math.max(
                    maximum ?? 0,
                    session.totalReps
                )
                : maximum,
        null
    );

    const hasPerformance =
        sessions.length > 0;

    const isBusy =
        exerciseLoading || performanceLoading;

    // ==========================================
    // EVENT HANDLERS
    // ==========================================

    function handleExerciseChange(exerciseId) {
        if (exerciseId === selectedExerciseId) {
            return;
        }

        setPerformance(null);
        setPerformanceError("");
        setPerformanceLoading(Boolean(exerciseId));
        setSelectedWeight("");
        setExpandedSessions({});
        setSelectedExerciseId(exerciseId);
    }
    function handlePeriodChange(value) {
        if (period === value) return;

        if (selectedExerciseId) {
            setPerformance(null);
            setPerformanceLoading(true);
        }

        setPerformanceError("");
        setExpandedSessions({});
        setPeriod(value);
    }

    function refreshPerformance() {
        if (isBusy || !selectedExerciseId) {
            return;
        }

        setPerformanceLoading(true);

        setReloadVersion(
            (current) => current + 1
        );
    }

    function toggleSession(sessionId) {
        setExpandedSessions((current) => ({
            ...current,

            [sessionId]: !current[sessionId],
        }));
    }

    // ==========================================
    // RENDER
    // ==========================================

    return (
        <section className="performance-page">

            {/* PAGE HEADER */}

            <header className="performance-header">
                <div>
                    <div className="performance-eyebrow">
                        <ChartNoAxesCombined size={15} />
                        TRAINING INTELLIGENCE
                    </div>

                    <h2>
                        Your <span>performance.</span>
                    </h2>

                    <p>
                        Understand your progress through
                        actual training data.
                    </p>
                </div>

                <button
                    type="button"
                    className="performance-refresh-button"
                    onClick={refreshPerformance}
                    disabled={
                        isBusy || !selectedExerciseId
                    }
                >
                    <RefreshCw
                        size={16}
                        className={
                            performanceLoading
                                ? "performance-spinner"
                                : ""
                        }
                    />

                    Refresh
                </button>
            </header>

            {/* EXERCISE LIBRARY ERROR */}

            {exerciseError && (
                <div className="workouts-error" role="alert">
                    <p>{exerciseError}</p>

                    <button
                        type="button"
                        onClick={() =>
                            setExerciseReloadVersion(
                                (current) => current + 1
                            )
                        }
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* FILTERS */}

            <div className="performance-controls">

                {/* EXERCISE SELECTOR */}

                <div className="performance-exercise-field">
                    <label htmlFor="performance-exercise">
                        SELECT EXERCISE
                    </label>

                    <ExerciseSelect
                        exercises={exercises}
                        value={selectedExerciseId}
                        onChange={handleExerciseChange}
                        disabled={
                            exerciseLoading ||
                            exercises.length === 0
                        }
                        placeholder={
                            exerciseLoading
                                ? "Loading exercises..."
                                : exercises.length === 0
                                    ? "No exercises available"
                                    : "Choose an exercise"
                        }
                    />

                    {selectedExercise && (
                        <span className="performance-exercise-type">
                            {formatMeasurementType(
                                selectedExercise.measurementType
                            )}
                        </span>
                    )}
                </div>

                {/* TIME PERIOD */}

                <div className="performance-period-field">
                    <span>TIME PERIOD</span>

                    <div className="performance-periods">
                        {PERIODS.map((item) => (
                            <button
                                type="button"
                                key={item.value}
                                className={
                                    period === item.value
                                        ? "active"
                                        : ""
                                }
                                aria-pressed={
                                    period === item.value
                                }
                                onClick={() =>
                                    handlePeriodChange(item.value)
                                }
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                </div>

            </div>

            {/* PERFORMANCE CONTENT */}

            {isBusy ? (
                <div
                    className="performance-state"
                    role="status"
                >
                    <LoaderCircle
                        size={30}
                        className="performance-spinner"
                    />

                    <h3>Loading performance</h3>

                    <p>
                        Retrieving your training history...
                    </p>
                </div>

            ) : exerciseError ? null : performanceError ? (

                <div className="workouts-error" role="alert">
                    <p>{performanceError}</p>

                    <button
                        type="button"
                        onClick={refreshPerformance}
                    >
                        Try again
                    </button>
                </div>

            ) : !selectedExerciseId ? (

                <div className="performance-state">
                    <Dumbbell size={30} />

                    <h3>No exercise selected</h3>

                    <p>
                        Select an exercise to view its
                        historical performance.
                    </p>
                </div>

            ) : !hasPerformance ? (

                <div className="performance-state">
                    <ChartNoAxesCombined size={34} />

                    <h3>No performance recorded yet</h3>

                    <p>
                        Complete a workout containing this
                        exercise to start building your
                        performance history.
                    </p>

                    <p>
                        You can also try a longer date range.
                    </p>
                </div>

            ) : (
                <>

                    {/* EXERCISE OVERVIEW */}

                    <div className="performance-overview-heading">
                        <div>
                            <h3>{performance.exercise.name}</h3>

                            <p>
                                {formatDate(
                                    summary.firstPerformedAt,
                                    true
                                )}

                                {" — "}

                                {formatDate(
                                    summary.lastPerformedAt,
                                    true
                                )}
                            </p>
                        </div>

                        <span className="performance-data-label">
                            Completed sessions
                        </span>
                    </div>

                    {/* SUMMARY STATISTICS */}

                    <div className="performance-stats">

                        <PerformanceStat
                            icon={Dumbbell}
                            label={
                                isWeighted
                                    ? "Heaviest weight"
                                    : isBodyweight
                                        ? "Total repetitions"
                                        : "Latest session"
                            }
                            value={
                                isWeighted
                                    ? formatNumber(
                                        summary.heaviestWeightKg,
                                        " kg"
                                    )
                                    : isBodyweight
                                        ? formatNumber(
                                            summary.totalReps
                                        )
                                        : formatDate(
                                            summary.lastPerformedAt,
                                            true
                                        )
                            }
                        />

                        <PerformanceStat
                            icon={CalendarDays}
                            label="Training sessions"
                            value={formatNumber(
                                summary.totalSessions
                            )}
                        />

                        <PerformanceStat
                            icon={Layers}
                            label="Performed sets"
                            value={formatNumber(
                                summary.totalPerformedSets
                            )}
                        />

                        <PerformanceStat
                            icon={TrendingUp}
                            label={
                                isWeighted
                                    ? "Highest session volume"
                                    : isBodyweight
                                        ? "Best session reps"
                                        : "First recorded session"
                            }
                            value={
                                isWeighted
                                    ? formatNumber(
                                        summary.highestSessionVolumeKg,
                                        " kg"
                                    )
                                    : isBodyweight
                                        ? formatNumber(bestSessionReps)
                                        : formatDate(
                                            summary.firstPerformedAt,
                                            true
                                        )
                            }
                        />

                    </div>

                    {/* WEIGHT AND VOLUME CHARTS */}

                    {isWeighted && (
                        <div className="performance-charts-grid">

                            <PerformanceChart
                                title="Weight progression"
                                subtitle="Heaviest performed set per session"
                                data={sessions}
                                dataKey="maxWeightKg"
                                valueLabel="Maximum weight"
                                suffix=" kg"
                            />

                            <PerformanceChart
                                title="Training volume"
                                subtitle="Recorded-load volume per session"
                                data={sessions}
                                dataKey="totalVolumeKg"
                                valueLabel="Volume"
                                suffix=" kg"
                                type="bar"
                            />

                        </div>
                    )}

                    {/* BODYWEIGHT REPETITION CHART */}

                    {isBodyweight && (
                        <PerformanceChart
                            title="Session repetitions"
                            subtitle="Total performed repetitions per session"
                            data={sessions}
                            dataKey="totalReps"
                            valueLabel="Total repetitions"
                            suffix=" reps"
                            type="bar"
                            allowDecimals={false}
                        />
                    )}

                    {/* REPETITION PROGRESSION */}

                    {supportsRepProgression && (
                        <PerformanceChart
                            title="Repetition progression"
                            subtitle={
                                isWeighted
                                    ? "Highest repetitions in a set at the selected weight"
                                    : "Highest repetitions in a performed set per session"
                            }
                            data={repProgression}
                            dataKey="bestReps"
                            valueLabel="Best set"
                            suffix=" reps"
                            allowDecimals={false}
                        >
                            {isWeighted && (
                                <div className="performance-weight-filter">
                                    <label htmlFor="performance-weight">
                                        Recorded weight
                                    </label>

                                    <select
                                        id="performance-weight"
                                        value={selectedWeight}
                                        onChange={(event) =>
                                            setSelectedWeight(
                                                event.target.value
                                            )
                                        }
                                        disabled={
                                            availableWeights.length === 0
                                        }
                                    >
                                        {availableWeights.length === 0 && (
                                            <option value="">
                                                No recorded weights
                                            </option>
                                        )}

                                        {availableWeights.map((weight) => (
                                            <option
                                                key={weight}
                                                value={String(weight)}
                                            >
                                                {formatNumber(weight, " kg")}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </PerformanceChart>
                    )}

                    {/* EXERCISE HISTORY */}

                    <section className="performance-history">

                        <header className="performance-history-heading">
                            <div>
                                <h3>Exercise history</h3>

                                <p>
                                    Review individual sets from your
                                    completed workout sessions.
                                </p>
                            </div>

                            <span>
                                {sessions.length}{" "}
                                {sessions.length === 1
                                    ? "session"
                                    : "sessions"}
                            </span>
                        </header>

                        <div className="performance-session-list">

                            {recentSessions.map((session) => {
                                const isExpanded = Boolean(
                                    expandedSessions[session.sessionId]
                                );

                                return (
                                    <article
                                        className={`performance-session ${isExpanded ? "expanded" : ""
                                            }`}
                                        key={session.sessionId}
                                    >

                                        {/* SESSION HEADER */}

                                        <button
                                            type="button"
                                            className="performance-session-header"
                                            aria-expanded={isExpanded}
                                            onClick={() =>
                                                toggleSession(session.sessionId)
                                            }
                                        >
                                            <div className="performance-session-icon">
                                                <CalendarDays size={19} />
                                            </div>

                                            <div className="performance-session-date">
                                                <strong>
                                                    {formatDate(session.date)}
                                                </strong>

                                                <span>
                                                    {session.performedSets}{" "}
                                                    {session.performedSets === 1
                                                        ? "set"
                                                        : "sets"}

                                                    {session.totalReps != null && (
                                                        <>
                                                            {" · "}
                                                            {session.totalReps} reps
                                                        </>
                                                    )}
                                                </span>
                                            </div>

                                            <div className="performance-session-metric">
                                                <strong>
                                                    {isWeighted
                                                        ? formatNumber(
                                                            session.maxWeightKg,
                                                            " kg"
                                                        )
                                                        : isBodyweight
                                                            ? formatNumber(
                                                                session.totalReps,
                                                                " reps"
                                                            )
                                                            : formatNumber(
                                                                session.performedSets,
                                                                " sets"
                                                            )}
                                                </strong>

                                                <span>
                                                    {isWeighted
                                                        ? "Max weight"
                                                        : isBodyweight
                                                            ? "Total reps"
                                                            : "Performed sets"}
                                                </span>
                                            </div>

                                            <ChevronDown
                                                size={18}
                                                className={`performance-chevron ${isExpanded ? "expanded" : ""
                                                    }`}
                                            />
                                        </button>

                                        {/* EXPANDED SESSION DETAILS */}

                                        {isExpanded && (
                                            <div className="performance-session-details">

                                                <div className="performance-session-sets">

                                                    {(session.sets ?? []).map(
                                                        (set) => (
                                                            <div
                                                                className="performance-history-set"
                                                                key={set.id}
                                                            >
                                                                <span>
                                                                    Set {set.setNumber}
                                                                </span>

                                                                <strong>
                                                                    {formatSet(
                                                                        set,
                                                                        measurementType
                                                                    )}
                                                                </strong>

                                                                <Check size={16} />
                                                            </div>
                                                        )
                                                    )}

                                                </div>

                                                {session.totalVolumeKg != null && (
                                                    <div className="performance-session-volume">
                                                        <span>Session volume</span>

                                                        <strong>
                                                            {formatNumber(
                                                                session.totalVolumeKg,
                                                                " kg"
                                                            )}
                                                        </strong>
                                                    </div>
                                                )}

                                            </div>
                                        )}

                                    </article>
                                );
                            })}

                        </div>
                    </section>

                    {/* DATA EXPLANATION */}

                    <p className="performance-footer-note">
                        Performance is calculated from performed
                        sets in completed workouts. Recorded-load
                        volume uses the weight entered during
                        each set.
                    </p>

                </>
            )}
        </section>
    );
}

export default Performance;