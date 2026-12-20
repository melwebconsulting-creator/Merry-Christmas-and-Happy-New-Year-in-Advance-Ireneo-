/* ==========================================================================
   WINTER LETTER — MAGICAL CHRISTMAS & NEW YEAR 2027
   Complete interactive script linked from index.html
   Sections:
     1. Default Editable Content & State (with Scene Pictures + Photos & Videos)
     2. Persistence (IndexedDB with Blob storage for large videos + localStorage)
     3. Music Box & Soft Firework Sound Synthesizer (Web Audio API)
     4. Realistic Physics Night Sky Canvas
        (Twinkling Stars, Constellations, Snow, Shooting Stars, Multi-Stage Fireworks)
     5. Fairy Lights, Sparkle Bursts, Big Moon Parallax & Shooting Star Wish
     6. Typewriter Letter Animation
     7. Rendering All Content & Scene Pictures
     8. Polaroid Scrapbook Gallery (Photos + Videos) & Lightbox Viewer
     9. Little Christmas Surprises (Ornaments, Gift Box, Hidden Stars)
    10. Full Edit Mode Studio Drawer (with How-To Guide, Media & Scene Pickers)
    11. Initialization & Event Wiring
   ========================================================================== */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';

// ==========================================================================
// 0. FIREBASE INITIALIZATION, CONNECTION TEST & STRUCTURED ERROR HANDLER
// ==========================================================================
const OWNER_EMAIL = 'yslyn26@gmail.com';
const CLOUD_COLLECTION = 'letters';
const CLOUD_DOC_ID = 'main';
const CLOUD_PATH = `${CLOUD_COLLECTION}/${CLOUD_DOC_ID}`;

const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();

const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

let currentUser = null;
let cloudCreatedAt = null;
let cloudOwnerId = null;

function isSafeCloudUrl(val, fallback = '') {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, 1500);
  if (
    trimmed === '' ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  return fallback;
}

function clampStr(val, maxLen) {
  return String(val ?? '').slice(0, maxLen);
}

function buildCloudPayload(srcState, ownerUid, existingCreatedAt) {
  let localOnlyCount = 0;
  const checkMedia = (val, fallback) => {
    if (typeof val === 'string' && (val.startsWith('idb:') || val.startsWith('data:'))) {
      localOnlyCount++;
      return fallback;
    }
    return isSafeCloudUrl(val, fallback);
  };

  const payload = {
    siteTitle: clampStr(srcState.siteTitle || 'Winter Letter', 120),
    navLabels: {
      letter: clampStr(srcState.navLabels.letter, 40),
      gallery: clampStr(srcState.navLabels.gallery, 40),
      surprises: clampStr(srcState.navLabels.surprises, 40),
      newYear: clampStr(srcState.navLabels.newYear, 40),
    },
    scenes: {
      heroBg: checkMedia(srcState.scenes.heroBg, DEFAULT_SCENES.heroBg),
      treeImg: checkMedia(srcState.scenes.treeImg, DEFAULT_SCENES.treeImg),
      newYearBg: checkMedia(srcState.scenes.newYearBg, DEFAULT_SCENES.newYearBg),
    },
    hero: {
      kicker: clampStr(srcState.hero.kicker, 180),
      heading: clampStr(srcState.hero.heading, 240),
      subtitle: clampStr(srcState.hero.subtitle, 500),
      ctaLabel: clampStr(srcState.hero.ctaLabel, 120),
    },
    envelope: {
      sectionKicker: clampStr(srcState.envelope.sectionKicker, 120),
      sectionHeading: clampStr(srcState.envelope.sectionHeading, 200),
      recipientLine: clampStr(srcState.envelope.recipientLine, 160),
      senderLine: clampStr(srcState.envelope.senderLine, 160),
      hintText: clampStr(srcState.envelope.hintText, 240),
      replayLabel: clampStr(srcState.envelope.replayLabel, 100),
    },
    christmasLetter: {
      heading: clampStr(srcState.christmasLetter.heading, 200),
      dateLabel: clampStr(srcState.christmasLetter.dateLabel, 120),
      salutation: clampStr(srcState.christmasLetter.salutation, 160),
      body: clampStr(srcState.christmasLetter.body, 10000),
      closing: clampStr(srcState.christmasLetter.closing, 240),
      signature: clampStr(srcState.christmasLetter.signature, 160),
      postscript: clampStr(srcState.christmasLetter.postscript, 500),
    },
    gallery: {
      kicker: clampStr(srcState.gallery.kicker, 120),
      heading: clampStr(srcState.gallery.heading, 200),
      subtitle: clampStr(srcState.gallery.subtitle, 600),
      emptyMessage: clampStr(srcState.gallery.emptyMessage, 300),
    },
    photos: (srcState.photos || []).slice(0, 24).map((p, idx) => {
      const safeSrc = checkMedia(p.src, '');
      return {
        id: clampStr(p.id || `photo-${idx + 1}`, 120),
        type: p.type === 'video' ? 'video' : 'image',
        src: safeSrc,
        caption: clampStr(p.caption, 400),
        date: clampStr(p.date, 100),
        rotation: Number.isFinite(Number(p.rotation)) ? Number(p.rotation) : 0,
        sticker: ['star', 'moon', 'pine', 'heart', 'none'].includes(p.sticker) ? p.sticker : 'star',
      };
    }).filter((p) => p.src !== ''),
    surprises: {
      kicker: clampStr(srcState.surprises.kicker, 120),
      heading: clampStr(srcState.surprises.heading, 200),
      subtitle: clampStr(srcState.surprises.subtitle, 600),
      starNotesHeading: clampStr(srcState.surprises.starNotesHeading, 200),
      ornaments: (srcState.surprises.ornaments || []).slice(0, 12).map((o, i) => ({
        id: clampStr(o.id || `orn-${i + 1}`, 80),
        label: clampStr(o.label, 120),
        message: clampStr(o.message, 1200),
        x: Number.isFinite(Number(o.x)) ? Number(o.x) : 50,
        y: Number.isFinite(Number(o.y)) ? Number(o.y) : 50,
        color: ['gold', 'burgundy', 'pearl'].includes(o.color) ? o.color : 'gold',
      })),
      gift: {
        kicker: clampStr(srcState.surprises.gift.kicker, 120),
        title: clampStr(srcState.surprises.gift.title, 200),
        closedHint: clampStr(srcState.surprises.gift.closedHint, 240),
        message: clampStr(srcState.surprises.gift.message, 1500),
        couponLabel: clampStr(srcState.surprises.gift.couponLabel, 80),
        couponValue: clampStr(srcState.surprises.gift.couponValue, 260),
      },
      starNotes: (srcState.surprises.starNotes || []).slice(0, 6).map((s, i) => ({
        id: clampStr(s.id || `star-${i + 1}`, 80),
        title: clampStr(s.title, 120),
        message: clampStr(s.message, 1200),
      })),
    },
    newYear: {
      kicker: clampStr(srcState.newYear.kicker, 160),
      heading: clampStr(srcState.newYear.heading, 240),
      letterHeading: clampStr(srcState.newYear.letterHeading, 200),
      salutation: clampStr(srcState.newYear.salutation, 160),
      body: clampStr(srcState.newYear.body, 10000),
      closing: clampStr(srcState.newYear.closing, 240),
      signature: clampStr(srcState.newYear.signature, 160),
      yearBadge: clampStr(srcState.newYear.yearBadge, 100),
    },
    finale: {
      kicker: clampStr(srcState.finale.kicker, 160),
      heading: clampStr(srcState.finale.heading, 240),
      message: clampStr(srcState.finale.message, 2500),
      signaturePrefix: clampStr(srcState.finale.signaturePrefix, 200),
      signatureName: clampStr(srcState.finale.signatureName, 160),
      wishButtonLabel: clampStr(srcState.finale.wishButtonLabel, 100),
      fireworkButtonLabel: clampStr(srcState.finale.fireworkButtonLabel, 100),
    },
    music: {
      src: checkMedia(srcState.music.src, ''),
      title: clampStr(srcState.music.title, 180),
      autoPlayOnOpen: srcState.music.autoPlayOnOpen !== false,
      loop: srcState.music.loop !== false,
      volume: Math.max(0, Math.min(1, Number(srcState.music.volume ?? 0.65))),
    },
    theme: {
      accent: ['gold', 'burgundy', 'silver'].includes(srcState.theme.accent)
        ? srcState.theme.accent
        : 'gold',
      snowIntensity: ['gentle', 'cozy', 'heavy'].includes(srcState.theme.snowIntensity)
        ? srcState.theme.snowIntensity
        : 'cozy',
      showFairyLights: Boolean(srcState.theme.showFairyLights),
    },
    ownerId: existingCreatedAt ? cloudOwnerId : ownerUid,
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  return { payload, localOnlyCount };
}

async function loadCloudLetter() {
  try {
    const snap = await getDoc(doc(db, CLOUD_COLLECTION, CLOUD_DOC_ID));
    if (snap.exists()) {
      const data = snap.data();
      cloudCreatedAt = data.createdAt || null;
      cloudOwnerId = data.ownerId || null;
      return mergeContent(data);
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, CLOUD_PATH);
  }
}

async function saveLetterToCloud() {
  if (!currentUser) {
    setCloudStatus('Please sign in first to save online.');
    return;
  }
  if (!currentUser.emailVerified || currentUser.email !== OWNER_EMAIL) {
    setCloudStatus(`Sign in with ${OWNER_EMAIL} to save edits online.`);
    return;
  }
  setCloudStatus('Saving online…');
  try {
    const ref = doc(db, CLOUD_COLLECTION, CLOUD_DOC_ID);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      cloudCreatedAt = existingSnap.data().createdAt || cloudCreatedAt;
      cloudOwnerId = existingSnap.data().ownerId || cloudOwnerId;
    } else {
      cloudCreatedAt = null;
      cloudOwnerId = null;
    }
    const { payload, localOnlyCount } = buildCloudPayload(state, currentUser.uid, cloudCreatedAt);
    await setDoc(ref, payload);
    const savedSnap = await getDoc(ref);
    if (savedSnap.exists()) {
      cloudCreatedAt = savedSnap.data().createdAt || cloudCreatedAt;
      cloudOwnerId = savedSnap.data().ownerId || cloudOwnerId;
    }
    if (localOnlyCount > 0) {
      setCloudStatus(
        `Saved online! (${localOnlyCount} device-uploaded file(s) stay local only — paste https:// links to share media too.)`
      );
    } else {
      setCloudStatus('Saved online! Anyone with the link now sees your edits.');
    }
  } catch (error) {
    setCloudStatus('Could not save online. Check console for details.');
    handleFirestoreError(error, OperationType.WRITE, CLOUD_PATH);
  }
}

function setCloudStatus(msg) {
  const el = document.getElementById('cloud-status-text');
  if (el) el.textContent = msg;
}

function updateCloudAuthUI() {
  const authBtn = document.getElementById('cloud-auth-btn');
  const syncBtn = document.getElementById('cloud-sync-btn');
  if (!authBtn || !syncBtn) return;

  if (currentUser) {
    authBtn.textContent = 'Sign out';
    syncBtn.hidden = false;
    if (currentUser.email === OWNER_EMAIL) {
      setCloudStatus(`Signed in as ${currentUser.email}. Click Save Online to publish your edits.`);
    } else {
      setCloudStatus(`Signed in as ${currentUser.email}. Use ${OWNER_EMAIL} to save online.`);
    }
  } else {
    authBtn.textContent = 'Sign in';
    syncBtn.hidden = true;
    setCloudStatus('Sign in to save your edits online for anyone with the link.');
  }
}

// ==========================================================================
// 1. DEFAULT EDITABLE CONTENT & STATE
// ==========================================================================
const DEFAULT_SCENES = {
  heroBg: '/src/assets/images/winter_night_hero_1797723486329.jpg',
  treeImg: '/src/assets/images/christmas_tree_spotlight_1797723486642.jpg',
  newYearBg: '/src/assets/images/new_year_sky_bg_1797723485484.jpg',
};

