
import { Router } from "express";
import prisma from "../prisma.js";

const router = Router();

function parseEntryDate(date) {
  if (typeof date !== "string") return null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }

  const parsedDate = new Date(`${date}T00:00:00.000Z`);

  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    return null;
  }

  return parsedDate;
}

// GET /api/steps?date=YYYY-MM-DD
router.get("/", async (req, res) => {
  console.log("GET /api/steps called");

  try {
    const entryDate = parseEntryDate(req.query.date);

    if (!entryDate) {
      return res.status(400).json({
        message: "A valid date in YYYY-MM-DD format is required.",
      });
    }

    const entry = await prisma.stepEntry.findUnique({
      where: { entryDate },
    });

    return res.status(200).json({ entry });
  } catch (error) {
    console.error("Get steps error:", error);
    console.error(error.stack);

    return res.status(500).json({
      message: "Could not retrieve step count.",
    });
  }
});

// POST /api/steps
router.post("/", async (req, res) => {
  console.log("POST /api/steps called");

  try {
    const { steps, date } = req.body;
    const entryDate = parseEntryDate(date);

    if (!entryDate) {
      return res.status(400).json({
        message: "A valid date in YYYY-MM-DD format is required.",
      });
    }

    if (
      !Number.isSafeInteger(steps) ||
      steps < 0 ||
      steps > 2147483647
    ) {
      return res.status(400).json({
        message: "Steps must be a valid non-negative whole number.",
      });
    }

    const entry = await prisma.stepEntry.upsert({
      where: { entryDate },
      update: { steps },
      create: { steps, entryDate },
    });

    return res.status(200).json({
      message: "Step count saved successfully.",
      entry,
    });
  } catch (error) {
    console.error("Save steps error:", error);

    return res.status(500).json({
      message: "Could not save step count.",
    });
  }
});


// GET /api/steps/history?days=7&endDate=YYYY-MM-DD
router.get("/history", async (req, res) => {
  try {
    const days = Number(req.query.days);

    if (
      !Number.isSafeInteger(days) ||
      days < 1 ||
      days > 365
    ) {
      return res.status(400).json({
        message: "Days must be a whole number between 1 and 365.",
      });
    }

    // Use the supplied local calendar date when available.
    // Otherwise, fall back to today's UTC date.
    const endDateString =
      req.query.endDate ||
      new Date().toISOString().slice(0, 10);

    const endDate = parseEntryDate(endDateString);

    if (!endDate) {
      return res.status(400).json({
        message: "A valid endDate in YYYY-MM-DD format is required.",
      });
    }

    // Inclusive range: today + previous (days - 1) days.
    const startDate = new Date(endDate);
    startDate.setUTCDate(startDate.getUTCDate() - (days - 1));

    const entries = await prisma.stepEntry.findMany({
      where: {
        entryDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: {
        entryDate: "asc",
      },
    });

    return res.status(200).json({
      entries,
      days,
      startDate: startDate.toISOString().slice(0, 10),
      endDate: endDate.toISOString().slice(0, 10),
    });
  } catch (error) {
    console.error("Get steps history error:", error);

    return res.status(500).json({
      message: "Could not retrieve steps history.",
    });
  }
});


export default router;
