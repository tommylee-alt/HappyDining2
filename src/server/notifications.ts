import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  notificationOutbox,
  notificationTemplates,
  type NotificationChannel,
  type NotificationPurpose,
} from '../db/schema.ts';

export const RESTAURANT_META = {
  name: 'Happy Dining',
  address: '123 Moi Avenue, Nairobi',
  phone: '+254 790 862 416',
  email: 'bruce2005510@gmail.com',
};

export interface TemplateSeed {
  purpose: NotificationPurpose;
  channel: NotificationChannel;
  label: string;
  subjectTemplate: string | null;
  bodyTemplate: string;
}

export const DEFAULT_TEMPLATES: TemplateSeed[] = [
  // Reservation hold created
  {
    purpose: 'reservation_hold',
    channel: 'sms',
    label: 'Reservation hold · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining: Hi {{guestName}}, we are holding table {{tableCode}} ({{tier}}) for {{partySize}} on {{date}} at {{time}} EAT. Ref: {{confirmationCode}}. Hold expires at {{holdExpires}} EAT while our team confirms.',
  },
  {
    purpose: 'reservation_hold',
    channel: 'whatsapp',
    label: 'Reservation hold · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Hello {{guestName}} — thank you for choosing Happy Dining! Your temporary table hold is ready:\n• Ref: {{confirmationCode}}\n• Date & Time: {{date}} at {{time}} EAT\n• Party: {{partySize}} · Table {{tableCode}} ({{tier}})\n• Hold expires: {{holdExpires}} EAT\nOur team will reply shortly to confirm your table.',
  },
  {
    purpose: 'reservation_hold',
    channel: 'email',
    label: 'Reservation hold · Email',
    subjectTemplate: 'Happy Dining table hold received — {{confirmationCode}}',
    bodyTemplate:
      'Hello {{guestName}},\n\nThank you for requesting a table at Happy Dining ({{address}}).\nWe have placed a temporary hold on Table {{tableCode}} ({{tier}}) for {{partySize}} guest(s) on {{date}} at {{time}} EAT.\n\nReference: {{confirmationCode}}\nHold expires at: {{holdExpires}} EAT\n\nPlease note this request is pending final confirmation from our team. Reply to this email or call {{phone}} if you need to adjust your plans.\n\nWarm regards,\nHappy Dining Team',
  },

  // Reservation confirmed
  {
    purpose: 'reservation_confirmed',
    channel: 'sms',
    label: 'Reservation confirmed · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining CONFIRMED: {{guestName}}, your table {{tableCode}} for {{partySize}} is booked for {{date}} at {{time}} EAT. Ref: {{confirmationCode}}. See you at 123 Moi Avenue!',
  },
  {
    purpose: 'reservation_confirmed',
    channel: 'whatsapp',
    label: 'Reservation confirmed · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Great news {{guestName}} — your table at Happy Dining is confirmed!\n• Ref: {{confirmationCode}}\n• When: {{date}} at {{time}} EAT\n• Guests: {{partySize}} · Table {{tableCode}} ({{tier}})\n• Location: {{address}}\nReply here anytime for dietary notes or directions.',
  },
  {
    purpose: 'reservation_confirmed',
    channel: 'email',
    label: 'Reservation confirmed · Email',
    subjectTemplate: 'Confirmed: Your table at Happy Dining ({{confirmationCode}})',
    bodyTemplate:
      'Hello {{guestName}},\n\nYour reservation at Happy Dining is confirmed! We look forward to welcoming you.\n\nConfirmation code: {{confirmationCode}}\nDate & Time: {{date}} at {{time}} EAT\nParty size: {{partySize}}\nAssigned table: {{tableCode}} ({{tier}})\nLocation: {{address}}\n\nNeed to update your booking? Call {{phone}}.\n\nWarm regards,\nHappy Dining Team',
  },

  // Reservation cancelled
  {
    purpose: 'reservation_cancelled',
    channel: 'sms',
    label: 'Reservation cancelled · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining: Your booking {{confirmationCode}} on {{date}} at {{time}} EAT has been cancelled. Call {{phone}} anytime to rebook.',
  },
  {
    purpose: 'reservation_cancelled',
    channel: 'whatsapp',
    label: 'Reservation cancelled · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Hello {{guestName}}, your Happy Dining reservation ({{confirmationCode}}) for {{date}} at {{time}} EAT has been cancelled. Whenever you are ready to visit again, message us here or call {{phone}}.',
  },
  {
    purpose: 'reservation_cancelled',
    channel: 'email',
    label: 'Reservation cancelled · Email',
    subjectTemplate: 'Booking cancelled — Happy Dining ({{confirmationCode}})',
    bodyTemplate:
      'Hello {{guestName}},\n\nThis confirms that your Happy Dining reservation ({{confirmationCode}}) for {{date}} at {{time}} EAT has been cancelled.\n\nIf this was a mistake or you would like to choose another date, please call {{phone}} or book again on our website.\n\nWarm regards,\nHappy Dining Team',
  },

  // Reservation reminder
  {
    purpose: 'reservation_reminder',
    channel: 'sms',
    label: 'Seating reminder · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining reminder: We look forward to hosting {{guestName}} ({{partySize}} guests) on {{date}} at {{time}} EAT. Ref: {{confirmationCode}}. 123 Moi Avenue.',
  },
  {
    purpose: 'reservation_reminder',
    channel: 'whatsapp',
    label: 'Seating reminder · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Friendly reminder from Happy Dining! We are setting Table {{tableCode}} for {{partySize}} on {{date}} at {{time}} EAT. Ref: {{confirmationCode}}. Reply if you are running late.',
  },
  {
    purpose: 'reservation_reminder',
    channel: 'email',
    label: 'Seating reminder · Email',
    subjectTemplate: 'See you soon at Happy Dining ({{confirmationCode}})',
    bodyTemplate:
      'Hello {{guestName}},\n\nJust a warm reminder that your table ({{tableCode}}) for {{partySize}} is reserved for {{date}} at {{time}} EAT at {{address}}.\n\nReference: {{confirmationCode}}\n\nWarm regards,\nHappy Dining Team',
  },

  // Feedback positive (4-5 stars)
  {
    purpose: 'feedback_positive',
    channel: 'sms',
    label: 'Feedback thank-you (4–5★) · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining: Thank you {{guestName}} for your {{rating}}/5 review! We are delighted you enjoyed your visit and look forward to welcoming you back.',
  },
  {
    purpose: 'feedback_positive',
    channel: 'whatsapp',
    label: 'Feedback thank-you (4–5★) · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Thank you so much {{guestName}} for rating Happy Dining {{rating}}/5! Your kind note means a lot to our kitchen and hosts. See you again on Moi Avenue soon.',
  },
  {
    purpose: 'feedback_positive',
    channel: 'email',
    label: 'Feedback thank-you (4–5★) · Email',
    subjectTemplate: 'Thank you for dining with us, {{guestName}}!',
    bodyTemplate:
      'Hello {{guestName}},\n\nThank you for taking a moment to rate your visit {{rating}}/5. We are thrilled you felt at home at Happy Dining.\n\nWe look forward to hosting you again soon at {{address}}.\n\nWarm regards,\nHappy Dining Team',
  },

  // Feedback recovery (1-3 stars)
  {
    purpose: 'feedback_recovery',
    channel: 'sms',
    label: 'Feedback follow-up (1–3★) · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining: Thank you {{guestName}} for your honest {{rating}}/5 feedback. Our manager has received your note and will reach out to make things right.',
  },
  {
    purpose: 'feedback_recovery',
    channel: 'whatsapp',
    label: 'Feedback follow-up (1–3★) · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Hello {{guestName}}, thank you for sharing your honest {{rating}}/5 review with Happy Dining. We take every note seriously — a manager will review this and follow up personally.',
  },
  {
    purpose: 'feedback_recovery',
    channel: 'email',
    label: 'Feedback follow-up (1–3★) · Email',
    subjectTemplate: 'Thank you for helping Happy Dining improve',
    bodyTemplate:
      'Hello {{guestName}},\n\nThank you for sharing your honest {{rating}}/5 feedback with us. We are sorry your experience fell short and have alerted our management team to review what happened.\n\nIf you would like to speak with us directly, please call {{phone}}.\n\nWarm regards,\nHappy Dining Management',
  },

  // General support received
  {
    purpose: 'support_received',
    channel: 'sms',
    label: 'Support inquiry · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining: We received your inquiry ("{{subject}}"). Our team replies during EAT opening hours (Mon–Fri 9am–9pm, Sat–Sun 10am–10pm).',
  },
  {
    purpose: 'support_received',
    channel: 'whatsapp',
    label: 'Support inquiry · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Hello {{guestName}}, thanks for contacting Happy Dining regarding "{{subject}}". We have logged your message and our team will respond shortly during opening hours.',
  },
  {
    purpose: 'support_received',
    channel: 'email',
    label: 'Support inquiry · Email',
    subjectTemplate: 'We received your message — Happy Dining',
    bodyTemplate:
      'Hello {{guestName}},\n\nThank you for reaching out to Happy Dining regarding "{{subject}}". Our guest team has received your inquiry and will reply during opening hours (Mon–Fri 09:00–21:00, Sat–Sun 10:00–22:00 EAT).\n\nFor urgent requests, please call {{phone}}.\n\nWarm regards,\nHappy Dining Team',
  },

  // Dietary & allergy inquiry
  {
    purpose: 'dietary_inquiry',
    channel: 'sms',
    label: 'Dietary & allergy · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining Kitchen: We received your dietary note ("{{subject}}"). Our chefs will confirm allergen-safe dish options before your visit.',
  },
  {
    purpose: 'dietary_inquiry',
    channel: 'whatsapp',
    label: 'Dietary & allergy · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Hello {{guestName}}, thank you for sharing your dietary or allergy requirements with Happy Dining. Our kitchen team will review safe dish options and reply shortly.',
  },
  {
    purpose: 'dietary_inquiry',
    channel: 'email',
    label: 'Dietary & allergy · Email',
    subjectTemplate: 'Your dietary & allergy note — Happy Dining',
    bodyTemplate:
      'Hello {{guestName}},\n\nWe have logged your dietary or allergy inquiry with our kitchen team. Please let your host know your reference code upon arrival so we can take extra care.\n\nWarm regards,\nHappy Dining Kitchen & Hosts',
  },

  // Private / group dining inquiry
  {
    purpose: 'private_dining',
    channel: 'sms',
    label: 'Group & private dining · SMS',
    subjectTemplate: null,
    bodyTemplate:
      'Happy Dining Events: Thanks {{guestName}} for your group/private dining inquiry! Our manager will reach out with table options and tailored menus.',
  },
  {
    purpose: 'private_dining',
    channel: 'whatsapp',
    label: 'Group & private dining · WhatsApp',
    subjectTemplate: null,
    bodyTemplate:
      'Hello {{guestName}}! Thank you for considering Happy Dining for your gathering. Our events manager is reviewing your request and will share VIP alcove & group seating details soon.',
  },
  {
    purpose: 'private_dining',
    channel: 'email',
    label: 'Group & private dining · Email',
    subjectTemplate: 'Group & private dining inquiry — Happy Dining',
    bodyTemplate:
      'Hello {{guestName}},\n\nThank you for enquiring about group or private dining at Happy Dining ({{address}}). Our manager will contact you shortly with availability for our Classic dining room and VIP private alcove.\n\nWarm regards,\nHappy Dining Events Team',
  },
];

