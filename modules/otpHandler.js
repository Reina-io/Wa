import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../config/database.js';
import logger from '../config/logger.js';

class OTPHandler {
  constructor() {
    this.OTP_TIMEOUT = parseInt(process.env.OTP_TIMEOUT || '120000');
    this.sessions = new Map();
  }

  async createOTPSession(userId, phoneNumber) {
    try {
      const sessionId = uuidv4();
      const expiresAt = new Date(Date.now() + this.OTP_TIMEOUT);

      const db = getDatabase();
      await db.run(
        `INSERT INTO registration_sessions (id, user_id, phone_number, status, expires_at)
         VALUES (?, ?, ?, 'pending', ?)`,
        [sessionId, userId, phoneNumber, expiresAt]
      );

      this.setAutoCleanup(sessionId, userId);

      logger.info(`OTP session created: ${sessionId}`);

      return { sessionId, expiresAt, timeout: this.OTP_TIMEOUT };
    } catch (error) {
      logger.error(`Error creating session: ${error.message}`);
      throw error;
    }
  }

  async saveOTP(sessionId, phoneNumber, otpCode) {
    try {
      const db = getDatabase();
      const otpId = uuidv4();
      const expiresAt = new Date(Date.now() + this.OTP_TIMEOUT);

      await db.run(
        `INSERT INTO otp_history (id, session_id, phone_number, otp_code, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
        [otpId, sessionId, phoneNumber, otpCode, expiresAt]
      );

      logger.info(`OTP saved for session: ${sessionId}`);
      return otpId;
    } catch (error) {
      logger.error(`Error saving OTP: ${error.message}`);
      throw error;
    }
  }

  async verifyOTP(sessionId, inputOTP) {
    try {
      const db = getDatabase();

      const otp = await db.get(
        `SELECT * FROM otp_history WHERE session_id = ? AND expires_at > datetime('now') ORDER BY created_at DESC LIMIT 1`,
        [sessionId]
      );

      if (!otp) {
        return { success: false, message: 'Kode OTP telah kadaluarsa' };
      }

      if (otp.otp_code !== inputOTP) {
        await db.run(`UPDATE otp_history SET attempts = attempts + 1 WHERE id = ?`, [otp.id]);
        return { success: false, message: 'Kode OTP salah' };
      }

      logger.info(`OTP verified: ${sessionId}`);
      return { success: true, message: 'Kode OTP benar!' };
    } catch (error) {
      logger.error(`Error verifying: ${error.message}`);
      throw error;
    }
  }

  async cleanupExpiredSession(sessionId) {
    try {
      const db = getDatabase();

      await db.run(
        `UPDATE registration_sessions SET status = 'expired' WHERE id = ? AND status = 'pending'`,
        [sessionId]
      );

      this.sessions.delete(sessionId);
      logger.info(`Session cleaned: ${sessionId}`);
      return true;
    } catch (error) {
      logger.error(`Cleanup error: ${error.message}`);
      return false;
    }
  }

  setAutoCleanup(sessionId, userId) {
    const timeout = setTimeout(async () => {
      await this.cleanupExpiredSession(sessionId);
      logger.info(`Auto cleanup done: ${sessionId}`);
    }, this.OTP_TIMEOUT + 5000);

    this.sessions.set(sessionId, { timeout, userId });
  }

  async cancelSession(sessionId) {
    try {
      const db = getDatabase();
      await db.run(`UPDATE registration_sessions SET status = 'cancelled' WHERE id = ?`, [sessionId]);

      const session = this.sessions.get(sessionId);
      if (session) {
        clearTimeout(session.timeout);
        this.sessions.delete(sessionId);
      }

      logger.info(`Session cancelled: ${sessionId}`);
      return true;
    } catch (error) {
      logger.error(`Cancel error: ${error.message}`);
      return false;
    }
  }

  async getSessionInfo(sessionId) {
    try {
      const db = getDatabase();
      return await db.get(`SELECT * FROM registration_sessions WHERE id = ?`, [sessionId]);
    } catch (error) {
      logger.error(`Get session error: ${error.message}`);
      return null;
    }
  }
}

export default new OTPHandler();
