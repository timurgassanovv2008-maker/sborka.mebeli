import { CONFIG, formatPrice, waLink } from './config.js?v=4';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id) => `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;

const ICON = { wardrobe: 'wardrobe', bed: 'bed', desk: 'table', dresser: 'dresser', shelving: 'shelves', kitchen: 'kitchen', other: 'dots' };
const cats = CONFIG.categories;
const byKey = Object.fromEntries(cats.map((c) => [c.key, c]));
const priceFrom = (c) => `от ${formatPrice(c.from)}`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 1080px)');
const images = {};
let scene = null;
let current = 'wardrobe';

/* ---------- контакты ---------- */
function setWaLinks() {
  $$('[data-wa]').forEach((a) => { if (!a.id) a.href = waLink(a.dataset.waMsg); });
  const phone = $('#phoneLink');
  phone.textContent = CONFIG.phoneText;
  phone.href = `tel:+${CONFIG.whatsapp}`;
  $('#hoursText').textContent = CONFIG.hours;
  $('#fMin').textContent = `от ${formatPrice(CONFIG.minOrder)}`;
  $('#demoNote').hidden = !CONFIG.demo;
  if (CONFIG.master.name) { const n = $('#masterName'); n.textContent = CONFIG.master.name; n.hidden = false; }
}

/* ---------- чипы и карточка ---------- */
const chips = $('#chips');
chips.innerHTML = cats.map((c) => `<button class="chip" type="button" data-key="${c.key}" aria-pressed="false">${icon(ICON[c.key])}${esc(c.title)}</button>`).join('');
chips.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) choose(b.dataset.key, { scroll: true }); });

const panel = $('#panel');
function thumbHTML(key) {
  return images[key] ? `<img src="${images[key]}" alt="">` : icon(ICON[key]);
}
function renderPanel() {
  const c = byKey[current];
  $('#pName').textContent = c.name;
  $('#pDesc').textContent = c.desc;
  $('#pPrice').textContent = priceFrom(c);
  $('#pUnit').textContent = c.unit || '';
  $('#pUnit').hidden = !c.unit;
  $('#pThumb').innerHTML = thumbHTML(current);
  $('#pOrder').href = waLink(`Здравствуйте! Нужна сборка: ${c.name.toLowerCase()}. Цена на сайте ${priceFrom(c)}.`);
  $$('.chip', chips).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === current)));
}

function choose(key, { scroll = false } = {}) {
  if (!byKey[key]) return;
  current = key;
  const wasHidden = panel.hidden;
  panel.hidden = false;
  renderPanel();
  if (scene) {
    scene.select(key);
    if (wasHidden) scene.refit();
  }
  $('#stage').classList.add('touched');
  if (scroll && !wide.matches) {
    const chip = $(`.chip[data-key="${key}"]`, chips);
    chip && chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }
}

$('#panelClose').addEventListener('click', () => {
  panel.hidden = true;
  if (scene) { scene.select(null); scene.refit(); }
  $$('.chip', chips).forEach((b) => b.setAttribute('aria-pressed', 'false'));
});
$('#pAssemble').addEventListener('click', () => scene && scene.assemble(current));
$('#pCalc').addEventListener('click', () => openCalc(current));

/* ---------- цены ---------- */
function renderPrices() {
  const cards = cats.map((c) => `
    <article class="pcard">
      <div class="pcard-img" data-img="${c.key}">${thumbHTML(c.key)}</div>
      <div class="pcard-top"><h3>${esc(c.title)}</h3><span class="from">${esc(priceFrom(c))}</span></div>
      <ul class="plist">${c.items.map(([n, p]) => `<li><span>${esc(n)}</span><i></i><b>${esc(formatPrice(p))}</b></li>`).join('')}</ul>
      <div class="pcard-acts">
        <button class="btn btn-line" type="button" data-show="${c.key}">${icon('cube')}В 3D</button>
        <a class="btn btn-solid" href="${esc(waLink(`Здравствуйте! Нужна сборка: ${c.title.toLowerCase()}.`))}" target="_blank" rel="noopener">Заказать</a>
      </div>
    </article>`);
  cards.push(`
    <article class="pcard extra">
      <h3>Дополнительно</h3>
      <ul class="plist">${CONFIG.extras.map((x) => `<li><span>${esc(x.title)}</span><i></i><b>${esc(x.short || x.note)}</b></li>`).join('')}
        <li><span>Минимальный заказ</span><i></i><b>${esc(formatPrice(CONFIG.minOrder))}</b></li></ul>
      <p>Посчитайте заказ из нескольких предметов в калькуляторе и отправьте расчёт в WhatsApp.</p>
      <div class="pcard-acts"><button class="btn btn-white" type="button" data-calc>${icon('calc')}Открыть калькулятор</button></div>
    </article>`);
  $('#priceGrid').innerHTML = cards.join('');
}
document.addEventListener('click', (e) => {
  const show = e.target.closest('[data-show]');
  if (show) {
    $('#home').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    choose(show.dataset.show);
  }
  if (e.target.closest('[data-calc]')) openCalc(current);
});

/* ---------- отзывы ---------- */
function renderReviews() {
  $('#revGrid').innerHTML = CONFIG.reviews.map((r) => `
    <article class="rev">
      ${r.sample ? '<span class="sample">пример</span>' : ''}
      <div class="stars" aria-label="Оценка ${r.stars} из 5">${icon('star').repeat(r.stars)}</div>
      <blockquote>${esc(r.text)}</blockquote>
      <footer><span class="ava" aria-hidden="true">${esc(r.name.trim()[0] || '•')}</span><span><b>${esc(r.name)}</b><small>${esc(r.place)}</small></span></footer>
    </article>`).join('');
}

/* ---------- калькулятор ---------- */
const calc = $('#calc');
const cItem = $('#cItem');
const cQty = $('#cQty');
cItem.innerHTML = cats.map((c) => `<optgroup label="${esc(c.title)}">${c.items.map(([n, p], i) => `<option value="${c.key}:${i}">${esc(n)} — ${esc(formatPrice(p))}</option>`).join('')}</optgroup>`).join('');
$('#cExtras').insertAdjacentHTML('beforeend', CONFIG.extras.map((x) => `
  <label class="opt"><input type="checkbox" name="extra" value="${x.id}"><span><b>${esc(x.title)}</b><small>${esc(x.note)}</small></span></label>`).join(''));

function calcState() {
  const [key, idx] = cItem.value.split(':');
  const c = byKey[key];
  const [name, price] = c.items[+idx];
  const qty = Math.max(1, Math.min(30, Math.round(+cQty.value || 1)));
  const k = +(new FormData($('#calcForm')).get('cx') || 1);
  const extras = $$('input[name=extra]:checked').map((i) => CONFIG.extras.find((x) => x.id === i.value));
  return { key, c, name, price, qty, k, extras };
}
function updateCalc() {
  const s = calcState();
  const perMeter = s.c.unit && /метр/.test(s.name);
  $('#cQtyLabel').textContent = perMeter ? 'Длина кухни, пог. м' : 'Количество';
  const base = s.price * s.qty;
  const lines = [[`${s.name} × ${s.qty}`, base]];
  let sum = base;
  if (s.k > 1) { const v = Math.round(base * (s.k - 1)); lines.push(['Сложная модель', v]); sum += v; }
  const assembled = sum;
  for (const x of s.extras) {
    const v = x.type === 'percent' ? Math.round((assembled * x.value) / 100) : x.value * (perMeter ? 1 : s.qty);
    lines.push([x.title, v]);
    sum += v;
  }
  let total = Math.ceil(sum / 100) * 100;
  if (total < CONFIG.minOrder) { lines.push(['До минимального заказа', CONFIG.minOrder - total]); total = CONFIG.minOrder; }
  $('#cTotal').textContent = formatPrice(total);
  $('#cBreak').innerHTML = lines.map(([n, v]) => `<li><span>${esc(n)}</span><b>${esc(formatPrice(v))}</b></li>`).join('');
  $('#cThumb').innerHTML = images[s.key] ? `<img src="${images[s.key]}" alt="">` : '';
  const msg = [
    'Здравствуйте! Хочу заказать сборку.',
    `Что: ${s.name} × ${s.qty}`,
    `Сложность: ${s.k > 1 ? 'сложная' : 'стандартная'}`,
    s.extras.length ? `Дополнительно: ${s.extras.map((x) => x.title.toLowerCase()).join(', ')}` : '',
    `Расчёт на сайте: ${formatPrice(total)}`,
  ].filter(Boolean).join('\n');
  $('#cSend').href = waLink(msg);
}
function openCalc(key) {
  if (key && byKey[key]) cItem.value = `${key}:0`;
  updateCalc();
  if (typeof calc.showModal === 'function') calc.showModal(); else calc.setAttribute('open', '');
}
$('#calcForm').addEventListener('input', updateCalc);
$('#calcForm').addEventListener('submit', (e) => e.preventDefault());
$$('.qty button').forEach((b) => b.addEventListener('click', () => { cQty.value = Math.max(1, Math.min(30, (+cQty.value || 1) + +b.dataset.q)); updateCalc(); }));
$('#calcClose').addEventListener('click', () => calc.close());
calc.addEventListener('click', (e) => { if (e.target === calc) calc.close(); });

/* ---------- тема ---------- */
const root = document.documentElement;
const themeBtn = $('#themeBtn');
function applyTheme(dark, save) {
  if (dark) root.setAttribute('data-site-theme', 'dark'); else root.removeAttribute('data-site-theme');
  themeBtn.setAttribute('aria-pressed', String(dark));
  themeBtn.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
  themeBtn.title = dark ? 'Светлая тема' : 'Тёмная тема';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#111412' : '#f3f3f0';
  if (save) { try { localStorage.setItem('site-theme', dark ? 'dark' : 'light'); } catch (e) { /* без сохранения */ } }
}
applyTheme(root.getAttribute('data-site-theme') === 'dark', false);
themeBtn.addEventListener('click', () => applyTheme(root.getAttribute('data-site-theme') !== 'dark', true));

/* ---------- навигация ---------- */
const header = $('#top');
const nav = $('#nav');
const burger = $('#burger');
burger.addEventListener('click', () => {
  const open = !nav.classList.contains('open');
  nav.classList.toggle('open', open);
  burger.setAttribute('aria-expanded', String(open));
});
nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); } });
addEventListener('scroll', () => header.classList.toggle('scrolled', scrollY > 8), { passive: true });
const navLinks = $$('a', nav);
const sectionObs = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const id = en.target.id === 'faq' ? 'about' : en.target.id;
    navLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#${id}`));
  }
}, { rootMargin: '-45% 0px -50% 0px' });
['home', 'prices', 'reviews', 'about', 'faq'].forEach((id) => sectionObs.observe(document.getElementById(id)));

