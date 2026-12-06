import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT = '/Users/numan/Desktop/etsyniche';
const PRODUCT = path.join(ROOT, 'output/christmas-gift-card-book');
const MEDIA = path.join(PRODUCT, 'Etsy_Listing_Media_v2');
const ASSETS = path.join(MEDIA, 'assets');
const PHOTOS = path.join(MEDIA, 'Photos');
const PREVIEW = path.join(MEDIA, 'Preview');
const UPLOAD = path.join(MEDIA, 'Upload_Package');
const W = 2000;
const H = 2586;
const scriptFontUri = `data:font/ttf;base64,${fs.readFileSync('/System/Library/Fonts/Supplemental/Apple Chancery.ttf').toString('base64')}`;

for (const dir of [MEDIA, ASSETS, PHOTOS, PREVIEW, UPLOAD]) fs.mkdirSync(dir, { recursive: true });

const bgPath = path.join(ASSETS, 'blush_snow_background.png');
const printerPath = path.join(ASSETS, 'printer_scene_blank.png');
const bookPath = path.join(ASSETS, 'open_book_scene_blank.png');

const cards = (category, file) => path.join(PRODUCT, 'PNG/Cards', category, file);
const covers = (category, file) => path.join(PRODUCT, 'PNG/Covers', category, file);
const messages = (category, file) => path.join(PRODUCT, 'PNG/Message_Cards', category, file);

const xml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const svg = (body, width = W, height = H) => Buffer.from(
  `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
);

const centeredText = ({ text, y, size, color = '#111111', family = 'Avenir Next', weight = 700, style = 'normal', tracking = 0, width = W, x = W / 2, opacity = 1 }) =>
  `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}" opacity="${opacity}" font-family="${family}" font-size="${size}" font-weight="${weight}" font-style="${style}" letter-spacing="${tracking}">${xml(text)}</text>`;

const leftText = ({ text, x, y, size, color = '#111111', family = 'Avenir Next', weight = 600, style = 'normal', tracking = 0, opacity = 1 }) =>
  `<text x="${x}" y="${y}" text-anchor="start" fill="${color}" opacity="${opacity}" font-family="${family}" font-size="${size}" font-weight="${weight}" font-style="${style}" letter-spacing="${tracking}">${xml(text)}</text>`;

const multiline = ({ lines, x = W / 2, y, size, lineHeight = size * 1.22, color = '#111111', family = 'Avenir Next', weight = 600, anchor = 'middle', style = 'normal', tracking = 0 }) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}" font-family="${family}" font-size="${size}" font-weight="${weight}" font-style="${style}" letter-spacing="${tracking}">${lines.map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${xml(line)}</tspan>`).join('')}</text>`;

const titleGraphic = (main, script, { mainY = 165, mainSize = 192, scriptY = 330, scriptSize = 128, scriptColor = '#11752C', mainColor = '#D6080B' } = {}) => svg(`
  <style>@font-face{font-family:'AhenkScript';src:url('${scriptFontUri}') format('truetype');font-weight:400;}</style>
  ${centeredText({ text: main, y: mainY, size: mainSize, color: mainColor, family: 'Georgia', weight: 700, style: 'italic', tracking: 3 })}
  <text x="1000" y="${scriptY}" text-anchor="middle" fill="${scriptColor}" font-family="AhenkScript" font-size="${scriptSize}" font-weight="400">${xml(script)}</text>
`);

const pill = (text, x, y, w, h, fill = '#FFFFFFE8', color = '#11752C', stroke = '#D9C9C3') => svg(`
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
  ${centeredText({ text, x: x + w / 2, y: y + h * 0.68, size: h * 0.38, color, family: 'Avenir Next', weight: 700, tracking: 2 })}
`);

async function base(background = bgPath, overlay = true) {
  const image = sharp(background).resize(W, H, { fit: 'cover' });
  if (!overlay) return image.png().toBuffer();
  return image.composite([{ input: svg(`
    <defs>
      <radialGradient id="wash" cx="50%" cy="46%" r="60%">
        <stop offset="0%" stop-color="#FFFEFA" stop-opacity="0.84"/>
        <stop offset="58%" stop-color="#FFFEFA" stop-opacity="0.53"/>
        <stop offset="100%" stop-color="#FFF8F2" stop-opacity="0.08"/>
      </radialGradient>
    </defs>
    <rect width="2000" height="2586" fill="url(#wash)"/>
  `) }]).png().toBuffer();
}

