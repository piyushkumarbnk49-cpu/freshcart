import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import * as F from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// Web config is public. Access is controlled by firestore.rules.
const app = initializeApp({
  apiKey: 'AIzaSyB5pQLentorxXnBCQHKTfsZvlXgkRZdtZo', authDomain: 'freshcart-2a825.firebaseapp.com',
  projectId: 'freshcart-2a825', storageBucket: 'freshcart-2a825.firebasestorage.app',
  messagingSenderId: '914170429487', appId: '1:914170429487:web:278cb2cc3f2880671946da'
});
const ADMIN = 'piyushkumarbnk49@gmail.com';
// Needed only by the Android apps: Firebase > Authentication > Google > Web SDK configuration > Web client ID.
const WEB_CLIENT_ID = '914170429487-n11t1glciuurc10m11l3gf57q3aab99v.apps.googleusercontent.com';
const adminApp = new URLSearchParams(location.search).get('app') === 'admin';
const auth = A.getAuth(app), db = F.getFirestore(app);
const ST = ['Placed', 'Packed', 'On the way', 'Delivered'];
const SAMPLE = [['atta','Wheat Flour 5 kg','🌾',240],['rice','Rice 5 kg','🍚',310],['dal','Toor Dal 1 kg','🫘',150],['sugar','Sugar 1 kg','🧂',48],['oil','Mustard Oil 1 L','🛢️',165],['tea','Tea 250 g','🍵',120],['milk','Milk 1 L','🥛',62],['soap','Soap','🧼',38]];

const CATS = { All: '🛒', 'Atta & Rice': '🌾', 'Dal & Staples': '🫘', 'Oil & Masala': '🌶️', Dairy: '🥛', Snacks: '🍪', 'Fruits & Veg': '🥦', 'Home Care': '🧼', Other: '🛍️' };
const SAMPLE_CAT = { atta: 'Atta & Rice', rice: 'Atta & Rice', dal: 'Dal & Staples', sugar: 'Dal & Staples', oil: 'Oil & Masala', tea: 'Snacks', milk: 'Dairy', soap: 'Home Care' };
const MAX_LINES = 7;
let coupons = [], rider = {}, cat = 'All', q = '', coupon = '', spot = null, watch = null, sharing = '', seen = null, otpBox = null, maps = {}, live = [];
let user = null, isAdmin = false, isRider = false, view = 'Shop', items = [], orders = [], staff = [], codes = {}, cart = {}, stops = [];
const draft = {};
const $ = id => document.getElementById(id);
function h(tag, props = {}, ...kids) { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids.filter(k => k != null)); return e; }
const btn = (text, onclick, className = '') => h('button', { type: 'button', textContent: text, onclick, className });
// Keeps what the user typed when live data redraws the screen.
const inp = (id, placeholder, o = {}) => h('input', { id, placeholder, ariaLabel: placeholder, required: true, value: draft[id] || '', oninput: e => { draft[id] = e.target.value; }, ...o });
const say = t => { $('msg').textContent = t; };
const run = async (job, ok = '') => { try { await job(); say(ok); } catch (e) { console.error(e); say('That did not work. Check your internet, wait a minute and try again.'); } };

const lines = () => items.filter(i => i.s && cart[i.id]).map(i => ({ id: i.id, n: i.n, r: i.r, q: cart[i.id] }));
const subtotal = () => lines().reduce((t, l) => t + l.r * l.q, 0);
const fee = s => (s >= 499 ? 0 : 20);
const applied = () => coupons.find(c => c.id === coupon && c.on && subtotal() >= c.min);
const payable = () => subtotal() + fee(subtotal()) - (applied()?.off || 0);
// Verified email for Google logins, phone number for OTP logins. firestore.rules uses the same value.
const me = u => (u.email && u.emailVerified ? u.email : u.phoneNumber || '');