/* ---------- 3D ---------- */
function focusRect(W, H) {
  if (!wide.matches) return { x: 8, y: 6, w: W - 16, h: H - 50 };
  const stage = $('#stage').getBoundingClientRect();
  const copy = $('#heroCopy').getBoundingClientRect();
  const left = copy.right - stage.left + 4;
  const right = panel.hidden ? W - 40 : panel.getBoundingClientRect().left - stage.left - 4;
  return { x: left, y: 4, w: Math.max(240, right - left), h: H - 52 };
}

async function start3D() {
  const msg = $('#stageMsg');
  try {
    const { createScene } = await import('./scene.js?v=4');
    scene = createScene({
      canvas: $('#scene'),
      stage: $('#stage'),
      hotspotLayer: $('#hotspots'),
      hotspots: cats.map((c) => ({ key: c.key, name: c.name, price: priceFrom(c) })),
      getFocusRect: focusRect,
      onPick: (key) => choose(key),
      reducedMotion: reduced,
    });
    msg.hidden = true;
    scene.onIntroDone = () => { if (!panel.hidden) scene.select(current); };
    wide.addEventListener('change', () => scene.refit());
    // превью мебели для карточек
    setTimeout(() => {
      const jobs = cats.map((c) => ({ key: c.key, w: 300, h: 300, pad: 0.07 }));
      if (!CONFIG.master.photo) jobs.push({ id: 'about', key: 'dresser', explode: 0.7, w: 720, h: 600, pad: 0.1, az: 38, polar: 64 });
      Object.assign(images, scene.renderImages(jobs));
      renderPanel();
      $$('[data-img]').forEach((el) => { el.innerHTML = thumbHTML(el.dataset.img); });
      if (images.about) $('#aboutImg').innerHTML = `<img src="${images.about}" alt="Комод в разобранном виде: корпус, ящики, ручки и столешница">`;
    }, 400);
  } catch (err) {
    console.error(err);
    msg.textContent = '3D-комната не загрузилась в этом браузере. Выберите мебель кнопками ниже.';
  }
}

/* ---------- старт ---------- */
setWaLinks();
renderPrices();
renderReviews();
renderPanel();
if (CONFIG.master.photo) $('#aboutImg').innerHTML = `<img src="${esc(CONFIG.master.photo)}" alt="Мастер по сборке мебели">`;
else $('#aboutImg').innerHTML = icon('dresser');
start3D();