async function framedPage(file, width, height, { rotation = 0, border = 10, shadow = 22, radius = 0 } = {}) {
  const innerW = width - border * 2;
  const innerH = height - border * 2;
  const art = await sharp(file).resize(innerW, innerH, { fit: 'cover' }).png().toBuffer();
  const plate = await sharp({ create: { width: width + shadow * 2, height: height + shadow * 2, channels: 4, background: '#00000000' } })
    .composite([
      { input: svg(`<rect x="${shadow + 8}" y="${shadow + 10}" width="${width}" height="${height}" rx="${radius}" fill="#00000045"/>`, width + shadow * 2, height + shadow * 2), blend: 'over' },
      { input: svg(`<rect x="${shadow}" y="${shadow}" width="${width}" height="${height}" rx="${radius}" fill="#FFFDF9" stroke="#E4D9D2" stroke-width="3"/>`, width + shadow * 2, height + shadow * 2), blend: 'over' },
      { input: art, left: shadow + border, top: shadow + border }
    ])
    .png()
    .toBuffer();
  if (!rotation) return plate;
  return sharp(plate).rotate(rotation, { background: '#00000000' }).png().toBuffer();
}

async function twoUpSheet(leftFile, rightFile, width, height, label) {
  const margin = Math.round(width * 0.045);
  const gap = Math.round(width * 0.055);
  const pageH = Math.round(height * 0.77);
  const pageW = Math.round(pageH * 5 / 7);
  const artLeft = await sharp(leftFile).resize(pageW, pageH, { fit: 'cover' }).png().toBuffer();
  const artRight = await sharp(rightFile).resize(pageW, pageH, { fit: 'cover' }).png().toBuffer();
  const startX = Math.round((width - (pageW * 2 + gap)) / 2);
  const y = Math.round(height * 0.115);
  return sharp({ create: { width, height, channels: 4, background: '#00000000' } })
    .composite([
      { input: svg(`<rect x="18" y="20" width="${width - 36}" height="${height - 36}" rx="10" fill="#0000003A"/>`, width, height) },
      { input: svg(`<rect x="8" y="8" width="${width - 36}" height="${height - 36}" rx="10" fill="#FFFEFC" stroke="#DDD2CC" stroke-width="3"/><path d="M ${width / 2} 35 V ${height - 62}" stroke="#BEB7B2" stroke-width="2" stroke-dasharray="12 10"/>${centeredText({ text: label, x: width / 2, y: height - 28, size: 26, color: '#5B514D', tracking: 2, width })}`, width, height) },
      { input: artLeft, left: startX, top: y },
      { input: artRight, left: startX + pageW + gap, top: y }
    ])
    .png()
    .toBuffer();
}

async function bookSpread(leftFile, rightFile, width, height) {
  const outer = 22;
  const gap = 44;
  const pageH = height - 54;
  const pageW = Math.floor((width - outer * 2 - gap) / 2);
  const left = await sharp(leftFile).resize(pageW, pageH, { fit: 'cover' }).png().toBuffer();
  const right = await sharp(rightFile).resize(pageW, pageH, { fit: 'cover' }).png().toBuffer();
  const rings = Array.from({ length: 15 }, (_, i) => {
    const yy = 36 + i * ((height - 72) / 14);
    return `<path d="M ${width / 2 - 24} ${yy} C ${width / 2 - 6} ${yy - 13}, ${width / 2 + 7} ${yy - 13}, ${width / 2 + 24} ${yy}" fill="none" stroke="#282828" stroke-width="6" stroke-linecap="round"/>`;
  }).join('');
  return sharp({ create: { width: width + 28, height: height + 28, channels: 4, background: '#00000000' } })
    .composite([
      { input: svg(`<rect x="24" y="26" width="${width}" height="${height}" rx="8" fill="#00000038"/>`, width + 28, height + 28) },
      { input: svg(`<rect x="10" y="10" width="${width}" height="${height}" rx="8" fill="#F7F3EE" stroke="#D9CBC3" stroke-width="3"/><rect x="${width / 2 - 10}" y="18" width="20" height="${height - 16}" fill="#7C7069" opacity="0.25"/>${rings}`, width + 28, height + 28) },
      { input: left, left: 10 + outer, top: 20 },
      { input: right, left: 10 + outer + pageW + gap, top: 20 }
    ])
    .png()
    .toBuffer();
}

