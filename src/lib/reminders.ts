/**
 * Thali AI — native Android local notifications for weigh-in & meal reminders.
 * On web browsers, preference persistence still works via Convex without
 * failing when Capacitor's native plugin isn't present.
 */

import { Capacitor } from "@capacitor/core";
import { LocalNotifications, Weekday } from "@capacitor/local-notifications";

export type ReminderFrequency = "daily" | "weekly";

const REMINDER_NOTIFICATION_ID = 5001;

export interface ReminderSyncResult {
  scheduled: boolean;
  permissionDenied?: boolean;
}

/** Schedules or cancels the local device reminder to match saved preferences. */
export async function syncLocalReminder({
  enabled,
  frequency,
  hour,
}: {
  enabled: boolean;
  frequency: ReminderFrequency;
  hour: number;
}): Promise<ReminderSyncResult> {
  if (!Capacitor.isNativePlatform()) {
    return { scheduled: false };
  }

  await LocalNotifications.cancel({
    notifications: [{ id: REMINDER_NOTIFICATION_ID }],
  });

  if (!enabled) {
    return { scheduled: false };
  }

  const current = await LocalNotifications.checkPermissions();
  let status = current.display;
  if (status !== "granted") {
    const requested = await LocalNotifications.requestPermissions();
    status = requested.display;
  }

  if (status !== "granted") {
    return { scheduled: false, permissionDenied: true };
  }

  const safeHour = Math.min(23, Math.max(0, Math.round(hour)));
  const isWeekly = frequency === "weekly";

  await LocalNotifications.schedule({
    notifications: [
      {
        id: REMINDER_NOTIFICATION_ID,
        title: isWeekly ? "Sunday weigh-in check-in" : "Log today’s thali",
        body: isWeekly
          ? "Step on the scale and log your weight in Thali AI to track your trend."
          : "Snap or type your meals to keep your Thali AI streak going.",
        schedule: {
          on: isWeekly
            ? { weekday: Weekday.Sunday, hour: safeHour, minute: 0 }
            : { hour: safeHour, minute: 0 },
          repeats: true,
          allowWhileIdle: true,
        },
      },
    ],
  });

  return { scheduled: true };
}
