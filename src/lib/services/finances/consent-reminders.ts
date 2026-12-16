import type { IEmailService } from "@/lib/services/email/types";

import type { ConsentReminder } from "./connections";
import {
  listConsentRemindersDue,
  markConsentReminderSent,
} from "./connections";

interface SendConsentRemindersParams {
  emailService: IEmailService;
  /** Absolute URL of the finances page, for links in emails. */
  financesUrl: string;
  now: Date;
}

const DATE_FORMAT = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "long",
  timeZone: "Europe/Madrid",
});

function reminderEmail(
  reminder: ConsentReminder,
  financesUrl: string,
  now: Date
): { subject: string; text: string } {
  const { aspspName, validUntil } = reminder;
  const date = DATE_FORMAT.format(validUntil);
  const link = `${financesUrl}/${reminder.id}`;
  if (validUntil <= now) {
    return {
      subject: `Finanzas: el permiso de ${aspspName} ha caducado`,
      text: `El permiso para leer tus cuentas de ${aspspName} caducó el ${date}, así que sus saldos y movimientos ya no se actualizan.\n\nReautoriza el banco para seguir sincronizando. Conservarás todo lo guardado:\n${link}`,
    };
  }
  return {
    subject: `Finanzas: el permiso de ${aspspName} caduca pronto`,
    text: `El permiso para leer tus cuentas de ${aspspName} caduca el ${date}. A partir de entonces, sus saldos y movimientos dejarán de actualizarse.\n\nReautoriza el banco para seguir sincronizando. Conservarás todo lo guardado:\n${link}`,
  };
}

/** Sends one email per consent that is about to end; returns how many. */
export async function sendConsentReminders({
  emailService,
  financesUrl,
  now,
}: SendConsentRemindersParams): Promise<number> {
  const reminders = await listConsentRemindersDue(now);
  let sent = 0;

  for (const reminder of reminders) {
    try {
      const email = await emailService.sendEmail({
        to: reminder.userEmail,
        ...reminderEmail(reminder, financesUrl, now),
      });
      if (!email.success) {
        console.error("Sending a consent reminder failed:", email.error);
        continue;
      }
      await markConsentReminderSent(reminder.id, now);
      sent += 1;
    } catch (error) {
      console.error(`Reminding about ${reminder.id} failed:`, error);
    }
  }

  return sent;
}
