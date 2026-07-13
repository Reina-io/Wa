import { Telegraf, session } from 'telegraf';
import dotenv from 'dotenv';
import { initDatabase, closeDatabase, getDatabase } from './config/database.js';
import logger from './config/logger.js';
import validators from './utils/validators.js';
import { BotHelpers } from './utils/helpers.js';
import whatsappChecker from './modules/whatsappChecker.js';
import whatsappRegistrar from './modules/whatsappRegistrar.js';
import otpHandler from './modules/otpHandler.js';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
bot.use(session());

bot.start(async (ctx) => {
  try {
    const userId = ctx.from.id;
    BotHelpers.logUserAction(userId, 'Bot Started');

    await ctx.reply(
      `🎉 Selamat datang di WhatsApp Registration Bot!\n\nBot ini membantu Anda mendaftarkan akun WhatsApp baru melalui sistem OTP SMS.\n\n⚠️ Fitur ini berjalan 100% lokal tanpa pihak ketiga\n\nPilih aksi di bawah untuk memulai:`,
      BotHelpers.getMainMenu()
    );
  } catch (error) {
    logger.error('Error in start command:', error);
    await ctx.reply('❌ Terjadi kesalahan, silakan coba lagi');
  }
});

bot.hears('📱 Registrasi Nomor WhatsApp', async (ctx) => {
  try {
    const userId = ctx.from.id;
    BotHelpers.logUserAction(userId, 'Start Registration');

    await ctx.reply(
      '📱 Masukkan nomor WhatsApp Anda\n\nFormat: 6281234567890 (mulai dari kode negara)\n\nKetik /batal untuk membatalkan'
    );

    ctx.session.waitingForPhone = true;
  } catch (error) {
    logger.error('Error in registration start:', error);
    await ctx.reply('❌ Terjadi kesalahan');
  }
});

bot.on('text', async (ctx) => {
  try {
    const userId = ctx.from.id;
    const text = BotHelpers.sanitizeInput(ctx.message.text);

    if (text === '/batal') {
      if (ctx.session.sessionId) {
        await otpHandler.cancelSession(ctx.session.sessionId);
        delete ctx.session.sessionId;
      }
      delete ctx.session.waitingForPhone;
      delete ctx.session.waitingForOTP;

      await ctx.reply('❌ Registrasi dibatalkan', BotHelpers.getMainMenu());
      return;
    }

    if (ctx.session.waitingForPhone) {
      const validation = validators.validatePhoneNumber(text);

      if (!validation.valid) {
        await ctx.reply(`❌ ${validation.error}\n\nSilakan coba lagi`);
        return;
      }

      const phoneNumber = validation.phone;
      ctx.session.waitingForPhone = false;

      const loadingMsg = await ctx.reply('⏳ Sedang mengecek nomor...');

      const checkResult = await whatsappChecker.checkPhoneRegistration(phoneNumber);

      if (checkResult.isRegistered === null) {
        await ctx.telegram.editMessageText(
          ctx.chat.id,
          loadingMsg.message_id,
          undefined,
          `❌ Terjadi kesalahan:\n${checkResult.error}`
        );
        ctx.session.waitingForPhone = true;
        return;
      }

      if (checkResult.isRegistered) {
        await ctx.telegram.editMessageText(
          ctx.chat.id,
          loadingMsg.message_id,
          undefined,
          '❌ Nomor ini sudah terdaftar di WhatsApp'
        );
        ctx.session.waitingForPhone = true;
        return;
      }

      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        '⏳ Mengirim kode OTP via SMS...'
      );

      const registrationResult = await whatsappRegistrar.requestSmsOTP(phoneNumber);

      if (!registrationResult.success) {
        let errorMsg = `❌ Gagal mengirim SMS OTP\n\nAlasan: ${registrationResult.error}\n\nSaran:\n${registrationResult.troubleshoot.join('\n')}`;

        await ctx.telegram.editMessageText(
          ctx.chat.id,
          loadingMsg.message_id,
          undefined,
          errorMsg
        );

        ctx.session.waitingForPhone = true;
        return;
      }

      const sessionInfo = await otpHandler.createOTPSession(userId, phoneNumber);
      ctx.session.sessionId = sessionInfo.sessionId;
      ctx.session.phoneNumber = phoneNumber;
      ctx.session.waitingForOTP = true;

      const timeout = BotHelpers.formatCountdown(sessionInfo.timeout);

      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        `✅ Kode OTP telah dikirim via SMS!\n\n📱 Nomor: ${phoneNumber}\n⏱️ Waktu: ${timeout}\n\nMasukkan 6 digit kode OTP yang telah dikirim`
      );

      BotHelpers.logUserAction(userId, 'SMS OTP Requested', { phoneNumber });
    }
    else if (ctx.session.waitingForOTP) {
      const otpValidation = validators.validateOTP(text);

      if (!otpValidation.valid) {
        await ctx.reply(`❌ ${otpValidation.error}`);
        return;
      }

      const otp = otpValidation.otp;
      const sessionId = ctx.session.sessionId;
      const phoneNumber = ctx.session.phoneNumber;

      await ctx.reply('⏳ Sedang verifikasi kode OTP...');

      const verifyResult = await whatsappRegistrar.verifyOTP(phoneNumber, otp);

      if (!verifyResult.success) {
        await ctx.reply(`❌ ${verifyResult.error}\n\nSilakan coba lagi`);
        return;
      }

      const db = getDatabase();
      const accountId = uuidv4();

      await db.run(
        `INSERT INTO registered_accounts (id, user_id, phone_number, access_token, session_id, status)
         VALUES (?, ?, ?, ?, ?, 'active')`,
        [accountId, userId, phoneNumber, verifyResult.accessToken, sessionId]
      );

      await db.run(
        `UPDATE registration_sessions SET status = 'completed' WHERE id = ?`,
        [sessionId]
      );

      delete ctx.session.waitingForOTP;
      delete ctx.session.sessionId;
      delete ctx.session.phoneNumber;

      await ctx.reply(
        `✅ REGISTRASI BERHASIL!\n\n🎉 Nomor: ${phoneNumber}\n📦 Akun siap digunakan!`,
        BotHelpers.getMainMenu()
      );

      BotHelpers.logUserAction(userId, 'Registration Completed', { phoneNumber, accountId });
    }
  } catch (error) {
    logger.error('Error handling text input:', error);
    await ctx.reply('❌ Terjadi kesalahan, silakan coba lagi');
  }
});