function add(id, n) {
  if (n > 0 && !cart[id] && lines().length >= MAX_LINES) return say('One order can have up to ' + MAX_LINES + ' different items.');
  cart[id] = Math.min(20, Math.max(0, (cart[id] || 0) + n)); say(''); draw();
}
async function place(e) {
  e.preventDefault();
  if (!spot) return say('Set your delivery point: tap "Use my location" or tap the map.');
  askNotify();
  const list = lines(), s = subtotal(), ref = F.doc(F.collection(db, 'orders')), batch = F.writeBatch(db);
  const otp = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  batch.set(ref, { uid: user.uid, name: draft.nm.trim(), phone: draft.ph, addr: draft.ad.trim(), lat: spot.lat, lng: spot.lng, lines: list, total: payable(), coupon: applied()?.id || '', pay: 'COD', st: 0, at: F.serverTimestamp() });
  batch.set(F.doc(db, 'orders', ref.id, 'private', 'code'), { otp });
  batch.set(F.doc(db, 'limits', user.uid), { at: F.serverTimestamp(), order: ref.id });
  e.submitter.disabled = true;
  await run(async () => { await batch.commit(); cart = {}; coupon = ''; view = 'My orders'; listen(); }, 'Order placed. Pay cash on delivery.');
  e.submitter.disabled = false;
}
const card = (o, ...extra) => h('div', { className: 'c' },
  h('b', { textContent: '₹' + o.total + ' · ' + ST[o.st] }),
  h('div', { textContent: o.lines.map(l => l.n + ' × ' + l.q).join(', ') }),
  h('small', { textContent: o.name + ', ' + o.phone + ', ' + o.addr }), ...extra);

// Icon guessed from the product name, used until the admin adds a photo.
const ICONS = [[/sugar|chini|cheeni|salt|namak/, '🧂'], [/rice|chawal/, '🍚'], [/atta|flour|wheat|maida/, '🌾'], [/dal|pulse|chana|rajma/, '🫘'], [/oil|tel|ghee/, '🛢️'], [/tea|chai|coffee/, '🍵'], [/milk|doodh|dahi|curd/, '🥛'], [/paneer|cheese/, '🧀'], [/soap|sabun|surf|detergent/, '🧼'], [/biscuit|cookie/, '🍪'], [/bread/, '🍞'], [/egg|anda/, '🥚'], [/potato|aloo/, '🥔'], [/onion|pyaz/, '🧅'], [/tomato|tamatar/, '🍅'], [/apple|seb/, '🍎'], [/banana|kela/, '🍌'], [/chilli|mirch|masala|haldi|turmeric/, '🌶️'], [/maggi|noodle/, '🍜'], [/chocolate/, '🍫'], [/water|paani/, '💧']];
const icon = i => ICONS.find(([word]) => new RegExp('\\b(' + word.source + ')', 'i').test(i.n))?.[1] || i.e;
const picture = i => i.img ? h('img', { src: i.img, alt: i.n, style: 'width:100%;height:100px;object-fit:contain' }) : h('div', { className: 'pic', textContent: icon(i) });
// Shrinks the chosen photo so it fits inside the product record (no paid file storage needed).
async function addPhoto(id, file) {
  if (!file) return;
  await run(async () => {
    const bmp = await createImageBitmap(file), k = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
    const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    await F.updateDoc(F.doc(db, 'items', id), { img: c.toDataURL('image/jpeg', 0.75) });
  }, 'Photo saved.');
}

