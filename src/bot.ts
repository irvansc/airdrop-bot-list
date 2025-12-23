import { Telegraf, Markup } from 'telegraf';
import { supabase } from './supabase';

export const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN || '');

// Keyboard Menu Utama
const mainMenu = Markup.inlineKeyboard([
    [Markup.button.callback('📌 List Airdrop', 'list'), Markup.button.callback('➕ Tambah Baru', 'add')],
    [Markup.button.callback('❌ Cancel', 'cancel')]
]);

// Middleware: Save User
bot.use(async (ctx, next) => {
    if (ctx.from) {
        const { data } = await supabase.from('users').upsert({
            telegram_id: ctx.from.id,
            username: ctx.from.username,
            first_name: ctx.from.first_name
        }, { onConflict: 'telegram_id' }).select().single();
        (ctx as any).dbUser = data;
    }
    return next();
});

bot.start(async (ctx) => {
    await supabase.from('users').update({ conversation_step: 'IDLE' }).eq('telegram_id', ctx.from.id);
    ctx.reply('Halo! Mau ngapain hari ini?', mainMenu);
});

bot.action('cancel', async (ctx) => {
    await supabase.from('users').update({ conversation_step: 'IDLE' }).eq('telegram_id', ctx.from!.id);
    ctx.editMessageText('Batal.', mainMenu);
});

bot.action('list', async (ctx) => {
    const { data } = await supabase.from('airdrops').select('*').eq('user_id', ctx.from!.id);
    if (!data || data.length === 0) return ctx.reply('Belum ada airdrop.');

    let msg = '📌 *Airdrop Kamu:*\n\n';
    data.forEach(d => msg += `- *${d.name}*: [Login](${d.url}) (Jam ${d.reminder_time})\n`);
    ctx.reply(msg, { parse_mode: 'Markdown', disable_web_page_preview: true });
});

bot.action('add', async (ctx) => {
    await supabase.from('users').update({ conversation_step: 'ASK_NAME' }).eq('telegram_id', ctx.from!.id);
    ctx.reply('Kirimkan NAMA Airdrop-nya:');
});

bot.on('text', async (ctx) => {
    const user = (ctx as any).dbUser;
    const text = ctx.message.text;

    if (user.conversation_step === 'ASK_NAME') {
        await supabase.from('users').update({ conversation_step: 'ASK_URL', temp_data: { name: text } }).eq('telegram_id', user.telegram_id);
        return ctx.reply('Oke. Sekarang kirimkan LINK Login (awali dengan https://):');
    }

    if (user.conversation_step === 'ASK_URL') {
        if (!text.startsWith('http')) return ctx.reply('Link harus pakai https://');
        const currentData = user.temp_data;
        await supabase.from('users').update({ conversation_step: 'ASK_TIME', temp_data: { ...currentData, url: text } }).eq('telegram_id', user.telegram_id);
        return ctx.reply('Sip. Jam berapa diingatkan? (Format HH:mm, contoh 08:00):');
    }

    if (user.conversation_step === 'ASK_TIME') {
        const currentData = user.temp_data;
        await supabase.from('airdrops').insert({
            user_id: user.telegram_id,
            name: currentData.name,
            url: currentData.url,
            reminder_time: text
        });
        await supabase.from('users').update({ conversation_step: 'IDLE', temp_data: {} }).eq('telegram_id', user.telegram_id);
        return ctx.reply('✅ Disimpan!', mainMenu);
    }
});