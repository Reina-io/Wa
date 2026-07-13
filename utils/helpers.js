import logger from '../config/logger.js';

export class BotHelpers {
  static formatErrorMessage(error) {
    const errorMessages = {
      'NETWORK_ERROR': 'Masalah jaringan, coba lagi nanti',
      'TIMEOUT': 'Waktu habis, silakan coba lagi',
      'RATE_LIMIT': 'Terlalu banyak percobaan, tunggu beberapa menit',
      'INVALID_OTP': 'Kode OTP salah, silakan coba lagi',
      'EXPIRED_OTP': 'Kode OTP kadaluarsa, minta ulang'
    };
    return errorMessages[error] || `${error}`;
  }

  static formatSuccessMessage(message) {
    return `${message}`;
  }

  static getMainMenu() {
    return {
      reply_markup: {
        keyboard: [
          [{ text: '📱 Registrasi Nomor WhatsApp' }],
          [{ text: '📦 Ambil Nomor Terdaftar' }],
          [{ text: '📋 Lihat Data Saya' }],
          [{ text: '❓ Bantuan' }]
        ],
        resize_keyboard: true,
        one_time_keyboard: false
      }
    };
  }

  static formatCountdown(milliseconds) {
    const seconds = Math.ceil(milliseconds / 1000);
    if (seconds < 60) return `${seconds} detik`;
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} menit`;
  }

  static sanitizeInput(input) {
    return input.trim().replace(/[<>\"'`]/g, '');
  }

  static generateSessionKey(userId) {
    return `user_${userId}_${Date.now()}`;
  }

  static logUserAction(userId, action, details = {}) {
    logger.info(`User Action: ${action}`, {
      userId,
      timestamp: new Date().toISOString(),
      ...details
    });
  }
}

export default BotHelpers;