const DEFAULT_CONTENT = {
  siteTitle: 'Winter Letter',
  navLabels: {
    letter: 'Letter',
    gallery: 'Gallery',
    surprises: 'Surprises',
    newYear: 'New Year 2027',
  },
  scenes: { ...DEFAULT_SCENES },
  hero: {
    kicker: 'December 2026 · A Keepsake Night',
    heading: 'A Little Christmas Surprise for You',
    subtitle: 'Someone prepared something special for you this Christmas.',
    ctaLabel: 'Open Your Christmas Surprise',
  },
  envelope: {
    sectionKicker: 'Chapter One',
    sectionHeading: 'A Letter Sealed Under the Moon',
    recipientLine: 'To Someone Special',
    senderLine: 'With warm wishes',
    hintText: 'Click the wax seal to open your letter',
    replayLabel: 'Seal & Replay Envelope',
  },
  christmasLetter: {
    heading: 'My Christmas Letter to You',
    dateLabel: 'December 25, 2026',
    salutation: 'Dear [Name],',
    body: `As Christmas approaches, I wanted to make something a little different for you. Instead of sending an ordinary greeting, I wanted to create something that you could open and remember.

[INSERT MY PERSONAL CHRISTMAS MESSAGE HERE]

I hope this little surprise makes you smile.`,
    closing: 'Warmly, under the winter stars,',
    signature: '[Your Name]',
    postscript: 'P.S. Scroll slowly — there are a few little surprises tucked inside.',
  },
  gallery: {
    kicker: 'Chapter Two',
    heading: 'Quiet Moments We Kept',
    subtitle:
      'A scrapbook of favorite photos, videos, and warm moments worth keeping. Open Edit Mode anytime to upload videos, swap pictures, or rearrange memories.',
    emptyMessage: 'No photos or videos yet. Open Edit Mode → Media to upload your memories.',
  },
  photos: [
    {
      id: 'photo-1',
      type: 'image',
      src: '/src/assets/images/scrapbook_photo_cocoa_1797723486251.jpg',
      caption: 'Warm cocoa & quiet evenings while snow drifted outside',
      date: 'Winter Memory 01',
      rotation: -2.4,
      sticker: 'star',
    },
    {
      id: 'photo-2',
      type: 'image',
      src: '/src/assets/images/scrapbook_photo_lantern_1797723485799.jpg',
      caption: 'Lantern light and long conversations after dark',
      date: 'Winter Memory 02',
      rotation: 1.9,
      sticker: 'moon',
    },
    {
      id: 'photo-3',
      type: 'image',
      src: '/src/assets/images/scrapbook_photo_keepsake_1797723486339.jpg',
      caption: 'Every small detail saved just for you',
      date: 'Winter Memory 03',
      rotation: -1.3,
      sticker: 'pine',
    },
  ],
  surprises: {
    kicker: 'Chapter Three',
    heading: 'Little Christmas Surprises',
    subtitle:
      'Click the glowing ornaments on the tree, unwrap the velvet gift box, and tap the twinkling stars for hidden notes.',
    ornaments: [
      {
        id: 'orn-1',
        label: 'First Wish',
        message: 'Thank you for bringing warmth into even the coldest, quietest days of this year.',
        x: 47,
        y: 26,
        color: 'gold',
      },
      {
        id: 'orn-2',
        label: 'A Favorite Memory',
        message:
          'I still smile every time I think about the moments we laughed without checking the clock.',
        x: 56,
        y: 38,
        color: 'burgundy',
      },
      {
        id: 'orn-3',
        label: 'Little Truth',
        message: 'You make ordinary days feel softly lit, like fairy lights behind frosted glass.',
        x: 37,
        y: 48,
        color: 'pearl',
      },
      {
        id: 'orn-4',
        label: 'Christmas Cheer',
        message:
          'May your December smell like pine, cinnamon, and peace that stays long after the holidays.',
        x: 61,
        y: 55,
        color: 'gold',
      },
      {
        id: 'orn-5',
        label: 'Kind Reminder',
        message: 'Never forget how deeply appreciated you are, even on the days you feel tired.',
        x: 44,
        y: 65,
        color: 'burgundy',
      },
      {
        id: 'orn-6',
        label: 'For Always',
        message: 'Wherever next year carries us, I am grateful our paths crossed here.',
        x: 55,
        y: 74,
        color: 'pearl',
      },
    ],
    gift: {
      kicker: 'Wrapped Just for You',
      title: 'A Little Velvet Gift',
      closedHint: 'Tap the ribbon to unwrap your gift',
      message:
        'This little box holds a promise: unhurried evenings, honest laughter, warm drinks, and someone cheering loudly for every dream you chase.',
      couponLabel: 'Good For',
      couponValue: 'One unforgettable winter evening & coffee date on me',
    },
    starNotesHeading: 'Secret Notes Behind the Stars',
    starNotes: [
      {
        id: 'star-1',
        title: 'North Star',
        message: 'May you always feel guided toward places and people that feel like home.',
      },
      {
        id: 'star-2',
        title: 'Crescent Wish',
        message:
          'I hope 2027 surprises you with gentler mornings and bigger joys than you dared to ask for.',
      },
      {
        id: 'star-3',
        title: 'Midnight Spark',
        message:
          'Keep your soft heart and your curious spirit — they are the rarest gifts you carry.',
      },
    ],
  },
  newYear: {
    kicker: 'Chapter Four · Welcome 2027',
    heading: 'Before the Year Ends...',
    letterHeading: 'A Note for the Year Ahead',
    salutation: 'Dear [Name],',
    body: `Another year is coming to an end, and a new chapter is about to begin.

[INSERT MY PERSONAL NEW YEAR MESSAGE HERE]

May 2027 bring you happiness, good health, new opportunities, unexpected blessings, and beautiful memories.

Here's to another year of possibilities!`,
    closing: 'Raising a quiet wish to midnight,',
    signature: '[Your Name]',
    yearBadge: 'Welcome 2027',
  },
  finale: {
    kicker: 'Until the Stars Align Again',
    heading: 'Merry Christmas & Happy New Year 2027!',
    message:
      'Thank you for being part of my year. I hope life gives you countless reasons to smile. Always take care of yourself, and may beautiful things find their way to you.',
    signaturePrefix: 'With love and warm wishes,',
    signatureName: '[YOUR NAME]',
    wishButtonLabel: 'Send a Shooting Star',
    fireworkButtonLabel: 'Launch Fireworks',
  },
  music: {
    src: '',
    title: 'Winter Music Box',
    autoPlayOnOpen: true,
    loop: true,
    volume: 0.65,
  },
  theme: {
    accent: 'gold',
    snowIntensity: 'cozy',
    showFairyLights: true,
  },
};

const STICKER_MAP = {
  star: { char: '✦', cls: '' },
  moon: { char: '☾', cls: '' },
  pine: { char: '❋', cls: 'pine' },
  heart: { char: '♥', cls: 'burgundy' },
  none: { char: '', cls: '' },
};

let state = structuredClone(DEFAULT_CONTENT);
let currentTab = 'opening';
let activeLightboxIndex = 0;
let discoveredIds = new Set();
let giftOpened = false;
let confirmResetOpen = false;
let dragSourceIndex = null;

// Runtime cache mapping IndexedDB media keys ("idb:...") to live object URLs
const runtimeMediaUrls = new Map();

// ==========================================================================
// 2. PERSISTENCE (IndexedDB with binary Blob store for videos & hi-res photos)
// ==========================================================================
const DB_NAME = 'winter_letter_keepsake_db';
const DB_VERSION = 2;
const STORE_CONTENT = 'keepsake';
const STORE_MEDIA = 'media_blobs';
const RECORD_KEY = 'current';
const LS_KEY = 'winter_letter_keepsake_v2';

