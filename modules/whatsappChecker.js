import { execSync } from 'child_process';
import logger from '../config/logger.js';

class WhatsAppChecker {
  constructor() {
    this.useLocalLibrary = true;
  }

  async checkPhoneRegistration(phoneNumber) {
    try {
      logger.info(`Checking phone registration: ${phoneNumber}`);

      const cacheResult = await this.checkViaCache(phoneNumber);
      if (cacheResult !== null) {
        return cacheResult;
      }

      return await this.checkViaYowsup(phoneNumber);
    } catch (error) {
      logger.error(`Error checking phone: ${error.message}`, { phone: phoneNumber });

      return {
        isRegistered: null,
        error: this.parseError(error)
      };
    }
  }

  async checkViaYowsup(phoneNumber) {
    try {
      logger.info(`Checking via Yowsup for: ${phoneNumber}`);

      const command = `yowsup-cli demos --phone ${phoneNumber} --status`;

      const result = execSync(command, {
        encoding: 'utf-8',
        timeout: 30000,
        stdio: ['pipe', 'pipe', 'ignore']
      });

      const isRegistered = 
        result.toLowerCase().includes('active') ||
        result.toLowerCase().includes('registered') ||
        result.toLowerCase().includes('exists');

      logger.info(`Yowsup check ${phoneNumber}: ${isRegistered ? 'registered' : 'not registered'}`);

      return {
        isRegistered,
        method: 'yowsup',
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      logger.error(`Yowsup error: ${error.message}`);

      return {
        isRegistered: null,
        error: 'Gagal memeriksa status nomor via Yowsup',
        method: 'yowsup'
      };
    }
  }

  async checkViaCache(phoneNumber) {
    try {
      const { getDatabase } = await import('../config/database.js');
      const db = getDatabase();

      const cached = await db.get(
        `SELECT * FROM registered_accounts WHERE phone_number = ? LIMIT 1`,
        [phoneNumber]
      );

      if (cached && cached.status === 'active') {
        logger.info(`Phone found in local cache: ${phoneNumber}`);
        return {
          isRegistered: true,
          method: 'local-cache',
          cached: true,
          registeredDate: cached.registration_date
        };
      }

      return null;
    } catch (error) {
      logger.warn(`Cache check error: ${error.message}`);
      return null;
    }
  }

  parseError(error) {
    const messages = {
      'ECONNREFUSED': 'Koneksi ditolak, pastikan Yowsup terinstall',
      'ETIMEDOUT': 'Timeout, coba lagi',
      'ENOENT': 'Yowsup tidak ditemukan, silakan install: pip install yowsup2'
    };

    return messages[error.code] || error.message || 'Terjadi kesalahan';
  }
}

export default new WhatsAppChecker();