bot.hears('📦 Ambil Nomor Terdaftar', async (ctx) => {
  try {
    const userId = ctx.from.id;
    const db = getDatabase();

    const accounts = await db.all(
      `SELECT * FROM registered_accounts WHERE user_id = ? AND status = 'active'`,
      [userId]
    );

    if (accounts.length === 0) {
      await ctx.reply('📭 Anda belum memiliki nomor terdaftar');
      return;
    }

    let message = '📦 Nomor Terdaftar Anda:\n\n';
    accounts.forEach((acc, idx) => {
      message += `${idx + 1}. ${acc.phone_number}\n`;
    });

    await ctx.reply(message);
  } catch (error) {
    logger.error('Error in retrieve accounts:', error);
    await ctx.reply('❌ Terjadi kesalahan');
  }
});

bot.hears('📋 Lihat Data Saya', async (ctx) => {
  try {
    const userId = ctx.from.id;
    const db = getDatabase();

    const accounts = await db.all(
      `SELECT * FROM registered_accounts WHERE user_id = ? ORDER BY registration_date DESC`,
      [userId]
    );

    if (accounts.length === 0) {
      await ctx.reply('📭 Anda belum memiliki data akun');
      return;
    }

    let message = '📋 DATA AKUN ANDA\n\n';

    accounts.forEach((acc, idx) => {
      const status = acc.status === 'active' ? '✅ Aktif' : '⚫ Tidak Aktif';
      message += `${idx + 1}. ${acc.phone_number}\n   Status: ${status}\n\n`;
    });

    await ctx.reply(message);
  } catch (error) {
    logger.error('Error viewing data:', error);
    await ctx.reply('❌ Terjadi kesalahan');
  }
});

bot.hears('❓ Bantuan', async (ctx) => {
  await ctx.reply(
    `ℹ️ PANDUAN PENGGUNAAN BOT\n\n1️⃣ REGISTRASI NOMOR:\n   • Pilih menu Registrasi\n   • Masukkan nomor: 62812xxxxx\n   • Tunggu SMS OTP\n   • Masukkan 6 digit OTP\n\n2️⃣ MASALAH UMUM:\n   • SMS tidak masuk: Cek jaringan\n   • Nomor sudah terdaftar: Gunakan nomor lain`
  );
});

bot.catch((err, ctx) => {
  logger.error('Telegraf error:', err);
  ctx.reply('❌ Terjadi kesalahan pada bot').catch(() => {});
});

process.on('SIGINT', async () => {
  logger.info('Shutting down bot gracefully...');
  await closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Shutting down bot...');
  await closeDatabase();
  process.exit(0);
});

(async () => {
  try {
    await initDatabase();
    await bot.launch();
    logger.info('Bot launched successfully');
    console.log('\n🤖 WhatsApp Registration Bot is running...\n');
  } catch (error) {
    logger.error('Failed to launch bot:', error);
    process.exit(1);
  }
})();