function openDB() {
  return new Promise((resolve) => {
    if (!window.indexedDB) return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CONTENT)) {
          db.createObjectStore(STORE_CONTENT);
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          db.createObjectStore(STORE_MEDIA);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function storeMediaBlob(file) {
  const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const refKey = `idb:${id}`;
  const db = await openDB();
  if (db) {
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_MEDIA, 'readwrite');
        tx.objectStore(STORE_MEDIA).put(file, id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      const objUrl = URL.createObjectURL(file);
      runtimeMediaUrls.set(refKey, objUrl);
      return refKey;
    } catch {
      // Fallback to Data URL below for small images
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

async function resolveMediaUrl(src) {
  if (!src || !src.startsWith('idb:')) return src;
  if (runtimeMediaUrls.has(src)) return runtimeMediaUrls.get(src);
  const id = src.slice(4);
  const db = await openDB();
  if (!db) return '';
  const blob = await new Promise((resolve) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => resolve(null);
  });
  if (!blob) return '';
  const objUrl = URL.createObjectURL(blob);
  runtimeMediaUrls.set(src, objUrl);
  return objUrl;
}

function getDisplayUrl(src) {
  if (!src) return '';
  if (src.startsWith('idb:')) {
    return runtimeMediaUrls.get(src) || '';
  }
  return src;
}

async function hydrateAllMediaUrls() {
  const keys = [
    state.scenes.heroBg,
    state.scenes.treeImg,
    state.scenes.newYearBg,
    state.music?.src,
    ...state.photos.map((p) => p.src),
  ];
  await Promise.all(keys.filter((k) => k && k.startsWith('idb:')).map(resolveMediaUrl));
}

function mergeContent(partial) {
  const base = structuredClone(DEFAULT_CONTENT);
  if (!partial || typeof partial !== 'object') return base;
  return {
    ...base,
    ...partial,
    navLabels: { ...base.navLabels, ...(partial.navLabels || {}) },
    scenes: { ...base.scenes, ...(partial.scenes || {}) },
    hero: { ...base.hero, ...(partial.hero || {}) },
    envelope: { ...base.envelope, ...(partial.envelope || {}) },
    christmasLetter: { ...base.christmasLetter, ...(partial.christmasLetter || {}) },
    gallery: { ...base.gallery, ...(partial.gallery || {}) },
    photos: Array.isArray(partial.photos)
      ? partial.photos.map((p) => ({
          ...p,
          type: p.type === 'video' ? 'video' : 'image',
        }))
      : base.photos,
    surprises: {
      ...base.surprises,
      ...(partial.surprises || {}),
      ornaments: Array.isArray(partial.surprises?.ornaments)
        ? partial.surprises.ornaments
        : base.surprises.ornaments,
      gift: { ...base.surprises.gift, ...(partial.surprises?.gift || {}) },
      starNotes: Array.isArray(partial.surprises?.starNotes)
        ? partial.surprises.starNotes
        : base.surprises.starNotes,
    },
    newYear: { ...base.newYear, ...(partial.newYear || {}) },
    finale: { ...base.finale, ...(partial.finale || {}) },
    music: { ...base.music, ...(partial.music || {}) },
    theme: { ...base.theme, ...(partial.theme || {}) },
  };
}

async function loadState() {
  const db = await openDB();
  if (db) {
    try {
      const stored = await new Promise((resolve) => {
        const tx = db.transaction(STORE_CONTENT, 'readonly');
        const req = tx.objectStore(STORE_CONTENT).get(RECORD_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      if (stored) return mergeContent(stored);
    } catch {
      // fall through
    }
  }
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return mergeContent(JSON.parse(raw));
  } catch {
    // ignore
  }
  return structuredClone(DEFAULT_CONTENT);
}

let saveTimer = null;
function scheduleSave() {
  setSaveStatus('Saving…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const db = await openDB();
    if (db) {
      try {
        await new Promise((resolve) => {
          const tx = db.transaction(STORE_CONTENT, 'readwrite');
          tx.objectStore(STORE_CONTENT).put(state, RECORD_KEY);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      // Large videos & high-res photos remain safely saved in IndexedDB
    }
    setSaveStatus('Saved in this browser');
  }, 220);
}

function setSaveStatus(text) {
  const el = document.getElementById('save-status');
  if (el) el.textContent = text;
}

// ==========================================================================
// 3. MUSIC BOX & DISTANT FIREWORK SOUND SYNTHESIZER (Web Audio API)
// ==========================================================================
const MELODY = [
  [392.0, 1.5], [440.0, 0.5], [392.0, 1.0], [329.63, 2.5], [0, 0.5],
  [392.0, 1.5], [440.0, 0.5], [392.0, 1.0], [329.63, 2.5], [0, 0.5],
  [587.33, 2.0], [587.33, 1.0], [493.88, 2.5], [0, 0.5],
  [523.25, 2.0], [523.25, 1.0], [392.0, 2.5], [0, 0.5],
  [440.0, 2.0], [440.0, 1.0], [523.25, 1.5], [493.88, 0.5], [440.0, 1.0],
  [392.0, 1.5], [440.0, 0.5], [392.0, 1.0], [329.63, 2.5], [0, 1.4],
];

const musicBox = {
  ctx: null,
  playing: false,
  timer: null,
  step: 0,
  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    return this.ctx;
  },
  chime(freq, dur = 1.6) {
    if (!this.ctx || freq <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.014, now);
    og.gain.exponentialRampToValueAtTime(0.0004, now + 0.8);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + Math.max(dur * 1.8, 1.8));
    osc.connect(gain);
    overtone.connect(og);
    og.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + Math.max(dur * 1.9, 1.9));
    overtone.stop(now + 0.9);
  },
  fireworkPop() {
    if (!this.playing || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118 + Math.random() * 24, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  },
  tick() {
    if (!this.playing) return;
    const [freq, beats] = MELODY[this.step % MELODY.length];
    this.step++;
    const ms = beats * 470;
    if (freq > 0) this.chime(freq, ms / 1000);
    this.timer = setTimeout(() => this.tick(), ms);
  },
  toggle() {
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') ctx.resume();
    if (this.playing) {
      this.playing = false;
      clearTimeout(this.timer);
      return false;
    }
    this.playing = true;
    this.tick();
    return true;
  },
  sparkle() {
    if (!this.playing || !this.ctx) return;
    this.chime(1046.5, 0.7);
    setTimeout(() => this.chime(1318.5, 0.8), 90);
  },
};

// ==========================================================================
// 4. REALISTIC PHYSICS NIGHT SKY CANVAS
//    Stars · Constellations · Snow · Sparkles · Shooting Stars · Real Fireworks
// ==========================================================================
const skyCanvas = document.getElementById('night-sky-canvas');
const skyCtx = skyCanvas.getContext('2d');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let skyW = 0;
let skyH = 0;
let stars = [];
let constellationPairs = [];
let flakes = [];
let sparkles = [];
let shootingStars = [];
let rockets = [];
let fireworkSparks = [];
let skyFlashes = [];
let lastFireworkTime = 0;
let lastShootingTime = 0;

const FIREWORK_PALETTES = [
  ['#fff8e6', '#f7dca4', '#e0b15e', '#c98e3a'], // Champagne Gold
  ['#fff5f7', '#ffd1da', '#f08aa0', '#f4dca6'], // Warm Rose & Gold
  ['#ffffff', '#e8f0ff', '#cbd9f5', '#f4dca6'], // Starlight Silver & Gold
  ['#fff3d4', '#ffcf7a', '#ffaa4d', '#ffe8b8'], // Golden Amber Willow
];

function resizeSky() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  skyW = window.innerWidth;
  skyH = window.innerHeight;
  skyCanvas.width = skyW * dpr;
  skyCanvas.height = skyH * dpr;
  skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  initSkyEntities();
}

function getFlakeCount() {
  const mode = state.theme.snowIntensity;
  if (mode === 'gentle') return 36;
  if (mode === 'heavy') return 115;
  return 68;
}

function initSkyEntities() {
  const starCount = Math.min(270, Math.floor((skyW * skyH) / 5400));
  const starColors = ['#ffffff', '#eef4ff', '#fff4d6', '#f4dca6', '#d6e3f8'];
  stars = Array.from({ length: starCount }, () => ({
    x: Math.random() * skyW,
    y: Math.random() * skyH,
    r: 0.55 + Math.random() * 1.65,
    baseAlpha: 0.25 + Math.random() * 0.68,
    phase: Math.random() * Math.PI * 2,
    speed: 0.008 + Math.random() * 0.025,
    driftY: -(0.015 + Math.random() * 0.045),
    color: starColors[Math.floor(Math.random() * starColors.length)],
  }));

  // Build delicate constellation lines between a subset of nearby stars
  constellationPairs = [];
  const bright = stars.slice(0, 48);
  for (let i = 0; i < bright.length; i++) {
    for (let j = i + 1; j < bright.length; j++) {
      const dx = bright[i].x - bright[j].x;
      const dy = bright[i].y - bright[j].y;
      const dist = Math.hypot(dx, dy);
      if (dist > 55 && dist < 130 && constellationPairs.length < 18) {
        constellationPairs.push([bright[i], bright[j]]);
      }
    }
  }

  syncSnowCount();

  sparkles = Array.from({ length: 28 }, () => ({
    x: Math.random() * skyW,
    y: Math.random() * skyH,
    r: 1.1 + Math.random() * 1.9,
    phase: Math.random() * Math.PI * 2,
    vx: (Math.random() - 0.5) * 0.16,
    vy: -0.08 - Math.random() * 0.14,
  }));
}

function syncSnowCount() {
  const target = getFlakeCount();
  while (flakes.length < target) {
    flakes.push({
      x: Math.random() * skyW,
      y: Math.random() * skyH,
      r: 0.9 + Math.random() * 2.8,
      vy: 0.35 + Math.random() * 0.95,
      vx: (Math.random() - 0.5) * 0.35,
      sway: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.55,
    });
  }
  if (flakes.length > target) flakes.length = target;
}

function spawnShootingStar() {
  const startX = Math.random() * skyW * 0.65;
  const startY = Math.random() * skyH * 0.36;
  shootingStars.push({
    x: startX,
    y: startY,
    vx: 10 + Math.random() * 5,
    vy: 3.6 + Math.random() * 2.4,
    len: 120 + Math.random() * 80,
    life: 1,
    decay: 0.015 + Math.random() * 0.008,
  });
}

// Launch a realistic rising rocket shell that detonates at target height
function launchFireworkRocket(targetX, targetY, preferredStyle) {
  const tx = typeof targetX === 'number' ? targetX : skyW * (0.12 + Math.random() * 0.76);
  const ty = typeof targetY === 'number' ? targetY : skyH * (0.12 + Math.random() * 0.36);
  const startX = tx + (Math.random() - 0.5) * 90;
  const startY = skyH + 12;
  const flightFrames = 38 + Math.random() * 14;
  const styles = ['willow', 'peony', 'ring', 'crackle'];
  const style = preferredStyle || styles[Math.floor(Math.random() * styles.length)];
  const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];

  rockets.push({
    x: startX,
    y: startY,
    vx: (tx - startX) / flightFrames,
    vy: (ty - startY) / flightFrames,
    targetY: ty,
    style,
    palette,
    wobblePhase: Math.random() * Math.PI * 2,
    trail: [],
  });
}

function detonateFirework(x, y, style, palette) {
  // Bright atmospheric radial flash
  skyFlashes.push({
    x,
    y,
    radius: 140 + Math.random() * 110,
    alpha: 0.24,
    color: palette[1],
  });
  musicBox.fireworkPop();

  if (style === 'ring') {
    const outerCount = 56;
    for (let i = 0; i < outerCount; i++) {
      const a = (Math.PI * 2 * i) / outerCount;
      const spd = 3.8 + Math.random() * 0.4;
      fireworkSparks.push(createSpark(x, y, Math.cos(a) * spd, Math.sin(a) * spd, palette[0], 0.011, 2.0, false));
    }
    const innerCount = 30;
    for (let i = 0; i < innerCount; i++) {
      const a = (Math.PI * 2 * i) / innerCount;
      const spd = 2.0 + Math.random() * 0.25;
      fireworkSparks.push(createSpark(x, y, Math.cos(a) * spd, Math.sin(a) * spd, palette[2], 0.014, 1.7, true));
    }
    return;
  }

  if (style === 'willow') {
    const count = 64;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
      const spd = 1.6 + Math.random() * 2.8;
      fireworkSparks.push(
        createSpark(x, y, Math.cos(a) * spd, Math.sin(a) * spd, palette[i % 2 === 0 ? 1 : 2], 0.0068, 1.9, true, 0.055)
      );
    }
    return;
  }

  if (style === 'crackle') {
    const count = 78;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 4.4;
      const sp = createSpark(x, y, Math.cos(a) * spd, Math.sin(a) * spd, palette[i % palette.length], 0.011 + Math.random() * 0.009, 2.1, true);
      sp.crackle = true;
      fireworkSparks.push(sp);
    }
    return;
  }

  // Classic Peony / Chrysanthemum sphere
  const count = 70;
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.1;
    const layer = i % 3 === 0 ? 1.0 : i % 3 === 1 ? 0.72 : 0.48;
    const spd = (3.9 + Math.random() * 0.85) * layer;
    fireworkSparks.push(
      createSpark(x, y, Math.cos(a) * spd, Math.sin(a) * spd, palette[i % palette.length], 0.0095 + Math.random() * 0.004, 1.9, i % 3 === 0)
    );
  }
}

function createSpark(x, y, vx, vy, color, decay, r, trailLong = false, gravity = 0.042) {
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    vx,
    vy,
    color,
    alpha: 1,
    decay,
    r,
    gravity,
    trailLong,
    crackle: false,
    history: [],
  };
}

let grandShowTimers = [];
function playGrandFireworksShow() {
  grandShowTimers.forEach((t) => clearTimeout(t));
  grandShowTimers = [];
  const cues = [
    [0, 0.22, 0.3, 'willow'],
    [220, 0.78, 0.28, 'willow'],
    [520, 0.5, 0.2, 'ring'],
    [980, 0.32, 0.24, 'peony'],
    [1180, 0.68, 0.25, 'crackle'],
    [1650, 0.5, 0.18, 'willow'],
    [1950, 0.18, 0.34, 'peony'],
    [2150, 0.82, 0.32, 'peony'],
    [2600, 0.42, 0.22, 'ring'],
    [2850, 0.58, 0.24, 'crackle'],
    [3300, 0.5, 0.17, 'willow'],
  ];
  cues.forEach(([delay, xRatio, yRatio, style]) => {
    grandShowTimers.push(
      setTimeout(() => {
        launchFireworkRocket(skyW * xRatio, skyH * yRatio, style);
      }, delay)
    );
  });
  grandShowTimers.push(setTimeout(() => triggerWishShootingStar(), 1500));
  musicBox.sparkle();
}

function isNearNewYearSection() {
  const ny = document.getElementById('newyear');
  if (!ny) return false;
  const rect = ny.getBoundingClientRect();
  return rect.top < skyH * 0.88;
}

