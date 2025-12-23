import { VercelRequest, VercelResponse } from '@vercel/node';
import { bot } from '../src/bot';
import { supabase } from '../src/supabase';

export default async (req: VercelRequest, res: VercelResponse) => {
    if (req.query.key !== process.env.CRON_SECRET) return res.status(401).json({ error: 'Unauthorized' });

    const now = new Date();
    const hour = now.getUTCHours().toString().padStart(2, '0');
    // Cari yang jamnya cocok (sederhana)
    const timeQuery = `${hour}:00`;

    const { data: tasks } = await supabase.from('airdrops').select('*').eq('reminder_time', timeQuery);

    if (tasks) {
        for (const task of tasks) {
            try {
                await bot.telegram.sendMessage(task.user_id, `⏰ Waktunya cek *${task.name}*!\n${task.url}`, { parse_mode: 'Markdown' });
            } catch (e) { console.log(e); }
        }
    }
    res.json({ success: true });
};