// Notifications work while the app is open.
function askNotify() { if (!window.NativeApp && window.Notification?.permission === 'default') Notification.requestPermission(); }
function notify(text) {
  say('🔔 ' + text);
  try { if (window.NativeApp?.notify) window.NativeApp.notify('FreshCart', text); else if (window.Notification?.permission === 'granted') new Notification('FreshCart', { body: text }); } catch (e) { console.error(e); }
}
// Maps are kept between redraws so they do not reload or jump.
function mapBox(key, center, setup) {
  if (!maps[key]) {
    const box = h('div', { className: 'map' }), map = L.map(box).setView(center, 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
    maps[key] = { box, map, marks: {} };
    setup?.(maps[key]);
  }
  live.push(maps[key]);
  return maps[key];
}
function mark(m, name, p, color) {
  if (!p) return;
  if (m.marks[name]) m.marks[name].setLatLng([p.lat, p.lng]);
  else m.marks[name] = L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: color, fillOpacity: 1 }).addTo(m.map).bindTooltip(name);
}
function setSpot(lat, lng) { spot = { lat, lng }; const m = maps.pick; if (m) { mark(m, 'Delivery point', spot, '#0c831f'); m.map.setView([lat, lng], 17); } }
function locate() {
  navigator.geolocation.getCurrentPosition(p => { setSpot(p.coords.latitude, p.coords.longitude); say('Location set. Drag the map and tap to adjust.'); },
    () => say('Could not get GPS. Allow location, or tap your place on the map.'), { enableHighAccuracy: true, timeout: 15000 });
}
function stopSharing() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; sharing = ''; }
function share(id) {
  stopSharing(); sharing = id; let last = 0;
  watch = navigator.geolocation.watchPosition(p => {
    if (Date.now() - last < 8000) return;
    last = Date.now();
    F.setDoc(F.doc(db, 'orders', id, 'private', 'rider'), { lat: p.coords.latitude, lng: p.coords.longitude, at: F.serverTimestamp() }).catch(failed);
  }, () => { stopSharing(); say('Could not get GPS. Allow location and try again.'); draw(); }, { enableHighAccuracy: true });
  draw();
}
const directions = o => o.lat ? h('a', { href: 'https://www.google.com/maps/dir/?api=1&destination=' + o.lat + ',' + o.lng, textContent: '🧭 Open route in Google Maps', target: '_blank', rel: 'noopener' }) : null;

