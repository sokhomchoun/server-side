// Simple logging utility for the reminder cron service
export const logger = {
  info: (message: string, data?: any) => {
    console.log(
      `[REMINDER-CRON] ${new Date().toISOString()} - INFO: ${message}`,
      data ? data : ""
    );
  },

  error: (message: string, error?: any) => {
    console.error(
      `[REMINDER-CRON] ${new Date().toISOString()} - ERROR: ${message}`,
      error ? error : ""
    );
  },

  warn: (message: string, data?: any) => {
    console.warn(
      `[REMINDER-CRON] ${new Date().toISOString()} - WARN: ${message}`,
      data ? data : ""
    );
  },

  debug: (message: string, data?: any) => {
    if (process.env.NODE_ENV === "development") {
      console.log(
        `[REMINDER-CRON] ${new Date().toISOString()} - DEBUG: ${message}`,
        data ? data : ""
      );
    }
  },
};
