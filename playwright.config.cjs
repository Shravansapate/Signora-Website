const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
 testDir: './tests', timeout: 45000, workers: 1,
 use: { baseURL: process.env.SORA_TEST_URL || 'http://127.0.0.1:39872', browserName: 'chromium', channel: 'msedge', headless: true },
 webServer: process.env.SORA_TEST_URL ? undefined : { command: 'node server.js', url: 'http://127.0.0.1:39872', env: { PORT:'39872' }, reuseExistingServer:true },
 reporter:[['list'], ['json', {outputFile:'test-results/report.json'}]],
});
