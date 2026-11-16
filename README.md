# Ascend

**A unified self-improvement platform for fitness, habits, nutrition,
sleep, and personal health tracking.**

Ascend brings everyday wellness activities and longer-term progress into
one application. Instead of managing workouts, habits, nutrition, sleep,
and health measurements in separate places, users can organize and
review these areas through a shared dashboard.

> **Project status:** Ascend is actively developed. The sections below
> describe the product direction and functionality known to be present
> in the project. Some areas are more complete than others; planned or
> partially developed capabilities are identified rather than presented
> as finished features.

------------------------------------------------------------------------

## Table of Contents

-   [Overview](#overview)
-   [Core Modules](#core-modules)
-   [Technology Stack](#technology-stack)
-   [Architecture](#architecture)
-   [Repository Structure](#repository-structure)
-   [Getting Started](#getting-started)
-   [Environment Variables](#environment-variables)
-   [Database and Prisma](#database-and-prisma)
-   [API Overview](#api-overview)
-   [AI Features](#ai-features)
-   [Deployment](#deployment)
-   [Development Notes](#development-notes)
-   [Roadmap](#roadmap)

------------------------------------------------------------------------

## Overview

Ascend is designed around the idea that personal progress is connected.
A training plan can guide a workout; a workout can contribute to fitness
progress; daily habits, nutrition, sleep, hydration, and activity
provide additional context; and the Stats area helps users review
longer-term measurements.

The application is organized into focused modules while sharing data and
workflows where it makes sense.

### Product areas

-   Dashboard
-   Exercise Library
-   Training Plans and Weekly Schedule
-   Workout Tracking
-   Habit Tracking
-   Nutrition Tracking
-   Sleep Tracking
-   Water Tracking
-   Steps and Activity Tracking
-   Body Measurements
-   Stats and Biomarker Tracking

------------------------------------------------------------------------

## Core Modules

### Dashboard

The Dashboard acts as the central overview of daily activity and
personal progress. It brings together daily tracking areas such as
habits, workouts, water, steps, and weight.

The steps card supports daily step entry and a historical activity view.
The history view provides 7-, 14-, and 30-day ranges, a daily average,
goal-achievement count, best day, and a chart with a 10,000-step
reference line. Days without recorded entries are treated as missing
data rather than zero.

### Exercise Library

The Exercise Library provides a catalog of exercises that can be reused
when building training plans and recording workouts.

Known functionality includes:

-   Image-focused exercise cards.
-   Exercise categories and filtering.
-   Filtering by primary muscle, equipment, exercise type, and movement
    pattern.
-   Sorting exercises.
-   Custom exercise creation and editing.
-   Primary and secondary muscle selection.
-   Exercise metadata such as measurement type and equipment.
-   Exercise media/image support.

The library distinguishes a primary target muscle from secondary
assisting muscles.

### Training Plans and Weekly Schedule

Training Plans let users organize exercises into a weekly schedule.

The backend domain is organized around:

`TrainingPlan → PlanDay → PlanExercise`

Plan exercises can include targets such as:

-   Sets
-   Reps
-   Weight
-   Duration
-   Distance

The Weekly Plan Editor supports loading exercises from the Exercise
Library, adding and removing exercises, configuring rest days, editing
daily plans, validating exercise targets, and saving the plan.

A training plan represents intended activity; it is distinct from the
record of a workout actually performed.

### Workout Tracking

Workout tracking represents actual training activity rather than planned
targets.

The known data model follows:

`WorkoutSession → WorkoutExercise → WorkoutSet`

This structure supports recording sessions, exercises, and set-level
performance. The exact completion and progression workflows continue to
evolve.

### Habit Tracking

The Habits module supports creating habits and tracking daily
completion. The domain includes habit records and completion history,
with concepts such as:

-   Daily completion
-   Completion history
-   Current streak
-   Longest streak
-   Consistency insights

Historical completion data should be preserved when habits are edited or
removed.

### Nutrition Tracking

Nutrition tracking records food/nutrition entries and nutrient intake.

The data model separates:

-   Nutrition entries
-   Nutrient definitions
-   Nutrient intake records

The nutrient catalog is separate from the biomarker catalog. Dietary
intake of a nutrient (for example, vitamin D from food) is not the same
measurement as a blood biomarker result.

An AI-assisted nutrition chat experience using Gemini is also part of
the project.

### Sleep Tracking

Sleep is one of Ascend's lifestyle-tracking areas. The module is part of
the application; its detailed implementation and available history
capabilities may evolve as development continues.

### Water Tracking

Water tracking supports daily hydration tracking and contributes to the
Dashboard's daily overview.

### Steps and Activity Tracking

Steps tracking supports daily step counts. Historical step entries can
be retrieved for a selected number of days and visualized against a
10,000-step daily goal.

### Body Measurements

Body measurements include weight and other body measurements such as
body fat and waist circumference.

Known data models include `WeightEntry` and `BodyMeasurement`.
Historical measurements are intended to remain date-aware so progress
can be reviewed over time.

### Stats and Biomarkers

Stats brings together body measurements, fitness-related metrics, and
laboratory biomarker results.

The Stats experience is organized around:

1.  Overview
2.  Biomarkers
3.  Log
4.  History

The biomarker catalog is grouped into eight categories:

1.  Body Composition
2.  Cardiovascular & Fitness
3.  Metabolic Health
4.  Lipid Profile
5.  Liver Health
6.  Kidney Health
7.  Blood Health
8.  Hormones & Nutrition

Examples represented in the catalog include weight, body fat, VO2 max,
resting heart rate, HbA1c, fasting glucose, LDL, HDL, triglycerides,
ApoB, AST, ALT, creatinine, eGFR, hemoglobin, TSH, vitamin D, vitamin
B12, and ferritin.

A biomarker definition is separate from an actual measured result.
Results can preserve their own measurement date, unit, reference range,
laboratory flag, source, and notes.

**Important:** Biomarker categories organize measurements; they are not
diagnoses. Reference ranges are tied to individual results and should
not be treated as universal clinical thresholds.

------------------------------------------------------------------------

## Technology Stack

### Frontend

-   React
-   JavaScript
-   Vite
-   React Hooks
-   CSS
-   Recharts
-   Lucide React
-   Capacitor (mobile application integration)

### Backend

-   Node.js
-   Express.js
-   JavaScript / ECMAScript modules
-   Prisma ORM
-   PostgreSQL
-   Neon (hosted PostgreSQL)

### AI and file handling

-   Google Gemini API
-   `@google/genai`
-   Multer for uploads
-   Cloudinary for media storage

### Supporting services

-   Redis (`ioredis`) for Redis-backed functionality

The exact dependency versions are maintained in the
`frontend/package.json` and `backend/package.json` files.

------------------------------------------------------------------------

## Architecture

Ascend uses a separate frontend and backend within one repository.

``` text
Browser / Mobile Web
        |
        v
React + Vite Frontend
        |
        | HTTP API requests
        v
Express Backend
        |
        +---- Prisma ORM ---- PostgreSQL (Neon)
        |
        +---- Google Gemini API
        |
        +---- Cloudinary (media)
        |
        +---- Redis (Redis-backed functionality)
```

### Engineering principles

The project follows these development principles:

-   Keep UI components focused and maintainable.
-   Separate presentation from business logic where appropriate.
-   Centralize frontend API configuration.
-   Reuse components when reuse improves consistency.
-   Validate input on the backend as well as the frontend.
-   Preserve relationships and historical records.
-   Handle loading, success, empty, and error states.
-   Avoid duplicate business logic and unnecessary abstractions.
-   Keep planned workouts distinct from completed workout records.
-   Keep dietary nutrient intake distinct from measured biomarkers.

------------------------------------------------------------------------

## Repository Structure

The repository is organized as a frontend/backend monorepo:

``` text
ascend/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma
│   ├── routes/
│   ├── middleware/
│   ├── services/
│   ├── utils/
│   ├── generated/
│   │   └── prisma/          # Generated Prisma Client; not committed
│   ├── prisma.js
│   ├── prisma7.config.ts
│   ├── server.js
│   ├── package.json
│   └── .env                 # Local secrets; not committed
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── config/
│   │   │   └── api.js
│   │   ├── ...
│   ├── public/
│   ├── package.json
│   └── .env                 # Local frontend environment; not committed
│
└── README.md
```

This is a high-level guide. Individual module folders and filenames may
change as the application evolves.

------------------------------------------------------------------------

## Getting Started

### Prerequisites

Install the following before running Ascend locally:

-   Node.js (use a version compatible with the project's installed
    dependencies)
-   npm
-   PostgreSQL database access (the deployed project uses Neon)
-   Git

Optional services/features may also require Redis, Gemini, and
Cloudinary credentials.

### 1. Clone the repository

``` bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd ascend
```

### 2. Install frontend dependencies

``` bash
cd frontend
npm install
```

### 3. Install backend dependencies

Open another terminal:

``` bash
cd backend
npm install
```

### 4. Configure environment variables

Create a `.env` file in `backend/` and configure the required backend
values. See [Environment Variables](#environment-variables).

For local frontend development, the API configuration falls back to:

``` text
http://localhost:5000/api
```

The frontend's shared API configuration is located at:

``` text
frontend/src/config/api.js
```

The production API base URL is supplied through `VITE_API_BASE_URL`.

### 5. Generate Prisma Client

From the `backend/` directory, run the project's local Prisma
executable:

``` powershell
.\node_modules\.bin\prisma.cmd generate --config prisma7.config.ts
```

If you are setting up a database from migrations, review the existing
migration history and project setup before applying migrations. Do not
use schema-push or destructive database commands against a database
containing data unless you understand the consequences.

### 6. Start the backend

From `backend/`:

``` bash
npm run dev
```

The local backend normally uses port `5000`, unless the `PORT`
environment variable specifies another port.

### 7. Start the frontend

From `frontend/`:

``` bash
npm run dev
```

Vite prints the local development URL in the terminal (commonly
`http://localhost:5173`).

------------------------------------------------------------------------

## Environment Variables

Environment variable names can change as integrations evolve. Check the
current backend source and deployment configuration before assuming
every variable is required.

### Frontend

  Variable              Purpose
  --------------------- ------------------------------------------------
  `VITE_API_BASE_URL`   Base URL for the backend API, including `/api`

Local development can use the fallback in `frontend/src/config/api.js`.
For deployment, set the variable to the deployed backend API base URL,
for example:

``` env
VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api
```

Variables prefixed with `VITE_` are embedded into client-side code. Do
not put secrets in frontend environment variables.

### Backend

  -----------------------------------------------------------------------
  Variable                            Purpose
  ----------------------------------- -----------------------------------
  `PORT`                              Port used by the Express server;
                                      hosting platforms may provide this
                                      automatically

  `DATABASE_URL`                      PostgreSQL connection string

  `REDIS_URL`                         Redis connection URL

  `GEMINI_API_KEY`                    Google Gemini API key

  Cloudinary credentials              Required for configured Cloudinary
                                      media operations
  -----------------------------------------------------------------------

Use the exact Cloudinary variable names expected by the current backend
configuration. Never commit `.env` files, database URLs, API keys, or
other credentials.

------------------------------------------------------------------------

## Database and Prisma

Ascend uses Prisma ORM with PostgreSQL.

Known domain models include:

``` text
Exercise
TrainingPlan
PlanDay
PlanExercise

WorkoutSession
WorkoutExercise
WorkoutSet

Habit
HabitCompletion

WeightEntry
BodyMeasurement

WaterIntake
StepEntry

NutritionEntry
Nutrient
NutrientIntake

Biomarker
BiomarkerResult
```

This list is not guaranteed to be exhaustive. The current source of
truth is `backend/prisma/schema.prisma`.

The Prisma generator and datasource configuration are maintained in the
backend project. The project uses a Prisma configuration file
(`prisma7.config.ts`) for schema and datasource configuration.

### Data integrity conventions

-   Preserve historical records where they are meaningful.
-   Validate dates and numeric values.
-   Do not store missing measurements as zero.
-   Preserve units and measurement dates.
-   Preserve lab-provided reference ranges and flags.
-   Avoid duplicating existing domain models.
-   Review relations and deletion behaviour before changing schema
    models.

------------------------------------------------------------------------

## API Overview

The backend exposes REST endpoints under the `/api` prefix. The
following are known routes and route groups; consult the current backend
route files for the full and up-to-date contract.

### Stats and biomarkers

``` text
GET    /api/biomarkers/categories
GET    /api/biomarkers/latest
GET    /api/biomarkers
POST   /api/biomarkers/:biomarkerId/results
GET    /api/biomarkers/:biomarkerId/results
PUT    /api/biomarkers/results/:resultId
DELETE /api/biomarkers/results/:resultId

POST   /api/stats/body
GET    /api/stats/body
GET    /api/stats/body/history
GET    /api/stats/overview
POST   /api/stats/reports/analyze
```

### Steps

``` text
GET  /api/steps?date=YYYY-MM-DD
POST /api/steps
GET  /api/steps/history?days=7&endDate=YYYY-MM-DD
```

The history endpoint accepts a day range and an optional calendar end
date. It returns recorded entries for that inclusive period; the
frontend can represent days without records as gaps.

### Other modules

The backend also contains routes for the Exercise Library, Training
Plans, Habits, Nutrition, Workouts, Sleep, Water, and related
application functionality. Refer to the corresponding files under
`backend/routes/` for exact paths, request bodies, validation rules, and
response shapes.

------------------------------------------------------------------------

## AI Features

### Nutrition assistant

Ascend includes an AI nutrition chat experience powered by the Google
Gemini integration.

### Medical report analysis

The Stats module includes an AI-assisted PDF report analysis workflow.

The intended flow is:

1.  The user selects a PDF report.
2.  The backend validates the uploaded file.
3.  The PDF is sent to Gemini for extraction.
4.  Extracted measurements are matched against the biomarker catalog.
5.  The user reviews and edits the proposed results.
6.  The user explicitly confirms which results should be saved.

The report extraction workflow uses in-memory upload handling and
validates PDF characteristics, including the file signature. The
configured upload limit is 10 MB.

**Extracted medical measurements are not automatically saved.** User
review and confirmation are required. Unmatched extracted items are
presented separately for review.

------------------------------------------------------------------------

## Deployment

The current deployment architecture is:

-   **Frontend:** Vercel
-   **Backend:** Render
-   **Database:** Neon PostgreSQL

``` text
User
 |
 v
Vercel (React + Vite)
 |
 | VITE_API_BASE_URL
 v
Render (Express API)
 |
 +---- Neon PostgreSQL
 +---- Gemini API
 +---- Cloudinary
 +---- Redis
```

### Vercel frontend

Configure the Vercel project with:

  Setting            Value
  ------------------ -----------------
  Root Directory     `frontend`
  Framework Preset   Vite
  Build Command      `npm run build`
  Output Directory   `dist`

Set the environment variable:

``` env
VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api
```

Vite environment variables are applied at build time. Redeploy after
changing them.

### Render backend

Configure the Render service with:

  ------------------------------------------------------------------------------------------------
  Setting                             Value
  ----------------------------------- ------------------------------------------------------------
  Root Directory                      `backend`

  Build Command                       `npm ci && npx prisma generate --config prisma7.config.ts`

  Start Command                       `npm start`
  ------------------------------------------------------------------------------------------------

Set the backend environment variables in Render's dashboard. Do not
commit production secrets to the repository.

### Production checks

After deployment:

-   Verify the backend health endpoint if configured.
-   Verify that the frontend uses the Render API URL rather than
    localhost.
-   Test API requests from the deployed frontend.
-   Confirm CORS allows the deployed frontend origin.
-   Check Render logs for backend and database errors.
-   Verify file uploads and AI integrations using appropriately sized
    test files.
-   Rebuild/redeploy the frontend after changing Vite environment
    variables.

A free hosting tier may spin down an inactive backend, so the first
request after inactivity can take longer.

------------------------------------------------------------------------

## Development Notes

### API configuration

Frontend API requests should use the shared configuration:

``` js
import API_BASE_URL from "../config/api";
```

Adjust the relative import path based on the component's location.

Avoid hardcoding `localhost` URLs in individual feature components. The
shared configuration should be the single place that determines the API
base URL.

### Prisma commands on Windows

Use the local Prisma executable from the backend directory:

``` powershell
.\node_modules\.bin\prisma.cmd generate --config prisma7.config.ts
```

Use the project's configured Prisma CLI and schema workflow when
creating or applying migrations.

### Upload handling

Medical PDF uploads and image/video uploads use different validation and
processing paths. Keep their middleware and validation responsibilities
separate.

### Medical and health data

Health-related measurements should be handled carefully:

-   Preserve source and measurement date.
-   Preserve the unit and supplied reference range.
-   Do not invent missing data.
-   Do not infer a diagnosis from a category or isolated result.
-   Require user confirmation before saving AI-extracted measurements.

------------------------------------------------------------------------

## Roadmap

The following are development directions, not a guarantee that every
item is already implemented.

### Exercise Library

-   Improve exercise metadata and image coverage.
-   Continue refining custom exercise management.
-   Review temporary seed records and their dependencies before cleanup.

### Training Plans and Workouts

-   Improve the connection between planned training days and completed
    sessions.
-   Expand workout history and performance progression.
-   Continue improving actual set-level performance recording.

### Habits

-   Expand history and consistency insights.
-   Preserve completion history through edits and other lifecycle
    operations.

### Nutrition and Sleep

-   Improve daily nutrient summaries.
-   Continue refining nutrition insights and AI chat.
-   Review and improve sleep history and trends.

### Water and Activity

-   Improve daily tracking summaries and historical views.
-   Continue integrating water and steps into the Dashboard.

### Stats

-   Continue improving biomarker details and history.
-   Expand trend visualizations and result management.
-   Improve medical report extraction and review workflows.

### Production readiness

-   Review authentication and user-level data ownership.
-   Enforce backend authorization and validation.
-   Review CORS and upload security.
-   Improve error handling, observability, and API performance.
-   Verify database integrity and privacy protections.

------------------------------------------------------------------------

## Contributing

Ascend is an actively developed project. Before making changes:

1.  Inspect the existing implementation and database schema.
2.  Understand how the affected module interacts with the rest of the
    application.
3.  Preserve existing behaviour unless a change is intentional.
4.  Validate inputs on the backend.
5.  Include loading, empty, success, and error states where appropriate.
6.  Test the affected feature locally before deploying.

------------------------------------------------------------------------

## License

No license has been specified in this repository yet. Unless a license
is added, the project should not be assumed to grant permissions for
reuse, modification, or redistribution.
