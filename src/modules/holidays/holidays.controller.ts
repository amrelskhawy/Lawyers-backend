import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { HolidaysService } from "./holidays.service.js";
import { AppResponse } from "../../core/utils/AppResponse.js";


const holidaysService = new HolidaysService();

export const createHoliday = asyncHandler(async (req: Request, res: Response) => {
    const { date, name, startTime, endTime, isFullDay, blocksBookings } = req.body;

    if (!date || !name) {
        throw new AppResponse(false, "HOLIDAY_DETAILS_MISSING", null, 400);
    }

    const holiday = await holidaysService.createHoliday({ date, name, startTime, endTime, isFullDay, blocksBookings });
    res.status(201).json(new AppResponse(true, "HOLIDAY_CREATED_SUCCESS", holiday));
});

export const getHolidaysInRange = asyncHandler(async (req: Request, res: Response) => {
    const { from, to } = req.query;

    if (!from || !to) {
        throw new AppResponse(false, "DATE_RANGE_REQUIRED", null, 400);
    }

    const holidays = await holidaysService.getHolidaysByRange(new Date(from as string), new Date(to as string));
    res.status(200).json(new AppResponse(true, "HOLIDAYS_RETRIEVED_FOR_RANGE", holidays));
});

export const getHolidays = asyncHandler(async (req: Request, res: Response) => {
    const { data, meta } = await holidaysService.listHolidays(req.query as Record<string, unknown>);
    res.status(200).json(new AppResponse(true, "HOLIDAYS_RETRIEVED", data, 200, meta));
});

export const deleteHoliday = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    await holidaysService.deleteHoliday(id as string);
    res.status(200).json(new AppResponse(true, "HOLIDAY_DELETED_SUCCESS"));
});

export const deleteMultipleHolidays = asyncHandler(async (req: Request, res: Response) => {
    const { ids } = req.body;
    const result = await holidaysService.deleteMultipleHolidays(ids);
    res.status(200).json(new AppResponse(true, "HOLIDAYS_DELETED_SUCCESS", result));
});

export const updateHoliday = asyncHandler(async (req: Request, res: Response) => {
    const holiday = await holidaysService.updateHoliday(String(req.params.id), req.body);
    res.status(200).json(new AppResponse(true, "HOLIDAY_UPDATED_SUCCESS", holiday));
});
