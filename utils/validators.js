import logger from '../config/logger.js';

class Validators {
  validatePhoneNumber(phone) {
    phone = phone.replace(/[\s\-\+\(\)]/g, '');

    if (phone.length < 10 || phone.length > 15) {
      return { valid: false, error: 'Panjang nomor tidak valid (10-15 digit)' };
    }

    if (!/^\d+$/.test(phone)) {
      return { valid: false, error: 'Nomor hanya boleh mengandung digit' };
    }

    const validCountryCodes = ['62', '1', '44', '91', '55', '351', '34', '39'];
    const hasValidCode = validCountryCodes.some(code => phone.startsWith(code));

    if (!hasValidCode) {
      return { valid: false, error: 'Kode negara tidak didukung' };
    }

    if (phone.startsWith('0')) {
      phone = '62' + phone.substring(1);
    }

    logger.info(`Phone number validated: ${phone}`);

    return { valid: true, phone };
  }

  validateOTP(otp) {
    const cleanOTP = otp.trim();

    if (!/^\d{6}$/.test(cleanOTP)) {
      return { valid: false, error: 'Kode OTP harus 6 digit angka' };
    }

    return { valid: true, otp: cleanOTP };
  }

  validateUserId(userId) {
    if (!Number.isInteger(userId) || userId <= 0) {
      return { valid: false, error: 'User ID tidak valid' };
    }

    return { valid: true };
  }
}

export default new Validators();