async function saveJpg(fileName, background, layers) {
  const out = path.join(PHOTOS, fileName);
  await sharp(background).composite(layers).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toFile(out);
  return out;
}

async function image01() {
  const sample = [
    cards('Teen', '01_Your_Choice.png'), cards('Teen', '02_Gaming_Night.png'), cards('College', '11_Coffee_Break.png'), cards('College', '12_Study_Fuel.png'),
    cards('Kids', '21_Toy_Shop_Treat.png'), cards('Kids', '22_Book_Adventure.png'), cards('Parents', '31_Dinner_Is_On_Us.png'), cards('Parents', '32_Cozy_Night_In.png'),
    cards('Teachers', '41_Coffee_on_Us.png'), cards('Teachers', '42_Classroom_Refresh.png'), cards('General', '51_Merry_Bright.png'), cards('General', '52_A_Little_Treat.png')
  ];
  const layers = [{ input: titleGraphic('60 CHRISTMAS', 'Gift Card Holders') }, { input: pill('DIGITAL • EDITABLE • PRINTABLE', 610, 395, 780, 76) }];
  const xs = [142, 572, 1002, 1432];
  const ys = [510, 1105, 1700];
  for (let i = 0; i < sample.length; i++) layers.push({ input: await framedPage(sample[i], 390, 546, { border: 8, shadow: 18 }), left: xs[i % 4], top: ys[Math.floor(i / 4)] });
  layers.push({ input: svg(`${centeredText({ text: 'TEEN • COLLEGE • KIDS • PARENTS • TEACHERS • GENERAL', y: 2450, size: 42, color: '#6B534A', tracking: 2 })}`) });
  return saveJpg('01_60_Christmas_Gift_Card_Holders.jpg', await base(), layers);
}

async function image02() {
  const sample = [
    cards('Teen', '03_Movie_Marathon.png'), cards('Teen', '04_Style_Upgrade.png'), cards('College', '13_Grocery_Run.png'), cards('College', '14_Dorm_Refresh.png'),
    cards('Kids', '23_Craft_Time.png'), cards('Kids', '24_Movie_Fun.png'), cards('Parents', '33_Coffee_Together.png'), cards('Parents', '34_Home_Refresh.png'),
    cards('Teachers', '43_Book_Nook_Fund.png'), cards('Teachers', '44_Sweet_Thank_You.png'), cards('General', '53_Choose_Your_Joy.png'), cards('General', '54_Holiday_Cheer.png')
  ];
  const layers = [{ input: titleGraphic('MORE CHRISTMAS', 'Gift Card Ideas', { mainSize: 178 }) }, { input: pill('A GIFT-CARD POCKET ON EVERY HOLDER', 540, 395, 920, 76) }];
  const xs = [142, 572, 1002, 1432];
  const ys = [510, 1105, 1700];
  for (let i = 0; i < sample.length; i++) layers.push({ input: await framedPage(sample[i], 390, 546, { border: 8, shadow: 18 }), left: xs[i % 4], top: ys[Math.floor(i / 4)] });
  layers.push({ input: svg(`${centeredText({ text: 'COFFEE • MOVIES • BOOKS • TREATS • SELF-CARE • AND MORE', y: 2450, size: 40, color: '#6B534A', tracking: 1.5 })}`) });
  return saveJpg('02_More_Gift_Card_Designs.jpg', await base(), layers);
}

async function image03() {
  const left = cards('General', '57_Winter_Wishes.png');
  const right = cards('Teachers', '50_You_Make_a_Difference.png');
  const single = await framedPage(covers('General', '76_Christmas_Gift_Card_Book.png'), 610, 854, { border: 12, shadow: 24 });
  const letter = await twoUpSheet(left, right, 990, 760, 'US LETTER • TWO-UP PRINT SHEET');
  const a4 = await twoUpSheet(cards('Teen', '08_Cozy_Day.png'), cards('College', '20_Weekend_Adventure.png'), 990, 705, 'A4 • TWO-UP PRINT SHEET');
  return saveJpg('03_Three_Print_Formats.jpg', await base(), [
    { input: titleGraphic('INCLUDED', '3 Print Formats', { mainSize: 210 }) },
    { input: pill('PRINT THE WAY THAT WORKS FOR YOU', 590, 405, 820, 72) },
    { input: single, left: 105, top: 660 },
    { input: svg(`${centeredText({ text: '5×7 INCH', x: 430, y: 1605, size: 74, color: '#D6080B', family: 'Georgia', weight: 700, style: 'italic' })}${centeredText({ text: 'INDIVIDUAL PAGES', x: 430, y: 1665, size: 32, color: '#11752C', tracking: 2 })}`) },
    { input: letter, left: 850, top: 565 },
    { input: a4, left: 850, top: 1450 },
    { input: svg(`${multiline({ lines: ['High-resolution files for home printing', 'or your favorite professional print shop'], y: 2380, size: 48, color: '#5E4D47', lineHeight: 62 })}`) }
  ]);
}