function productGrid() {
  const list = items.filter(i => (cat === 'All' || (i.c || 'Other') === cat) && i.n.toLowerCase().includes(q.trim().toLowerCase()));
  $('grid').replaceChildren(...list.map(i => h('div', { className: 'c' },
    picture(i), h('small', { textContent: '⏱ 30 MIN' }), h('b', { textContent: i.n }), h('div', { textContent: '₹' + i.r }),
    !i.s ? h('small', { textContent: 'Out of stock' }) : cart[i.id]
      ? h('div', { className: 'row' }, btn('−', () => add(i.id, -1)), h('b', { textContent: cart[i.id] }), btn('+', () => add(i.id, 1), 'p'))
      : btn('ADD', () => add(i.id, 1), 'add'))));
  if (!list.length) $('grid').append(h('p', { textContent: 'No products found.' }));
}
function shop(v) {
  const offers = coupons.filter(c => c.on);
  v.append(h('input', { id: 'search', placeholder: 'Search atta, dal, milk…', ariaLabel: 'Search', value: q, oninput: e => { q = e.target.value; productGrid(); } }),
    h('div', { className: 'offers' }, h('div', { className: 'offer', textContent: '🛵 Free delivery above ₹499' }), ...offers.map(c => h('div', { className: 'offer', textContent: '🏷️ ' + c.id + ': ₹' + c.off + ' off above ₹' + c.min }))),
    h('div', { className: 'cats' }, ...Object.entries(CATS).map(([name, emoji]) => h('button', { type: 'button', ariaPressed: name === cat, onclick: () => { cat = name; draw(); } }, h('i', { textContent: emoji }), name))),
    h('div', { className: 'grid', id: 'grid' }));
  productGrid();
  const s = subtotal();
  if (s) v.append(btn(lines().reduce((t, l) => t + l.q, 0) + ' items · ₹' + s + '  —  View cart →', () => { view = 'Cart'; say(''); draw(); scrollTo(0, 0); }, 'p bar'));
}
function checkout(v) {
  const s = subtotal();
  v.append(h('h2', { textContent: 'My cart' }), ...lines().map(l => h('div', { className: 'row' }, h('span', { className: 'g', textContent: l.n + ' · ₹' + l.r }), btn('−', () => add(l.id, -1)), h('b', { textContent: l.q }), btn('+', () => add(l.id, 1), 'p'))));
  if (!s) return v.append(h('p', { textContent: 'Your cart is empty.' }));
  v.append(h('h2', { textContent: 'Coupons' }), ...coupons.filter(c => c.on).map(c => h('div', { className: 'row' }, h('span', { className: 'g', textContent: c.id + ': ₹' + c.off + ' off above ₹' + c.min }),
    s < c.min ? h('small', { textContent: 'Add ₹' + (c.min - s) }) : btn(coupon === c.id ? 'Remove' : 'Apply', () => { coupon = coupon === c.id ? '' : c.id; draw(); }, 'add'))),
    h('div', { className: 'c' }, h('div', { textContent: 'Items: ₹' + s }), h('div', { textContent: 'Delivery: ' + (fee(s) ? '₹' + fee(s) : 'Free') }), applied() ? h('div', { textContent: 'Coupon ' + applied().id + ': −₹' + applied().off }) : null, h('b', { textContent: 'To pay: ₹' + payable() })));
  if (s < 199) return v.append(h('p', { textContent: 'Minimum order is ₹199.' }));
  if (!user) return v.append(btn('Login to place order', () => { view = 'Login'; draw(); }, 'p'));
  const m = mapBox('pick', spot ? [spot.lat, spot.lng] : [24.886, 86.92], x => x.map.on('click', e => setSpot(e.latlng.lat, e.latlng.lng)));
  if (spot) mark(m, 'Delivery point', spot, '#0c831f');
  if (!draft.ph && user.phoneNumber) draft.ph = user.phoneNumber.slice(-10);
  v.append(h('h2', { textContent: 'Delivery address' }), btn('📍 Use my location', locate, 'add'), m.box,
    h('form', { onsubmit: place }, inp('nm', 'Name', { maxLength: 40 }), inp('ph', 'Mobile number (10 digits)', { pattern: '[0-9]{10}', inputMode: 'numeric' }), inp('ad', 'House no, street, landmark', { maxLength: 150 }),
      h('select', { ariaLabel: 'Payment method' }, h('option', { textContent: 'Cash on Delivery' }), h('option', { textContent: 'UPI / Card (coming soon)', disabled: true })),
      h('button', { className: 'p', textContent: 'Place order · ₹' + payable() })));
}
function stars(o) {
  if (o.rating) return h('div', { textContent: 'Your rating: ' + '★'.repeat(o.rating) });
  return h('div', { className: 'row' }, h('span', { textContent: 'Rate this order:' }), ...[1, 2, 3, 4, 5].map(n => btn(n + '★', () => run(() => F.updateDoc(F.doc(db, 'orders', o.id), { rating: n }), 'Thank you for rating.'))));
}
function tracking(o) {
  const m = mapBox('track-' + o.id, [o.lat, o.lng]);
  mark(m, 'Your address', o, '#0c831f');
  mark(m, 'Delivery partner', rider[o.id], '#e8531f');
  return h('div', {}, m.box, h('small', { textContent: rider[o.id] ? 'Live location of your delivery partner' : 'Waiting for the delivery partner to share location' }));
}
function mine(v) {
  const l = orders.filter(o => o.uid === user.uid);
  v.append(h('h2', { textContent: 'My orders' }), ...l.map(o => card(o,
    h('div', { className: 'track' }, ...ST.map((x, i) => h('span', { textContent: x, className: i <= o.st ? 'on' : '' }))),
    o.st === 2 && o.lat ? tracking(o) : null,
    o.st < 3 ? h('b', { textContent: 'Delivery OTP: ' + (codes[o.id] || '…') }) : stars(o),
    btn('Order again', () => { o.lines.forEach(x => { if (items.some(i => i.id === x.id && i.s)) cart[x.id] = x.q; }); view = 'Cart'; draw(); }, 'add'))));
  if (!l.length) v.append(h('p', { textContent: 'No orders yet.' }));
}
function login(v) {
  if (user) { view = 'Shop'; return shop(v); }
  v.append(h('h2', { textContent: 'Login' }), h('form', { onsubmit: sendOtp }, inp('mob', 'Mobile number (10 digits)', { pattern: '[0-9]{10}', inputMode: 'numeric' }), h('button', { className: 'p', textContent: 'Send OTP' })),
    otpBox ? h('form', { onsubmit: e => { e.preventDefault(); run(() => otpBox.confirm(draft.code), 'Logged in.'); } }, inp('code', '6 digit OTP', { pattern: '[0-9]{6}', inputMode: 'numeric', autocomplete: 'one-time-code' }), h('button', { className: 'p', textContent: 'Verify OTP' })) : null,
    h('p', { textContent: 'or' }), btn('Continue with Google', signInOut));
}
let verifier = null;
async function sendOtp(e) {
  e.preventDefault();
  say('Sending OTP…');
  try {
    verifier ||= new A.RecaptchaVerifier(auth, 'captcha', { size: 'invisible' });
    otpBox = await A.signInWithPhoneNumber(auth, '+91' + draft.mob, verifier);
    say('OTP sent.'); draw();
  } catch (err) {
    console.error(err); verifier?.clear(); verifier = null;
    say('Could not send OTP (' + (err.code || 'error') + '). You can use Google login.');
  }
}
function admin(v) {
  const done = orders.filter(o => o.st === 3), rated = orders.filter(o => o.rating);
  v.append(h('h2', { textContent: 'Dashboard' }), h('p', { textContent: 'Orders: ' + orders.length + ' · Pending: ' + (orders.length - done.length) + ' · Delivered sales: ₹' + done.reduce((t, o) => t + o.total, 0) + ' · Rating: ' + (rated.length ? (rated.reduce((t, o) => t + o.rating, 0) / rated.length).toFixed(1) + '★' : 'none yet') }),
    ...orders.map(o => card(o, o.rating ? h('div', { textContent: '★'.repeat(o.rating) }) : null, directions(o), o.st < 2 ? btn(o.st ? 'Send to delivery' : 'Mark packed', () => run(() => F.updateDoc(F.doc(db, 'orders', o.id), { st: o.st + 1 })), 'p') : null)));
  v.append(h('h2', { textContent: 'Coupons' }), ...coupons.map(c => h('div', { className: 'row' }, h('span', { className: 'g', textContent: c.id + ': ₹' + c.off + ' off above ₹' + c.min }),
    btn(c.on ? 'Active' : 'Off', () => run(() => F.updateDoc(F.doc(db, 'coupons', c.id), { on: !c.on })), c.on ? 'p' : ''), btn('Delete', () => run(() => F.deleteDoc(F.doc(db, 'coupons', c.id)))))),
    h('form', { onsubmit: e => { e.preventDefault(); const code = draft.cc.trim().toUpperCase(), off = Math.round(+draft.co), min = Math.round(+draft.cm); if (off >= min) return say('Discount must be less than the minimum amount.'); draft.cc = draft.co = draft.cm = ''; run(() => F.setDoc(F.doc(db, 'coupons', code), { off, min, on: true }), 'Coupon added.'); } },
      inp('cc', 'Code, like SAVE30', { pattern: '[A-Za-z0-9]{3,12}', maxLength: 12 }), inp('co', 'Discount ₹', { type: 'number', min: 1 }), inp('cm', 'Minimum order ₹', { type: 'number', min: 199 }), h('button', { className: 'p', textContent: 'Add coupon' })));
  v.append(h('h2', { textContent: 'Delivery team' }), ...staff.map(p => h('div', { className: 'row' }, h('span', { className: 'g', textContent: p.id }), btn('Remove', () => run(() => F.deleteDoc(F.doc(db, 'staff', p.id)))))),
    h('form', { onsubmit: e => { e.preventDefault(); let id = draft.staff.trim().toLowerCase(); if (/^[0-9]{10}$/.test(id)) id = '+91' + id; if (!id.includes('@') && !id.startsWith('+')) return say('Enter a Gmail or a 10 digit mobile number.'); draft.staff = ''; run(() => F.setDoc(F.doc(db, 'staff', id), { role: 'delivery' }), 'Delivery partner added.'); } },
      inp('staff', 'Delivery partner Gmail or mobile'), h('button', { className: 'p', textContent: 'Add delivery partner' })));
  v.append(h('h2', { textContent: 'Products' }));
  if (!items.length) v.append(btn('Add sample products', () => run(() => { const b = F.writeBatch(db); SAMPLE.forEach(([id, n, e, r]) => b.set(F.doc(db, 'items', id), { n, e, r, s: true, c: SAMPLE_CAT[id] })); return b.commit(); }), 'p'));
  const picker = (value, onchange) => h('select', { ariaLabel: 'Category', onchange }, ...Object.keys(CATS).slice(1).map(c => h('option', { textContent: c, selected: c === value })));
  v.append(...items.map(i => h('div', { className: 'c row' }, h('span', { className: 'g', textContent: (i.img ? '🖼️' : icon(i)) + ' ' + i.n }),
    h('label', {}, 'Photo ', h('input', { type: 'file', accept: 'image/*', ariaLabel: 'Photo of ' + i.n, style: 'width:14em', onchange: e => addPhoto(i.id, e.target.files[0]) })),
    picker(i.c || 'Other', e => run(() => F.updateDoc(F.doc(db, 'items', i.id), { c: e.target.value }), 'Category saved.')),
    h('input', { type: 'number', min: 1, value: i.r, ariaLabel: 'Price of ' + i.n, style: 'width:6em', onchange: e => { const r = Math.round(+e.target.value); if (r > 0) run(() => F.updateDoc(F.doc(db, 'items', i.id), { r }), 'Price saved.'); } }),
    btn(i.s ? 'In stock' : 'Out of stock', () => run(() => F.updateDoc(F.doc(db, 'items', i.id), { s: !i.s })), i.s ? 'p' : ''))),
    h('form', { onsubmit: e => { e.preventDefault(); const data = { n: draft.nn.trim(), e: '🛍️', r: Math.round(+draft.nr), s: true, c: draft.nc || 'Other' }; draft.nn = draft.nr = ''; run(() => F.addDoc(F.collection(db, 'items'), data), 'Product added.'); } },
      inp('nn', 'New product name', { maxLength: 40 }), inp('nr', 'Price ₹', { type: 'number', min: 1 }), picker(draft.nc || 'Other', e => { draft.nc = e.target.value; }), h('button', { className: 'p', textContent: 'Add product' })));
}
function delivery(v) {
  const l = orders.filter(o => o.st === 2);
  v.append(h('h2', { textContent: 'To deliver' }), ...l.map(o => {
    let map = null;
    if (o.lat) { const m = mapBox('drop-' + o.id, [o.lat, o.lng]); mark(m, 'Customer', o, '#0c831f'); map = m.box; }
    return card(o, map, directions(o),
      btn(sharing === o.id ? '📡 Sharing location. Tap to stop' : '📡 Start delivery (share live location)', () => { if (sharing === o.id) { stopSharing(); draw(); } else share(o.id); }, sharing === o.id ? 'p' : 'add'),
      h('form', { onsubmit: e => { e.preventDefault(); run(async () => { await F.updateDoc(F.doc(db, 'orders', o.id), { st: 3, otp: draft['otp' + o.id] }); stopSharing(); }, 'Delivered.'); } },
        inp('otp' + o.id, 'Customer OTP (6 digits)', { pattern: '[0-9]{6}', inputMode: 'numeric' }), h('button', { className: 'p', textContent: 'Delivered' })));
  }));
  if (!l.length) v.append(h('p', { textContent: 'Nothing to deliver.' }));
}

