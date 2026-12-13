import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { BookingService } from "./bookings.service.js";
import { AvailabilityEngine } from "../availability/index.js";
import { AppResponse } from "../../core/utils/AppResponse.js";
import { AuthRequest } from "../../core/middlewares/authMiddleware.js";
import { BookingCalendarQuery } from './booking-calendar.query.js';


const bookingService = new BookingService();
const availabilityEngine = new AvailabilityEngine();

export const createBooking = asyncHandler(async (req: Request, res: Response) => {
    const booking = await bookingService.createBooking(req.body);
    res.status(201).json(new AppResponse(true, "BOOKING_CREATED_SUCCESS", booking));
});

export const getAvailability = asyncHandler(async (req: Request, res: Response) => {
    const { date, serviceDuration } = req.query;

    if (!date) {
        throw new AppResponse(false, "AVAILABILITY_DATE_REQUIRED", null, 400);
    }

    const dateObj = new Date(date as string);
    if (isNaN(dateObj.getTime())) {
        throw new AppResponse(false, "AVAILABILITY_DATE_INVALID", null, 400);
    }

    const duration = serviceDuration ? parseInt(serviceDuration as string) : 60;

    const slots = await availabilityEngine.getAvailableSlots(dateObj, duration);

    res.status(200).json(new AppResponse(true, "AVAILABLE_SLOTS_RETRIEVED", slots));
});

export const getMonthlyAvailabilityDays = asyncHandler(async (req: Request, res: Response) => {
    const { month, year } = req.query;

    if (!month || !year) {
        throw new AppResponse(false, "MONTH_YEAR_REQUIRED", null, 400);
    }

    const m = parseInt(month as string);
    const y = parseInt(year as string);

    if (isNaN(m) || isNaN(y) || m < 1 || m > 12) {
        throw new AppResponse(false, "INVALID_DATE_PARAMS", null, 400);
    }

    const availability = await availabilityEngine.getMonthlyAvailability(y, m);
    res.status(200).json(new AppResponse(true, "MONTHLY_AVAILABILITY_RETRIEVED", availability));
});

export const getDetailedDaySlots = asyncHandler(async (req: Request, res: Response) => {
    const { date, serviceDuration } = req.query;

    if (!date) {
        throw new AppResponse(false, "AVAILABILITY_DATE_REQUIRED", null, 400);
    }

    const dateObj = new Date(date as string);
    if (isNaN(dateObj.getTime())) {
        throw new AppResponse(false, "AVAILABILITY_DATE_INVALID", null, 400);
    }

    const duration = serviceDuration ? parseInt(serviceDuration as string) : 60;
    if (isNaN(duration) || duration <= 0) {
        throw new AppResponse(false, "INVALID_SERVICE_DURATION", null, 400);
    }

    const slots = await availabilityEngine.getDetailedDailySlots(dateObj, duration);

    res.status(200).json(new AppResponse(true, "DETAILED_DAY_SLOTS_RETRIEVED", slots));
});

export const getBookingMetadata = asyncHandler(async (req: Request, res: Response) => {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
        throw new AppResponse(false, "DATE_RANGE_REQUIRED", null, 400);
    }

    const metadata = await availabilityEngine.getBookingMetadata(startDate as string, endDate as string);
    res.status(200).json(new AppResponse(true, "BOOKING_METADATA_RETRIEVED", metadata));
});

export const getAllBookings = asyncHandler(async (req: Request, res: Response) => {
    const customerId = typeof req.query.customerId === "string" ? req.query.customerId : undefined;
    const query = BookingCalendarQuery.safeParse(req.query);
    if (!query.success) throw new AppResponse(false, 'VALIDATION_ERROR', query.error.format(), 400);
    const { from, to } = query.data;
    const bookings = await bookingService.getAllBookings(customerId, from && to ? { from, to } : undefined);
    res.status(200).json(new AppResponse(true, "ALL_BOOKINGS_RETRIEVED", bookings));
});

export const confirmBooking = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const booking = await bookingService.confirmBooking(id);
    res.status(200).json(new AppResponse(true, "BOOKING_CONFIRMED", booking));
});

export const completeBooking = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const booking = await bookingService.completeBooking(id);
    res.status(200).json(new AppResponse(true, "BOOKING_COMPLETED", booking));
});

export const cancelBooking = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const booking = await bookingService.cancelBooking(id);
    res.status(200).json(new AppResponse(true, "BOOKING_CANCELLED", booking));
});

export const createManualBooking = asyncHandler(async (req: AuthRequest, res: Response) => {
    const booking = await bookingService.createManualBooking(req.body, req.user.role);
    res.status(201).json(new AppResponse(true, "MANUAL_BOOKING_CREATED_SUCCESS", booking));
});

export const capturePayment = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const booking = await bookingService.captureManualPayment(id);
    res.status(200).json(new AppResponse(true, "PAYMENT_CAPTURED_SUCCESS", booking));
});