export function renderTemplateString(
  template: string,
  variables: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    return val == null || val === '' ? '' : String(val);
  });
}

async function deliverViaOptionalProvider(params: {
  channel: NotificationChannel;
  recipient: string;
  subject: string | null;
  body: string;
}): Promise<{
  status: 'queued' | 'sent' | 'failed';
  deliveryMode: 'live_provider' | 'queued_preview';
  providerName: string;
  errorMessage: string | null;
}> {
  // Optional Email delivery via Resend if server secret is configured
  if (params.channel === 'email') {
    const apiKey = process.env['RESEND_API_KEY'];
    const fromEmail = process.env['NOTIFY_FROM_EMAIL'];
    if (apiKey && fromEmail) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [params.recipient],
            subject: params.subject ?? 'Message from Happy Dining',
            text: params.body,
          }),
        });
        if (res.ok) {
          return {
            status: 'sent',
            deliveryMode: 'live_provider',
            providerName: 'resend',
            errorMessage: null,
          };
        }
        return {
          status: 'failed',
          deliveryMode: 'live_provider',
          providerName: 'resend',
          errorMessage: `Email provider responded ${res.status}`,
        };
      } catch {
        return {
          status: 'failed',
          deliveryMode: 'live_provider',
          providerName: 'resend',
          errorMessage: 'Network error reaching email provider.',
        };
      }
    }
  }

  // Optional SMS / WhatsApp delivery via Twilio if server secrets are configured
  const twilioSid = process.env['TWILIO_ACCOUNT_SID'];
  const twilioToken = process.env['TWILIO_AUTH_TOKEN'];
  const twilioFrom =
    params.channel === 'sms'
      ? process.env['TWILIO_SMS_FROM']
      : process.env['TWILIO_WHATSAPP_FROM'];

  if ((params.channel === 'sms' || params.channel === 'whatsapp') && twilioSid && twilioToken && twilioFrom) {
    try {
      const toAddress =
        params.channel === 'whatsapp' && !params.recipient.startsWith('whatsapp:')
          ? `whatsapp:${params.recipient}`
          : params.recipient;
      const fromAddress =
        params.channel === 'whatsapp' && !twilioFrom.startsWith('whatsapp:')
          ? `whatsapp:${twilioFrom}`
          : twilioFrom;

      const bodyParams = new URLSearchParams({
        To: toAddress,
        From: fromAddress,
        Body: params.body,
      });

      const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: bodyParams.toString(),
        },
      );
      if (res.ok) {
        return {
          status: 'sent',
          deliveryMode: 'live_provider',
          providerName: 'twilio',
          errorMessage: null,
        };
      }
      return {
        status: 'failed',
        deliveryMode: 'live_provider',
        providerName: 'twilio',
        errorMessage: `Messaging provider responded ${res.status}`,
      };
    } catch {
      return {
        status: 'failed',
        deliveryMode: 'live_provider',
        providerName: 'twilio',
        errorMessage: 'Network error reaching messaging provider.',
      };
    }
  }

  return {
    status: 'queued',
    deliveryMode: 'queued_preview',
    providerName: 'happy_dining_outbox',
    errorMessage: null,
  };
}

