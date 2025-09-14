import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";
import { TNote } from "../../types";
import { ShareNoteMessage } from "../../mail/shareNoteMessage";
import { NotePermission, NoteStatus } from "../../enums/noteEnum";
import { not } from "joi";
import GlobalSocketServer from "../../socket/GlobalSocketServer";
import { ReminderFrequency } from "../../enums/noteEnum";
import { isBefore, parseISO, set } from "date-fns";

class NoteController extends AdminController {
    public store = async (req: Request, res: Response) => {
        try {
        const data: TNote = req.body;

        const createdNote = await prisma.notes.create({
            data: {
            title: data.title,
            content: data.content,
            color: data.color,
            user_id: data.user_id,
            domain: data.domain,
            },
        });

        if (!createdNote) {
            this.sendError(res, { message: "Failed to create note." }, 500);
            return;
        }

        //create record in note_sharing for owner
        const newNote = await prisma.note_Sharing.create({
            data: {
            note_id: createdNote.id,
            user_id: data.user_id,
            domain: data.domain,
            is_owner: true,
            permission: NotePermission.ADMIN,
            },
        });

        this.sendResponse(
            res,
            {
            message: "Note created successfully.",
            },
            201
        );
        } catch (err) {
        this.sendError(res, err);
        }
    };

    public index = async (req: Request, res: Response) => {
        try {
        const user_id = Number(req.params.id);

        // Check user exists
        const user = await prisma.users.findUnique({
            where: { id: user_id },
        });

        if (!user) {
            this.sendError(res, { message: "User not found." }, 404);
            return;
        }

        // Fetch all notes for this user (owned or shared)
        const notes = await prisma.note_Sharing.findMany({
            where: {
            user_id: user_id,
            },
            include: {
            note: {
                select: {
                id: true,
                title: true,
                content: true,
                color: true,
                last_edited_at: true,
                user: {
                    select: { id: true, email: true, name: true, avatar_url: true },
                },
                // Include all sharing records for this note to get collaborators
                note_sharing: {
                    select: {
                    user_id: true,
                    permission: true,
                    is_owner: true,
                    shared_with_user: {
                        select: {
                        id: true,
                        email: true,
                        name: true,
                        avatar_url: true,
                        },
                    },
                    },
                },
                },
            },
            },
        }); // Format response
        const formattedNotes = notes.map((userNote) => ({
            id: userNote.id,
            note_id: userNote.note?.id,
            title: userNote.note?.title,
            content: userNote.note?.content,
            color: userNote.note?.color,
            last_edited_at: userNote.note?.last_edited_at,
            remind_date: userNote.remind_date,
            remind_time: userNote.remind_time,
            repeat: userNote.repeat,
            status: userNote.status,
            is_pinned: userNote.is_pinned,
            is_owner: userNote.is_owner,
            permission: userNote.permission,
            shared_by: userNote.is_owner ? null : userNote.note?.user,
            collaborators:
            userNote.note?.note_sharing
                ?.map((sharing) => ({
                id: sharing.shared_with_user?.id,
                email: sharing.shared_with_user?.email,
                name: sharing.shared_with_user?.name,
                avatar_url: sharing.shared_with_user?.avatar_url,
                permission: sharing.permission,
                is_owner: sharing.is_owner,
                }))
                .sort((a, b) => (b.is_owner ? 1 : 0) - (a.is_owner ? 1 : 0)) || [],
        }));

        this.sendResponse(res, { notes: formattedNotes });
        } catch (err) {
        this.sendError(res, err);
        }
    };

