import logger from '../config/logger.js';

class IPRotator {
  constructor() {
    this.proxies = process.env.PROXY_LIST
      ? process.env.PROXY_LIST.split(',').map(p => p.trim())
      : [];
    this.currentIndex = 0;
    this.useProxy = process.env.USE_PROXY === 'true';
  }

  getRandomIP() {
    if (!this.proxies.length || !this.useProxy) {
      logger.debug('No proxies configured, using direct connection');
      return null;
    }

    const randomIndex = Math.floor(Math.random() * this.proxies.length);
    this.currentIndex = randomIndex;
    const proxy = this.proxies[randomIndex];
    logger.debug(`Using proxy: ${proxy}`);
    return proxy;
  }

  getNextIP() {
    if (!this.proxies.length || !this.useProxy) {
      return null;
    }
    this.currentIndex = (this.currentIndex + 1) % this.proxies.length;
    return this.proxies[this.currentIndex];
  }

  formatProxyUrl(proxy) {
    if (!proxy) return null;
    return proxy.startsWith('http') ? proxy : `http://${proxy}`;
  }

  getAxiosConfig() {
    if (!this.useProxy) {
      return {
        timeout: 30000,
        headers: { 'User-Agent': this.getRandomUserAgent() }
      };
    }

    const proxy = this.getRandomIP();
    const proxyUrl = this.formatProxyUrl(proxy);

    return {
      proxy: proxyUrl ? { protocol: 'http', host: proxyUrl.split('//')[1].split(':')[0], port: proxyUrl.split(':')[2] } : undefined,
      timeout: 30000,
      headers: { 'User-Agent': this.getRandomUserAgent() }
    };
  }

  getRandomUserAgent() {
    const agents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:89.0) Gecko/20100101 Firefox/89.0'
    ];
    return agents[Math.floor(Math.random() * agents.length)];
  }
}

export default new IPRotator();