function renderSky(now) {
  skyCtx.clearRect(0, 0, skyW, skyH);

  const inNY = isNearNewYearSection();

  // Ambient sky flash blooms from detonated fireworks
  for (let i = skyFlashes.length - 1; i >= 0; i--) {
    const fl = skyFlashes[i];
    const g = skyCtx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.radius);
    g.addColorStop(0, `${fl.color}`);
    g.addColorStop(1, 'rgba(6, 11, 22, 0)');
    skyCtx.globalAlpha = fl.alpha;
    skyCtx.fillStyle = g;
    skyCtx.beginPath();
    skyCtx.arc(fl.x, fl.y, fl.radius, 0, Math.PI * 2);
    skyCtx.fill();
    fl.alpha -= 0.012;
    if (fl.alpha <= 0) skyFlashes.splice(i, 1);
  }

  // Delicate constellation lines (softly brighter in the Big Moon / New Year finale)
  skyCtx.strokeStyle = '#f4dca6';
  skyCtx.lineWidth = 0.65;
  skyCtx.globalAlpha = inNY ? 0.12 : 0.055;
  skyCtx.beginPath();
  for (const [a, b] of constellationPairs) {
    skyCtx.moveTo(a.x, a.y);
    skyCtx.lineTo(b.x, b.y);
  }
  skyCtx.stroke();

  // Twinkling stars
  for (const s of stars) {
    s.phase += reducedMotion ? 0 : s.speed;
    if (!reducedMotion) {
      s.y += s.driftY;
      if (s.y < -4) s.y = skyH + 4;
    }
    const twinkle = 0.5 + 0.5 * Math.sin(s.phase);
    skyCtx.globalAlpha = s.baseAlpha * (0.4 + 0.6 * twinkle);
    skyCtx.fillStyle = s.color;
    skyCtx.beginPath();
    skyCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    skyCtx.fill();
  }

  // Drifting golden sparkles
  for (const sp of sparkles) {
    if (!reducedMotion) {
      sp.phase += 0.03;
      sp.x += sp.vx;
      sp.y += sp.vy;
      if (sp.y < -10) {
        sp.y = skyH + 10;
        sp.x = Math.random() * skyW;
      }
      if (sp.x < -10) sp.x = skyW + 10;
      if (sp.x > skyW + 10) sp.x = -10;
    }
    const glow = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(sp.phase));
    skyCtx.globalAlpha = glow * 0.58;
    skyCtx.fillStyle = '#f4dca6';
    skyCtx.beginPath();
    skyCtx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    skyCtx.fill();
  }

  // Softly falling snow (lighter in New Year / Finale fireworks zone)
  const snowScale = inNY ? 0.28 : 1;
  for (const f of flakes) {
    if (!reducedMotion) {
      f.sway += 0.015;
      f.y += f.vy;
      f.x += f.vx + Math.sin(f.sway) * 0.25;
      if (f.y > skyH + 8) {
        f.y = -8;
        f.x = Math.random() * skyW;
      }
      if (f.x > skyW + 8) f.x = -8;
      if (f.x < -8) f.x = skyW + 8;
    }
    skyCtx.globalAlpha = f.alpha * snowScale;
    skyCtx.fillStyle = '#f5f8ff';
    skyCtx.beginPath();
    skyCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    skyCtx.fill();
  }

  // Occasional shooting stars
  if (!reducedMotion && now - lastShootingTime > 6200) {
    if (Math.random() < 0.04) {
      spawnShootingStar();
      lastShootingTime = now;
    }
  }
  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const st = shootingStars[i];
    st.x += st.vx;
    st.y += st.vy;
    st.life -= st.decay;
    if (st.life <= 0) {
      shootingStars.splice(i, 1);
      continue;
    }
    const grad = skyCtx.createLinearGradient(st.x, st.y, st.x - st.len, st.y - st.len * 0.36);
    grad.addColorStop(0, `rgba(255, 250, 236, ${st.life})`);
    grad.addColorStop(0.45, `rgba(244, 220, 166, ${st.life * 0.68})`);
    grad.addColorStop(1, 'rgba(244, 220, 166, 0)');
    skyCtx.strokeStyle = grad;
    skyCtx.lineWidth = 2.2;
    skyCtx.globalAlpha = 1;
    skyCtx.beginPath();
    skyCtx.moveTo(st.x, st.y);
    skyCtx.lineTo(st.x - st.len, st.y - st.len * 0.36);
    skyCtx.stroke();
  }

  // Ambient rising rockets during New Year 2027 & Finale sections
  if (!reducedMotion && inNY && now - lastFireworkTime > 1750) {
    launchFireworkRocket();
    if (Math.random() < 0.35) {
      setTimeout(() => launchFireworkRocket(), 360);
    }
    lastFireworkTime = now;
  }

  // Update & draw rising rocket shells
  for (let i = rockets.length - 1; i >= 0; i--) {
    const rk = rockets[i];
    rk.wobblePhase += 0.28;
    rk.x += rk.vx + Math.sin(rk.wobblePhase) * 0.35;
    rk.y += rk.vy;
    rk.vy += 0.015;
    rk.trail.push({ x: rk.x, y: rk.y });
    if (rk.trail.length > 10) rk.trail.shift();

    // Glowing rocket trail
    for (let t = 0; t < rk.trail.length; t++) {
      const pt = rk.trail[t];
      skyCtx.globalAlpha = (t / rk.trail.length) * 0.65;
      skyCtx.fillStyle = '#ffeec2';
      skyCtx.beginPath();
      skyCtx.arc(pt.x, pt.y, 1.4, 0, Math.PI * 2);
      skyCtx.fill();
    }

    // Rocket head spark
    skyCtx.globalAlpha = 1;
    skyCtx.fillStyle = '#fffdf5';
    skyCtx.beginPath();
    skyCtx.arc(rk.x, rk.y, 2.3, 0, Math.PI * 2);
    skyCtx.fill();

    if (rk.y <= rk.targetY || rk.vy >= 0) {
      detonateFirework(rk.x, rk.y, rk.style, rk.palette);
      rockets.splice(i, 1);
    }
  }

  // Update & draw burst sparks with realistic tails, crackle shimmer & water glow
  for (let i = fireworkSparks.length - 1; i >= 0; i--) {
    const p = fireworkSparks[i];
    p.prevX = p.x;
    p.prevY = p.y;
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.978;
    p.vy = p.vy * 0.978 + p.gravity;
    p.alpha -= p.decay;

    if (p.alpha <= 0) {
      fireworkSparks.splice(i, 1);
      continue;
    }

    if (p.trailLong) {
      p.history.push({ x: p.x, y: p.y });
      if (p.history.length > 6) p.history.shift();
      if (p.history.length > 1) {
        skyCtx.strokeStyle = p.color;
        skyCtx.lineWidth = p.r * 0.85;
        skyCtx.globalAlpha = p.alpha * 0.48;
        skyCtx.beginPath();
        skyCtx.moveTo(p.history[0].x, p.history[0].y);
        for (let h = 1; h < p.history.length; h++) {
          skyCtx.lineTo(p.history[h].x, p.history[h].y);
        }
        skyCtx.stroke();
      }
    }

    const flicker = p.crackle && p.alpha < 0.55 ? (Math.random() > 0.45 ? 1 : 0.15) : 1;
    skyCtx.globalAlpha = p.alpha * flicker;
    skyCtx.fillStyle = p.color;
    skyCtx.beginPath();
    skyCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    skyCtx.fill();

    // Subtle shimmer reflection near the bottom horizon in New Year / Finale
    if (inNY && i % 4 === 0 && p.alpha > 0.25) {
      skyCtx.globalAlpha = p.alpha * 0.12;
      skyCtx.fillRect(p.x - 1, skyH - Math.max(8, p.y * 0.14), 2, 12);
    }
  }

  skyCtx.globalAlpha = 1;
  requestAnimationFrame(renderSky);
}

// ==========================================================================
// 5. FAIRY LIGHTS, SPARKLE BURSTS & SHOOTING STAR WISH
// ==========================================================================
function renderFairyLights() {
  const wrap = document.getElementById('fairy-lights');
  if (!wrap) return;
  wrap.hidden = !state.theme.showFairyLights;
  if (!state.theme.showFairyLights) return;
  wrap.innerHTML = '';
  const count = Math.max(12, Math.floor(window.innerWidth / 76));
  const tones = ['', 'warm', '', 'burgundy', 'warm'];
  for (let i = 0; i < count; i++) {
    const bulb = document.createElement('span');
    const ratio = i / Math.max(1, count - 1);
    const drop = Math.sin(ratio * Math.PI) * 28;
    bulb.className = `fairy-bulb ${tones[i % tones.length]}`;
    bulb.style.marginTop = `${drop.toFixed(1)}px`;
    bulb.style.setProperty('--twinkle-dur', `${(2.4 + (i % 4) * 0.65).toFixed(2)}s`);
    bulb.style.setProperty('--twinkle-delay', `${((i * 0.37) % 2.5).toFixed(2)}s`);
    wrap.appendChild(bulb);
  }
}

