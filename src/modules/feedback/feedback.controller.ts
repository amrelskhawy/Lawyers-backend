import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { FeedbackService } from "./feedback.service.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { AuthRequest } from "../../core/middlewares/authMiddleware.js";

const feedbackService = new FeedbackService();

// ── Public (no auth) ────────────────────────────────────────────────────────

export const createFeedback = asyncHandler(async (req: Request, res: Response) => {
  const feedback = await feedbackService.create(req.body);
  res.status(201).json(new AppResponse(true, "FEEDBACK_SUBMITTED_SUCCESS", feedback));
});

export const listPublicFeedback = asyncHandler(async (req: Request, res: Response) => {
  const feedback = await feedbackService.listApproved();
  res.status(200).json(new AppResponse(true, "FEEDBACK_RETRIEVED_SUCCESS", feedback));
});

// ── Admin/Moderator ──────────────────────────────────────────────────────────

export const listFeedback = asyncHandler(async (req: Request, res: Response) => {
  const { data, meta } = await feedbackService.list(req.query as Record<string, unknown>);
  res.status(200).json(new AppResponse(true, "FEEDBACK_RETRIEVED_SUCCESS", data, 200, meta));
});

export const approveFeedback = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const feedback = await feedbackService.approve(id, req.user.id);
  res.status(200).json(new AppResponse(true, "FEEDBACK_APPROVED_SUCCESS", feedback));
});

export const rejectFeedback = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const feedback = await feedbackService.reject(id, req.user.id);
  res.status(200).json(new AppResponse(true, "FEEDBACK_REJECTED_SUCCESS", feedback));
});

export const deleteFeedback = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const result = await feedbackService.remove(id);
  res.status(200).json(new AppResponse(true, "FEEDBACK_DELETED_SUCCESS", result));
});

export const deleteMultipleFeedback = asyncHandler(async (req: Request, res: Response) => {
  const { ids } = req.body;
  const result = await feedbackService.removeMany(ids);
  res.status(200).json(new AppResponse(true, "FEEDBACK_DELETED_SUCCESS", result));
});