export interface DispatchedAutoResponse {
  id: number;
  channel: NotificationChannel;
  purpose: NotificationPurpose;
  recipient: string;
  subject: string | null;
  renderedBody: string;
  status: 'queued' | 'sent' | 'failed';
  deliveryMode: 'live_provider' | 'queued_preview';
}

export async function dispatchAutoResponses(params: {
  purpose: NotificationPurpose;
  channels: NotificationChannel[];
  recipientName?: string | null;
  phone?: string | null;
  email?: string | null;
  variables?: Record<string, string | number | null | undefined>;
  reservationId?: number | null;
  feedbackId?: number | null;
  supportTicketId?: number | null;
}): Promise<DispatchedAutoResponse[]> {
  const uniqueChannels = Array.from(new Set(params.channels));
  const results: DispatchedAutoResponse[] = [];

  const mergedVars: Record<string, string | number | null | undefined> = {
    guestName: params.recipientName?.trim() || 'Guest',
    address: RESTAURANT_META.address,
    phone: RESTAURANT_META.phone,
    ...(params.variables ?? {}),
  };

  for (const channel of uniqueChannels) {
    const recipient =
      channel === 'email' ? params.email?.trim() : params.phone?.trim();
    if (!recipient) continue;

    try {
      const [dbTemplate] = await db
        .select()
        .from(notificationTemplates)
        .where(
          and(
            eq(notificationTemplates.purpose, params.purpose),
            eq(notificationTemplates.channel, channel),
          ),
        )
        .limit(1);

      if (dbTemplate && !dbTemplate.isEnabled) {
        continue;
      }

      const fallback = DEFAULT_TEMPLATES.find(
        (t) => t.purpose === params.purpose && t.channel === channel,
      );
      const subjectTpl = dbTemplate ? dbTemplate.subjectTemplate : fallback?.subjectTemplate ?? null;
      const bodyTpl = dbTemplate ? dbTemplate.bodyTemplate : fallback?.bodyTemplate ?? null;
      if (!bodyTpl) continue;

      const subject = subjectTpl ? renderTemplateString(subjectTpl, mergedVars) : null;
      const renderedBody = renderTemplateString(bodyTpl, mergedVars);

      const delivery = await deliverViaOptionalProvider({
        channel,
        recipient,
        subject,
        body: renderedBody,
      });

      const [saved] = await db
        .insert(notificationOutbox)
        .values({
          purpose: params.purpose,
          channel,
          recipient,
          recipientName: params.recipientName?.trim() || null,
          subject,
          renderedBody,
          status: delivery.status,
          deliveryMode: delivery.deliveryMode,
          providerName: delivery.providerName,
          errorMessage: delivery.errorMessage,
          reservationId: params.reservationId ?? null,
          feedbackId: params.feedbackId ?? null,
          supportTicketId: params.supportTicketId ?? null,
          sentAt: delivery.status === 'sent' ? new Date() : null,
        })
        .returning({
          id: notificationOutbox.id,
          channel: notificationOutbox.channel,
          purpose: notificationOutbox.purpose,
          recipient: notificationOutbox.recipient,
          subject: notificationOutbox.subject,
          renderedBody: notificationOutbox.renderedBody,
          status: notificationOutbox.status,
          deliveryMode: notificationOutbox.deliveryMode,
        });

      if (saved) {
        results.push(saved);
      }
    } catch (error) {
      console.error(`Auto-response dispatch error (${params.purpose}/${channel}):`, error);
    }
  }

  return results;
}