function spawnSparkleBurst(x, y, glyphs = ['✦', '✧', '♥', '·'], count = 14) {
  const layer = document.getElementById('burst-layer');
  if (!layer || reducedMotion) return;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    el.className = 'burst-particle';
    el.textContent = glyphs[i % glyphs.length];
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const dist = 50 + Math.random() * 90;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.fontSize = `${12 + Math.random() * 14}px`;
    el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * dist - 40}px`);
    el.style.setProperty('--rot', `${(Math.random() - 0.5) * 80}deg`);
    el.style.setProperty('--sc', `${0.8 + Math.random() * 0.7}`);
    el.style.setProperty('--dur', `${1.1 + Math.random() * 0.7}s`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2000);
  }
}

function triggerWishShootingStar() {
  const el = document.getElementById('wish-shooting-star');
  if (!el) return;
  el.classList.remove('active');
  void el.offsetWidth;
  el.classList.add('active');
  musicBox.sparkle();
  setTimeout(() => el.classList.remove('active'), 2300);
}

// ==========================================================================
// 6. TYPEWRITER ENGINE
// ==========================================================================
const typeControllers = {
  xmas: { timer: null, started: false, fullText: '' },
  ny: { timer: null, started: false, fullText: '' },
};

function startTypewriter(key, targetEl, fullText) {
  const ctrl = typeControllers[key];
  clearInterval(ctrl.timer);
  ctrl.started = true;
  ctrl.fullText = fullText;

  if (reducedMotion || !fullText) {
    targetEl.textContent = fullText;
    return;
  }

  let idx = 0;
  targetEl.textContent = '';
  const cursor = document.createElement('span');
  cursor.className = 'typewriter-cursor';
  targetEl.appendChild(cursor);

  ctrl.timer = setInterval(() => {
    idx += 2;
    if (idx >= fullText.length) {
      targetEl.textContent = fullText;
      clearInterval(ctrl.timer);
      return;
    }
    targetEl.textContent = fullText.slice(0, idx);
    targetEl.appendChild(cursor);
  }, 24);
}

function finishTypewriter(key, targetEl) {
  const ctrl = typeControllers[key];
  clearInterval(ctrl.timer);
  ctrl.started = true;
  targetEl.textContent = ctrl.fullText;
}

// ==========================================================================
// 7. RENDERING ALL CONTENT & SCENE BACKGROUND PICTURES
// ==========================================================================
function getByPath(obj, path) {
  return path.split('.').reduce((acc, part) => (acc ? acc[part] : undefined), obj);
}

function setByPath(obj, path, value) {
  const parts = path.split('.');
  const last = parts.pop();
  const target = parts.reduce((acc, part) => acc[part], obj);
  if (target) target[last] = value;
}

function applyScenePictures() {
  const heroBg = document.getElementById('hero-bg-layer');
  const heroUrl = getDisplayUrl(state.scenes.heroBg || DEFAULT_SCENES.heroBg);
  if (heroBg && heroUrl) heroBg.style.backgroundImage = `url("${heroUrl}")`;

  const treeImg = document.getElementById('tree-spotlight-img');
  const treeUrl = getDisplayUrl(state.scenes.treeImg || DEFAULT_SCENES.treeImg);
  if (treeImg && treeUrl) treeImg.src = treeUrl;

  const nyBg = document.getElementById('newyear-bg-layer');
  const nyUrl = getDisplayUrl(state.scenes.newYearBg || DEFAULT_SCENES.newYearBg);
  if (nyBg && nyUrl) nyBg.style.backgroundImage = `url("${nyUrl}")`;
}

function applyContentToDOM() {
  document.body.dataset.accent = state.theme.accent || 'gold';
  document.title = `${state.siteTitle} — ${state.hero.heading}`;

  document.querySelectorAll('[data-field]').forEach((el) => {
    const val = getByPath(state, el.dataset.field);
    if (typeof val === 'string') {
      el.textContent = val;
    }
  });

  applyScenePictures();

  const xmasEl = document.getElementById('christmas-letter-text');
  typeControllers.xmas.fullText = state.christmasLetter.body;
  if (xmasEl) {
    clearInterval(typeControllers.xmas.timer);
    typeControllers.xmas.timer = null;
    xmasEl.textContent = state.christmasLetter.body;
  }

  const nyEl = document.getElementById('newyear-letter-text');
  typeControllers.ny.fullText = state.newYear.body;
  if (nyEl) {
    clearInterval(typeControllers.ny.timer);
    typeControllers.ny.timer = null;
    nyEl.textContent = state.newYear.body;
  }

  renderFairyLights();
  syncSnowCount();
  renderGallery();
  renderOrnaments();
  renderStarNotes();
  updateSurpriseProgress();
}

// ==========================================================================
// 8. POLAROID SCRAPBOOK GALLERY (PHOTOS + VIDEOS) & LIGHTBOX
// ==========================================================================
function renderGallery() {
  const grid = document.getElementById('polaroid-grid');
  if (!grid) return;
  grid.innerHTML = '';

  if (!state.photos.length) {
    const empty = document.createElement('div');
    empty.className = 'gallery-empty';
    empty.textContent = state.gallery.emptyMessage;
    grid.appendChild(empty);
    return;
  }

  state.photos.forEach((item, index) => {
    const isVideo = item.type === 'video';
    const mediaUrl = getDisplayUrl(item.src);

    const card = document.createElement('figure');
    card.className = 'polaroid-card';
    card.style.setProperty('--tilt', `${item.rotation}deg`);
    card.style.setProperty('--float-delay', `${(index * 0.65).toFixed(2)}s`);
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute(
      'aria-label',
      `${isVideo ? 'Play video' : 'View photo'}: ${item.caption}`
    );
    card.draggable = true;

    const tape = document.createElement('span');
    tape.className = 'polaroid-tape';
    tape.setAttribute('aria-hidden', 'true');
    card.appendChild(tape);

    const stickerMeta = STICKER_MAP[item.sticker] || STICKER_MAP.none;
    if (stickerMeta.char) {
      const st = document.createElement('span');
      st.className = `polaroid-sticker ${stickerMeta.cls}`;
      st.textContent = stickerMeta.char;
      st.setAttribute('aria-hidden', 'true');
      card.appendChild(st);
    }

    const wrap = document.createElement('div');
    wrap.className = 'polaroid-img-wrap';

    if (isVideo) {
      const vid = document.createElement('video');
      vid.className = 'polaroid-video';
      vid.src = mediaUrl;
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'metadata';
      wrap.appendChild(vid);

      const playBadge = document.createElement('span');
      playBadge.className = 'polaroid-play-badge';
      playBadge.setAttribute('aria-hidden', 'true');
      const circle = document.createElement('span');
      circle.className = 'polaroid-play-circle';
      circle.textContent = '▶';
      playBadge.appendChild(circle);
      wrap.appendChild(playBadge);
    } else {
      const img = document.createElement('img');
      img.className = 'polaroid-img';
      img.src = mediaUrl;
      img.alt = item.caption || `Memory ${index + 1}`;
      img.setAttribute('referrerpolicy', 'no-referrer');
      img.loading = 'lazy';
      wrap.appendChild(img);
    }

    card.appendChild(wrap);

    const cap = document.createElement('figcaption');
    cap.className = 'polaroid-caption';
    cap.textContent = item.caption;
    card.appendChild(cap);

    if (item.date) {
      const dt = document.createElement('p');
      dt.className = 'polaroid-date';
      dt.textContent = isVideo ? `${item.date} · Video` : item.date;
      card.appendChild(dt);
    }

    card.addEventListener('click', () => openLightbox(index));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLightbox(index);
      }
    });

    // Drag-and-drop reordering directly on the scrapbook wall
    card.addEventListener('dragstart', () => {
      dragSourceIndex = index;
    });
    card.addEventListener('dragover', (e) => e.preventDefault());
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      if (dragSourceIndex === null || dragSourceIndex === index) return;
      const [moved] = state.photos.splice(dragSourceIndex, 1);
      state.photos.splice(index, 0, moved);
      dragSourceIndex = null;
      renderGallery();
      if (!document.getElementById('edit-drawer').hidden && currentTab === 'photos') {
        renderEditTab();
      }
      scheduleSave();
    });

    grid.appendChild(card);
  });
}

function openLightbox(index) {
  if (!state.photos.length) return;
  activeLightboxIndex = (index + state.photos.length) % state.photos.length;
  updateLightboxSlide();
  document.getElementById('lightbox-modal').hidden = false;
}

let resumeMusicAfterVideo = false;

function pauseMusicForVideo() {
  if (isAnyMusicPlaying()) {
    resumeMusicAfterVideo = true;
    pauseAllMusic(true);
  }
}

function resumeMusicIfNeeded() {
  if (resumeMusicAfterVideo) {
    resumeMusicAfterVideo = false;
    startAllMusic();
  }
}

function closeLightbox() {
  const vid = document.getElementById('lightbox-video');
  if (vid) {
    vid.pause();
    vid.src = '';
  }
  document.getElementById('lightbox-modal').hidden = true;
  resumeMusicIfNeeded();
}

function updateLightboxSlide() {
  const item = state.photos[activeLightboxIndex];
  if (!item) return;
  const img = document.getElementById('lightbox-img');
  const vid = document.getElementById('lightbox-video');
  const url = getDisplayUrl(item.src);

  if (item.type === 'video') {
    img.hidden = true;
    vid.hidden = false;
    vid.src = url;
    pauseMusicForVideo();
    vid.play().catch(() => {});
  } else {
    vid.pause();
    vid.src = '';
    vid.hidden = true;
    img.hidden = false;
    img.src = url;
    img.alt = item.caption || 'Scrapbook photo';
    resumeMusicIfNeeded();
  }

  document.getElementById('lightbox-caption').textContent = item.caption || '';
  document.getElementById('lightbox-date').textContent =
    item.type === 'video' ? `${item.date || 'Memory'} · Video` : item.date || '';
  document.getElementById('lightbox-count').textContent = `${activeLightboxIndex + 1} / ${state.photos.length}`;
}

// ==========================================================================
// 9. LITTLE CHRISTMAS SURPRISES (Ornaments, Gift Box, Hidden Stars)
// ==========================================================================
function renderOrnaments() {
  const layer = document.getElementById('ornament-layer');
  if (!layer) return;
  layer.innerHTML = '';

  state.surprises.ornaments.forEach((orn, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ornament-btn ${orn.color} ${discoveredIds.has(orn.id) ? 'opened' : ''}`;
    btn.style.left = `${orn.x}%`;
    btn.style.top = `${orn.y}%`;
    btn.style.setProperty('--delay', `${(idx * 0.45).toFixed(2)}s`);
    btn.setAttribute('aria-label', `Open ornament: ${orn.label}`);
    btn.textContent = discoveredIds.has(orn.id) ? '✓' : '✦';

    btn.addEventListener('click', (e) => {
      discoveredIds.add(orn.id);
      updateSurpriseProgress();
      renderOrnaments();
      spawnSparkleBurst(e.clientX, e.clientY, ['✦', '♥', '✧'], 14);
      musicBox.sparkle();
      openSurpriseModal('Ornament Message', orn.label, orn.message);
    });

    layer.appendChild(btn);
  });
}

function renderStarNotes() {
  const row = document.getElementById('star-notes-row');
  if (!row) return;
  row.innerHTML = '';

  state.surprises.starNotes.forEach((star, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'star-note-btn';
    btn.style.setProperty('--delay', `${(idx * 0.6).toFixed(2)}s`);

    const icon = document.createElement('span');
    icon.className = 'star-note-icon';
    icon.textContent = discoveredIds.has(star.id) ? '★' : '✦';
    btn.appendChild(icon);

    const title = document.createElement('span');
    title.className = 'star-note-title';
    title.textContent = star.title;
    btn.appendChild(title);

    const status = document.createElement('span');
    status.className = 'star-note-state';
    status.textContent = discoveredIds.has(star.id) ? 'Opened' : 'Tap to read';
    btn.appendChild(status);

    btn.addEventListener('click', (e) => {
      discoveredIds.add(star.id);
      updateSurpriseProgress();
      renderStarNotes();
      spawnSparkleBurst(e.clientX, e.clientY, ['✦', '★', '✧'], 12);
      musicBox.sparkle();
      openSurpriseModal('Secret Star Note', star.title, star.message);
    });

    row.appendChild(btn);
  });
}

function openSurpriseModal(kicker, title, message) {
  document.getElementById('surprise-modal-kicker').textContent = kicker;
  document.getElementById('surprise-modal-title').textContent = title;
  document.getElementById('surprise-modal-message').textContent = message;
  document.getElementById('surprise-modal').hidden = false;
}

function updateSurpriseProgress() {
  const total = state.surprises.ornaments.length + state.surprises.starNotes.length + 1;
  const count = discoveredIds.size;
  const el = document.getElementById('surprise-progress');
  if (el) {
    el.textContent = `${count} of ${total} surprises discovered`;
  }
}

// ==========================================================================
// 10. FULL EDIT MODE STUDIO DRAWER
// ==========================================================================
function openEditDrawer(tab = 'opening') {
  currentTab = tab;
  document.getElementById('edit-backdrop').hidden = false;
  document.getElementById('edit-drawer').hidden = false;
  document.querySelectorAll('.edit-tab').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  renderEditTab();
}

function closeEditDrawer() {
  document.getElementById('edit-backdrop').hidden = true;
  document.getElementById('edit-drawer').hidden = true;
  confirmResetOpen = false;
}

function makeField(labelText, path, type = 'text', rows = 4) {
  const label = document.createElement('label');
  label.className = 'field-label';
  label.textContent = labelText;

  const el =
    type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
  el.className = type === 'textarea' ? 'field-textarea' : 'field-input';
  if (type === 'textarea') {
    el.rows = rows;
  } else {
    el.type = type;
  }
  el.value = getByPath(state, path) || '';
  el.addEventListener('input', () => {
    setByPath(state, path, el.value);
    applyContentToDOM();
    scheduleSave();
  });

  label.appendChild(el);
  return label;
}

function makeGroup(title) {
  const group = document.createElement('div');
  group.className = 'edit-group';
  const h = document.createElement('h3');
  h.className = 'edit-group-title';
  h.textContent = title;
  group.appendChild(h);
  return group;
}

function makeScenePicker(title, sceneKey) {
  const row = document.createElement('div');
  row.className = 'scene-picker-item';

  const thumb = document.createElement('img');
  thumb.className = 'scene-picker-thumb';
  thumb.src = getDisplayUrl(state.scenes[sceneKey] || DEFAULT_SCENES[sceneKey]);
  thumb.alt = title;
  thumb.setAttribute('referrerpolicy', 'no-referrer');
  row.appendChild(thumb);

  const meta = document.createElement('div');
  meta.className = 'scene-picker-meta';
  const t = document.createElement('p');
  t.className = 'scene-picker-title';
  t.textContent = title;
  meta.appendChild(t);

  const acts = document.createElement('div');
  acts.className = 'edit-photo-actions';

  const changeLbl = document.createElement('label');
  changeLbl.className = 'btn-mini file-label';
  changeLbl.textContent = 'Change Picture';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    const ref = await storeMediaBlob(file);
    state.scenes[sceneKey] = ref;
    applyScenePictures();
    renderEditTab();
    scheduleSave();
  });
  changeLbl.appendChild(input);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn-mini';
  resetBtn.textContent = 'Default';
  resetBtn.addEventListener('click', () => {
    state.scenes[sceneKey] = DEFAULT_SCENES[sceneKey];
    applyScenePictures();
    renderEditTab();
    scheduleSave();
  });

  acts.append(changeLbl, resetBtn);
  meta.appendChild(acts);

  const linkLabel = document.createElement('label');
  linkLabel.className = 'field-label';
  linkLabel.textContent = 'Direct Link (https:// — syncs online)';
  const linkInput = document.createElement('input');
  linkInput.type = 'url';
  linkInput.className = 'field-input';
  linkInput.placeholder = 'https://example.com/your-picture.jpg';
  linkInput.value =
    state.scenes[sceneKey] && !state.scenes[sceneKey].startsWith('idb:') && !state.scenes[sceneKey].startsWith('data:')
      ? state.scenes[sceneKey]
      : '';
  linkInput.addEventListener('change', () => {
    const val = linkInput.value.trim();
    if (val === '') {
      state.scenes[sceneKey] = DEFAULT_SCENES[sceneKey];
    } else if (val.startsWith('https://') || val.startsWith('http://') || val.startsWith('/src/assets/')) {
      state.scenes[sceneKey] = val;
    } else {
      return;
    }
    applyScenePictures();
    thumb.src = getDisplayUrl(state.scenes[sceneKey] || DEFAULT_SCENES[sceneKey]);
    scheduleSave();
  });
  linkLabel.appendChild(linkInput);
  meta.appendChild(linkLabel);

  row.appendChild(meta);
  return row;
}