    public update = async (req: Request, res: Response) => {
        try {
        const noteSharingId = Number(req.params.id);

        const noteSharing = await prisma.note_Sharing.findUnique({
            where: { id: noteSharingId },
        });
        if (!noteSharing) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }

        const user = await prisma.users.findFirst({
            where: { domain: noteSharing.domain },
        });
        if (!user) {
            this.sendError(res, { message: "User not found." }, 404);
            return;
        }

        //check user auth with note_sharing to view permission

        const { title, color, content} = req.body;
        await prisma.notes.update({
            where: { id: noteSharing.note_id },
            data: {
            title: title,
            content: content,
            color: color,
            updatedAt: new Date(),
            },
        });

        // Emit real-time update to all users sharing this note
        const allCollaborators = await prisma.note_Sharing.findMany({
            where: { note_id: noteSharing.note_id },
            include: {
            shared_with_user: {
                select: { email: true },
            },
            },
        });

        // Notify all collaborators about the note update
        allCollaborators.forEach((collaborator) => {
            if (collaborator.shared_with_user) {
            const socketId = GlobalSocketServer.getConnectedSocketByEmail(
                collaborator.shared_with_user.email
            );
            if (socketId) {
                GlobalSocketServer.getIO().to(socketId).emit("noteUpdated", {
                note_id: noteSharing.note_id,
                updated_by: user.email,
                domain: user.domain,
                });
            }
            }
        });

        this.sendResponse(res, {
            message: "Note updated successfully.",
            status: 200,
        });
        } catch (err) {
        this.sendError(res, err);
        }
    };

    public delete = async (req: Request, res: Response) => {
        try {
        const noteSharingId = Number(req.params.id);
        const noteSharing = await prisma.note_Sharing.findUnique({
            where: { id: noteSharingId },
        });
        if (!noteSharing) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }

        const userId = (req as any).userId;

        const user = await prisma.users.findUnique({
            where: { id: userId },
        });

        if (!user) {
            this.sendError(res, { message: "User not found." }, 404);
            return;
        }

        if (noteSharing.user_id !== userId) {
            this.sendError(
            res,
            { message: "You are not authorized to delete this note." },
            403
            );
            return;
        }

        if (
            !noteSharing.is_owner &&
            noteSharing.permission !== NotePermission.ADMIN
        ) {
            await prisma.note_Sharing.delete({
            where: { id: noteSharingId },
            });

            const socketId = GlobalSocketServer.getConnectedSocketByEmail(
            user.email
            );
            if (socketId) {
            // Notify remaining users that user C was removed
            GlobalSocketServer.getIO().emit("noteShared", {
                note_id: noteSharing.note_id,
                removed_user: user.email,
                domain: user.domain,
            });
            }
            this.sendResponse(res, {
            message: "Note deleted successfully.",
            });
            return;
        }

        //allow only user who create it
        await prisma.note_Sharing.deleteMany({
            where: { note_id: noteSharing.note_id },
        });

        await prisma.notes.delete({
            where: { id: noteSharing.note_id },
        });

        const socketId = GlobalSocketServer.getConnectedSocketByEmail(user.email);
        if (socketId) {
            // Notify all users who shared this note
            GlobalSocketServer.getIO().emit("noteShared", {
            note_id: noteSharingId,
            shared_by: user.email,
            domain: user.domain,
            });
        }

        this.sendResponse(res, {
            message: "Note deleted successfully.",
        });
        } catch (err) {
        this.sendError(res, err);
        }
    };

    public toggleDelete = async (req: Request, res: Response) => {
        try {
        const noteSharingId = Number(req.params.id);
        const noteSharing = await prisma.note_Sharing.findUnique({
            where: { id: noteSharingId },
        });
        if (!noteSharing) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }

        await prisma.note_Sharing.update({
            where: { id: noteSharingId },
            data: {
            status:
                (noteSharing.status as NoteStatus) === NoteStatus.ACTIVED
                ? NoteStatus.TRASHED
                : NoteStatus.ACTIVED,
            },
        });

        const message = (noteSharing.status as NoteStatus) === NoteStatus.ACTIVED
            ? "Note moved to trash successfully."
            : "Note restored successfully.";

        this.sendResponse(res, {
            message: message,
        });
        } catch (error) {
        this.sendError(res, error);
        }
    };

    public toggleArchive = async (req: Request, res: Response) => {
        try {
        const noteSharingId = Number(req.params.id);
        const noteSharing = await prisma.note_Sharing.findUnique({
            where: { id: noteSharingId },
        });
        if (!noteSharing) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }

        const message = (noteSharing.status as NoteStatus) === NoteStatus.ACTIVED
            ? "Note archived successfully."
            : "Note unarchived successfully.";

        await prisma.note_Sharing.update({
            where: { id: noteSharingId },
            data: {
            status:
                (noteSharing.status as NoteStatus) === NoteStatus.ACTIVED
                ? NoteStatus.ARCHIVED
                : NoteStatus.ACTIVED,
            },
        });

        this.sendResponse(res, {
            message: message,
        });
        } catch (error) {
        this.sendError(res, error);
        }
    };

    public togglePin = async (req: Request, res: Response) => {
        try {
        const noteSharingId = Number(req.params.id);
        const noteSharing = await prisma.note_Sharing.findUnique({
            where: { id: noteSharingId },
        });
        if (!noteSharing) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }

        const message = (noteSharing.is_pinned)
            ? "Note unpinned successfully."
            : "Note pinned successfully.";

        await prisma.note_Sharing.update({
            where: { id: noteSharingId },
            data: {
            is_pinned: !noteSharing.is_pinned,
            },
        });

        this.sendResponse(res, {
            message: message,
        });
        } catch (error) {
        this.sendError(res, error);
        }
    };

    // Share note with another user
    public shareNote = async (req: Request, res: Response) => {
        try {
        const noteSharingId = Number(req.params.id);
        const { to, senderId } = req.body;
        const noteSharing = await prisma.note_Sharing.findUnique({
            where: { id: noteSharingId },
        });
        if (!noteSharing) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }

        if (senderId !== noteSharing.user_id) {
            this.sendError(
            res,
            { message: "You can only share your own notes." },
            403
            );
            return;
        }

        const user = await prisma.users.findUnique({
            where: { id: senderId },
        });
        if (!user) {
            this.sendError(res, { message: "User not found." }, 404);
            return;
        }

        // check if the user to share with exists
        const recipient = await prisma.users.findUnique({
            where: { email: to },
        });
        if (!recipient) {
            this.sendError(
            res,
            { message: "This user does not exist in the system." },
            404
            );
            return;
        }

        // check if the note is already shared with this user
        const existingShare = await prisma.note_Sharing.findFirst({
            where: {
            note_id: noteSharing.note_id,
            user_id: recipient.id,
            },
        });
        if (existingShare) {
            this.sendError(
            res,
            { message: "Note already shared with this user." },
            400
            );
            return;
        }

        //check note
        const note = await prisma.notes.findUnique({
            where: { id: noteSharing.note_id },
        });

        // Send email notification
        if (!note) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }
        await ShareNoteMessage(to, user.name, note.title);
        const socketId = GlobalSocketServer.getConnectedSocketByEmail(
            recipient.email
        );
        if (socketId) {
            GlobalSocketServer.getIO()
            .to(socketId)
            .emit("notification", {
                message: `Note "${note.title}" has been shared with you.`,
                timestamp: new Date(),
            });

            // Notify all users who shared this note
            GlobalSocketServer.getIO().emit("noteShared", {
            note_id: note.id,
            shared_by: user.email,
            domain: user.domain,
            });

            await prisma.notifications.create({
            data: {
                domain: recipient.domain,
                user_id: recipient.id,
                email: recipient.email,
                message: `Note "${note.title}" has been shared with you.`,
                createdAt: new Date(),
                updatedAt: new Date(),
            },
            });
        }

        await prisma.note_Sharing.create({
            data: {
            note_id: note.id,
            user_id: recipient.id,
            domain: recipient.domain,
            },
        });
        this.sendResponse(res, {
            message: "Note shared successfully.",
        });
        } catch (error) {
        this.sendError(res, error);
        }
    };

    public removeCollaborator = async (req: Request, res: Response) => {
        try {
        const noteId = Number(req.params.id);
        const authId = (req as any).userId;
        const userId = Number(req.body.userId);

        const note = await prisma.notes.findUnique({
            where: { id: noteId },
        });

        if (!note) {
            this.sendError(res, { message: "Note not found." }, 404);
            return;
        }

        // Find the collaborator to be removed
        const collaboratorRecord = await prisma.note_Sharing.findFirst({
            where: { note_id: noteId, user_id: userId },
        });

        if (!collaboratorRecord) {
            this.sendError(res, { message: "Collaborator not found." }, 404);
            return;
        }

        const user = await prisma.users.findFirst({
            where: { domain: collaboratorRecord.domain },
        });

        if (!user) {
            this.sendError(res, { message: "User not found." }, 404);
            return;
        }

        // Check if the authenticated user has permission to remove collaborators
        const authUserRecord = await prisma.note_Sharing.findFirst({
            where: { note_id: noteId, user_id: authId },
        });

        if (!authUserRecord) {
            this.sendError(res, { message: "Authenticated user not found." }, 404);
            return;
        }

        // Only owners or admins can remove collaborators
        if (
            !authUserRecord.is_owner &&
            authUserRecord.permission !== NotePermission.ADMIN
        ) {
            this.sendError(
            res,
            { message: "You don't have permission to remove this collaborator." },
            403
            );
            return;
        }

        // Prevent removing the owner
        if (collaboratorRecord.is_owner) {
            this.sendError(
            res,
            { message: "Cannot remove the owner of the note." },
            400
            );
            return;
        }

        // Remove the collaborator
        await prisma.note_Sharing.delete({
            where: { id: collaboratorRecord.id },
        });
        const socketId = GlobalSocketServer.getConnectedSocketByEmail(user.email);
        if (socketId) {
            GlobalSocketServer.getIO()
            .to(socketId)
            .emit("notification", {
                message: `Note "${note.title}" has been removed from you.`,
                timestamp: new Date(),
            });
            // Notify all users who shared this note
            GlobalSocketServer.getIO().emit("noteShared", {
            note_id: note.id,
            shared_by: user.email,
            domain: user.domain,
            });
        }

        this.sendResponse(res, {
            message: "Collaborator removed successfully.",
        });
        } catch (error) {
        this.sendError(res, error);
        }
    };

    public updateOrCreateReminder = async (req: Request, res: Response) => {
        const noteSharingId = Number(req.params.id);

        const noteSharing = await prisma.note_Sharing.findUnique({
        where: { id: noteSharingId },
        });
        if (!noteSharing) {
        this.sendError(res, { message: "Note not found." }, 404);
        return;
        }

        const user = await prisma.users.findFirst({
        where: { domain: noteSharing.domain },
        });
        if (!user) {
        this.sendError(res, { message: "User not found." }, 404);
        return;
        }
        const { reminder_date, reminder_time, repeat } = req.body;

        // 🕒 Validation: Check reminder date/time
        try {
        let reminderDateTime: Date | null = null;

        if (reminder_date && reminder_time) {
            // Combine reminder_date (ISO string or yyyy-mm-dd) + reminder_time (HH:mm)
            const datePart = parseISO(reminder_date); // e.g. "2025-08-25"
            const [hours, minutes] = reminder_time.split(":").map(Number);

            reminderDateTime = set(datePart, {
            hours,
            minutes,
            seconds: 0,
            milliseconds: 0,
            });

            // check if reminder datetime is in the past
            if (isBefore(reminderDateTime, new Date())) {
            this.sendError(
                res,
                { message: "Reminder cannot be in the past." },
                400
            );
            return;
            }
        } else if (reminder_date) {
            const dateOnly = parseISO(reminder_date);
            if (isBefore(dateOnly, new Date())) {
            this.sendError(
                res,
                { message: "Reminder date cannot be in the past." },
                400
            );
            return;
            }
        }
        } catch (err) {
        this.sendError(
            res,
            { message: "Invalid reminder date/time format." },
            400
        );
        return;
        }

        await prisma.note_Sharing.update({
        where: { id: noteSharingId },
        data: {
            remind_date: reminder_date,
            remind_time: reminder_time,
            repeat: (repeat as ReminderFrequency) || ReminderFrequency.NONE,
        },
        });

        this.sendResponse(res, { message: "Reminder updated successfully." });
    };

    public removeReminder = async (req: Request, res: Response) => {
        const noteSharingId = Number(req.params.id);

        const noteSharing = await prisma.note_Sharing.findUnique({
        where: { id: noteSharingId },
        });
        if (!noteSharing) {
        this.sendError(res, { message: "Note not found." }, 404);
        return;
        }

        const user = await prisma.users.findFirst({
        where: { domain: noteSharing.domain },
        });
        if (!user) {
        this.sendError(res, { message: "User not found." }, 404);
        return;
        }

        await prisma.note_Sharing.update({
        where: { id: noteSharingId },
        data: {
            remind_date: null,
            remind_time: null,
            repeat: ReminderFrequency.NONE,
        },
        });

        this.sendResponse(res, { message: "Reminder removed successfully." });
    };
}

export default new NoteController();