async function image04() {
  let scene = await base(bookPath, false);
  const leftArt = await sharp(cards('Teen', '02_Gaming_Night.png')).resize(770, 1078, { fit: 'cover' }).png().toBuffer();
  const rightArt = await sharp(cards('College', '11_Coffee_Break.png')).resize(770, 1078, { fit: 'cover' }).png().toBuffer();
  scene = await sharp(scene).composite([
    { input: leftArt, left: 185, top: 958 },
    { input: rightArt, left: 1045, top: 958 }
  ]).png().toBuffer();
  return saveJpg('04_Editable_Template.jpg', scene, [
    { input: titleGraphic('CHRISTMAS', 'Gift Card Book', { mainY: 160, scriptY: 320 }) },
    { input: pill('EDITABLE TEMPLATE', 675, 390, 650, 84, '#FFFFFFEA', '#111111') },
    { input: svg(`${multiline({ lines: ['IMPORT TO CANVA OR EDIT IN POWERPOINT', 'Change text, colors and personal details'], y: 2240, size: 46, lineHeight: 70, color: '#4A3E39', weight: 700 })}${centeredText({ text: 'PERSONALIZE • DOWNLOAD • PRINT', y: 2435, size: 42, color: '#11752C', tracking: 4 })}`) }
  ]);
}

async function image05() {
  const files = [
    covers('Teen', '61_Merry_Vibes.png'), covers('College', '64_Campus_Christmas.png'), covers('Kids', '67_Santa_s_Surprise_Book.png'),
    covers('Parents', '70_With_Love_This_Christmas.png'), covers('Teachers', '73_A_Holiday_Thank_You.png'), covers('General', '76_Christmas_Gift_Card_Book.png')
  ];
  const positions = [
    [90, 625, -7], [390, 555, -3], [710, 500, 1], [1030, 535, 4], [1340, 610, 7], [740, 1290, 0]
  ];
  const layers = [{ input: titleGraphic('18 DIFFERENT', 'Cover Designs', { mainSize: 178 }) }, { input: pill('THREE COVERS FOR EACH RECIPIENT COLLECTION', 440, 395, 1120, 72) }];
  for (let i = 0; i < files.length; i++) {
    const [x, y, r] = positions[i];
    layers.push({ input: await framedPage(files[i], i === 5 ? 540 : 445, i === 5 ? 756 : 623, { rotation: r, border: 10, shadow: 24 }), left: x, top: y });
  }
  layers.push({ input: svg(`${multiline({ lines: ['TEEN • COLLEGE • KIDS • PARENTS', 'TEACHERS • GENERAL'], y: 2260, size: 52, lineHeight: 72, color: '#11752C', weight: 700, tracking: 2 })}${centeredText({ text: 'Choose one favorite—or mix and match the complete collection.', y: 2455, size: 40, color: '#5F504A' })}`) });
  return saveJpg('05_18_Cover_Designs.jpg', await base(), layers);
}

async function image06() {
  const files = [
    messages('Teen', '79_A_Little_Note_for_You.png'), messages('Kids', '84_Merry_Christmas.png'),
    messages('Parents', '85_A_Little_Note_for_You.png'), messages('General', '90_Merry_Christmas.png')
  ];
  const positions = [[150, 615, -4], [1020, 600, 4], [260, 1340, 3], [930, 1325, -3]];
  const layers = [{ input: titleGraphic('INCLUDES', '12 Message Pages', { mainSize: 198 }) }, { input: pill('A LITTLE NOTE + MERRY CHRISTMAS', 535, 400, 930, 72) }];
  for (let i = 0; i < files.length; i++) {
    const [x, y, r] = positions[i];
    layers.push({ input: await framedPage(files[i], 650, 910, { rotation: r, border: 12, shadow: 26 }), left: x, top: y });
  }
  layers.push({ input: svg(`${centeredText({ text: 'Add a warm opening note or a heartfelt final message.', y: 2450, size: 44, color: '#5F504A' })}`) });
  return saveJpg('06_12_Message_Pages.jpg', await base(), layers);
}

