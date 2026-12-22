import cron from 'node-cron';
import { getServiceClient } from '../../src/lib/backend/supabase';
import { addDays } from 'date-fns';

const IST_TIME_ZONE = 'Asia/Kolkata';

function istDateString(date: Date): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: IST_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}

export async function sendDailyReminders(): Promise<void> {
    const today = new Date();
    const sevenDaysOut = addDays(today, 7);
    const supabase = getServiceClient();

    const { data: deadlines, error: deadlinesError } = await supabase
        .from('compliance_deadlines')
        .select('*')
        .not('status', 'in', '("COMPLETED","CANCELLED","completed","cancelled")')
        .gte('due_date', istDateString(today))
        .lte('due_date', istDateString(sevenDaysOut));

    if (deadlinesError) {
        console.error('[Cron] Failed to load compliance deadlines:', deadlinesError.message);
    } else if (deadlines && deadlines.length > 0) {
        const caIds = Array.from(new Set(deadlines.map(f => f.ca_id).filter(Boolean)));
        const clientIds = Array.from(new Set(deadlines.map(f => f.client_id).filter(Boolean)));
        const allUserIds = Array.from(new Set([...caIds, ...clientIds]));

        const { data: usersData, error: usersError } = await supabase
            .from('users')
            .select('id, email, name')
            .in('id', allUserIds);

        if (usersError) {
            console.error('[Cron] Failed to load deadline users:', usersError.message);
        }

        const usersMap = new Map(usersData?.map(u => [u.id, u]) || []);

        for (const deadline of deadlines) {
            const dueDateObj = new Date(`${deadline.due_date}T00:00:00+05:30`);
            const daysLeft = Math.ceil((dueDateObj.getTime() - today.getTime()) / 86400000);
            const clientUser = usersMap.get(deadline.client_id);

            const { error: notificationError } = await supabase.from('notifications').insert([
                {
                    user_id: deadline.ca_id,
                    type: 'FILING_DEADLINE',
                    title: `${deadline.title || deadline.deadline_type || 'Compliance'} deadline in ${daysLeft} day${daysLeft !== 1 ? 's' : ''}`,
                    message: `${clientUser?.name || 'Client'} — Due: ${dueDateObj.toLocaleDateString('en-IN')}`,
                    related_entity_type: 'filing',
                    related_entity_id: deadline.id,
                },
                {
                    user_id: deadline.client_id,
                    type: 'FILING_DEADLINE',
                    title: `Compliance deadline in ${daysLeft} day${daysLeft !== 1 ? 's' : ''}`,
                    message: deadline.title || 'Due date is approaching',
                    related_entity_type: 'filing',
                    related_entity_id: deadline.id,
                },
            ]);

            if (notificationError) {
                console.error('[Cron] Failed to insert deadline notifications:', notificationError.message);
            }
        }
    }

    const { error: overdueError } = await supabase
        .from('invoices')
        .update({ status: 'OVERDUE' })
        .in('status', ['SENT', 'VIEWED', 'PARTIALLY_PAID'])
        .lt('due_date', istDateString(today));

    if (overdueError) {
        console.error('[Cron] Failed to update overdue invoices:', overdueError.message);
    }

    const tomorrowStart = new Date(today);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    tomorrowStart.setHours(0, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrowStart);
    tomorrowEnd.setHours(23, 59, 59, 999);

    const { data: appointments, error: appointmentsError } = await supabase
        .from('appointments')
        .select('*')
        .eq('status', 'CONFIRMED')
        .gte('start_time', tomorrowStart.toISOString())
        .lte('start_time', tomorrowEnd.toISOString());

    if (appointmentsError) {
        console.error('[Cron] Failed to load appointment reminders:', appointmentsError.message);
        return;
    }

    const unnotifiedAppointments = (appointments || []).filter(apt =>
        !apt.reminder_sent && !apt.metadata?.reminderSent24h
    );

    if (unnotifiedAppointments.length === 0) return;

    const caIds = Array.from(new Set(unnotifiedAppointments.map(a => a.ca_id).filter(Boolean)));
    const clientIds = Array.from(new Set(unnotifiedAppointments.map(a => a.client_id).filter(Boolean)));
    const allUserIds = Array.from(new Set([...caIds, ...clientIds]));

    const { data: usersData, error: usersError } = await supabase
        .from('users')
        .select('id, email, name')
        .in('id', allUserIds);

    if (usersError) {
        console.error('[Cron] Failed to load appointment users:', usersError.message);
        return;
    }

    const usersMap = new Map(usersData?.map(u => [u.id, u]) || []);

    for (const apt of unnotifiedAppointments) {
        const clientUser = usersMap.get(apt.client_id);
        const appointmentTime = new Date(apt.start_time).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: IST_TIME_ZONE,
        });

        const { error: notificationError } = await supabase.from('notifications').insert([
            {
                user_id: apt.ca_id,
                type: 'APPOINTMENT_REMINDER',
                title: `Appointment reminder with ${clientUser?.name || 'Client'}`,
                message: `Tomorrow at ${appointmentTime}`,
                related_entity_type: 'appointment',
                related_entity_id: apt.id,
            },
            {
                user_id: apt.client_id,
                type: 'APPOINTMENT_REMINDER',
                title: 'Appointment reminder with your CA',
                message: `Tomorrow at ${appointmentTime}`,
                related_entity_type: 'appointment',
                related_entity_id: apt.id,
            },
        ]);

        if (notificationError) {
            console.error('[Cron] Failed to insert appointment reminders:', notificationError.message);
            continue;
        }

        const { error: appointmentUpdateError } = await supabase
            .from('appointments')
            .update({
                metadata: { ...(apt.metadata || {}), reminderSent24h: true },
                reminder_sent: true,
            })
            .eq('id', apt.id);

        if (appointmentUpdateError) {
            console.error('[Cron] Failed to mark appointment reminder:', appointmentUpdateError.message);
        }
    }

    console.log(`[Cron] Reminders sent at ${new Date().toISOString()}`);
}

