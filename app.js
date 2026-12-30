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
const WEB_CLIENT_ID = '';
const adminApp = new URLSearchParams(location.search).get('app') === 'admin';
const auth = A.getAuth(app), db = F.getFirestore(app);
const ST = ['Placed', 'Packed', 'On the way', 'Delivered'];
const SAMPLE = [['atta','Wheat Flour 5 kg','🌾',240],['rice','Rice 5 kg','🍚',310],['dal','Toor Dal 1 kg','🫘',150],['sugar','Sugar 1 kg','🧂',48],['oil','Mustard Oil 1 L','🛢️',165],['tea','Tea 250 g','🍵',120],['milk','Milk 1 L','🥛',62],['soap','Soap','🧼',38]];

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

function add(id, n) {
  if (n > 0 && !cart[id] && lines().length >= 8) return say('One order can have up to 8 different items.');
  cart[id] = Math.min(20, Math.max(0, (cart[id] || 0) + n)); say(''); draw();
}
async function place(e) {
  e.preventDefault();
  const list = lines(), s = subtotal(), ref = F.doc(F.collection(db, 'orders')), batch = F.writeBatch(db);
  const otp = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  batch.set(ref, { uid: user.uid, name: draft.nm.trim(), phone: draft.ph, addr: draft.ad.trim(), lines: list, total: s + fee(s), pay: 'COD', st: 0, at: F.serverTimestamp() });
  batch.set(F.doc(db, 'orders', ref.id, 'private', 'code'), { otp });
  batch.set(F.doc(db, 'limits', user.uid), { at: F.serverTimestamp(), order: ref.id });
  e.submitter.disabled = true;
  await run(async () => { await batch.commit(); cart = {}; draw(); }, 'Order placed. Pay cash on delivery.');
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

function shop(v) {
  v.append(h('h2', { textContent: 'All items' }), h('div', { className: 'grid' }, ...items.map(i => h('div', { className: 'c' },
    picture(i), h('b', { textContent: i.n }), h('div', { textContent: '₹' + i.r }),
    !i.s ? h('small', { textContent: 'Out of stock' }) : cart[i.id]
      ? h('div', { className: 'row' }, btn('−', () => add(i.id, -1)), h('b', { textContent: cart[i.id] }), btn('+', () => add(i.id, 1), 'p'))
      : btn('ADD', () => add(i.id, 1), 'p')))));
  if (!items.length) v.append(h('p', { textContent: 'No products yet.' }));
  const s = subtotal();
  if (s) {
    v.append(h('h2', { textContent: 'Cart' }), h('p', { textContent: 'Items ₹' + s + ' + delivery ₹' + fee(s) + ' = ₹' + (s + fee(s)) }));
    if (s < 199) v.append(h('p', { textContent: 'Minimum order is ₹199.' }));
    else if (!user) v.append(h('p', { textContent: 'Sign in with Google to place the order.' }));
    else v.append(h('form', { onsubmit: place }, inp('nm', 'Name', { maxLength: 40 }), inp('ph', 'Mobile number (10 digits)', { pattern: '[0-9]{10}', inputMode: 'numeric' }), inp('ad', 'Delivery address', { maxLength: 150 }), h('button', { className: 'p', textContent: 'Place order · Cash on Delivery' })));
  }
}
function mine(v) {
  const l = orders.filter(o => o.uid === user.uid);
  v.append(h('h2', { textContent: 'My orders' }), ...l.map(o => card(o, o.st < 3 ? h('div', { textContent: 'Delivery OTP: ' + (codes[o.id] || '…') }) : null)));
  if (!l.length) v.append(h('p', { textContent: 'No orders yet.' }));
}
function admin(v) {
  const done = orders.filter(o => o.st === 3);
  v.append(h('h2', { textContent: 'Orders: ' + orders.length + ' · Delivered sales: ₹' + done.reduce((t, o) => t + o.total, 0) }),
    ...orders.map(o => card(o, o.st < 2 ? btn(o.st ? 'Send to delivery' : 'Mark packed', () => run(() => F.updateDoc(F.doc(db, 'orders', o.id), { st: o.st + 1 })), 'p') : null)));
  v.append(h('h2', { textContent: 'Delivery team' }), ...staff.map(p => h('div', { className: 'row' }, h('span', { className: 'g', textContent: p.id }), btn('Remove', () => run(() => F.deleteDoc(F.doc(db, 'staff', p.id)))))),
    h('form', { onsubmit: e => { e.preventDefault(); const mail = draft.staff.trim().toLowerCase(); draft.staff = ''; run(() => F.setDoc(F.doc(db, 'staff', mail), { role: 'delivery' }), 'Delivery partner added.'); } },
      inp('staff', 'Delivery partner Gmail', { type: 'email' }), h('button', { className: 'p', textContent: 'Add delivery partner' })));
  v.append(h('h2', { textContent: 'Products' }));
  if (!items.length) v.append(btn('Add sample products', () => run(() => { const b = F.writeBatch(db); SAMPLE.forEach(([id, n, e, r]) => b.set(F.doc(db, 'items', id), { n, e, r, s: true })); return b.commit(); }), 'p'));
  v.append(...items.map(i => h('div', { className: 'row' }, h('span', { className: 'g', textContent: (i.img ? '🖼️' : icon(i)) + ' ' + i.n }),
    h('label', {}, 'Photo ', h('input', { type: 'file', accept: 'image/*', ariaLabel: 'Photo of ' + i.n, style: 'width:14em', onchange: e => addPhoto(i.id, e.target.files[0]) })),
    h('input', { type: 'number', min: 1, value: i.r, ariaLabel: 'Price of ' + i.n, style: 'width:6em', onchange: e => { const r = Math.round(+e.target.value); if (r > 0) run(() => F.updateDoc(F.doc(db, 'items', i.id), { r }), 'Price saved.'); } }),
    btn(i.s ? 'In stock' : 'Out of stock', () => run(() => F.updateDoc(F.doc(db, 'items', i.id), { s: !i.s })), i.s ? 'p' : ''))),
    h('form', { onsubmit: e => { e.preventDefault(); const data = { n: draft.nn.trim(), e: '🛍️', r: Math.round(+draft.nr), s: true }; draft.nn = draft.nr = ''; run(() => F.addDoc(F.collection(db, 'items'), data), 'Product added.'); } },
      inp('nn', 'New product name', { maxLength: 40 }), inp('nr', 'Price ₹', { type: 'number', min: 1 }), h('button', { className: 'p', textContent: 'Add product' })));
}
function delivery(v) {
  const l = orders.filter(o => o.st === 2);
  v.append(h('h2', { textContent: 'To deliver' }), ...l.map(o => card(o, h('form', { onsubmit: e => { e.preventDefault(); run(() => F.updateDoc(F.doc(db, 'orders', o.id), { st: 3, otp: draft['otp' + o.id] }), 'Delivered.'); } },
    inp('otp' + o.id, 'Customer OTP (6 digits)', { pattern: '[0-9]{6}', inputMode: 'numeric' }), h('button', { className: 'p', textContent: 'Delivered' })))));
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
  const views = { Shop: shop, ...(user && { 'My orders': mine }), ...(isAdmin && { Admin: admin }), ...(isRider && { Delivery: delivery }) };
  if (!views[view]) view = 'Shop';
  $('tabs').replaceChildren(...Object.keys(views).map(n => btn(n, () => { view = n; say(''); listen(); }, n === view ? 'p' : '')),
    btn(user ? 'Sign out' : 'Sign in with Google', () => signInOut()));
  const focus = document.activeElement?.id;
  $('v').replaceChildren(); views[view]($('v'));
  if (focus) $(focus)?.focus();
}
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
const failed = e => { console.error(e); say('Could not load data. Check your internet.'); };
// Each screen asks only for what its rules allow.
function listen() {
  stops.forEach(s => s()); orders = [];
  stops = [F.onSnapshot(F.collection(db, 'items'), s => { items = rows(s); draw(); }, failed)];
  const all = F.collection(db, 'orders');
  const query = !user ? null : view === 'Admin' ? all : view === 'Delivery' ? F.query(all, F.where('st', '==', 2)) : F.query(all, F.where('uid', '==', user.uid));
  if (query) stops.push(F.onSnapshot(query, s => {
    orders = rows(s).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)); draw();
    if (view === 'My orders') orders.filter(o => !codes[o.id] && !s.metadata.hasPendingWrites).forEach(o => F.getDoc(F.doc(db, 'orders', o.id, 'private', 'code')).then(c => { codes[o.id] = c.data()?.otp; draw(); }).catch(failed));
  }, failed));
  if (isAdmin && view === 'Admin') stops.push(F.onSnapshot(F.collection(db, 'staff'), s => { staff = rows(s); draw(); }, failed));
  draw();
}
A.onAuthStateChanged(auth, async u => {
  user = u; cart = u ? cart : {}; codes = {};
  isAdmin = !!u && u.email === ADMIN && u.emailVerified;
  isRider = false;
  if (u) isRider = await F.getDoc(F.doc(db, 'staff', u.email)).then(d => d.exists()).catch(() => false);
  if (adminApp && isAdmin) view = 'Admin';
  if (adminApp && u && !isAdmin) say('This account is not the shop admin.');
  listen();
});