async function image07() {
  const groups = [
    ['TEEN', covers('Teen', '63_Christmas_Your_Way.png')], ['COLLEGE', covers('College', '66_A_Little_Help_for_the_Semester.png')],
    ['KIDS', covers('Kids', '68_Christmas_Magic_Inside.png')], ['PARENTS', covers('Parents', '72_Merry_Moments.png')],
    ['TEACHERS', covers('Teachers', '75_You_Make_Spirits_Bright.png')], ['GENERAL', covers('General', '78_Merry_Bright.png')]
  ];
  const xs = [175, 745, 1315];
  const ys = [595, 1530];
  const layers = [{ input: titleGraphic('6 MATCHING', 'Recipient Collections', { mainSize: 180, scriptSize: 112 }) }, { input: pill('TEN HOLDERS • THREE COVERS • TWO MESSAGE PAGES EACH', 350, 405, 1300, 72) }];
  for (let i = 0; i < groups.length; i++) {
    const [name, file] = groups[i];
    const col = i % 3;
    const row = Math.floor(i / 3);
    layers.push({ input: await framedPage(file, 470, 658, { border: 10, shadow: 22 }), left: xs[col], top: ys[row] });
    layers.push({ input: pill(name, xs[col] + 60, ys[row] + 705, 350, 65, '#D6080BEA', '#FFFFFF', '#FFFFFF70') });
  }
  return saveJpg('07_Six_Coordinated_Collections.jpg', await base(), layers);
}

async function image08() {
  let scene = await base(printerPath, false);
  const sheet = await twoUpSheet(cards('General', '55_Cozy_Christmas.png'), cards('Teachers', '41_Coffee_on_Us.png'), 1250, 700, 'US LETTER / A4 • TWO CARDS PER SHEET');
  const rotatedSheet = await sharp(sheet).rotate(-3, { background: '#00000000' }).png().toBuffer();
  scene = await sharp(scene).composite([{ input: rotatedSheet, left: 50, top: 1655 }]).png().toBuffer();
  return saveJpg('08_Super_Easy_To_Print.jpg', scene, [
    { input: svg(`<style>@font-face{font-family:'AhenkScript';src:url('${scriptFontUri}') format('truetype');font-weight:400;}</style>${leftText({ text: 'PRINT IT', x: 115, y: 215, size: 180, color: '#D6080B', family: 'Georgia', weight: 700, style: 'italic' })}<text x="125" y="355" fill="#11752C" font-family="AhenkScript" font-size="124" font-weight="400">your way</text>`) },
    { input: svg(`<rect x="110" y="470" width="800" height="240" rx="28" fill="#FFFFFFE8" stroke="#C9B7AE" stroke-width="4"/>${multiline({ lines: ['CUSTOMIZE & PRINT', 'AS MANY AS YOU NEED'], x: 510, y: 555, size: 58, lineHeight: 75, color: '#D6080B', weight: 800, tracking: 1 })}`) },
    { input: svg(`<rect x="110" y="770" width="720" height="190" rx="28" fill="#FFFFFFE8" stroke="#C9B7AE" stroke-width="4"/>${multiline({ lines: ['2 CARDS PER PAGE', 'US LETTER OR A4'], x: 470, y: 845, size: 49, lineHeight: 66, color: '#11752C', weight: 800, tracking: 1 })}`) },
    { input: svg(`${centeredText({ text: 'SUPER EASY TO PRINT', y: 2495, size: 76, color: '#111111', family: 'Avenir Next Condensed', weight: 800, tracking: 5 })}`) }
  ]);
}