export async function generateRecurringInvoices(): Promise<void> {
    const today = new Date();
    const supabase = getServiceClient();

    const { data: allInvoices, error: invoicesError } = await supabase
        .from('invoices')
        .select('*');

    if (invoicesError) {
        console.error('[Cron] Failed to load recurring invoice templates:', invoicesError.message);
        return;
    }

    const templates = (allInvoices || []).filter(inv => {
        const meta = inv.metadata || {};
        const isRecurring = meta.isRecurring === true || meta.isRecurring === 'true';
        const isParent = !meta.recurringParentId;
        const nextDate = meta.nextInvoiceDate ? new Date(meta.nextInvoiceDate) : null;
        const endDate = meta.recurringEndDate ? new Date(meta.recurringEndDate) : null;

        return isRecurring && isParent && nextDate && nextDate <= today && (!endDate || endDate >= today);
    });

    for (const template of templates) {
        const meta = template.metadata || {};
        const nextInvoiceNum = `INV-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

        const { data: generatedInvoice, error: invoiceError } = await supabase
            .from('invoices')
            .insert({
                ca_id: template.ca_id,
                client_id: template.client_id,
                invoice_number: nextInvoiceNum,
                description: template.description,
                subtotal: template.subtotal || template.amount,
                tax_amount: template.tax_amount || 0,
                discount_amount: template.discount_amount || 0,
                total_amount: template.total_amount || template.amount,
                currency: template.currency || 'INR',
                status: 'DRAFT',
                issue_date: istDateString(today),
                due_date: template.due_date || null,
                line_items: template.line_items || [],
                metadata: {
                    isRecurring: false,
                    recurringParentId: template.id,
                },
            })
            .select('id')
            .maybeSingle();

        if (invoiceError || !generatedInvoice) {
            console.error('[Cron] Failed to generate recurring invoice:', invoiceError?.message || 'No invoice returned');
            continue;
        }

        const nextDate = new Date(today);
        switch (meta.recurringFrequency) {
            case 'weekly':
                nextDate.setDate(nextDate.getDate() + 7);
                break;
            case 'quarterly':
                nextDate.setMonth(nextDate.getMonth() + 3);
                break;
            case 'yearly':
                nextDate.setFullYear(nextDate.getFullYear() + 1);
                break;
            default:
                nextDate.setMonth(nextDate.getMonth() + 1);
                break;
        }

        const { error: updateError } = await supabase
            .from('invoices')
            .update({ metadata: { ...meta, nextInvoiceDate: nextDate.toISOString() } })
            .eq('id', template.id);

        if (updateError) {
            console.error('[Cron] Failed to advance recurring invoice template:', updateError.message);
        }
    }
}

cron.schedule('0 9 * * *', sendDailyReminders, { timezone: IST_TIME_ZONE });
cron.schedule('0 * * * *', generateRecurringInvoices, { timezone: IST_TIME_ZONE });
