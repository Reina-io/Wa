import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.join(__dirname, '../data/whatsapp_accounts.db');

let db = null;

export async function initDatabase() {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database
    });

    await db.exec(`
      CREATE TABLE IF NOT EXISTS registration_sessions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        phone_number TEXT NOT NULL,
        country_code TEXT,
        status TEXT DEFAULT 'pending',
        otp_code TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME,
        attempts INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS registered_accounts (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        phone_number TEXT NOT NULL UNIQUE,
        country_code TEXT,
        access_token TEXT,
        session_id TEXT,
        registration_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'active'
      );

      CREATE TABLE IF NOT EXISTS otp_history (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        phone_number TEXT NOT NULL,
        otp_code TEXT,
        attempts INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME,
        FOREIGN KEY (session_id) REFERENCES registration_sessions(id)
      );

      CREATE INDEX IF NOT EXISTS idx_phone ON registered_accounts(phone_number);
      CREATE INDEX IF NOT EXISTS idx_user_id ON registration_sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_status ON registration_sessions(status);
    `);

    logger.info('Database initialized successfully');
    return db;
  } catch (error) {
    logger.error('Database initialization error:', error);
    throw error;
  }
}

export function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

export async function closeDatabase() {
  if (db) {
    await db.close();
    logger.info('Database connection closed');
  }
}
