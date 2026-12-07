const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.goto('file:///home/user/fuego/stampe/citofono-gallotti.html');
  await p.pdf({ path: '/home/user/fuego/stampe/citofono-gallotti.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
  await b.close();
})();