function signInOut() {
  if (user) return run(() => A.signOut(auth));
  if (!window.NativeApp) return run(() => A.signInWithPopup(auth, new A.GoogleAuthProvider()));
  if (!WEB_CLIENT_ID) return say('App sign-in is not set up yet.');
  window.NativeApp.signIn(WEB_CLIENT_ID);
}
window.nativeGoogleToken = token => run(() => A.signInWithCredential(auth, A.GoogleAuthProvider.credential(token)));

function draw() {
  const views = { Shop: shop, Cart: checkout, ...(user ? { 'My orders': mine } : { Login: login }), ...(isAdmin && { Admin: admin }), ...(isRider && { Delivery: delivery }) };
  if (!views[view]) view = 'Shop';
  const count = lines().reduce((t, l) => t + l.q, 0);
  $('tabs').replaceChildren(...Object.keys(views).map(n => btn(n === 'Cart' && count ? 'Cart (' + count + ')' : n, () => { view = n; say(''); listen(); }, n === view ? 'p' : '')),
    ...(user ? [btn('Sign out', signInOut)] : []));
  const focus = document.activeElement?.id;
  live = [];
  $('v').replaceChildren(); views[view]($('v'));
  live.forEach(m => m.map.invalidateSize());
  if (focus && $(focus)) { $(focus).focus(); try { const n = $(focus).value.length; $(focus).setSelectionRange(n, n); } catch { /* number and email fields have no cursor position */ } }
}
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
const failed = e => { console.error(e); say('Could not load data. Check your internet.'); };
// Tells the user about new orders and status changes while the app is open.
function announce() {
  const now = new Map(orders.map(o => [o.id, o.st]));
  if (seen) orders.forEach(o => {
    if (!seen.has(o.id)) { if (isAdmin && view === 'Admin') notify('New order of ₹' + o.total); else if (view === 'Delivery') notify('New delivery: ' + o.addr); }
    else if (seen.get(o.id) !== o.st && o.uid === user.uid) notify('Your order is now: ' + ST[o.st]);
  });
  seen = now;
}
let riderStops = {};
function followRiders() {
  if (view !== 'My orders') return;
  orders.filter(o => o.st === 2 && !riderStops[o.id]).forEach(o => { riderStops[o.id] = F.onSnapshot(F.doc(db, 'orders', o.id, 'private', 'rider'), d => { rider[o.id] = d.data(); draw(); }, failed); });
}
// Each screen asks only for what its rules allow.
function listen() {
  stops.forEach(s => s()); Object.values(riderStops).forEach(s => s()); riderStops = {}; orders = []; seen = null;
  stops = [F.onSnapshot(F.collection(db, 'items'), s => { items = rows(s); draw(); }, failed),
    F.onSnapshot(F.collection(db, 'coupons'), s => { coupons = rows(s); draw(); }, failed)];
  const all = F.collection(db, 'orders');
  const query = !user ? null : view === 'Admin' ? all : view === 'Delivery' ? F.query(all, F.where('st', '==', 2)) : F.query(all, F.where('uid', '==', user.uid));
  if (query) stops.push(F.onSnapshot(query, s => {
    orders = rows(s).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
    announce(); followRiders(); draw();
    if (view !== 'Admin' && view !== 'Delivery') orders.filter(o => !codes[o.id] && !s.metadata.hasPendingWrites).forEach(o => F.getDoc(F.doc(db, 'orders', o.id, 'private', 'code')).then(c => { codes[o.id] = c.data()?.otp; draw(); }).catch(failed));
  }, failed));
  if (isAdmin && view === 'Admin') stops.push(F.onSnapshot(F.collection(db, 'staff'), s => { staff = rows(s); draw(); }, failed));
  draw();
}
A.onAuthStateChanged(auth, async u => {
  user = u; if (!u) cart = {}; codes = {}; rider = {}; otpBox = null; stopSharing();
  isAdmin = !!u && u.email === ADMIN && u.emailVerified;
  isRider = false;
  if (u && me(u)) isRider = await F.getDoc(F.doc(db, 'staff', me(u))).then(d => d.exists()).catch(() => false);
  if (view === 'Login' && u) view = lines().length ? 'Cart' : 'Shop';
  if (adminApp && isAdmin) view = 'Admin';
  if (adminApp && u && !isAdmin) say('This account is not the shop admin.');
  listen();
});