async function image09() {
  const steps = [
    ['1', 'DOWNLOAD', 'Open the access PDF from your Etsy order'],
    ['2', 'EDIT', 'Import to Canva or open the PowerPoint file'],
    ['3', 'PERSONALIZE', 'Change text, colors and personal details'],
    ['4', 'EXPORT', 'Save as PDF, PNG or JPEG'],
    ['5', 'PRINT & ASSEMBLE', 'Print, attach gift cards and bind your book']
  ];
  const layers = [{ input: titleGraphic('HOW IT', 'works', { mainSize: 210, scriptSize: 148 }) }];
  let y = 500;
  for (const [n, title, body] of steps) {
    layers.push({ input: svg(`
      <rect x="170" y="${y}" width="1660" height="300" rx="34" fill="#FFFEFCEE" stroke="#E2D4CE" stroke-width="4"/>
      <circle cx="335" cy="${y + 150}" r="92" fill="${Number(n) % 2 ? '#D6080B' : '#11752C'}"/>
      ${centeredText({ text: n, x: 335, y: y + 183, size: 92, color: '#FFFFFF', family: 'Georgia', weight: 700 })}
      ${leftText({ text: title, x: 485, y: y + 115, size: 66, color: Number(n) % 2 ? '#D6080B' : '#11752C', family: 'Avenir Next Condensed', weight: 800, tracking: 3 })}
      ${leftText({ text: body, x: 485, y: y + 205, size: 40, color: '#433B38', weight: 500 })}
    `) });
    y += 360;
  }
  layers.push({ input: svg(`${centeredText({ text: 'DIGITAL DOWNLOAD • NO PHYSICAL ITEM', y: 2435, size: 42, color: '#6B534A', tracking: 3 })}`) });
  return saveJpg('09_How_It_Works.jpg', await base(), layers);
}

async function image10() {
  const heroCover = await framedPage(covers('General', '76_Christmas_Gift_Card_Book.png'), 620, 868, { border: 12, shadow: 28 });
  const heroMessage = await framedPage(messages('General', '90_Merry_Christmas.png'), 520, 728, { rotation: -3, border: 10, shadow: 24 });
  const spread1 = await bookSpread(cards('Teen', '01_Your_Choice.png'), cards('Teen', '02_Gaming_Night.png'), 770, 540);
  const spread2 = await bookSpread(cards('College', '11_Coffee_Break.png'), cards('College', '13_Grocery_Run.png'), 770, 540);
  const spread3 = await bookSpread(cards('Kids', '22_Book_Adventure.png'), cards('Parents', '36_Date_Night.png'), 770, 540);
  const spread4 = await bookSpread(cards('Teachers', '44_Sweet_Thank_You.png'), cards('General', '58_Just_for_You.png'), 770, 540);
  const burst = svg(`
    <polygon points="1600,1940 1645,2015 1735,1998 1742,2090 1828,2124 1775,2200 1828,2276 1742,2310 1735,2402 1645,2385 1600,2460 1555,2385 1465,2402 1458,2310 1372,2276 1425,2200 1372,2124 1458,2090 1465,1998 1555,2015" fill="#D6080B" stroke="#FFFFFF" stroke-width="12"/>
    ${centeredText({ text: '90', x: 1600, y: 2190, size: 150, color: '#FFFFFF', family: 'Georgia', weight: 700 })}
    ${centeredText({ text: 'PAGES', x: 1600, y: 2290, size: 66, color: '#FFFFFF', family: 'Avenir Next Condensed', weight: 800, tracking: 3 })}
  `);
  return saveJpg('10_Complete_Bundle_90_Pages.jpg', await base(), [
    { input: titleGraphic('CHRISTMAS', 'Gift Card Book', { mainY: 150, scriptY: 310 }) },
    { input: pill('60 HOLDERS • 18 COVERS • 12 MESSAGE PAGES', 365, 390, 1270, 76, '#FFFFFFEC', '#111111') },
    { input: heroCover, left: 95, top: 590 },
    { input: heroMessage, left: 220, top: 1445 },
    { input: spread1, left: 965, top: 565 },
    { input: spread2, left: 1125, top: 1045 },
    { input: spread3, left: 900, top: 1515 },
    { input: spread4, left: 1075, top: 1985 },
    { input: burst },
    { input: pill('6 RECIPIENT COLLECTIONS', 170, 2315, 900, 76, '#11752CEB', '#FFFFFF', '#FFFFFF80') },
    { input: svg(`${centeredText({ text: 'GIFT CARDS NOT INCLUDED • DIGITAL PRODUCT', x: 620, y: 2492, size: 34, color: '#5C4B45', tracking: 2 })}`) }
  ]);
}

