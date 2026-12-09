// ==========================================
// STRENGTH ESTIMATION CONSTANTS
// ==========================================

export const ONE_REP_MAX_METHODS = Object.freeze({
    EPLEY: "EPLEY",
    BRZYCKI: "BRZYCKI",
    LOMBARDI: "LOMBARDI",
    OCONNER: "OCONNER",
});

export const MAX_ESTIMATION_REPS = 15;

export const DEFAULT_ESTIMATION_METHOD =
    ONE_REP_MAX_METHODS.EPLEY;

// ==========================================
// INPUT VALIDATION
// ==========================================

function isValidInput(weightKg, reps) {
    return (
        Number.isFinite(weightKg) &&
        weightKg > 0 &&
        Number.isInteger(reps) &&
        reps >= 1 &&
        reps <= MAX_ESTIMATION_REPS
    );
}

function validateMethod(method) {
    if (
        !Object.values(ONE_REP_MAX_METHODS).includes(method)
    ) {
        throw new Error(
            `Unsupported 1RM estimation method: ${method}`
        );
    }
}

// ==========================================
// ESTIMATION FORMULAS
// ==========================================

// Epley formula
function epley(weightKg, reps) {
    return weightKg * (1 + reps / 30);
}

// Brzycki formula
function brzycki(weightKg, reps) {
    return (weightKg * 36) / (37 - reps);
}

// Lombardi formula
function lombardi(weightKg, reps) {
    return weightKg * Math.pow(reps, 0.1);
}

// O'Conner formula
function oconner(weightKg, reps) {
    return weightKg * (1 + 0.025 * reps);
}

// ==========================================
// ESTIMATE ONE-REP MAX
// ==========================================

export function estimateOneRepMax(
    weightKg,
    reps,
    method = DEFAULT_ESTIMATION_METHOD
) {
    validateMethod(method);

    if (!isValidInput(weightKg, reps)) {
        return null;
    }

    // A single performed repetition requires
    // no upward extrapolation.

    if (reps === 1) {
        return weightKg;
    }

    let estimate;

    switch (method) {
        case ONE_REP_MAX_METHODS.EPLEY:
            estimate = epley(weightKg, reps);
            break;

        case ONE_REP_MAX_METHODS.BRZYCKI:
            estimate = brzycki(weightKg, reps);
            break;

        case ONE_REP_MAX_METHODS.LOMBARDI:
            estimate = lombardi(weightKg, reps);
            break;

        case ONE_REP_MAX_METHODS.OCONNER:
            estimate = oconner(weightKg, reps);
            break;
    }

    return Number.isFinite(estimate)
        ? estimate
        : null;
}

// ==========================================
// BEST ESTIMATED ONE-REP MAX
// ==========================================

// Calculates the estimated 1RM for every
// eligible performed set and returns the best.

export function getBestEstimatedOneRepMax(
    sets,
    method = DEFAULT_ESTIMATION_METHOD
) {
    validateMethod(method);

    let best = null;

    for (const set of sets ?? []) {
        if (set?.isCompleted !== true) {
            continue;
        }

        const estimatedOneRepMaxKg =
            estimateOneRepMax(
                set.weightKg,
                set.reps,
                method
            );

        if (estimatedOneRepMaxKg === null) {
            continue;
        }

        if (
            best === null ||
            estimatedOneRepMaxKg >
                best.estimatedOneRepMaxKg
        ) {
            best = {
                estimatedOneRepMaxKg,

                weightKg: set.weightKg,

                reps: set.reps,

                setNumber: set.setNumber,

                setId: set.id ?? null,

                method,

                isSingleRep: set.reps === 1,
            };
        }
    }

    return best;
}