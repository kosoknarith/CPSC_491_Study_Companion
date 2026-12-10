import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { createUserSupabaseClient } from "../config/supabase.js";
import { validateVisual } from "../visualValidator.js";

const router = Router();

const MAX_PROMPT_LENGTH = 2000;
const HISTORY_LIMIT = 15;

// SCRUM-249: Save a generated educational visual.
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { prompt, visual } = req.body ?? {};

    if (
      typeof prompt !== "string" ||
      !prompt.trim() ||
      prompt.trim().length > MAX_PROMPT_LENGTH
    ) {
      return res.status(400).json({
        error: "A valid visual prompt is required.",
      });
    }

    const validatedVisual = validateVisual(visual);

    if (!validatedVisual) {
      return res.status(400).json({
        error: "A valid generated visual is required.",
      });
    }

    const supabase = createUserSupabaseClient(
      req.accessToken
    );

    const { data, error } = await supabase
      .from("generated_visuals")
      .insert({
        user_id: req.user.id,
        prompt: prompt.trim(),
        visual_data: validatedVisual,
      })
      .select("id, created_at")
      .single();

    if (error || !data?.id) {
      return res.status(500).json({
        error: "Unable to save visual.",
      });
    }

    res.set("Cache-Control", "no-store");

    return res.status(201).json({
      id: data.id,
      createdAt: data.created_at,
      message: "Visual saved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// SCRUM-249: Retrieve the authenticated user's saved visuals.
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const supabase = createUserSupabaseClient(
      req.accessToken
    );

    const { data, error } = await supabase
      .from("generated_visuals")
      .select("id, prompt, visual_data, created_at")
      .eq("user_id", req.user.id)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT);

    if (error) {
      return res.status(500).json({
        error: "Unable to retrieve visuals.",
      });
    }

    const visuals = (data ?? []).map((row) => ({
      id: row.id,
      prompt: row.prompt,
      visual: validateVisual(row.visual_data),
      createdAt: row.created_at,
    }));

    if (visuals.some((item) => !item.visual)) {
      return res.status(500).json({
        error: "Saved visual data is invalid.",
      });
    }

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      visuals,
    });
  } catch (error) {
    next(error);
  }
});

export default router;