async function makeContactSheet(files) {
  const thumbW = 300;
  const thumbH = 388;
  const gutter = 18;
  const labelH = 54;
  const cols = 5;
  const rows = 2;
  const cw = cols * thumbW + (cols + 1) * gutter;
  const ch = rows * (thumbH + labelH) + (rows + 1) * gutter;
  const composites = [];
  for (let i = 0; i < files.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = gutter + col * (thumbW + gutter);
    const y = gutter + row * (thumbH + labelH + gutter);
    const thumb = await sharp(files[i]).resize(thumbW, thumbH, { fit: 'cover' }).jpeg({ quality: 90 }).toBuffer();
    composites.push({ input: thumb, left: x, top: y });
    composites.push({ input: svg(`${centeredText({ text: `${String(i + 1).padStart(2, '0')}  ${path.basename(files[i]).replace(/^\d+_/, '').replace('.jpg', '').replaceAll('_', ' ')}`, x: thumbW / 2, y: 36, size: 18, color: '#332C29', width: thumbW, weight: 700 })}`, thumbW, labelH), left: x, top: y + thumbH });
  }
  await sharp({ create: { width: cw, height: ch, channels: 3, background: '#F4EEE9' } }).composite(composites).jpeg({ quality: 92 }).toFile(path.join(PREVIEW, 'Contact_Sheet_10_Photos.jpg'));
}

async function makeVideo(files) {
  const out = path.join(MEDIA, 'Video_Christmas_Gift_Card_Book_12s.mp4');
  const inputs = [files[9], files[0], files[1], files[2]];
  const args = [];
  for (const file of inputs) args.push('-loop', '1', '-t', '3.3', '-i', file);
  const filters = inputs.map((_, i) => `[${i}:v]scale=988:1280,zoompan=z='min(zoom+0.00015,1.015)':x='iw/2-(iw/zoom/2)+${i % 2 ? '3*sin(on/28)' : '-3*sin(on/28)'}':y='0':d=99:s=988x1280:fps=30,trim=duration=3.3,setpts=PTS-STARTPTS[v${i}]`).join(';');
  const chain = `${filters};[v0][v1]xfade=transition=fade:duration=0.4:offset=2.9[x1];[x1][v2]xfade=transition=fade:duration=0.4:offset=5.8[x2];[x2][v3]xfade=transition=fade:duration=0.4:offset=8.7,format=yuv420p[v]`;
  execFileSync('/opt/homebrew/bin/ffmpeg', [...args, '-filter_complex', chain, '-map', '[v]', '-an', '-r', '30', '-t', '12', '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-crf', '18', '-movflags', '+faststart', '-y', out], { stdio: 'inherit' });
  return out;
}

async function main() {
  const outputs = [];
  outputs.push(await image01());
  outputs.push(await image02());
  outputs.push(await image03());
  outputs.push(await image04());
  outputs.push(await image05());
  outputs.push(await image06());
  outputs.push(await image07());
  outputs.push(await image08());
  outputs.push(await image09());
  outputs.push(await image10());
  await makeContactSheet(outputs);
  const video = await makeVideo(outputs);

  for (const old of fs.readdirSync(UPLOAD)) fs.rmSync(path.join(UPLOAD, old), { recursive: true, force: true });
  for (const file of outputs) fs.copyFileSync(file, path.join(UPLOAD, path.basename(file)));
  fs.copyFileSync(video, path.join(UPLOAD, path.basename(video)));
  const order = [
    'UPLOAD ORDER — ETSY LISTING',
    '',
    ...outputs.map((file, i) => `${i + 1}. ${path.basename(file)}`),
    `11. ${path.basename(video)}`,
    '',
    'Verified product claims:',
    '• 60 gift card holder pages',
    '• 18 cover pages',
    '• 12 message pages',
    '• 90 pages total',
    '• 5×7 individual pages',
    '• US Letter and A4 two-up print sheets',
    '• Editable PowerPoint file; compatible with Canva import',
    '• Digital product; no physical item or gift card included'
  ].join('\n');
  fs.writeFileSync(path.join(UPLOAD, 'UPLOAD_ORDER.txt'), order);
  console.log(JSON.stringify({ photos: outputs, video, contactSheet: path.join(PREVIEW, 'Contact_Sheet_10_Photos.jpg') }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
