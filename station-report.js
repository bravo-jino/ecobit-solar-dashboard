(() => {
 const width = 840, height = 1188, scale = 2.5;
 const navy = '#102648', blue = '#285fdb', ink = '#172b49', muted = '#50637e';
 const border = '#dce5f1', pale = '#f4f7fc';
 const number = (value, digits = 1) => value.toLocaleString('ko-KR', {
  minimumFractionDigits: digits, maximumFractionDigits: digits
 });

 function drawReport(report) {
  const sheet = document.createElement('canvas');
  sheet.width = width * scale;
  sheet.height = height * scale;
  const c = sheet.getContext('2d');
  c.scale(scale, scale);
  c.textBaseline = 'top';
  const fill = (x, y, w, h, color) => {
   c.fillStyle = color;
   c.fillRect(x, y, w, h);
  };
  const rule = (x, y, length, color = border) => fill(x, y, length, 1, color);
  const card = (x, y, w, h, color = '#fff') => {
   c.beginPath();
   c.roundRect(x, y, w, h, 10);
   c.fillStyle = color;
   c.fill();
   c.strokeStyle = border;
   c.lineWidth = 1;
   c.stroke();
  };
  function text(value, x, y, size, color = ink, weight = 500, maxWidth = width - x - 36) {
   let shown = String(value ?? '—');
   const font = n => Math.round(weight / 100) * 100 + ' ' + n + 'px "Pretendard Variable", "Noto Sans CJK KR", "Malgun Gothic", sans-serif';
   c.font = font(size);
   if (c.measureText(shown).width > maxWidth) {
    c.font = font(Math.max(size - 3, 10));
    const characters = Array.from(shown);
    while (characters.length && c.measureText(characters.join('') + '…').width > maxWidth) characters.pop();
    shown = characters.join('') + '…';
   }
   c.fillStyle = color;
   c.fillText(shown, x, y);
  }
  const stamp = new Intl.DateTimeFormat('ko-KR', {
   timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(report.created);
  fill(0, 0, width, height, '#fff');
  fill(0, 0, width, 166, navy);
  fill(0, 162, width, 4, blue);
  text('ECOBIT', 38, 28, 21, '#fff', 800);
  text('부산광역시 버스정류장 태양광 분석', 38, 63, 15, '#c9d8ed', 650);
  text(report.name, 38, 86, 42, '#fff', 800, 760);
  text(report.district + '  /  정류장 ' + (report.ars || report.id), 40, 139, 13, '#d6e3f5', 600);
  text(stamp + ' 발행', 672, 32, 12, '#c9d8ed', 600, 128);

  text(report.position, 38, 184, 13, muted, 550, 760);
  text(report.source + '  /  ' + report.model, 38, 207, 13, muted, 550, 760);

  const metrics = [
   ['연간 발전량', number(report.annualWh / 1000), 'kWh'],
   ['일평균 발전량', number(report.dailyWh), 'Wh/일'],
   ['겨울 일평균 · 12~2월', number(report.winterWh), 'Wh/일'],
   ['모델 음영 손실률', number(report.loss), '%']
  ];
  metrics.forEach(([label, value, unit], i) => {
   const x = 38 + i * 194;
   card(x, 239, 182, 86, i === 2 ? '#eaf1ff' : pale);
   text(label, x + 13, 253, 12, muted, 700, 156);
   text(value, x + 13, 273, 27, i === 2 ? blue : ink, 800, 156);
   text(unit, x + 14, 305, 12, muted, 650, 154);
  });

  text('월별 발전량', 38, 354, 22, ink, 800);
  text('kWh/월', 38, 384, 11, muted, 600);
  fill(523, 370, 12, 8, blue);
  text('시뮬레이션', 542, 366, 12, muted, 600, 110);
  fill(658, 370, 12, 8, '#dbe5f5');
  text('무음영 기준', 677, 366, 12, muted, 600, 110);
  card(38, 404, 764, 244);

  const maximum = Math.max(1, ...report.monthly, ...report.reference) / 1000;
  const step = Math.max(.1, 10 ** Math.floor(Math.log10(maximum / 4)));
  const axis = Math.ceil(maximum / (4 * step)) * 4 * step;
  const plotTop = 423, plotBottom = 592, plotHeight = plotBottom - plotTop;
  for (let tick = 0; tick <= 4; tick++) {
   const y = plotBottom - tick / 4 * plotHeight;
   rule(91, y, 689);
   text(number(axis * tick / 4, axis < 4 ? 1 : 0), 53, y - 5, 10, muted, 550, 33);
  }
  const bar = (x, value, w, color) => {
   const h = plotHeight * value / 1000 / axis;
   fill(x, plotBottom - h, w, h, color);
  };
  report.months.forEach((month, i) => {
   const x = 91 + 57.4 * i;
   bar(x + 14, report.reference[i], 29, '#dbe5f5');
   bar(x + 20, report.monthly[i], 17, blue);
   text(month + '월', x + 14, 603, 11, muted, 650, 46);
   text(number(report.monthly[i] / 1000, 2), x + 13, 621, 11, ink, 750, 48);
  });

  text('3D 음영·태양 경로', 38, 679, 21, ink, 800);
  text('배터리 운용 · 2년', 472, 679, 21, ink, 800);
  card(38, 710, 411, 213, pale);
  card(472, 710, 330, 213);
  if (report.scene?.width && report.scene?.height) {
   const image = report.scene;
   const ratio = Math.min(389 / image.width, 145 / image.height);
   const w = image.width * ratio, h = image.height * ratio;
   c.drawImage(image, 49 + (389 - w) / 2, 720 + (145 - h) / 2, w, h);
  } else {
   text('3D 장면을 불러오지 못했습니다.', 55, 772, 14, muted, 600, 380);
  }
  rule(53, 871, 381);
  text(report.sceneHeading, 54, 881, 11, ink, 700, 380);
  text(report.sceneDetail, 54, 901, 10, muted, 500, 380);
  text(report.batteryStatus, 487, 724, 15, report.shortages ? '#963b32' : blue, 800, 300);
  const battery = [
   ['전력 공급 부족', number(report.shortages, 0) + '일'],
   ['최저 잔량 · 2년', number(report.minimum) + ' Wh'],
   ['1년 차 말 잔량', number(report.yearEnd) + ' Wh'],
   ['완충 후 무발전 운용', report.autonomy == null ? '소비량 0 Wh/일' : number(report.autonomy) + '일']
  ];
  battery.forEach(([label, value], i) => {
   const y = 754 + i * 38;
   rule(488, y - 4, 296);
   text(label, 488, y + 7, 12, muted, 600, 161);
   text(value, 655, y + 7, 13, ink, 750, 130);
  });

  text('계산 조건', 38, 951, 21, ink, 800);
  card(38, 984, 764, 130, pale);
  text('발전', 53, 998, 12, blue, 800, 55);
  text('패널 ' + number(report.power, 0) + ' W  /  시스템 효율 ' + number(report.efficiency) + '%', 113, 998, 13, ink, 650, 665);
  text('운용', 53, 1021, 12, blue, 800, 55);
  text('배터리 ' + number(report.capacity) + ' Wh  /  일일 소비 ' + number(report.consumption) + ' Wh', 113, 1021, 13, ink, 650, 665);
  text('추가 손실', 53, 1044, 12, blue, 800, 62);
  text(report.lossSettings, 113, 1044, 12, ink, 650, 665);
  text('음영·입력', 53, 1067, 12, blue, 800, 62);
  text(report.layers, 113, 1067, 12, ink, 650, 665);
  text('기준 기상 2021.12~2022.11 · 월별 일평균 발전량과 소비량으로 산정한 설치 검토용 추정치입니다.', 54, 1092, 11, muted, 550, 730);

  rule(38, 1142, 764);
  text('삼원FA  /  ECOBIT 태양광 시뮬레이터', 38, 1154, 11, muted, 650);
  text('1 / 1', 755, 1154, 11, muted, 650, 47);
  return sheet;
 }

 function singlePagePdf(jpeg, imageWidth, imageHeight) {
  const encode = value => new TextEncoder().encode(value);
  const parts = [];
  let length = 0;
  const offsets = [];
  const add = value => {
   const bytes = typeof value === 'string' ? encode(value) : value;
   parts.push(bytes);
   length += bytes.byteLength;
  };
  const object = (id, ...contents) => {
   offsets[id] = length;
   add(id + ' 0 obj\n');
   contents.forEach(add);
   add('\nendobj\n');
  };
  add('%PDF-1.4\n');
  add(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Report 4 0 R >> >> /Contents 5 0 R >>');
  object(4, '<< /Type /XObject /Subtype /Image /Width ' + imageWidth + ' /Height ' + imageHeight +
   ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.byteLength + ' >>\nstream\n',
   jpeg, '\nendstream');
  const draw = 'q\n595.28 0 0 841.89 0 0 cm\n/Report Do\nQ\n';
  object(5, '<< /Length ' + encode(draw).byteLength + ' >>\nstream\n' + draw + 'endstream');
  const xref = length;
  add('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) add(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  add('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, {type: 'application/pdf'});
 }

 window.createStationReport = async report => {
  const page = drawReport(report);
  const image = await new Promise((resolve, reject) => page.toBlob(
   blob => blob ? resolve(blob) : reject(Error('PDF 이미지 변환 실패')), 'image/jpeg', .95
  ));
  return singlePagePdf(new Uint8Array(await image.arrayBuffer()), page.width, page.height);
 };
})();