function renderEditTab() {
  const body = document.getElementById('edit-body');
  if (!body) return;
  body.innerHTML = '';

  if (currentTab === 'opening') {
    const g1 = makeGroup('Brand & Navigation');
    g1.append(
      makeField('Website Title', 'siteTitle'),
      makeField('Letter Link Label', 'navLabels.letter'),
      makeField('Gallery Link Label', 'navLabels.gallery'),
      makeField('Surprises Link Label', 'navLabels.surprises'),
      makeField('New Year Link Label', 'navLabels.newYear')
    );

    const g2 = makeGroup('Opening Screen');
    g2.append(
      makeField('Top Eyebrow Text', 'hero.kicker'),
      makeField('Main Heading', 'hero.heading'),
      makeField('Opening Greeting / Subtitle', 'hero.subtitle', 'textarea', 2),
      makeField('Open Button Text', 'hero.ctaLabel')
    );

    const g3 = makeGroup('Christmas Envelope');
    g3.append(
      makeField('Section Kicker', 'envelope.sectionKicker'),
      makeField('Section Heading', 'envelope.sectionHeading'),
      makeField('Envelope Recipient ("To Someone Special")', 'envelope.recipientLine'),
      makeField('Envelope Sender Line', 'envelope.senderLine'),
      makeField('Envelope Hint Text', 'envelope.hintText'),
      makeField('Replay Button Label', 'envelope.replayLabel')
    );

    body.append(g1, g2, g3);
  }

  if (currentTab === 'christmas') {
    const g = makeGroup('Personal Christmas Letter');
    g.append(
      makeField('Date Label', 'christmasLetter.dateLabel'),
      makeField('Letter Heading', 'christmasLetter.heading'),
      makeField('Salutation', 'christmasLetter.salutation'),
      makeField('Full Letter Body', 'christmasLetter.body', 'textarea', 10),
      makeField('Closing Line', 'christmasLetter.closing'),
      makeField('Signature', 'christmasLetter.signature'),
      makeField('Postscript (P.S.)', 'christmasLetter.postscript', 'textarea', 2)
    );
    body.append(g);
  }

  if (currentTab === 'photos') {
    // Quick clear How-To Guide right inside the Media tab
    const guide = document.createElement('details');
    guide.className = 'howto-card';
    guide.open = true;
    guide.innerHTML = `
      <summary>How to add videos &amp; change pictures</summary>
      <ol>
        <li>Click <strong>+ Upload Photos or Videos</strong> to add JPG, PNG, MP4, WebM, or MOV files from your device.</li>
        <li>To swap any existing photo or video, click <strong>Replace</strong> on its card below, or change backgrounds under <strong>Scene Pictures</strong>.</li>
        <li><strong>Saving online:</strong> Device uploads stay saved in this browser only. To show custom photos, videos, or backgrounds on someone else's device, paste a direct <strong>https://</strong> link in the card's Direct Link box and click <strong>Save Online</strong>.</li>
      </ol>
    `;
    body.appendChild(guide);

    const gUpload = makeGroup('Add Photos or Videos');
    const uploadLabel = document.createElement('label');
    uploadLabel.className = 'upload-zone';
    uploadLabel.innerHTML =
      '<span>+ Upload Photos or Videos</span><small>Supports JPG, PNG, MP4, WebM, MOV — stored unmodified in your browser</small>';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*,video/*';
    fileInput.multiple = true;
    fileInput.hidden = true;
    fileInput.addEventListener('change', async () => {
      const files = Array.from(fileInput.files || []);
      for (const file of files) {
        try {
          const isVideo = file.type.startsWith('video/');
          const srcRef = await storeMediaBlob(file);
          state.photos.push({
            id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: isVideo ? 'video' : 'image',
            src: srcRef,
            caption: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
            date: isVideo ? 'Video Memory' : 'New Memory',
            rotation: Number(((Math.random() - 0.5) * 4.4).toFixed(1)),
            sticker: isVideo ? 'moon' : 'star',
          });
        } catch {
          // ignore unreadable file
        }
      }
      fileInput.value = '';
      renderGallery();
      renderEditTab();
      scheduleSave();
    });
    uploadLabel.appendChild(fileInput);
    gUpload.appendChild(uploadLabel);
    body.appendChild(gUpload);

    const gScenes = makeGroup('Scene Pictures (Change Backgrounds)');
    gScenes.append(
      makeScenePicker('Opening Night Background', 'heroBg'),
      makeScenePicker('Christmas Tree Picture', 'treeImg'),
      makeScenePicker('New Year 2027 Sky Backdrop', 'newYearBg')
    );
    body.appendChild(gScenes);

    const gHead = makeGroup('Gallery Headings');
    gHead.append(
      makeField('Section Kicker', 'gallery.kicker'),
      makeField('Gallery Heading', 'gallery.heading'),
      makeField('Gallery Subtitle', 'gallery.subtitle', 'textarea', 2)
    );
    body.appendChild(gHead);

    const gList = makeGroup(`Scrapbook Media (${state.photos.length})`);
    state.photos.forEach((item, idx) => {
      const isVideo = item.type === 'video';
      const url = getDisplayUrl(item.src);

      const card = document.createElement('div');
      card.className = 'edit-photo-item';

      const top = document.createElement('div');
      top.className = 'edit-photo-top';

      if (isVideo) {
        const vThumb = document.createElement('video');
        vThumb.src = url;
        vThumb.className = 'edit-photo-thumb';
        vThumb.muted = true;
        vThumb.playsInline = true;
        vThumb.preload = 'metadata';
        top.appendChild(vThumb);
      } else {
        const thumb = document.createElement('img');
        thumb.src = url;
        thumb.alt = item.caption;
        thumb.className = 'edit-photo-thumb';
        thumb.setAttribute('referrerpolicy', 'no-referrer');
        top.appendChild(thumb);
      }

      const rightCol = document.createElement('div');
      rightCol.style.display = 'flex';
      rightCol.style.flexDirection = 'column';
      rightCol.style.gap = '6px';

      const kindTag = document.createElement('span');
      kindTag.className = 'media-kind-label';
      kindTag.textContent = isVideo ? 'VIDEO CLIP' : 'PHOTOGRAPH';
      rightCol.appendChild(kindTag);

      const controls = document.createElement('div');
      controls.className = 'edit-photo-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn-mini';
      upBtn.textContent = 'Move Up';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        if (idx === 0) return;
        [state.photos[idx - 1], state.photos[idx]] = [state.photos[idx], state.photos[idx - 1]];
        renderGallery();
        renderEditTab();
        scheduleSave();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn-mini';
      downBtn.textContent = 'Move Down';
      downBtn.disabled = idx === state.photos.length - 1;
      downBtn.addEventListener('click', () => {
        if (idx >= state.photos.length - 1) return;
        [state.photos[idx + 1], state.photos[idx]] = [state.photos[idx], state.photos[idx + 1]];
        renderGallery();
        renderEditTab();
        scheduleSave();
      });

      const replaceLabel = document.createElement('label');
      replaceLabel.className = 'btn-mini file-label';
      replaceLabel.textContent = 'Replace';
      const repInput = document.createElement('input');
      repInput.type = 'file';
      repInput.accept = 'image/*,video/*';
      repInput.hidden = true;
      repInput.addEventListener('change', async () => {
        const file = repInput.files?.[0];
        if (!file) return;
        const srcRef = await storeMediaBlob(file);
        item.src = srcRef;
        item.type = file.type.startsWith('video/') ? 'video' : 'image';
        renderGallery();
        renderEditTab();
        scheduleSave();
      });
      replaceLabel.appendChild(repInput);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        state.photos.splice(idx, 1);
        renderGallery();
        renderEditTab();
        scheduleSave();
      });

      controls.append(upBtn, downBtn, replaceLabel, delBtn);
      rightCol.appendChild(controls);
      top.appendChild(rightCol);
      card.appendChild(top);

      const capLabel = document.createElement('label');
      capLabel.className = 'field-label';
      capLabel.textContent = 'Caption';
      const capInput = document.createElement('input');
      capInput.className = 'field-input';
      capInput.value = item.caption;
      capInput.addEventListener('input', () => {
        item.caption = capInput.value;
        renderGallery();
        scheduleSave();
      });
      capLabel.appendChild(capInput);
      card.appendChild(capLabel);

      const dateLabel = document.createElement('label');
      dateLabel.className = 'field-label';
      dateLabel.textContent = 'Date / Memory Label';
      const dateInput = document.createElement('input');
      dateInput.className = 'field-input';
      dateInput.value = item.date;
      dateInput.addEventListener('input', () => {
        item.date = dateInput.value;
        renderGallery();
        scheduleSave();
      });
      dateLabel.appendChild(dateInput);
      card.appendChild(dateLabel);

      const stLabel = document.createElement('label');
      stLabel.className = 'field-label';
      stLabel.textContent = 'Corner Sticker';
      const stSelect = document.createElement('select');
      stSelect.className = 'field-select';
      [
        ['star', 'Golden Star'],
        ['moon', 'Crescent Moon'],
        ['pine', 'Winter Snowflake'],
        ['heart', 'Burgundy Heart'],
        ['none', 'No Sticker'],
      ].forEach(([val, text]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = text;
        if (item.sticker === val) opt.selected = true;
        stSelect.appendChild(opt);
      });
      stSelect.addEventListener('change', () => {
        item.sticker = stSelect.value;
        renderGallery();
        scheduleSave();
      });
      stLabel.appendChild(stSelect);
      card.appendChild(stLabel);

      const urlLabel = document.createElement('label');
      urlLabel.className = 'field-label';
      urlLabel.textContent = 'Direct Link (https:// — syncs online)';
      const urlInput = document.createElement('input');
      urlInput.type = 'url';
      urlInput.className = 'field-input';
      urlInput.placeholder = isVideo
        ? 'https://example.com/memory.mp4'
        : 'https://example.com/photo.jpg';
      urlInput.value =
        item.src && !item.src.startsWith('idb:') && !item.src.startsWith('data:') ? item.src : '';
      urlInput.addEventListener('change', () => {
        const val = urlInput.value.trim();
        if (val.startsWith('https://') || val.startsWith('http://') || val.startsWith('/src/assets/')) {
          item.src = val;
          if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(val)) {
            item.type = 'video';
          }
          renderGallery();
          renderEditTab();
          scheduleSave();
        }
      });
      urlLabel.appendChild(urlInput);
      card.appendChild(urlLabel);

      gList.appendChild(card);
    });
    body.appendChild(gList);
  }

  if (currentTab === 'surprises') {
    const gHead = makeGroup('Surprises Section');
    gHead.append(
      makeField('Section Kicker', 'surprises.kicker'),
      makeField('Heading', 'surprises.heading'),
      makeField('Subtitle', 'surprises.subtitle', 'textarea', 2)
    );
    body.appendChild(gHead);

    const gGift = makeGroup('Velvet Gift Box');
    gGift.append(
      makeField('Gift Kicker', 'surprises.gift.kicker'),
      makeField('Gift Title', 'surprises.gift.title'),
      makeField('Closed Prompt', 'surprises.gift.closedHint'),
      makeField('Revealed Gift Message', 'surprises.gift.message', 'textarea', 3),
      makeField('Coupon Label', 'surprises.gift.couponLabel'),
      makeField('Coupon Value', 'surprises.gift.couponValue')
    );
    body.appendChild(gGift);

    const gOrns = makeGroup('Tree Ornament Messages');
    state.surprises.ornaments.forEach((orn, i) => {
      gOrns.append(
        makeField(`Ornament ${i + 1} Title`, `surprises.ornaments.${i}.label`),
        makeField(`Ornament ${i + 1} Message`, `surprises.ornaments.${i}.message`, 'textarea', 2)
      );
    });
    body.appendChild(gOrns);

    const gStars = makeGroup('Hidden Star Notes');
    gStars.append(makeField('Stars Card Heading', 'surprises.starNotesHeading'));
    state.surprises.starNotes.forEach((st, i) => {
      gStars.append(
        makeField(`Star ${i + 1} Title`, `surprises.starNotes.${i}.title`),
        makeField(`Star ${i + 1} Message`, `surprises.starNotes.${i}.message`, 'textarea', 2)
      );
    });
    body.appendChild(gStars);
  }

  if (currentTab === 'newyear') {
    const gNY = makeGroup('New Year 2027 Letter');
    gNY.append(
      makeField('Section Kicker', 'newYear.kicker'),
      makeField('Transition Heading ("Before the Year Ends...")', 'newYear.heading'),
      makeField('Year Badge', 'newYear.yearBadge'),
      makeField('Letter Heading', 'newYear.letterHeading'),
      makeField('Salutation', 'newYear.salutation'),
      makeField('Full New Year Letter', 'newYear.body', 'textarea', 9),
      makeField('Closing Line', 'newYear.closing'),
      makeField('Signature', 'newYear.signature')
    );

    const gFin = makeGroup('Final Fireworks Screen');
    gFin.append(
      makeField('Finale Kicker', 'finale.kicker'),
      makeField('Main Heading', 'finale.heading'),
      makeField('Heartfelt Message', 'finale.message', 'textarea', 4),
      makeField('Signature Intro', 'finale.signaturePrefix'),
      makeField('Your Name / Signature', 'finale.signatureName'),
      makeField('Fireworks Button Label', 'finale.fireworkButtonLabel'),
      makeField('Shooting Star Button Label', 'finale.wishButtonLabel')
    );

    body.append(gNY, gFin);
  }

  if (currentTab === 'music') {
    const guide = document.createElement('details');
    guide.className = 'howto-card';
    guide.open = true;
    guide.innerHTML = `
      <summary>How to add background music while he reads</summary>
      <ol>
        <li>Click <strong>+ Upload Your Song</strong> below to add any MP3, M4A, WAV, or OGG file from your device (stays saved in this browser).</li>
        <li>To share a custom song on someone else's device, paste a direct <strong>https://</strong> audio link below and click <strong>Save Online</strong>.</li>
        <li>Keep <strong>Auto-play when letter opens</strong> checked so it starts when he clicks <em>Open</em> or breaks the wax seal, and pauses automatically during videos.</li>
      </ol>
    `;
    body.appendChild(guide);

    const gUpload = makeGroup('Choose Your Song');
    const uploadLabel = document.createElement('label');
    uploadLabel.className = 'upload-zone';
    uploadLabel.innerHTML =
      '<span>+ Upload Your Song</span><small>MP3, M4A, WAV, OGG — stored safely in your browser</small>';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'audio/*';
    fileInput.hidden = true;
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const ref = await storeMediaBlob(file);
        state.music.src = ref;
        state.music.title = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        syncAudioSource();
        updateMusicUI();
        renderEditTab();
        scheduleSave();
      } catch {
        setSaveStatus('Could not load audio file');
      }
      fileInput.value = '';
    });
    uploadLabel.appendChild(fileInput);
    gUpload.appendChild(uploadLabel);

    const nowCard = document.createElement('div');
    nowCard.className = 'music-now-card';
    const hasCustom = Boolean(state.music.src);
    const tName = document.createElement('p');
    tName.className = 'music-track-name';
    tName.textContent = state.music.title || 'Winter Music Box';
    const tMeta = document.createElement('p');
    tMeta.className = 'music-track-meta';
    tMeta.textContent = hasCustom
      ? 'Custom song loaded · ready to play while reading'
      : 'Using built-in gentle Christmas Music Box melody';

    const actRow = document.createElement('div');
    actRow.className = 'edit-photo-actions';

    const testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'btn-mini';
    testBtn.textContent = isAnyMusicPlaying() ? 'Pause Preview' : 'Play Preview';
    testBtn.addEventListener('click', () => {
      toggleAllMusic();
      renderEditTab();
    });
    actRow.appendChild(testBtn);

    if (hasCustom) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'btn-mini danger';
      rmBtn.textContent = 'Remove Song';
      rmBtn.addEventListener('click', () => {
        pauseAllMusic();
        state.music.src = '';
        state.music.title = 'Winter Music Box';
        syncAudioSource();
        updateMusicUI();
        renderEditTab();
        scheduleSave();
      });
      actRow.appendChild(rmBtn);
    }

    nowCard.append(tName, tMeta, actRow);
    gUpload.appendChild(nowCard);

    const musicUrlLabel = document.createElement('label');
    musicUrlLabel.className = 'field-label';
    musicUrlLabel.textContent = 'Direct Audio Link (https:// — syncs online)';
    const musicUrlInput = document.createElement('input');
    musicUrlInput.type = 'url';
    musicUrlInput.className = 'field-input';
    musicUrlInput.placeholder = 'https://example.com/song.mp3';
    musicUrlInput.value =
      state.music.src && !state.music.src.startsWith('idb:') && !state.music.src.startsWith('data:')
        ? state.music.src
        : '';
    musicUrlInput.addEventListener('change', () => {
      const val = musicUrlInput.value.trim();
      if (val === '') {
        pauseAllMusic();
        state.music.src = '';
      } else if (val.startsWith('https://') || val.startsWith('http://')) {
        state.music.src = val;
      } else {
        return;
      }
      syncAudioSource();
      updateMusicUI();
      renderEditTab();
      scheduleSave();
    });
    musicUrlLabel.appendChild(musicUrlInput);
    gUpload.appendChild(musicUrlLabel);

    body.appendChild(gUpload);

    const gOpts = makeGroup('Playback Settings');
    gOpts.append(makeField('Song Display Title', 'music.title'));

    const volLabel = document.createElement('label');
    volLabel.className = 'field-label';
    const volText = document.createElement('span');
    volText.textContent = `Volume (${Math.round((state.music.volume ?? 0.65) * 100)}%)`;
    const volRow = document.createElement('div');
    volRow.className = 'volume-row';
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'volume-slider';
    slider.min = '0';
    slider.max = '100';
    slider.value = String(Math.round((state.music.volume ?? 0.65) * 100));
    slider.addEventListener('input', () => {
      const v = Number(slider.value) / 100;
      state.music.volume = v;
      volText.textContent = `Volume (${slider.value}%)`;
      const audioEl = document.getElementById('bg-audio');
      if (audioEl) audioEl.volume = v;
      const miniVol = document.getElementById('mini-music-volume');
      if (miniVol) miniVol.value = slider.value;
      scheduleSave();
    });
    volRow.appendChild(slider);
    volLabel.append(volText, volRow);
    gOpts.appendChild(volLabel);

    const autoLbl = document.createElement('label');
    autoLbl.className = 'edit-checkbox-row';
    const autoCb = document.createElement('input');
    autoCb.type = 'checkbox';
    autoCb.checked = state.music.autoPlayOnOpen !== false;
    autoCb.addEventListener('change', () => {
      state.music.autoPlayOnOpen = autoCb.checked;
      scheduleSave();
    });
    const autoSpan = document.createElement('span');
    autoSpan.textContent = 'Auto-play when he clicks Open or breaks the wax seal';
    autoLbl.append(autoCb, autoSpan);
    gOpts.appendChild(autoLbl);

    const loopLbl = document.createElement('label');
    loopLbl.className = 'edit-checkbox-row';
    const loopCb = document.createElement('input');
    loopCb.type = 'checkbox';
    loopCb.checked = state.music.loop !== false;
    loopCb.addEventListener('change', () => {
      state.music.loop = loopCb.checked;
      const audioEl = document.getElementById('bg-audio');
      if (audioEl) audioEl.loop = loopCb.checked;
      scheduleSave();
    });
    const loopSpan = document.createElement('span');
    loopSpan.textContent = 'Loop song continuously while reading';
    loopLbl.append(loopCb, loopSpan);
    gOpts.appendChild(loopLbl);

    body.appendChild(gOpts);
  }

  if (currentTab === 'theme') {
    const gAcc = makeGroup('Accent Palette');
    const accRow = document.createElement('div');
    accRow.className = 'segmented-row';
    [
      ['gold', 'Champagne Gold'],
      ['burgundy', 'Burgundy Rose'],
      ['silver', 'Silver Star'],
    ].forEach(([val, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seg-btn ${state.theme.accent === val ? 'active' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        state.theme.accent = val;
        applyContentToDOM();
        renderEditTab();
        scheduleSave();
      });
      accRow.appendChild(b);
    });
    gAcc.appendChild(accRow);

    const gSnow = makeGroup('Snowfall Intensity');
    const snowRow = document.createElement('div');
    snowRow.className = 'segmented-row';
    [
      ['gentle', 'Gentle'],
      ['cozy', 'Cozy'],
      ['heavy', 'Heavy'],
    ].forEach(([val, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seg-btn ${state.theme.snowIntensity === val ? 'active' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        state.theme.snowIntensity = val;
        syncSnowCount();
        renderEditTab();
        scheduleSave();
      });
      snowRow.appendChild(b);
    });
    gSnow.appendChild(snowRow);

    const gLights = makeGroup('Opening Fairy Lights');
    const checkLabel = document.createElement('label');
    checkLabel.className = 'edit-checkbox-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(state.theme.showFairyLights);
    cb.addEventListener('change', () => {
      state.theme.showFairyLights = cb.checked;
      renderFairyLights();
      scheduleSave();
    });
    const span = document.createElement('span');
    span.textContent = 'Show warm glowing Christmas fairy lights';
    checkLabel.append(cb, span);
    gLights.appendChild(checkLabel);

    const gReset = makeGroup('Reset Website Content');
    const box = document.createElement('div');
    box.className = 'danger-box';
    if (!confirmResetOpen) {
      const p = document.createElement('span');
      p.textContent = 'Restore all placeholder text, sample photos, and defaults.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-mini danger';
      btn.textContent = 'Reset to Defaults';
      btn.addEventListener('click', () => {
        confirmResetOpen = true;
        renderEditTab();
      });
      box.append(p, btn);
    } else {
      const p = document.createElement('span');
      p.textContent = 'Replace all your edits, videos, and uploaded photos with the original defaults?';
      const row = document.createElement('div');
      row.className = 'edit-photo-actions';
      const yes = document.createElement('button');
      yes.type = 'button';
      yes.className = 'btn-mini danger';
      yes.textContent = 'Yes, Reset Everything';
      yes.addEventListener('click', () => {
        state = structuredClone(DEFAULT_CONTENT);
        confirmResetOpen = false;
        discoveredIds.clear();
        giftOpened = false;
        document.getElementById('gift-box-btn').dataset.open = 'false';
        document.getElementById('gift-revealed-panel').hidden = true;
        document.getElementById('gift-closed-hint').hidden = false;
        applyContentToDOM();
        renderEditTab();
        scheduleSave();
      });
      const no = document.createElement('button');
      no.type = 'button';
      no.className = 'btn-mini';
      no.textContent = 'Cancel';
      no.addEventListener('click', () => {
        confirmResetOpen = false;
        renderEditTab();
      });
      row.append(yes, no);
      box.append(p, row);
    }
    gReset.appendChild(box);

    body.append(gAcc, gSnow, gLights, gReset);
  }
}

function exportJsonBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'winter-letter-keepsake-2027.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==========================================================================
// 11. INITIALIZATION & EVENT WIRING
// ==========================================================================
function wireEvents() {
  const header = document.getElementById('site-header');
  window.addEventListener(
    'scroll',
    () => {
      header.classList.toggle('scrolled', window.scrollY > 40);
    },
    { passive: true }
  );

  // Subtle parallax depth on the monumental Big Moon
  const grandMoonWrap = document.getElementById('grand-moon-wrap');
  if (grandMoonWrap && !reducedMotion) {
    window.addEventListener(
      'mousemove',
      (e) => {
        const dx = (e.clientX / window.innerWidth - 0.5) * 18;
        const dy = (e.clientY / window.innerHeight - 0.5) * 14;
        grandMoonWrap.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      },
      { passive: true }
    );
  }

  // Mobile nav toggle
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  mobileBtn.addEventListener('click', () => {
    const open = mobileNav.hidden;
    mobileNav.hidden = !open;
    mobileBtn.setAttribute('aria-expanded', String(open));
  });
  mobileNav.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => {
      mobileNav.hidden = true;
      mobileBtn.setAttribute('aria-expanded', 'false');
    });
  });

  // Hero Open button (also smoothly starts background music if enabled)
  document.getElementById('hero-open-btn').addEventListener('click', (e) => {
    spawnSparkleBurst(e.clientX, e.clientY, ['✦', '✧', '☾'], 18);
    if (state.music.autoPlayOnOpen !== false && !isAnyMusicPlaying()) {
      startAllMusic();
    }
    showFloatingMusicBar();
    musicBox.sparkle();
    document.getElementById('envelope').scrollIntoView({ behavior: 'smooth' });
  });

  // Ambient music toggle (Hero button + Floating mini controller)
  document.getElementById('music-toggle-btn').addEventListener('click', () => {
    toggleAllMusic();
    showFloatingMusicBar();
  });
  document.getElementById('mini-music-toggle').addEventListener('click', () => {
    toggleAllMusic();
  });
  document.getElementById('mini-music-volume').addEventListener('input', (e) => {
    const v = Number(e.target.value) / 100;
    state.music.volume = v;
    const audioEl = document.getElementById('bg-audio');
    if (audioEl) audioEl.volume = v;
    scheduleSave();
  });
  const bgAudioEl = document.getElementById('bg-audio');
  if (bgAudioEl) {
    bgAudioEl.addEventListener('play', updateMusicUI);
    bgAudioEl.addEventListener('pause', updateMusicUI);
  }

  // Envelope wax seal open animation -> slide out letter -> scroll to Personal Letter
  const envelope = document.getElementById('christmas-envelope');
  const waxSeal = document.getElementById('wax-seal-btn');
  const envHint = document.getElementById('envelope-hint');
  const replayEnvBtn = document.getElementById('envelope-replay-btn');

  waxSeal.addEventListener('click', (e) => {
    if (envelope.dataset.state !== 'closed') return;
    envelope.dataset.state = 'opening';
    spawnSparkleBurst(e.clientX, e.clientY, ['✦', '✧', '♥'], 18);
    if (state.music.autoPlayOnOpen !== false && !isAnyMusicPlaying()) {
      startAllMusic();
    }
    showFloatingMusicBar();
    musicBox.sparkle();

    setTimeout(() => {
      envelope.dataset.state = 'open';
      envHint.textContent = 'Your letter is open below';
      replayEnvBtn.hidden = false;
    }, 520);

    setTimeout(() => {
      document.getElementById('letter').scrollIntoView({ behavior: 'smooth', block: 'start' });
      startTypewriter('xmas', document.getElementById('christmas-letter-text'), state.christmasLetter.body);
    }, 1350);
  });

  replayEnvBtn.addEventListener('click', () => {
    envelope.dataset.state = 'closed';
    envHint.textContent = state.envelope.hintText;
    replayEnvBtn.hidden = true;
    typeControllers.xmas.started = false;
  });

  // Letter typewriter controls
  document.getElementById('xmas-show-full-btn').addEventListener('click', () => {
    finishTypewriter('xmas', document.getElementById('christmas-letter-text'));
  });
  document.getElementById('xmas-replay-type-btn').addEventListener('click', () => {
    startTypewriter('xmas', document.getElementById('christmas-letter-text'), state.christmasLetter.body);
  });
  document.getElementById('ny-show-full-btn').addEventListener('click', () => {
    finishTypewriter('ny', document.getElementById('newyear-letter-text'));
  });
  document.getElementById('ny-replay-type-btn').addEventListener('click', () => {
    startTypewriter('ny', document.getElementById('newyear-letter-text'), state.newYear.body);
  });

  // Gift Box interaction
  const giftBtn = document.getElementById('gift-box-btn');
  giftBtn.addEventListener('click', (e) => {
    const nextOpen = giftBtn.dataset.open !== 'true';
    giftBtn.dataset.open = String(nextOpen);
    giftBtn.setAttribute('aria-expanded', String(nextOpen));
    document.getElementById('gift-revealed-panel').hidden = !nextOpen;
    document.getElementById('gift-closed-hint').hidden = nextOpen;
    if (nextOpen && !giftOpened) {
      giftOpened = true;
      discoveredIds.add('gift-box');
      updateSurpriseProgress();
    }
    if (nextOpen) {
      spawnSparkleBurst(e.clientX, e.clientY, ['♥', '✦', '✧', '★'], 22);
      musicBox.sparkle();
    }
  });

  // Finale choreographed Grand Fireworks Show + Shooting Star + Click-sky launcher
  document.getElementById('launch-fireworks-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    playGrandFireworksShow();
  });

  document.getElementById('wish-star-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    triggerWishShootingStar();
  });

  document.getElementById('finale').addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    launchFireworkRocket(e.clientX, e.clientY);
  });

  // Modals close buttons & backdrop click
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.closeModal === 'lightbox-modal') {
        closeLightbox();
      } else {
        document.getElementById(btn.dataset.closeModal).hidden = true;
      }
    });
  });
  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        if (overlay.id === 'lightbox-modal') closeLightbox();
        else overlay.hidden = true;
      }
    });
  });

  // Lightbox navigation
  document.getElementById('lightbox-prev').addEventListener('click', () => {
    activeLightboxIndex = (activeLightboxIndex - 1 + state.photos.length) % state.photos.length;
    updateLightboxSlide();
  });
  document.getElementById('lightbox-next').addEventListener('click', () => {
    activeLightboxIndex = (activeLightboxIndex + 1) % state.photos.length;
    updateLightboxSlide();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.getElementById('surprise-modal').hidden = true;
      closeLightbox();
      closeEditDrawer();
    } else if (!document.getElementById('lightbox-modal').hidden) {
      if (e.key === 'ArrowLeft') {
        activeLightboxIndex = (activeLightboxIndex - 1 + state.photos.length) % state.photos.length;
        updateLightboxSlide();
      } else if (e.key === 'ArrowRight') {
        activeLightboxIndex = (activeLightboxIndex + 1) % state.photos.length;
        updateLightboxSlide();
      }
    }
  });

  // Edit Mode Drawer Triggers
  document.getElementById('open-edit-btn').addEventListener('click', () => openEditDrawer('opening'));
  document.getElementById('footer-edit-btn').addEventListener('click', () => openEditDrawer('opening'));
  document.getElementById('manage-photos-btn').addEventListener('click', () => openEditDrawer('photos'));
  document.getElementById('close-edit-btn').addEventListener('click', closeEditDrawer);
  document.getElementById('edit-done-btn').addEventListener('click', closeEditDrawer);
  document.getElementById('edit-backdrop').addEventListener('click', closeEditDrawer);

  document.querySelectorAll('.edit-tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => openEditDrawer(tabBtn.dataset.tab));
  });

  // Export & Import JSON backup
  document.getElementById('footer-export-btn').addEventListener('click', exportJsonBackup);
  document.getElementById('edit-export-btn').addEventListener('click', exportJsonBackup);
  document.getElementById('edit-import-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      state = mergeContent(parsed);
      await hydrateAllMediaUrls();
      applyContentToDOM();
      renderEditTab();
      scheduleSave();
      setSaveStatus('Imported keepsake backup');
    } catch {
      setSaveStatus('Invalid JSON file');
    }
    e.target.value = '';
  });

  // Scroll Reveal & New Year typewriter trigger
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible');
        if (entry.target.id === 'newyear-letter-card' && !typeControllers.ny.started) {
          startTypewriter('ny', document.getElementById('newyear-letter-text'), state.newYear.body);
        }
        if (entry.target.id === 'christmas-letter-card' && !typeControllers.xmas.started) {
          startTypewriter(
            'xmas',
            document.getElementById('christmas-letter-text'),
            state.christmasLetter.body
          );
        }
      });
    },
    { threshold: 0.22 }
  );
  document.querySelectorAll('.reveal-on-scroll').forEach((el) => observer.observe(el));

  // Trigger a breathtaking realistic fireworks show when arriving at the Big Moon Finale
  let finaleStarFired = false;
  const finaleObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !finaleStarFired) {
          finaleStarFired = true;
          playGrandFireworksShow();
        }
      });
    },
    { threshold: 0.3 }
  );
  finaleObserver.observe(document.getElementById('finale'));

  window.addEventListener('resize', () => {
    resizeSky();
    renderFairyLights();
  });
}

// Unified background music helpers (Custom uploaded audio OR built-in Music Box)
function syncAudioSource() {
  const audioEl = document.getElementById('bg-audio');
  if (!audioEl) return;
  const customUrl = getDisplayUrl(state.music?.src || '');
  audioEl.loop = state.music.loop !== false;
  audioEl.volume = typeof state.music.volume === 'number' ? state.music.volume : 0.65;
  if (customUrl) {
    if (audioEl.getAttribute('src') !== customUrl) {
      audioEl.src = customUrl;
      audioEl.load();
    }
  } else {
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
  }
  const miniVol = document.getElementById('mini-music-volume');
  if (miniVol) miniVol.value = String(Math.round(audioEl.volume * 100));
}

function isAnyMusicPlaying() {
  const audioEl = document.getElementById('bg-audio');
  if (state.music?.src && audioEl) {
    return !audioEl.paused;
  }
  return musicBox.playing;
}

function startAllMusic() {
  syncAudioSource();
  const audioEl = document.getElementById('bg-audio');
  if (state.music?.src && audioEl) {
    if (musicBox.playing) musicBox.toggle();
    audioEl.play().catch(() => {});
  } else {
    if (!musicBox.playing) musicBox.toggle();
  }
  updateMusicUI();
}

function pauseAllMusic(keepMiniVisible = false) {
  const audioEl = document.getElementById('bg-audio');
  if (audioEl) audioEl.pause();
  if (musicBox.playing) musicBox.toggle();
  updateMusicUI();
  if (keepMiniVisible) showFloatingMusicBar();
}

function toggleAllMusic() {
  if (isAnyMusicPlaying()) {
    pauseAllMusic(true);
  } else {
    startAllMusic();
  }
}

function showFloatingMusicBar() {
  const bar = document.getElementById('floating-music-bar');
  if (bar) bar.hidden = false;
}

function updateMusicUI() {
  const playing = isAnyMusicPlaying();
  const title = state.music?.title || 'Music Box';
  const heroBtn = document.getElementById('music-toggle-btn');
  const heroLabel = document.getElementById('music-toggle-label');
  const miniIcon = document.getElementById('mini-music-icon');
  const miniTitle = document.getElementById('mini-music-title');
  const miniToggle = document.getElementById('mini-music-toggle');

  if (heroBtn) heroBtn.setAttribute('aria-pressed', String(playing));
  if (heroLabel) heroLabel.textContent = playing ? `Pause ${title}` : `Play ${title}`;
  if (miniIcon) miniIcon.textContent = playing ? '❚❚' : '▶';
  if (miniTitle) miniTitle.textContent = title;
  if (miniToggle) miniToggle.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
}

async function init() {
  if (typeof window !== 'undefined') {
    testConnection();
  }

  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    updateCloudAuthUI();
  });

  const authBtn = document.getElementById('cloud-auth-btn');
  const syncBtn = document.getElementById('cloud-sync-btn');
  if (authBtn) {
    authBtn.addEventListener('click', async () => {
      try {
        if (currentUser) {
          await signOut(auth);
        } else {
          await signInWithPopup(auth, googleProvider);
        }
      } catch (err) {
        setCloudStatus(err instanceof Error ? err.message : 'Sign-in cancelled.');
      }
    });
  }
  if (syncBtn) {
    syncBtn.addEventListener('click', () => {
      saveLetterToCloud().catch(() => {});
    });
  }

  // Load local browser draft first for instant render & local videos/photos
  const localState = await loadState();
  state = localState;

  // Then check Firestore cloud copy so any visitor on another device immediately sees saved edits
  try {
    const cloudState = await loadCloudLetter();
    if (cloudState) {
      state = cloudState;
      setSaveStatus('Loaded saved online version');
    }
  } catch {
    // Offline or not yet saved online — keep local state gracefully
  }

  await hydrateAllMediaUrls();
  syncAudioSource();
  applyContentToDOM();
  updateMusicUI();
  updateCloudAuthUI();
  wireEvents();
  resizeSky();
  requestAnimationFrame(renderSky);
}

init();
