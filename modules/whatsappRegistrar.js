import { execSync } from 'child_process';
import logger from '../config/logger.js';

class WhatsAppRegistrar {
  constructor() {
    this.languageMap = {
      '62': 'id', '1': 'en', '44': 'en', '91': 'en',
      '55': 'pt', '351': 'pt', '34': 'es', '39': 'it'
    };
  }

  async requestSmsOTP(phoneNumber) {
    try {
      const cc = this.getCountryCode(phoneNumber);
      const language = this.getLanguage(cc);

      logger.info(`Requesting SMS OTP for: ${phoneNumber} (${language})`);

      const command = `yowsup-cli registration --requestcode sms --phone ${phoneNumber} --cc ${this.getNumericCC(cc)}`;

      const result = execSync(command, {
        encoding: 'utf-8',
        timeout: 30000,
        stdio: ['pipe', 'pipe', 'ignore']
      });

      if (result.toLowerCase().includes('sent') || result.toLowerCase().includes('sms')) {
        logger.info(`SMS OTP sent to ${phoneNumber}`);
        return {
          success: true,
          sessionId: `session_${phoneNumber}_${Date.now()}`,
          message: 'Kode SMS OTP telah dikirim ke nomor Anda'
        };
      }

      throw new Error('SMS request failed');
    } catch (error) {
      logger.error(`SMS request error: ${error.message}`);

      return {
        success: false,
        error: this.parseRegistrationError(error),
        troubleshoot: this.getTroubleshootingGuide()
      };
    }
  }

  async verifyOTP(phoneNumber, otp) {
    try {
      logger.info(`Verifying OTP for: ${phoneNumber}`);

      const command = `yowsup-cli registration --register ${otp} --phone ${phoneNumber}`;

      const result = execSync(command, {
        encoding: 'utf-8',
        timeout: 30000,
        stdio: ['pipe', 'pipe', 'ignore']
      });

      if (result.toLowerCase().includes('success') || result.toLowerCase().includes('registered')) {
        logger.info(`OTP verified for ${phoneNumber}`);
        return {
          success: true,
          accessToken: `token_${phoneNumber}_${Date.now()}`,
          sessionId: `session_${phoneNumber}_${Date.now()}`,
          message: 'Registrasi berhasil!'
        };
      }

      throw new Error('Verification failed');
    } catch (error) {
      logger.error(`Verification error: ${error.message}`);

      return {
        success: false,
        error: 'Kode OTP salah atau kadaluarsa'
      };
    }
  }

  async retrieveOTPFromDevice(phoneNumber) {
    try {
      logger.info(`Retrieving OTP from device: ${phoneNumber}`);

      const command = `adb shell content query --uri content://sms/inbox --sort date DESC | grep -oE '[0-9]{6}'`;

      const result = execSync(command, {
        encoding: 'utf-8',
        timeout: 10000,
        stdio: ['pipe', 'pipe', 'ignore']
      });

      const otpMatch = result.match(/(\d{6})/);
      if (otpMatch) {
        logger.info(`OTP retrieved: ${phoneNumber}`);
        return {
          success: true,
          otp: otpMatch[1],
          message: 'Kode OTP berhasil diambil'
        };
      }

      throw new Error('OTP not found in SMS');
    } catch (error) {
      logger.error(`Device OTP retrieval error: ${error.message}`);

      return {
        success: false,
        error: 'Tidak ada kode OTP terdeteksi',
        troubleshoot: ['Pastikan nomor sudah ditambahkan di perangkat', 'Tunggu hingga SMS masuk', 'Periksa SMS inbox']
      };
    }
  }

  getCountryCode(phoneNumber) {
    const codes = {
      '62': 'ID', '1': 'US', '44': 'GB', '91': 'IN',
      '55': 'BR', '351': 'PT', '34': 'ES', '39': 'IT'
    };

    for (const [code, country] of Object.entries(codes)) {
      if (phoneNumber.startsWith(code)) return country;
    }
    return 'US';
  }

  getNumericCC(countryCode) {
    const map = {
      'ID': '62', 'US': '1', 'GB': '44', 'IN': '91',
      'BR': '55', 'PT': '351', 'ES': '34', 'IT': '39'
    };
    return map[countryCode] || '1';
  }

  getLanguage(cc) {
    return this.languageMap[this.getNumericCC(cc)] || 'en';
  }

  parseRegistrationError(error) {
    if (error.message.includes('No such file')) {
      return 'Yowsup tidak ditemukan. Install dengan: pip install yowsup2';
    }
    return error.message || 'Terjadi kesalahan saat registrasi';
  }

  getTroubleshootingGuide() {
    return [
      '1. Pastikan Yowsup terinstall: pip install yowsup2',
      '2. Nomor harus aktif dan punya paket SMS',
      '3. Cek koneksi internet',
      '4. Tunggu beberapa menit jika rate limited',
      '5. Coba dengan nomor lain jika ini gagal'
    ];
  }
}

export default new WhatsAppRegistrar();
