
import { useEffect, useMemo, useState } from "react";
import {
    Activity,
    CalendarDays,
    CheckCircle2,
    Footprints,
    Target,
    TrendingUp,
    X,
} from "lucide-react";

import {
    CartesianGrid,
    Line,
    LineChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import API_BASE_URL from "../../config/api";
import "./dashboard.css";

const STEPS_GOAL = 10000;

const DATE_RANGES = [
    { label: "7 days", value: 7 },
    { label: "14 days", value: 14 },
    { label: "30 days", value: 30 },
];

function getLocalDateString() {
    const date = new Date();

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
    });
}

function formatCompactNumber(value) {
    if (value >= 1000) {
        return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
    }

    return value;
}

function buildChartData(entries, days, endDateString) {
    const entryMap = new Map(
        entries.map((entry) => [
            String(entry.entryDate).slice(0, 10),
            entry.steps,
        ])
    );

    const [year, month, day] = endDateString.split("-").map(Number);

    // Use UTC arithmetic to avoid daylight-saving/local timezone shifts.
    const endDate = new Date(Date.UTC(year, month - 1, day));

    return Array.from({ length: days }, (_, index) => {
        const date = new Date(endDate);
        date.setUTCDate(date.getUTCDate() - (days - index - 1));

        const dateString = date.toISOString().slice(0, 10);
        const steps = entryMap.has(dateString)
            ? entryMap.get(dateString)
            : null;

        return {
            date: dateString,
            label: formatDate(dateString),
            dayLabel: new Date(
                date.getUTCFullYear(),
                date.getUTCMonth(),
                date.getUTCDate()
            ).toLocaleDateString("en-IN", { weekday: "short" }),
            steps,
        };
    });
}

function CustomTooltip({ active, payload }) {
    if (!active || !payload?.length) return null;

    const point = payload[0].payload;

    return (
        <div className="steps-chart-tooltip">
            <span className="steps-tooltip-date">
                {formatDate(point.date)}
            </span>

            {point.steps == null ? (
                <span className="steps-tooltip-missing">
                    No steps recorded
                </span>
            ) : (
                <>
                    <strong>
                        {point.steps.toLocaleString("en-IN")} steps
                    </strong>

                    <span
                        className={
                            point.steps >= STEPS_GOAL
                                ? "steps-tooltip-success"
                                : "steps-tooltip-pending"
                        }
                    >
                        {point.steps >= STEPS_GOAL
                            ? "Daily goal achieved"
                            : `${(STEPS_GOAL - point.steps).toLocaleString("en-IN")} steps below goal`}
                    </span>
                </>
            )}
        </div>
    );
}

