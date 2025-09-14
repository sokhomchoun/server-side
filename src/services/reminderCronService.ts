import cron from "node-cron";
import { format, addDays, addWeeks, addMonths, addYears } from "date-fns";
import prisma from "../config/prismaClient";
import { logger } from "./logger";
import GlobalSocketServer from "../socket/GlobalSocketServer";
import { ReminderFrequency } from "../enums/noteEnum";

// logger.info(
//   "Reminder cron service initialized - checking for reminders every minute"
// );

// Run every minute to check for reminders at their exact due time
cron.schedule("* * * * *", async () => {
  try {
    const now = new Date();
    const currentTime = format(now, "HH:mm"); // Current time in HH:mm format
    const currentDate = format(now, "yyyy-MM-dd");

    // Find reminders that are due right now (exact time match)
    const dueReminders = await prisma.note_Sharing.findMany({
      where: {
        remind_date: {
          not: null,
        },
        remind_time: {
          not: null,
        },
      },
    });

    // Filter reminders that are due exactly now
    const exactDueReminders = dueReminders.filter((reminder) => {
      if (!reminder.remind_date || !reminder.remind_time) return false;

      // Check if the date is today
      const reminderDate = format(new Date(reminder.remind_date), "yyyy-MM-dd");
      const isToday = reminderDate === currentDate;

      // Check if the time matches exactly
      const isExactTime = reminder.remind_time === currentTime;

      return isToday && isExactTime;
    });

    // Process each due reminder individually
    for (const dueReminder of exactDueReminders) {
      await processSingleReminder(dueReminder);
    }
  } catch (error) {
    logger.error("Error in reminder cron job", error);
  }
});

// Process a single reminder
async function processSingleReminder(reminder: any) {
  try {
    const user = reminder.user_id
      ? await prisma.users.findFirst({ where: { id: reminder.user_id } })
      : null;

    if (!user) {
      return;
    }

    const socketId = GlobalSocketServer.getConnectedSocketByEmail(user.email);

    const note = await prisma.notes.findFirst({
      where: { id: reminder.note_id },
    });

    const notificationMessage = `Reminder: ${reminder.remind_time} - ${
      note?.title || "Task"
    }`;

    // Send real-time notification if user is connected
    if (socketId) {
      GlobalSocketServer.getIO().to(socketId).emit("noteUpdated", {
        note_id: reminder.note_id,
        updated_by: user.email,
        domain: user.domain,
      });

      GlobalSocketServer.getIO().to(socketId).emit("notification", {
        message: notificationMessage,
        timestamp: new Date(),
        type: "reminder",
        note_id: reminder.note_id,
      });
    }

    await prisma.notifications.create({
      data: {
        domain: reminder.domain,
        user_id: user.id,
        email: user.email,
        message: notificationMessage,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Handle repeat logic based on frequency
    await handleReminderRepeat(reminder);

  } catch (error) {
    logger.error(`Error processing single reminder ${reminder.id}:`, error);
  }
}

// Handle reminder repeat logic
async function handleReminderRepeat(reminder: any) {
  try {
    const repeatFrequency = reminder.repeat as ReminderFrequency;

    if (!repeatFrequency || repeatFrequency === ReminderFrequency.NONE) {
      // No repeat - clear the reminder
      await prisma.note_Sharing.update({
        where: { id: reminder.id },
        data: {
          remind_date: null,
          remind_time: null,
          repeat: "none",
        },
      });
      return;
    }

    // Calculate next reminder date based on frequency
    const currentRemindDate = new Date(reminder.remind_date);
    let nextRemindDate: Date;

    switch (repeatFrequency) {
      case ReminderFrequency.DAILY:
        nextRemindDate = addDays(currentRemindDate, 1);
        break;
      case ReminderFrequency.WEEKLY:
        nextRemindDate = addWeeks(currentRemindDate, 1);
        break;
      case ReminderFrequency.MONTHLY:
        nextRemindDate = addMonths(currentRemindDate, 1);
        break;
      case ReminderFrequency.YEARLY:
        nextRemindDate = addYears(currentRemindDate, 1);
        break;
      default:
        // Unknown frequency, clear the reminder
        await prisma.note_Sharing.update({
          where: { id: reminder.id },
          data: {
            remind_date: null,
            remind_time: null,
            repeat: "none",
          },
        });
        return;
    }

    // Update reminder with next due date
    await prisma.note_Sharing.update({
      where: { id: reminder.id },
      data: {
        remind_date: nextRemindDate,
      },
    });

  } catch (error) {
    logger.error(`Error handling repeat for reminder ${reminder.id}:`, error);
    // Fallback: clear the reminder if there's an error
    await prisma.note_Sharing.update({
      where: { id: reminder.id },
      data: {
        remind_date: null,
        remind_time: null,
        repeat: "none",
      },
    });
  }
}
