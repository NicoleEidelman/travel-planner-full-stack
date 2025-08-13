// No-op translate service – keeps API surface but doesn't call any external service.
module.exports = {
  /**
   * @param {string} text
   * @param {string} targetLang - ignored
   * @returns {Promise<{ text: string, translated: string, detectedLang: string }>}
   */
  async translate(text, targetLang = 'en') {
    return { text, translated: text, detectedLang: targetLang };
  },
};