export default function StepsHistoryModal({
    isOpen,
    onClose,
}) {
    const [selectedDays, setSelectedDays] = useState(7);
    const [entries, setEntries] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [retryCount, setRetryCount] = useState(0);

    useEffect(() => {
        if (!isOpen) return;

        const controller = new AbortController();

        async function loadHistory() {
            setLoading(true);
            setError("");

            try {
                const endDate = getLocalDateString();

                const response = await fetch(
                    `${API_BASE_URL}/steps/history?days=${selectedDays}&endDate=${endDate}`,
                    { signal: controller.signal }
                );

                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    throw new Error(
                        data.message || "Could not load steps history."
                    );
                }

                if (!Array.isArray(data.entries)) {
                    throw new Error("Invalid steps history response.");
                }

                if (!controller.signal.aborted) {
                    setEntries(data.entries);
                }
            } catch (err) {
                if (err.name !== "AbortError") {
                    console.error("Steps history error:", err);
                    setError(err.message || "Unable to load steps history.");
                    setEntries([]);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadHistory();

        return () => controller.abort();
    }, [isOpen, selectedDays, retryCount]);

    useEffect(() => {
        if (!isOpen) return;

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                onClose();
            }
        }

        document.addEventListener("keydown", handleKeyDown);
        document.body.style.overflow = "hidden";

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            document.body.style.overflow = "";
        };
    }, [isOpen, onClose]);

    const endDate = getLocalDateString();

    const chartData = useMemo(
        () => buildChartData(entries, selectedDays, endDate),
        [entries, selectedDays, endDate]
    );

    const recordedEntries = chartData.filter(
        (entry) => entry.steps !== null
    );

    const averageSteps =
        recordedEntries.length > 0
            ? Math.round(
                recordedEntries.reduce(
                    (total, entry) => total + entry.steps,
                    0
                ) / recordedEntries.length
            )
            : 0;

    const goalsAchieved = recordedEntries.filter(
        (entry) => entry.steps >= STEPS_GOAL
    ).length;

    const bestDay = recordedEntries.reduce(
        (best, entry) =>
            !best || entry.steps > best.steps ? entry : best,
        null
    );

    if (!isOpen) return null;

    return (
        <div
            className="steps-modal-overlay"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section
                className="steps-history-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="steps-history-title"
            >
                <header className="steps-modal-header">
                    <div className="steps-modal-title-group">
                        <span className="steps-modal-icon">
                            <Footprints size={21} />
                        </span>

                        <div>
                            <span className="steps-modal-eyebrow">
                                YOUR ACTIVITY
                            </span>
                            <h2 id="steps-history-title">Steps history</h2>
                            <p>Track your daily movement and progress.</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="steps-modal-close"
                        onClick={onClose}
                        aria-label="Close steps history"
                    >
                        <X size={19} />
                    </button>
                </header>

                <div className="steps-modal-body">
                    <div className="steps-range-section">
                        <div className="steps-range-label">
                            <CalendarDays size={15} />
                            <span>Activity period</span>
                        </div>

                        <div
                            className="steps-range-selector"
                            role="group"
                            aria-label="Select activity period"
                        >
                            {DATE_RANGES.map((range) => (
                                <button
                                    key={range.value}
                                    type="button"
                                    className={
                                        selectedDays === range.value ? "active" : ""
                                    }
                                    aria-pressed={selectedDays === range.value}
                                    onClick={() => setSelectedDays(range.value)}
                                >
                                    {range.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="steps-goal-banner">
                        <div className="steps-goal-banner-icon">
                            <Target size={19} />
                        </div>

                        <div>
                            <span>DAILY STEP GOAL</span>
                            <strong>{STEPS_GOAL.toLocaleString("en-IN")} steps</strong>
                        </div>

                        <span className="steps-goal-banner-badge">
                            <Activity size={13} />
                            Target
                        </span>
                    </div>

                    {loading ? (
                        <div className="steps-modal-state">
                            <span className="steps-loading-spinner" />
                            <p>Loading your activity history...</p>
                        </div>
                    ) : error ? (
                        <div className="steps-modal-state steps-modal-error">
                            <Activity size={25} />
                            <p>{error}</p>
                            <button
                                type="button"
                                onClick={() => setRetryCount((count) => count + 1)}
                            >
                                Try again
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="steps-summary-grid">
                                <article className="steps-summary-card">
                                    <span className="steps-summary-icon">
                                        <TrendingUp size={17} />
                                    </span>
                                    <span className="steps-summary-label">
                                        DAILY AVERAGE
                                    </span>
                                    <strong>
                                        {averageSteps.toLocaleString("en-IN")}
                                    </strong>
                                    <small>steps per recorded day</small>
                                </article>

                                <article className="steps-summary-card">
                                    <span className="steps-summary-icon">
                                        <CheckCircle2 size={17} />
                                    </span>
                                    <span className="steps-summary-label">
                                        GOAL ACHIEVED
                                    </span>
                                    <strong>
                                        {goalsAchieved}
                                        <span>/{recordedEntries.length}</span>
                                    </strong>
                                    <small>recorded days</small>
                                </article>

                                <article className="steps-summary-card">
                                    <span className="steps-summary-icon">
                                        <Footprints size={17} />
                                    </span>
                                    <span className="steps-summary-label">
                                        BEST DAY
                                    </span>
                                    <strong>
                                        {bestDay
                                            ? formatCompactNumber(bestDay.steps)
                                            : "—"}
                                    </strong>
                                    <small>
                                        {bestDay ? bestDay.label : "No records yet"}
                                    </small>
                                </article>
                            </div>

                            <div className="steps-chart-section">
                                <div className="steps-chart-heading">
                                    <div>
                                        <h3>Daily step activity</h3>
                                        <p>
                                            {recordedEntries.length} of {selectedDays} days
                                            recorded
                                        </p>
                                    </div>

                                    <span className="steps-chart-unit">STEPS</span>
                                </div>

                                {recordedEntries.length === 0 ? (
                                    <div className="steps-chart-empty">
                                        <Footprints size={30} />
                                        <strong>No activity records yet</strong>
                                        <span>
                                            Your recorded steps will appear here.
                                        </span>
                                    </div>
                                ) : (
                                    <>
                                        <div className="steps-chart-legend">
                                            <span>
                                                <i className="steps-legend-line" />
                                                Daily steps
                                            </span>
                                            <span>
                                                <i className="steps-legend-goal" />
                                                10,000-step goal
                                            </span>
                                        </div>

                                        <div className="steps-chart-wrapper">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <LineChart
                                                    data={chartData}
                                                    margin={{
                                                        top: 12,
                                                        right: 12,
                                                        left: 2,
                                                        bottom: 4,
                                                    }}
                                                >
                                                    <CartesianGrid
                                                        stroke="#354126"
                                                        strokeDasharray="3 5"
                                                        vertical={false}
                                                    />

                                                    <XAxis
                                                        dataKey="label"
                                                        tick={{ fill: "#9692A2", fontSize: 11 }}
                                                        tickLine={false}
                                                        axisLine={false}
                                                        minTickGap={selectedDays === 7 ? 0 : 22}
                                                        interval={selectedDays === 7 ? 0 : "preserveStartEnd"}
                                                    />

                                                    <YAxis
                                                        width={43}
                                                        tickFormatter={formatCompactNumber}
                                                        tick={{ fill: "#9692A2", fontSize: 11 }}
                                                        tickLine={false}
                                                        axisLine={false}
                                                        domain={[0, (dataMax) =>
                                                            Math.max(STEPS_GOAL * 1.15, dataMax * 1.1)
                                                        ]}
                                                    />

                                                    <Tooltip
                                                        content={<CustomTooltip />}
                                                        cursor={{
                                                            stroke: "#A3E635",
                                                            strokeDasharray: "4 4",
                                                        }}
                                                    />

                                                    <ReferenceLine
                                                        y={STEPS_GOAL}
                                                        stroke="#BEF264"
                                                        strokeWidth={1.8}
                                                        strokeDasharray="6 5"
                                                        label={{
                                                            value: "10K goal",
                                                            fill: "#BEF264",
                                                            fontSize: 10,
                                                            position: "insideTopRight",
                                                        }}
                                                    />

                                                    <Line
                                                        type="monotone"
                                                        dataKey="steps"
                                                        name="Steps"
                                                        stroke="#A3E635"
                                                        strokeWidth={2.7}
                                                        connectNulls={false}
                                                        dot={{
                                                            r: 3.5,
                                                            fill: "#BEF264",
                                                            stroke: "#191D16",
                                                            strokeWidth: 2,
                                                        }}
                                                        activeDot={{
                                                            r: 6,
                                                            fill: "#A3E635",
                                                            stroke: "#FFFFFF",
                                                            strokeWidth: 2,
                                                        }}
                                                        isAnimationActive
                                                    />
                                                </LineChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </>
                                )}
                            </div>

                            <p className="steps-modal-footnote">
                                Only days with recorded step counts are included in
                                the average. Missing records are shown as gaps.
                            </p>
                        </>
                    )}
                </div>
            </section>
        </div>
    );
}
