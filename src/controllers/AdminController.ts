import { Response } from "express";
class AdminController {
    protected sendResponse(res: Response, data: any, status: number = 200) {
        return res.status(status).json({ success: true, data });
    }
    protected sendError(res: Response, error: any, status: number = 500) {
        return res.status(status).json({ success: false, error: error.message || "Internal Server Error" });
    }
}

export default AdminController;