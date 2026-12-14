/**
 * Limau Kana — Interactive Hiragana, Katakana & Daily Japanese Learning Engine
 * Pure Vanilla JS (Zero dependencies, Custom SVG Icons, Cloudflare Pages Ready)
 */
(function () {
  "use strict";

  const SCRIPTS = {
    hiragana: window.HIRAGANA_DATA,
    katakana: window.KATAKANA_DATA,
  };
  const DICT = window.DICTIONARY_DATA;
  const ICONS = window.KANA_ICONS;

  if (!SCRIPTS.hiragana || !SCRIPTS.katakana || !DICT || !ICONS) {
    console.error("Dataset Hiragana, Katakana, Kamus, atau Ikon tidak ditemukan.");
    return;
  }

  function ico(name, size = 16, cls = "") {
    return ICONS.get(name, { size, cls });
  }

  function hydrateStaticIcons() {
    document.querySelectorAll("[data-ico]").forEach((el) => {
      const name = el.dataset.ico;
      const size = Number(el.dataset.size) || 16;
      el.innerHTML = ico(name, size);
    });
  }

  const STORAGE_KEY = "kana_dojo_state_v2";
  const LEGACY_STORAGE_KEY = "kana_dojo_state_v1";
  const SMALL_COMBINE = new Set(["ゃ", "ゅ", "ょ", "ャ", "ュ", "ョ", "ァ", "ィ", "ゥ", "ェ", "ォ"]);

  // =========================================================================
  // UTILITIES & KANA HELPERS
  // =========================================================================
  function loadSavedState() {
    try {
      const rawV2 = localStorage.getItem(STORAGE_KEY);
      if (rawV2) return JSON.parse(rawV2) || {};
      const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (rawV1) {
        const legacy = JSON.parse(rawV1) || {};
        return {
          script: "hiragana",
          kanaFont: legacy.kanaFont,
          activeRowByScript: { hiragana: legacy.activeRowId || "a", katakana: "a" },
          masteredByScript: {
            hiragana: Array.isArray(legacy.masteredRows) ? legacy.masteredRows : [],
            katakana: [],
          },
          labRowsByScript: {
            hiragana: Array.isArray(legacy.labSelectedRows) ? legacy.labSelectedRows : ["a", "ka"],
            katakana: ["a", "ka"],
          },
        };
      }
      return {};
    } catch {
      return {};
    }
  }

  function saveState() {
    try {
      const payload = {
        script: state.script,
        kanaFont: state.kanaFont,
        voiceMode: state.voiceMode,
        muted: state.muted,
        activeRowByScript: state.activeRowByScript,
        masteredByScript: {
          hiragana: Array.from(state.masteredByScript.hiragana),
          katakana: Array.from(state.masteredByScript.katakana),
        },
        labRowsByScript: {
          hiragana: Array.from(state.labRowsByScript.hiragana),
          katakana: Array.from(state.labRowsByScript.katakana),
        },
        quizScript: state.quizScript,
        quizSelectedRows: Array.from(state.quizSelectedRows),
        quizDictCats: Array.from(state.quizDictCats),
        dictFavorites: Array.from(state.dictFavorites),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }

  function tokenizeKana(text) {
    const chars = Array.from(text.replace(/\s+/g, ""));
    const tokens = [];
    for (let i = 0; i < chars.length; i++) {
      const cur = chars[i];
      const next = chars[i + 1];
      if (next && SMALL_COMBINE.has(next)) {
        tokens.push(cur + next);
        i++;
      } else {
        tokens.push(cur);
      }
    }
    return tokens;
  }

  function convertKanaTwin(kanaStr, targetScript) {
    if (!kanaStr) return null;
    if (targetScript === "hiragana" && /[ァィゥェォ]/.test(kanaStr)) return null;
    let out = "";
    for (const ch of Array.from(kanaStr)) {
      const code = ch.charCodeAt(0);
      if (targetScript === "katakana" && code >= 0x3041 && code <= 0x3096) {
        out += String.fromCharCode(code + 0x60);
      } else if (targetScript === "hiragana" && code >= 0x30a1 && code <= 0x30f6) {
        out += String.fromCharCode(code - 0x60);
      } else {
        return null;
      }
    }
    return out || null;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Precompute unified word catalog per script with exact required row IDs
  const WORDS_BY_SCRIPT = {};
  ["hiragana", "katakana"].forEach((scriptKey) => {
    const data = SCRIPTS[scriptKey];
    const list = [];
    const seen = new Set();
    data.ROWS.forEach((row) => {
      row.words.forEach((w) => {
        if (seen.has(w.kana)) return;
        seen.add(w.kana);
        const tokens = tokenizeKana(w.kana);
        const req = new Set();
        tokens.forEach((tok) => {
          if (tok === "ー") return;
          if (data.CHAR_MAP[tok]) {
            req.add(data.CHAR_MAP[tok].rowId);
          } else if (tok.length === 2 && SMALL_COMBINE.has(tok[1])) {
            req.add(/[ァィゥェォ]/.test(tok[1]) ? "yoon_more" : "yoon_basic");
            if (data.CHAR_MAP[tok[0]]) req.add(data.CHAR_MAP[tok[0]].rowId);
          }
        });
        if (req.size === 0) req.add(row.id);
        list.push({
          ...w,
          script: scriptKey,
          tokens,
          sourceRowId: row.id,
          sourceRowTitle: row.title,
          sourceJpTitle: row.jpTitle,
          requiredRows: Array.from(req),
        });
      });
    });
    WORDS_BY_SCRIPT[scriptKey] = list;
  });

  // =========================================================================
  // APPLICATION STATE
  // =========================================================================
  const saved = loadSavedState();
  const validRowIds = new Set(SCRIPTS.hiragana.ROWS.map((r) => r.id));
  const validDictCatIds = new Set(DICT.CATEGORIES.map((c) => c.id));

  function sanitizeRowSet(arr, fallback) {
    if (!Array.isArray(arr)) return new Set(fallback);
    const cleaned = arr.filter((id) => validRowIds.has(id));
    return new Set(cleaned.length ? cleaned : fallback);
  }

  const state = {
    view: "learn",
    script: saved.script === "katakana" ? "katakana" : "hiragana",
    activeRowByScript: {
      hiragana: validRowIds.has(saved.activeRowByScript?.hiragana) ? saved.activeRowByScript.hiragana : "a",
      katakana: validRowIds.has(saved.activeRowByScript?.katakana) ? saved.activeRowByScript.katakana : "a",
    },
    selectedCharIndex: 0,
    masteredByScript: {
      hiragana: new Set((saved.masteredByScript?.hiragana || []).filter((id) => validRowIds.has(id))),
      katakana: new Set((saved.masteredByScript?.katakana || []).filter((id) => validRowIds.has(id))),
    },
    kanaFont: saved.kanaFont === "hand" ? "hand" : "print",
    voiceMode: saved.voiceMode === "browser" ? "browser" : "natural",
    muted: saved.muted === true,
    hideCharRomaji: false,
    hideRowWordRomaji: false,
    hideRowWordMeaning: false,
    showCanvasGuide: true,
    isSpeakingRow: false,

    // Word Lab state
    labRowsByScript: {
      hiragana: sanitizeRowSet(saved.labRowsByScript?.hiragana, ["a", "ka"]),
      katakana: sanitizeRowSet(saved.labRowsByScript?.katakana, ["a", "ka"]),
    },
    labTab: "list",
    labSearch: "",
    hideLabRomaji: false,
    hideLabMeaning: false,
    hidePhraseRomaji: false,
    flashcardDeck: [],
    flashcardIndex: 0,
    flashcardRevealed: false,

    // Dictionary state
    dictCategory: "konbini",
    dictTypeFilter: "all",
    dictSearch: "",
    hideDictRomaji: false,
    hideDictMeaning: false,
    dictFavorites: new Set(Array.isArray(saved.dictFavorites) ? saved.dictFavorites : []),

    // Quiz state
    quizType: "kana-to-romaji",
    quizScript: ["hiragana", "katakana", "both"].includes(saved.quizScript) ? saved.quizScript : "hiragana",
    quizSelectedRows: sanitizeRowSet(saved.quizSelectedRows, ["a", "ka"]),
    quizDictCats: new Set(
      Array.isArray(saved.quizDictCats) && saved.quizDictCats.length
        ? saved.quizDictCats.filter((id) => validDictCatIds.has(id))
        : ["konbini", "daily"]
    ),
    quizCount: 10,
    quizSession: null,

    // Chart state
    hideChartRomaji: false,
    modalRowId: null,
  };

  // =========================================================================
  // SCRIPT ACCESSORS
  // =========================================================================
  function getData(scriptKey = state.script) {
    return SCRIPTS[scriptKey] || SCRIPTS.hiragana;
  }

  function getActiveRowId() {
    return state.activeRowByScript[state.script] || "a";
  }

  function setActiveRowId(rowId) {
    state.activeRowByScript[state.script] = rowId;
  }

  function getMasteredSet(scriptKey = state.script) {
    return state.masteredByScript[scriptKey];
  }

  function getLabSelectedSet(scriptKey = state.script) {
    return state.labRowsByScript[scriptKey];
  }

  function getActiveRow() {
    const data = getData();
    return data.ROWS.find((r) => r.id === getActiveRowId()) || data.ROWS[0];
  }

  function getActiveChar() {
    const row = getActiveRow();
    return row.chars[state.selectedCharIndex] || row.chars[0];
  }

  // =========================================================================
  // NATURAL JAPANESE VOICE ENGINE (3-TIER: NATIVE HUMAN STUDIO + NEURAL TTS + SMART FALLBACK)
  // =========================================================================
  const HUMAN_KANA_CDN =
    "https://huggingface.co/datasets/arsalan-anwari/kana-sounds/resolve/main/audio/";

  // Exact mapping to verified native Japanese speaker MP3s (seion, dakuon, handakuon, yoon, tokushon)
  const KANA_AUDIO_FILES = {
    // Seion (46)
    あ: "seion/a.mp3", い: "seion/i.mp3", う: "seion/u.mp3", え: "seion/e.mp3", お: "seion/o.mp3",
    か: "seion/ka.mp3", き: "seion/ki.mp3", く: "seion/ku.mp3", け: "seion/ke.mp3", こ: "seion/ko.mp3",
    さ: "seion/sa.mp3", し: "seion/shi.mp3", す: "seion/su.mp3", せ: "seion/se.mp3", そ: "seion/so.mp3",
    た: "seion/ta.mp3", ち: "seion/chi.mp3", つ: "seion/tsu.mp3", て: "seion/te.mp3", と: "seion/to.mp3",
    な: "seion/na.mp3", に: "seion/ni.mp3", ぬ: "seion/nu.mp3", ね: "seion/ne.mp3", の: "seion/no.mp3",
    は: "seion/ha.mp3", ひ: "seion/hi.mp3", ふ: "seion/fu.mp3", へ: "seion/he.mp3", ほ: "seion/ho.mp3",
    ま: "seion/ma.mp3", み: "seion/mi.mp3", む: "seion/mu.mp3", め: "seion/me.mp3", も: "seion/mo.mp3",
    や: "seion/ya.mp3", ゆ: "seion/yu.mp3", よ: "seion/yo.mp3",
    ら: "seion/ra.mp3", り: "seion/ri.mp3", る: "seion/ru.mp3", れ: "seion/re.mp3", ろ: "seion/ro.mp3",
    わ: "seion/wa.mp3", を: "seion/wo.mp3", ん: "seion/n.mp3",
    // Dakuon (20)
    が: "dakuon/ga.mp3", ぎ: "dakuon/gi.mp3", ぐ: "dakuon/gu.mp3", げ: "dakuon/ge.mp3", ご: "dakuon/go.mp3",
    ざ: "dakuon/za.mp3", じ: "dakuon/ji.mp3", ず: "dakuon/zu.mp3", ぜ: "dakuon/ze.mp3", ぞ: "dakuon/zo.mp3",
    だ: "dakuon/da.mp3", ぢ: "dakuon/di.mp3", づ: "dakuon/du.mp3", で: "dakuon/de.mp3", ど: "dakuon/do.mp3",
    ば: "dakuon/ba.mp3", び: "dakuon/bi.mp3", ぶ: "dakuon/bu.mp3", べ: "dakuon/be.mp3", ぼ: "dakuon/bo.mp3",
    // Handakuon (5)
    ぱ: "handakuon/pa.mp3", ぴ: "handakuon/pi.mp3", ぷ: "handakuon/pu.mp3", ぺ: "handakuon/pe.mp3", ぽ: "handakuon/po.mp3",
    // Yoon (33)
    きゃ: "yoon/kya.mp3", きゅ: "yoon/kyu.mp3", きょ: "yoon/kyo.mp3",
    しゃ: "yoon/sya.mp3", しゅ: "yoon/syu.mp3", しょ: "yoon/syo.mp3",
    ちゃ: "yoon/cya.mp3", ちゅ: "yoon/cyu.mp3", ちょ: "yoon/cyo.mp3",
    にゃ: "yoon/nya.mp3", にゅ: "yoon/nyu.mp3", にょ: "yoon/nyo.mp3",
    ひゃ: "yoon/hya.mp3", ひゅ: "yoon/hyu.mp3", ひょ: "yoon/hyo.mp3",
    みゃ: "yoon/mya.mp3", みゅ: "yoon/myu.mp3", みょ: "yoon/myo.mp3",
    りゃ: "yoon/rya.mp3", りゅ: "yoon/ryu.mp3", りょ: "yoon/ryo.mp3",
    ぎゃ: "yoon/gya.mp3", ぎゅ: "yoon/gyu.mp3", ぎょ: "yoon/gyo.mp3",
    じゃ: "yoon/zya.mp3", じゅ: "yoon/zyu.mp3", じょ: "yoon/zyo.mp3",
    びゃ: "yoon/bya.mp3", びゅ: "yoon/byu.mp3", びょ: "yoon/byo.mp3",
    ぴゃ: "yoon/pya.mp3", ぴゅ: "yoon/pyu.mp3", ぴょ: "yoon/pyo.mp3",
    // Katakana Tokushon (foreign combos)
    ファ: "tokushon/fa.mp3", フィ: "tokushon/fi.mp3", フェ: "tokushon/fe.mp3", フォ: "tokushon/fo.mp3",
    ティ: "tokushon/ti.mp3", チェ: "tokushon/che.mp3", ディ: "tokushon/di.mp3",
    ヴァ: "tokushon/va.mp3", ヴィ: "tokushon/vi.mp3", ヴ: "tokushon/vu.mp3", ヴェ: "tokushon/ve.mp3", ヴォ: "tokushon/vo.mp3",
  };

  function getHumanKanaUrl(text) {
    if (!text) return null;
    if (KANA_AUDIO_FILES[text]) return HUMAN_KANA_CDN + KANA_AUDIO_FILES[text];
    const hira = convertKanaTwin(text, "hiragana");
    if (hira && KANA_AUDIO_FILES[hira]) return HUMAN_KANA_CDN + KANA_AUDIO_FILES[hira];
    return null;
  }

  let jaVoice = null;
  let rowSpeakTimer = null;
  let activeAudioEl = null;
  let speakToken = 0;
  const isLocalStatic =
    location.protocol === "file:" ||
    location.hostname === "127.0.0.1" ||
    location.hostname === "localhost";
  let workerTtsOk = !isLocalStatic;

  function applyVoiceMode() {
    const label = document.getElementById("voice-mode-label");
    if (label) label.textContent = state.voiceMode === "browser" ? "Browser" : "Natural";
  }

  function applyMuteMode() {
    const btn = document.getElementById("toggle-mute-btn");
    btn.setAttribute("aria-pressed", String(state.muted));
    btn.setAttribute("aria-label", state.muted ? "Nyalakan suara" : "Matikan suara");
    document.getElementById("mute-ico").innerHTML = ico(state.muted ? "volume-off" : "volume", 16);
  }

  function toggleMute() {
    state.muted = !state.muted;
    if (state.muted) stopSpeakingRow();
    applyMuteMode();
    saveState();
    showToast(state.muted ? "Suara dimatikan" : "Suara dinyalakan");
  }

  function showMutedHint() {
    showToast("Suara sedang dimatikan. Klik ikon speaker di atas untuk menyalakan.");
  }

  function scoreJapaneseVoice(v) {
    if (!v || !v.lang || !v.lang.toLowerCase().startsWith("ja")) return -999;
    const name = v.name || "";
    let score = 10;
    if (/online\s*\(natural\)|neural|natural/i.test(name)) score += 100;
    else if (/google/i.test(name)) score += 85;
    else if (/siri|enhanced|premium/i.test(name)) score += 75;
    else if (/kyoko|o-ren|otoya|hattori|nanami|keita/i.test(name)) score += 45;
    if (!v.localService) score += 20;
    // Demote legacy robotic Windows SAPI5 voices
    if (/haruka|ayumi|ichiro|sayaka/i.test(name) && !/natural|online|neural/i.test(name)) {
      score -= 40;
    }
    return score;
  }

  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || !voices.length) return;
    const jaVoices = voices
      .filter((v) => v.lang && v.lang.toLowerCase().startsWith("ja"))
      .sort((a, b) => scoreJapaneseVoice(b) - scoreJapaneseVoice(a));
    jaVoice = jaVoices[0] || null;
  }

  if ("speechSynthesis" in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function stopActiveAudio() {
    speakToken++;
    if (activeAudioEl) {
      try {
        activeAudioEl.onended = null;
        activeAudioEl.onerror = null;
        activeAudioEl.pause();
        activeAudioEl.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudioEl = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  function stopSpeakingRow() {
    state.isSpeakingRow = false;
    if (rowSpeakTimer) {
      clearTimeout(rowSpeakTimer);
      rowSpeakTimer = null;
    }
    stopActiveAudio();
    document.querySelectorAll(".char-card.is-speaking").forEach((el) => el.classList.remove("is-speaking"));
    const btn = document.getElementById("btn-speak-row");
    if (btn) btn.innerHTML = `${ico("volume", 15)}<span>Dengar Baris</span>`;
  }

  function playAudioUrl(url, playbackRate, token) {
    return new Promise((resolve, reject) => {
      if (token !== speakToken) return resolve("cancelled");

      // Fresh Audio element avoids Chromium non-range seek stalls on replay (HTTP cache still makes replays instant)
      const audio = new Audio(url);
      audio.volume = 1.0;
      if ("preservesPitch" in audio) audio.preservesPitch = true;
      else if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
      audio.playbackRate = playbackRate;

      activeAudioEl = audio;

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            audio.pause();
          } catch {
            // ignore
          }
          if (activeAudioEl === audio) activeAudioEl = null;
          reject(new Error("Audio load timeout"));
        }
      }, 4500);

      audio.onended = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          if (activeAudioEl === audio) activeAudioEl = null;
          resolve("ended");
        }
      };

      audio.onerror = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          if (activeAudioEl === audio) activeAudioEl = null;
          reject(new Error("Audio error"));
        }
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            clearTimeout(timer);
          })
          .catch((err) => {
            clearTimeout(timer);
            if (!settled) {
              settled = true;
              if (activeAudioEl === audio) activeAudioEl = null;
              reject(err);
            }
          });
      }
    });
  }

  function speakBrowserFallback(cleanText, rate, token, onEnd, silentFail) {
    if (token !== speakToken) return;
    if (!("speechSynthesis" in window)) {
      if (!silentFail) showToast("Browser ini belum mendukung pemutaran suara.");
      if (onEnd) onEnd();
      return;
    }
    try {
      if (!jaVoice) loadVoices();
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = "ja-JP";
      utter.rate = rate < 0.8 ? 0.68 : 0.96;
      utter.pitch = 1.0;
      utter.volume = 1.0;
      if (jaVoice) utter.voice = jaVoice;
      const done = () => {
        if (token === speakToken && onEnd) onEnd();
      };
      utter.onend = done;
      utter.onerror = done;
      window.speechSynthesis.speak(utter);
    } catch {
      if (token === speakToken && onEnd) onEnd();
    }
  }

  async function speakJapanese(text, { rate = 0.92, onEnd = null, silentFail = false } = {}) {
    stopActiveAudio();
    if (state.muted) {
      // Auto-play calls use silentFail. Only a direct click on a speaker control gets the hint.
      if (!silentFail) showMutedHint();
      return;
    }
    const token = speakToken;
    const raw = String(text || "").trim();
    if (!raw) {
      if (onEnd) onEnd();
      return;
    }

    // Use first kanji option if entry has "・" (e.g. "暑い・熱い" -> "暑い")
    const primary = raw.includes("・") ? raw.split("・")[0] : raw;
    const cleanText =
      primary === "っ" ? "つ" : primary === "ッ" ? "ツ" : primary.replace(/\s+/g, "");
    const playbackRate = rate < 0.78 ? 0.72 : 1.0;

    if (state.voiceMode === "browser") {
      speakBrowserFallback(cleanText, rate, token, onEnd, silentFail);
      return;
    }

    // Loud, unified Japanese Neural Audio first (sync inside user gesture, full -1.8dB loudness),
    // with Cloudflare Worker /api/tts & native studio kana MP3 fallbacks.
    const candidateUrls = [
      {
        url: `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ja&q=${encodeURIComponent(cleanText)}`,
        isWorker: false,
      },
    ];
    if (workerTtsOk) {
      candidateUrls.push({
        url: `/api/tts?q=${encodeURIComponent(cleanText)}`,
        isWorker: true,
      });
    }
    const humanUrl = getHumanKanaUrl(cleanText);
    if (humanUrl) {
      candidateUrls.push({ url: humanUrl, isWorker: false });
    }

    for (const candidate of candidateUrls) {
      if (token !== speakToken) return;
      try {
        const res = await playAudioUrl(candidate.url, playbackRate, token);
        if (res === "ended" && token === speakToken && onEnd) onEnd();
        return;
      } catch {
        if (candidate.isWorker) workerTtsOk = false;
      }
    }

    // Offline / blocked network fallback -> highest-scored Neural/Natural browser voice
    speakBrowserFallback(cleanText, rate, token, onEnd, silentFail);
  }

  // =========================================================================
  // TOAST FEEDBACK
  // =========================================================================
  let toastTimeout = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.hidden = true;
    }, 2400);
  }

  // =========================================================================
  // GLOBAL UI SYNC (SCRIPT, FONT, PROGRESS)
  // =========================================================================
  function applyScriptChrome() {
    const isKata = state.script === "katakana";
    document.body.setAttribute("data-script", state.script);

    document.getElementById("brand-sub-text").textContent = isKata ? "Katakana" : "Hiragana";

    document.querySelectorAll(".script-btn").forEach((btn) => {
      const active = btn.dataset.script === state.script;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    const switcher = document.querySelector(".script-switcher");
    if (switcher) placeNavIndicator(switcher);
  }

  function applyFontMode() {
    document.body.setAttribute("data-kana-font", state.kanaFont);
    document.getElementById("font-mode-label").textContent =
      state.kanaFont === "hand" ? "Tulis" : "Cetak";
  }

  // Theme: the inline script in <head> sets the first theme before paint.
  // These functions keep the toggle, the browser bar colour and the saved choice in step.
  const THEME_KEY = "limau_kana_theme";
  const THEME_BAR_COLORS = { light: "#f0f0eb", dark: "#0b0c0b" };
  const systemDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function getSavedTheme() {
    try {
      const value = localStorage.getItem(THEME_KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch {
      // Storage is blocked (private mode): act as if no theme was picked.
      return null;
    }
  }

  function getCurrentTheme() {
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  }

  function applyTheme(theme) {
    const isDark = theme === "dark";
    const root = document.documentElement;
    // Without this, elements with colour transitions fade while the rest snap,
    // so the page changes theme in two steps. Turn transitions off for one frame.
    root.classList.add("theme-switching");
    root.classList.toggle("dark", isDark);
    void root.offsetWidth;
    requestAnimationFrame(() => root.classList.remove("theme-switching"));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_BAR_COLORS[theme]);
    document
      .getElementById("toggle-theme-btn")
      .setAttribute("aria-label", isDark ? "Ganti ke mode terang" : "Ganti ke mode gelap");
    document.getElementById("theme-ico").innerHTML = ico(isDark ? "sun" : "moon", 16);
  }

  function toggleTheme() {
    const next = getCurrentTheme() === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage is blocked: the choice lasts for this visit only.
    }
    showToast(next === "dark" ? "Mode gelap aktif" : "Mode terang aktif");
  }

  // Follow the device theme until the user picks one.
  systemDarkQuery.addEventListener("change", (e) => {
    if (!getSavedTheme()) applyTheme(e.matches ? "dark" : "light");
  });

  function updateGlobalProgress() {
    const hDone = state.masteredByScript.hiragana.size;
    const kDone = state.masteredByScript.katakana.size;
    const total = getData().ROWS.length;
    const activeDone = getMasteredSet().size;
    const pct = Math.round((activeDone / total) * 100);

    document.getElementById("global-progress-text").textContent = `あ ${hDone} · ア ${kDone}`;
    document.getElementById("sidebar-count-pill").textContent = `${activeDone}/${total}`;
    document.getElementById("sidebar-progress-fill").style.width = `${pct}%`;

    const scriptName = state.script === "katakana" ? "Katakana" : "Hiragana";
    document.getElementById("sidebar-script-title").textContent = `Peta ${scriptName}`;

    const caption = document.getElementById("sidebar-progress-caption");
    if (activeDone === 0) {
      caption.textContent = `Mulai dari baris vokal ${scriptName}, lanjut bertahap.`;
    } else if (activeDone < total) {
      caption.textContent = `${pct}% ${scriptName} selesai · Konsisten sedikit tiap hari.`;
    } else {
      caption.textContent = `Semua ${total} baris ${scriptName} sudah dikuasai.`;
    }
  }

  function switchScript(newScript, { silent = false } = {}) {
    if (newScript !== "hiragana" && newScript !== "katakana") return;
    if (state.script === newScript) return;
    stopSpeakingRow();
    state.script = newScript;
    state.selectedCharIndex = 0;
    if (state.quizScript !== "both") {
      state.quizScript = newScript;
    }
    saveState();
    applyScriptChrome();
    updateGlobalProgress();

    if (state.view === "learn") renderLearnView();
    else if (state.view === "words") renderWordLab();
    else if (state.view === "quiz" && !state.quizSession) renderQuizSetup();
    else if (state.view === "chart") renderChartView();

    if (!silent) {
      showToast(newScript === "katakana" ? "Beralih ke Katakana (カタカナ)" : "Beralih ke Hiragana (ひらがな)");
    }
  }

  // =========================================================================
  // NAVIGATION / VIEW SWITCHING
  // =========================================================================
  const NAV_INDICATOR_CONTAINERS = [".main-nav", ".script-switcher", ".mobile-bottom-nav"];
  // The mobile marker is a short bar over the middle 40% of the active tab.
  const BAR_WIDTH_RATIO = 0.4;

  // Moves the sliding pill (or bar) of one nav to its active item.
  // Without `animate` it jumps there, for the first placement and for resizes.
  function placeNavIndicator(container, { animate = true } = {}) {
    const indicator = container.querySelector(".nav-indicator");
    const active = container.querySelector(".is-active");
    if (!indicator || !active || !active.offsetWidth) return;

    const isBar = indicator.classList.contains("nav-indicator-bar");
    const width = isBar ? active.offsetWidth * BAR_WIDTH_RATIO : active.offsetWidth;
    const x = isBar ? active.offsetLeft + (active.offsetWidth - width) / 2 : active.offsetLeft;

    indicator.classList.toggle("no-motion", !animate || !indicator.classList.contains("is-ready"));
    indicator.style.setProperty("--indicator-x", `${x}px`);
    indicator.style.setProperty("--indicator-y", isBar ? "0px" : `${active.offsetTop}px`);
    indicator.style.setProperty("--indicator-w", `${width}px`);
    indicator.style.setProperty("--indicator-h", isBar ? "3px" : `${active.offsetHeight}px`);
    indicator.classList.add("is-ready");
  }

  function placeAllNavIndicators(options) {
    NAV_INDICATOR_CONTAINERS.forEach((selector) => {
      const container = document.querySelector(selector);
      if (container) placeNavIndicator(container, options);
    });
  }

  // Button widths change when fonts load and when a breakpoint shows or hides a nav.
  function watchNavIndicatorSizes() {
    if (!("ResizeObserver" in window)) return;
    const observer = new ResizeObserver((entries) => {
      entries.forEach((entry) => placeNavIndicator(entry.target, { animate: false }));
    });
    NAV_INDICATOR_CONTAINERS.forEach((selector) => {
      const container = document.querySelector(selector);
      if (container) observer.observe(container);
    });
  }

  function switchView(viewName) {
    stopSpeakingRow();
    state.view = viewName;

    document.querySelectorAll(".view").forEach((v) => {
      v.classList.toggle("is-active", v.id === `view-${viewName}`);
    });
    document.querySelectorAll(".nav-btn, .mnav-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.view === viewName);
    });
    placeAllNavIndicators();

    if (viewName === "learn") renderLearnView();
    else if (viewName === "words") renderWordLab();
    else if (viewName === "dict") renderDictView();
    else if (viewName === "quiz") {
      if (!state.quizSession) renderQuizSetup();
    } else if (viewName === "chart") renderChartView();

    // Instant: the content has already changed, so a smooth scroll only drags the new view.
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // =========================================================================
  // VIEW 1: BELAJAR BARIS PER BARIS (HIRAGANA & KATAKANA)
  // =========================================================================
  function renderRowSidebar() {
    const data = getData();
    const masteredSet = getMasteredSet();
    const activeId = getActiveRowId();
    const container = document.getElementById("row-nav-list");

    const groups = [
      { key: "basic", label: "01 · Dasar (Gojūon)" },
      { key: "dakuten", label: "02 · Dakuten (゛・゜)" },
      { key: "yoon", label: "03 · Kombinasi (拗音)" },
    ];

    let html = "";
    groups.forEach((g) => {
      html += `<div class="row-group-label">${g.label}</div>`;
      data.ROWS.filter((r) => r.group === g.key).forEach((row) => {
        const isActive = row.id === activeId;
        const isMastered = masteredSet.has(row.id);
        const badgeKana = row.chars[0] ? row.chars[0].kana : "";
        html += `
          <button
            type="button"
            class="row-nav-item ${isActive ? "is-active" : ""} ${isMastered ? "is-mastered" : ""}"
            data-row-id="${row.id}"
          >
            <span class="row-nav-left">
              <span class="row-nav-kana jp-text">${escapeHtml(badgeKana)}</span>
              <span class="row-nav-meta">
                <span class="row-nav-name">${escapeHtml(row.title)}</span>
                <span class="row-nav-range">${escapeHtml(row.romajiRange)}</span>
              </span>
            </span>
            <span class="row-nav-check" ${isMastered ? 'aria-label="Sudah dikuasai"' : 'aria-hidden="true"'}>${ico("check", 12)}</span>
          </button>
        `;
      });
    });

    container.innerHTML = html;

    if (window.innerWidth <= 960) {
      const activeEl = container.querySelector(".row-nav-item.is-active");
      if (activeEl && activeEl.scrollIntoView) {
        activeEl.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }
  }

  function renderLearnView() {
    const data = getData();
    const row = getActiveRow();
    const rowIdx = data.ROWS.findIndex((r) => r.id === row.id);
    if (state.selectedCharIndex >= row.chars.length) state.selectedCharIndex = 0;

    renderRowSidebar();
    updateGlobalProgress();

    // Hero content
    document.getElementById("lesson-script-badge").textContent =
      state.script === "katakana" ? "KATAKANA" : "HIRAGANA";
    document.getElementById("lesson-group-badge").textContent = row.groupLabel;
    document.getElementById("lesson-range-badge").textContent = row.romajiRange;
    document.getElementById("lesson-title-text").textContent = row.title;
    document.getElementById("lesson-jp-title").textContent = row.jpTitle;
    document.getElementById("lesson-desc-text").textContent = row.description;
    document.getElementById("lesson-tip-text").textContent = row.tip;

    // Master button state
    const isMastered = getMasteredSet().has(row.id);
    const masterBtn = document.getElementById("btn-master-row");
    masterBtn.classList.toggle("is-mastered", isMastered);
    document.getElementById("master-row-icon").innerHTML = ico(isMastered ? "check-circle" : "circle", 15);
    document.getElementById("master-row-label").textContent = isMastered ? "Dikuasai" : "Tandai Dikuasai";

    // Character cards
    const grid = document.getElementById("char-cards-grid");
    grid.classList.toggle("hide-romaji", state.hideCharRomaji);
    grid.innerHTML = row.chars
      .map((c, idx) => {
        const selected = idx === state.selectedCharIndex;
        const romajiLabel = c.displayRomaji || c.romaji;
        return `
          <button
            type="button"
            class="char-card ${selected ? "is-selected" : ""}"
            data-char-index="${idx}"
            role="option"
            aria-selected="${selected}"
          >
            <span class="char-card-sound" aria-hidden="true">${ico("volume", 13)}</span>
            <span class="char-card-kana jp-text">${escapeHtml(c.kana)}</span>
            <span class="char-card-romaji">${escapeHtml(romajiLabel)}</span>
          </button>
        `;
      })
      .join("");

    renderCharInspector();
    renderRowWords(row);

    // Pagination footer
    const prevBtn = document.getElementById("btn-prev-row");
    const nextBtn = document.getElementById("btn-next-row");
    prevBtn.disabled = rowIdx <= 0;
    nextBtn.disabled = rowIdx >= data.ROWS.length - 1;
    document.getElementById("prev-row-label").textContent =
      rowIdx > 0 ? data.ROWS[rowIdx - 1].title : "Sebelumnya";
    document.getElementById("next-row-label").textContent =
      rowIdx < data.ROWS.length - 1 ? data.ROWS[rowIdx + 1].title : "Selesai Semua";
    document.getElementById("lesson-step-indicator").textContent = `${rowIdx + 1} / ${data.ROWS.length}`;
  }

  function renderCharInspector() {
    const c = getActiveChar();
    document.getElementById("inspect-kana").textContent = c.kana;
    document.getElementById("inspect-romaji").textContent = c.displayRomaji || c.romaji;
    document.getElementById("inspect-strokes").textContent = c.strokes;
    document.getElementById("inspect-origin").textContent = c.origin;
    document.getElementById("inspect-pronunciation").textContent = c.pronunciation;
    document.getElementById("inspect-mnemonic").textContent = c.mnemonic;

    // Hiragana <-> Katakana pair button
    const otherScript = state.script === "hiragana" ? "katakana" : "hiragana";
    const twin = c.pair || convertKanaTwin(c.kana, otherScript);
    const pairBtn = document.getElementById("btn-inspect-pair");
    if (twin) {
      pairBtn.hidden = false;
      document.getElementById("inspect-pair-label").textContent =
        otherScript === "katakana" ? "Katakana" : "Hiragana";
      document.getElementById("inspect-pair-char").textContent = twin;
      pairBtn.dataset.twinKana = twin;
      pairBtn.dataset.targetScript = otherScript;
    } else {
      pairBtn.hidden = true;
    }

    // Update canvas watermark & reset drawing
    const watermark = document.getElementById("canvas-watermark");
    watermark.textContent = c.kana;
    watermark.style.fontSize = c.kana.length > 1 ? "5.8rem" : "8.8rem";
    watermark.classList.toggle("is-hidden", !state.showCanvasGuide);
    clearDrawingCanvas();
  }

  function renderRowWords(row) {
    document.getElementById("row-words-title").textContent = `${row.title} (${row.jpTitle})`;
    const grid = document.getElementById("row-words-grid");
    grid.classList.toggle("hide-romaji", state.hideRowWordRomaji);
    grid.classList.toggle("hide-meaning", state.hideRowWordMeaning);

    const newCharSet = new Set(row.chars.map((c) => c.kana));

    grid.innerHTML = row.words
      .map((w) => {
        const tokens = tokenizeKana(w.kana);
        const tilesHtml = tokens
          .map((tok) => {
            const isNew =
              newCharSet.has(tok) ||
              (row.id === "yoon_more" &&
                (tok === "っ" || tok === "ッ" || (tok.length === 2 && SMALL_COMBINE.has(tok[1]))));
            return `<span class="kana-syl jp-text ${isNew ? "is-new" : ""}">${escapeHtml(tok)}</span>`;
          })
          .join("");
        return `
          <article class="word-card" data-speak="${escapeHtml(w.kana)}" tabindex="0">
            <div class="word-card-top">
              <div class="word-kana-tiles">${tilesHtml}</div>
              <button
                type="button"
                class="word-audio-btn"
                data-audio-word="${escapeHtml(w.kana)}"
                aria-label="Dengar kata ${escapeHtml(w.romaji)}"
                title="Dengar pengucapan"
              >${ico("volume", 15)}</button>
            </div>
            <div class="word-meta">
              <span class="word-romaji">${escapeHtml(w.romaji)}</span>
              <span class="word-meaning">${escapeHtml(w.meaning)}</span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function playCurrentRowSequentially() {
    if (state.isSpeakingRow) {
      stopSpeakingRow();
      return;
    }
    if (state.muted) {
      showMutedHint();
      return;
    }
    const row = getActiveRow();
    const cards = Array.from(document.querySelectorAll("#char-cards-grid .char-card"));
    if (!cards.length) return;

    state.isSpeakingRow = true;
    const btn = document.getElementById("btn-speak-row");
    btn.innerHTML = `${ico("stop", 14)}<span>Hentikan</span>`;

    let i = 0;
    function next() {
      if (!state.isSpeakingRow || i >= row.chars.length) {
        stopSpeakingRow();
        return;
      }
      cards.forEach((el, idx) => el.classList.toggle("is-speaking", idx === i));
      const ch = row.chars[i];
      speakJapanese(ch.kana, {
        rate: 0.85,
        silentFail: i > 0,
        onEnd: () => {
          if (!state.isSpeakingRow) return;
          i++;
          rowSpeakTimer = setTimeout(next, 240);
        },
      });
    }
    next();
  }

  // =========================================================================
  // DRAWING CANVAS (LATIHAN TULIS — TOUCH & MOUSE)
  // =========================================================================
  const canvasEl = document.getElementById("draw-canvas");
  const ctx = canvasEl ? canvasEl.getContext("2d") : null;
  let isDrawing = false;
  let lastPt = null;

  function resizeDrawingCanvas() {
    if (!canvasEl || !ctx) return;
    const rect = canvasEl.getBoundingClientRect();
    const size = Math.max(190, Math.round(rect.width || 236));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasEl.width = size * dpr;
    canvasEl.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 7.5;
  }

  function clearDrawingCanvas() {
    if (!canvasEl || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    ctx.restore();
  }

  function getCanvasPoint(e) {
    const rect = canvasEl.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  if (canvasEl && ctx) {
    resizeDrawingCanvas();

    canvasEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      canvasEl.setPointerCapture(e.pointerId);
      isDrawing = true;
      lastPt = getCanvasPoint(e);
      // Read the ink colour on each stroke, so new strokes follow the current theme.
      const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#111311";
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(lastPt.x, lastPt.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    });

    canvasEl.addEventListener("pointermove", (e) => {
      if (!isDrawing) return;
      e.preventDefault();
      const pt = getCanvasPoint(e);
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPt = pt;
    });

    const endDraw = () => {
      isDrawing = false;
      lastPt = null;
    };
    canvasEl.addEventListener("pointerup", endDraw);
    canvasEl.addEventListener("pointercancel", endDraw);
  }

  // =========================================================================
  // VIEW 2: LAB KOMBINASI KATA & FRASA
  // =========================================================================
  function getFilteredLabWords() {
    const selected = getLabSelectedSet();
    const q = state.labSearch.trim().toLowerCase();
    return WORDS_BY_SCRIPT[state.script].filter((w) => {
      const unlocked = w.requiredRows.every((rId) => selected.has(rId));
      if (!unlocked) return false;
      if (!q) return true;
      return (
        w.kana.includes(q) ||
        w.romaji.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q)
      );
    });
  }

  function getFilteredPhrases() {
    const selected = getLabSelectedSet();
    return getData().PHRASES.filter((p) => p.requiredRows.every((rId) => selected.has(rId)));
  }

  function renderLabChips() {
    const data = getData();
    const selectedSet = getLabSelectedSet();
    const container = document.getElementById("lab-row-chips");
    container.innerHTML = data.ROWS.map((row) => {
      const selected = selectedSet.has(row.id);
      const badgeKana = row.chars[0] ? row.chars[0].kana : "";
      return `
        <button
          type="button"
          class="row-chip ${selected ? "is-selected" : ""}"
          data-lab-row="${row.id}"
          aria-pressed="${selected}"
        >
          <span class="chip-jp jp-text">${escapeHtml(badgeKana)}</span>
          <span>${escapeHtml(row.title.replace("Baris ", ""))}</span>
        </button>
      `;
    }).join("");
  }

  function renderWordLab() {
    document.getElementById("lab-script-badge").textContent =
      state.script === "katakana" ? "KATAKANA" : "HIRAGANA";
    renderLabChips();

    const words = getFilteredLabWords();
    const phrases = getFilteredPhrases();
    const rowCount = getLabSelectedSet().size;

    document.getElementById("lab-summary-text").textContent =
      `Terbuka: ${words.length} kata & ${phrases.length} frasa dari ${rowCount} baris terpilih`;

    document.querySelectorAll("[data-lab-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.labTab === state.labTab);
    });
    document.querySelectorAll(".lab-panel").forEach((panel) => {
      panel.classList.toggle("is-active", panel.id === `lab-panel-${state.labTab}`);
    });

    const wordsGrid = document.getElementById("lab-words-grid");
    wordsGrid.classList.toggle("hide-romaji", state.hideLabRomaji);
    wordsGrid.classList.toggle("hide-meaning", state.hideLabMeaning);

    if (words.length === 0) {
      wordsGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <strong>Belum ada kata yang cocok.</strong>
          <p class="muted-note">Pilih minimal satu baris di atas (misal A + KA) atau kosongkan kotak pencarian.</p>
        </div>
      `;
    } else {
      wordsGrid.innerHTML = words
        .map((w) => {
          const tiles = w.tokens
            .map((tok) => `<span class="kana-syl jp-text">${escapeHtml(tok)}</span>`)
            .join("");
          return `
            <article class="word-card" data-speak="${escapeHtml(w.kana)}" tabindex="0">
              <div class="word-card-top">
                <div class="word-kana-tiles">${tiles}</div>
                <button
                  type="button"
                  class="word-audio-btn"
                  data-audio-word="${escapeHtml(w.kana)}"
                  aria-label="Dengar kata ${escapeHtml(w.romaji)}"
                >${ico("volume", 15)}</button>
              </div>
              <div class="word-meta">
                <span class="word-romaji">${escapeHtml(w.romaji)}</span>
                <span class="word-meaning">${escapeHtml(w.meaning)}</span>
                <span class="word-row-pill">${escapeHtml(w.sourceRowTitle)} · ${escapeHtml(w.sourceJpTitle)}</span>
              </div>
            </article>
          `;
        })
        .join("");
    }

    state.flashcardDeck = words.slice();
    if (state.flashcardIndex >= state.flashcardDeck.length) state.flashcardIndex = 0;
    state.flashcardRevealed = false;
    renderFlashcard();

    const phrasesGrid = document.getElementById("lab-phrases-grid");
    phrasesGrid.classList.toggle("hide-romaji", state.hidePhraseRomaji);

    if (phrases.length === 0) {
      phrasesGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <strong>Belum ada frasa yang terbuka.</strong>
          <p class="muted-note">Pilih lebih banyak baris (misal klik <strong>Dasar</strong> atau <strong>Semua</strong>) untuk membuka frasa nyata.</p>
        </div>
      `;
    } else {
      phrasesGrid.innerHTML = phrases
        .map((p) => {
          const tokensHtml = p.tokens
            .map(
              (t) => `
              <div class="phrase-token">
                <span class="token-jp jp-text">${escapeHtml(t.kana)}</span>
                <span class="token-romaji">${escapeHtml(t.romaji)}</span>
                <span class="token-meaning">${escapeHtml(t.meaning)}</span>
              </div>
            `
            )
            .join("");
          return `
            <article class="brutal-card phrase-card">
              <div class="phrase-top">
                <span class="tag-pill tag-mono">${escapeHtml(p.level)}</span>
                <button
                  type="button"
                  class="brutal-btn btn-sky btn-sm"
                  data-audio-word="${escapeHtml(p.kana.replace(/\s+/g, ""))}"
                >${ico("volume", 14)}<span>Dengar</span></button>
              </div>
              <div class="phrase-jp jp-text">${escapeHtml(p.kana)}</div>
              <div class="phrase-romaji">${escapeHtml(p.romaji)}</div>
              <div class="phrase-meaning">${escapeHtml(p.meaning)}</div>
              <div class="phrase-tokens">${tokensHtml}</div>
            </article>
          `;
        })
        .join("");
    }
  }

  function renderFlashcard() {
    const deck = state.flashcardDeck;
    const counter = document.getElementById("fc-counter");
    const kanaEl = document.getElementById("fc-kana");
    const rowBadge = document.getElementById("fc-row-badge");
    const hintEl = document.getElementById("fc-hint");
    const revealEl = document.getElementById("fc-reveal");
    const romajiEl = document.getElementById("fc-romaji");
    const meaningEl = document.getElementById("fc-meaning");

    if (!deck.length) {
      counter.textContent = "0 / 0";
      rowBadge.textContent = "Kosong";
      kanaEl.textContent = "—";
      hintEl.hidden = false;
      hintEl.textContent = "Pilih minimal satu baris di atas untuk memulai flashcard.";
      revealEl.hidden = true;
      return;
    }

    const card = deck[state.flashcardIndex];
    counter.textContent = `${state.flashcardIndex + 1} / ${deck.length}`;
    rowBadge.textContent = `${card.sourceRowTitle} · ${card.sourceJpTitle}`;
    kanaEl.textContent = card.kana;
    romajiEl.textContent = card.romaji;
    meaningEl.textContent = card.meaning;
    revealEl.hidden = !state.flashcardRevealed;
    hintEl.hidden = state.flashcardRevealed;
  }

  // =========================================================================
  // VIEW 3: KAMUS & SITUASI SEHARI-HARI (STREAMLINED ABOVE-THE-FOLD)
  // =========================================================================
  function getFilteredDictEntries() {
    const q = state.dictSearch.trim().toLowerCase();
    return DICT.ALL_ENTRIES.filter((entry) => {
      if (state.dictCategory === "favorites") {
        if (!state.dictFavorites.has(entry.id)) return false;
      } else if (state.dictCategory !== "all" && entry.categoryId !== state.dictCategory) {
        return false;
      }

      if (state.dictTypeFilter !== "all" && entry.type !== state.dictTypeFilter) {
        return false;
      }

      if (!q) return true;
      return (
        entry.kana.toLowerCase().includes(q) ||
        (entry.kanji && entry.kanji.toLowerCase().includes(q)) ||
        entry.romaji.toLowerCase().includes(q) ||
        entry.meaning.toLowerCase().includes(q) ||
        (entry.note && entry.note.toLowerCase().includes(q))
      );
    });
  }

  function renderDictView() {
    document.getElementById("dict-total-badge").textContent =
      `${DICT.ALL_ENTRIES.length} Entri · ${DICT.CATEGORIES.length} Situasi`;

    // Category Pills with Custom SVG Icons
    const pillContainer = document.getElementById("dict-category-pills");
    const pills = [
      { id: "all", icon: "cat-all", title: "Semua", count: DICT.ALL_ENTRIES.length },
      { id: "favorites", icon: "star-filled", title: "Favorit", count: state.dictFavorites.size },
      ...DICT.CATEGORIES.map((c) => ({
        id: c.id,
        icon: c.icon,
        title: c.title,
        count: c.entries.length,
      })),
    ];

    pillContainer.innerHTML = pills
      .map(
        (p) => `
        <button
          type="button"
          class="dict-cat-pill ${state.dictCategory === p.id ? "is-active" : ""}"
          data-dict-cat="${p.id}"
          role="tab"
          aria-selected="${state.dictCategory === p.id}"
        >
          ${ico(p.icon, 15)}
          <span>${escapeHtml(p.title)}</span>
          <span class="dict-cat-count">${p.count}</span>
        </button>
      `
      )
      .join("");

    if (window.innerWidth <= 680) {
      const activePill = pillContainer.querySelector(".dict-cat-pill.is-active");
      if (activePill && activePill.scrollIntoView) {
        activePill.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }

    // Streamlined Hero Title & Description
    const titleEl = document.getElementById("dict-cat-title");
    const descEl = document.getElementById("dict-cat-desc");

    if (state.dictCategory === "all") {
      titleEl.textContent = "Semua Kosakata & Percakapan Sehari-hari";
      descEl.textContent =
        "Jelajahi seluruh kosakata harian, belanja minimarket (Konbini), salam, restoran, stasiun, angka, dan situasi darurat.";
    } else if (state.dictCategory === "favorites") {
      titleEl.textContent = "Daftar Favorit Saya";
      descEl.textContent =
        "Kosakata atau kalimat pilihan yang kamu tandai dengan ikon bintang untuk latihan ulang cepat.";
    } else {
      const cat = DICT.CATEGORIES.find((c) => c.id === state.dictCategory) || DICT.CATEGORIES[0];
      titleEl.textContent = `${cat.title} · ${cat.jpTitle}`;
      descEl.textContent = cat.description;
    }

    // Type filter sync
    document.querySelectorAll("[data-dict-type]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.dictType === state.dictTypeFilter);
    });

    // Entries Grid
    const entries = getFilteredDictEntries();
    const grid = document.getElementById("dict-entries-grid");
    grid.classList.toggle("hide-romaji", state.hideDictRomaji);
    grid.classList.toggle("hide-meaning", state.hideDictMeaning);

    if (!entries.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <strong>Tidak ada entri yang cocok.</strong>
          <p class="muted-note">${
            state.dictCategory === "favorites"
              ? "Belum ada favorit tersimpan. Klik ikon bintang pada kartu kamus mana saja untuk menyimpannya di sini."
              : "Coba ubah filter tipe ke 'Semua' atau periksa kembali kata kunci pencarian."
          }</p>
        </div>
      `;
      return;
    }

    const typeLabels = {
      word: { label: "KATA", cls: "dict-type-word" },
      phrase: { label: "KALIMAT", cls: "dict-type-phrase" },
      cashier: { label: "KASIR", cls: "dict-type-cashier" },
    };

    grid.innerHTML = entries
      .map((item) => {
        const meta = typeLabels[item.type] || typeLabels.word;
        const isFav = state.dictFavorites.has(item.id);
        const kanjiHtml = item.kanji
          ? `<span class="dict-kanji-pill jp-text" title="Penulisan Kanji">${escapeHtml(item.kanji)}</span>`
          : "";
        const noteHtml = item.note
          ? `<p class="dict-note">${ico("bulb", 13)}<span>${escapeHtml(item.note)}</span></p>`
          : "";

        const speakPayload = item.kanji ? item.kanji.split("・")[0] : item.kana;

        return `
          <article class="dict-card" data-entry-type="${item.type}" data-speak="${escapeHtml(speakPayload)}" tabindex="0">
            <div>
              <div class="dict-card-head">
                <div class="dict-card-badges">
                  <span class="dict-type-pill ${meta.cls}">${meta.label}</span>
                  ${kanjiHtml}
                </div>
                <div class="dict-card-tools">
                  <button
                    type="button"
                    class="icon-square-btn"
                    data-dict-audio="${escapeHtml(speakPayload)}"
                    data-dict-rate="0.92"
                    title="Dengar pengucapan normal"
                    aria-label="Dengar ${escapeHtml(item.romaji)}"
                  >${ico("volume", 15)}</button>
                  <button
                    type="button"
                    class="icon-square-btn"
                    data-dict-audio="${escapeHtml(speakPayload)}"
                    data-dict-rate="0.65"
                    title="Dengar pengucapan pelan"
                    aria-label="Dengar pelan ${escapeHtml(item.romaji)}"
                  >${ico("slow", 15)}</button>
                  <button
                    type="button"
                    class="icon-square-btn ${isFav ? "is-fav" : ""}"
                    data-dict-fav="${item.id}"
                    title="${isFav ? "Hapus dari Favorit" : "Simpan ke Favorit"}"
                    aria-pressed="${isFav}"
                  >${ico(isFav ? "star-filled" : "star", 15)}</button>
                </div>
              </div>
              <div class="dict-kana jp-text">${escapeHtml(item.kana)}</div>
            </div>
            <div class="dict-body">
              <span class="dict-meaning">${escapeHtml(item.meaning)}</span>
              <span class="dict-romaji">${escapeHtml(item.romaji)}</span>
              ${noteHtml}
            </div>
          </article>
        `;
      })
      .join("");
  }

  // =========================================================================
  // VIEW 4: KUIS LATIHAN (5 MODES: HIRAGANA, KATAKANA, BOTH & DICTIONARY)
  // =========================================================================
  function getQuizPool() {
    if (state.quizType === "dict-meaning") {
      return DICT.ALL_ENTRIES.filter((e) => state.quizDictCats.has(e.categoryId));
    }

    const scriptKeys = state.quizScript === "both" ? ["hiragana", "katakana"] : [state.quizScript];

    if (state.quizType === "read-word") {
      const words = [];
      scriptKeys.forEach((sk) => {
        WORDS_BY_SCRIPT[sk].forEach((w) => {
          if (w.requiredRows.every((id) => state.quizSelectedRows.has(id))) {
            words.push(w);
          }
        });
      });
      return words;
    }

    const items = [];
    scriptKeys.forEach((sk) => {
      SCRIPTS[sk].ROWS.forEach((row) => {
        if (!state.quizSelectedRows.has(row.id)) return;
        row.chars.forEach((c) => {
          if (!c.skipInSingleCharQuiz) {
            items.push({ ...c, script: sk, rowId: row.id, rowTitle: row.title });
          }
        });
      });
    });
    return items;
  }

  function renderQuizSetup() {
    document.getElementById("quiz-setup-panel").hidden = false;
    document.getElementById("quiz-active-panel").hidden = true;
    document.getElementById("quiz-result-panel").hidden = true;

    const isDictQuiz = state.quizType === "dict-meaning";
    document.getElementById("quiz-kana-scope-block").hidden = isDictQuiz;
    document.getElementById("quiz-dict-scope-block").hidden = !isDictQuiz;

    document.querySelectorAll("[data-quiz-type]").forEach((btn) => {
      btn.classList.toggle("is-selected", btn.dataset.quizType === state.quizType);
    });

    document.querySelectorAll("[data-quiz-script]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.quizScript === state.quizScript);
    });

    document.querySelectorAll("[data-count]").forEach((btn) => {
      btn.classList.toggle("is-active", Number(btn.dataset.count) === state.quizCount);
    });

    const sampleData = state.quizScript === "katakana" ? SCRIPTS.katakana : SCRIPTS.hiragana;
    document.getElementById("quiz-row-chips").innerHTML = sampleData.ROWS.map((row) => {
      const selected = state.quizSelectedRows.has(row.id);
      const badgeKana = row.chars[0] ? row.chars[0].kana : "";
      return `
        <button
          type="button"
          class="row-chip ${selected ? "is-selected" : ""}"
          data-quiz-row="${row.id}"
          aria-pressed="${selected}"
        >
          <span class="chip-jp jp-text">${escapeHtml(badgeKana)}</span>
          <span>${escapeHtml(row.title.replace("Baris ", ""))}</span>
        </button>
      `;
    }).join("");

    document.getElementById("quiz-dict-cat-chips").innerHTML = DICT.CATEGORIES.map((cat) => {
      const selected = state.quizDictCats.has(cat.id);
      return `
        <button
          type="button"
          class="row-chip ${selected ? "is-selected" : ""}"
          data-quiz-dict-cat="${cat.id}"
          aria-pressed="${selected}"
        >
          ${ico(cat.icon, 14)}
          <span>${escapeHtml(cat.title)}</span>
        </button>
      `;
    }).join("");

    const pool = getQuizPool();
    const info = document.getElementById("quiz-pool-info");
    const startBtn = document.getElementById("btn-start-quiz");

    if (pool.length === 0) {
      info.textContent = isDictQuiz
        ? "Pilih minimal 1 kategori kamus di atas."
        : "Pilih minimal 1 baris yang memiliki soal.";
      startBtn.disabled = true;
    } else if (isDictQuiz) {
      info.textContent = `Siap menguji ${pool.length} kosakata/kalimat dari ${state.quizDictCats.size} kategori kamus.`;
      startBtn.disabled = false;
    } else {
      const unit = state.quizType === "read-word" ? "kombinasi kata" : "huruf";
      const scriptLabel =
        state.quizScript === "both"
          ? "Hiragana + Katakana"
          : state.quizScript === "katakana"
          ? "Katakana"
          : "Hiragana";
      info.textContent = `Siap menguji ${pool.length} ${unit} (${scriptLabel}) dari ${state.quizSelectedRows.size} baris.`;
      startBtn.disabled = false;
    }
  }

  function buildQuizQueue(pool, totalCount) {
    if (totalCount === 0) return shuffleArray(pool);
    const queue = [];
    while (queue.length < totalCount) {
      const batch = shuffleArray(pool);
      for (const item of batch) {
        if (queue.length >= totalCount) break;
        if (queue.length > 0 && queue[queue.length - 1].kana === item.kana && batch.length > 1) {
          continue;
        }
        queue.push(item);
      }
      if (pool.length === 1) break;
    }
    return queue;
  }

  // Typed answers are checked while the learner types. A correct answer moves on by itself
  // after a short pause, so the feedback and the meaning can still be read.
  const AUTO_NEXT_DELAY_MS = 2000;
  // An Enter pressed right after the auto-check is the learner's habit, not a request to skip.
  const ENTER_GRACE_MS = 400;
  let quizAutoNextTimer = null;

  function isTypedQuizType(type) {
    return type === "type-kana" || type === "read-word";
  }

  function clearQuizAutoNext() {
    if (quizAutoNextTimer) {
      clearTimeout(quizAutoNextTimer);
      quizAutoNextTimer = null;
    }
    document.getElementById("btn-quiz-next").classList.remove("is-auto-next");
  }

  // A short word that uses this kana, preferably from the kana's own row.
  function findExampleWord(item) {
    const words = WORDS_BY_SCRIPT[item.script || state.script] || [];
    const matches = words.filter((w) => w.tokens.includes(item.kana));
    if (!matches.length) return null;
    const sameRow = matches.filter((w) => w.sourceRowId === item.rowId);
    const pool = sameRow.length ? sameRow : matches;
    return pool.reduce((best, w) => (w.kana.length < best.kana.length ? w : best), pool[0]);
  }

  // Each line is { label, text }. Built with DOM nodes so data text is never parsed as HTML.
  function setFeedbackDetail(lines) {
    const detail = document.getElementById("feedback-detail");
    detail.replaceChildren(
      ...lines
        .filter((line) => line.text)
        .map((line) => {
          const row = document.createElement("span");
          row.className = "feedback-line";
          const label = document.createElement("span");
          label.className = "feedback-label";
          label.textContent = line.label;
          const text = document.createElement("span");
          text.textContent = line.text;
          if (line.jp) text.className = "jp-text";
          row.append(label, text);
          return row;
        })
    );
  }

  function startQuiz(customPool = null) {
    clearQuizAutoNext();
    const pool = customPool || getQuizPool();
    if (!pool.length) {
      showToast("Tidak ada soal di cakupan yang dipilih.");
      return;
    }

    const total = customPool ? customPool.length : state.quizCount;
    state.quizSession = {
      type: state.quizType,
      pool,
      queue: buildQuizQueue(pool, total),
      total,
      index: 0,
      answered: 0,
      score: 0,
      streak: 0,
      bestStreak: 0,
      mistakes: new Map(),
      locked: false,
      currentItem: null,
      currentChoices: [],
    };

    document.getElementById("quiz-setup-panel").hidden = true;
    document.getElementById("quiz-result-panel").hidden = true;
    document.getElementById("quiz-active-panel").hidden = false;

    renderQuizQuestion();
  }

  function getDistractors(currentItem, pool, field, isDict = false) {
    const usedValues = new Set([currentItem[field]]);
    const candidates = shuffleArray(pool).filter((item) => item.kana !== currentItem.kana);

    let fallbackAll = [];
    if (isDict) {
      fallbackAll = DICT.ALL_ENTRIES;
    } else {
      const targetScript = currentItem.script || state.script;
      SCRIPTS[targetScript].ROWS.forEach((r) => {
        r.chars.forEach((c) => {
          if (!c.skipInSingleCharQuiz) fallbackAll.push(c);
        });
      });
    }

    const chosen = [currentItem];
    for (const src of [candidates, shuffleArray(fallbackAll)]) {
      for (const item of src) {
        if (chosen.length >= 4) break;
        if (!usedValues.has(item[field])) {
          usedValues.add(item[field]);
          chosen.push(item);
        }
      }
      if (chosen.length >= 4) break;
    }
    return shuffleArray(chosen);
  }

  function renderQuizQuestion() {
    const s = state.quizSession;
    if (!s) return;

    if (s.total > 0 && s.index >= s.queue.length) {
      finishQuiz();
      return;
    }
    if (s.total === 0 && s.index >= s.queue.length) {
      s.queue.push(...shuffleArray(s.pool));
    }

    clearQuizAutoNext();
    const item = s.queue[s.index];
    s.currentItem = item;
    s.locked = false;
    s.autoCheckedAt = 0;

    const progLabel = document.getElementById("quiz-progress-label");
    progLabel.textContent = s.total > 0 ? `Soal ${s.index + 1} / ${s.total}` : `Soal #${s.index + 1} (Endless)`;
    document.getElementById("quiz-score-val").textContent = s.score;
    document.getElementById("quiz-streak-val").textContent = s.streak;
    const pct = s.total > 0 ? Math.round((s.index / s.total) * 100) : 100;
    document.getElementById("quiz-progress-fill").style.width = `${pct}%`;

    const tagEl = document.getElementById("quiz-q-tag");
    const promptEl = document.getElementById("quiz-prompt-display");
    const subPromptEl = document.getElementById("quiz-subprompt");
    const hintBox = document.getElementById("quiz-hint-box");
    const choicesGrid = document.getElementById("quiz-choices-grid");
    const typeForm = document.getElementById("quiz-type-form");
    const typeInput = document.getElementById("quiz-type-input");
    const feedback = document.getElementById("quiz-feedback");

    hintBox.hidden = true;
    feedback.hidden = true;
    subPromptEl.hidden = true;
    promptEl.className = "quiz-prompt jp-text";
    typeInput.classList.remove("is-correct", "is-wrong");

    if (s.type === "kana-to-romaji") {
      tagEl.textContent = item.script === "katakana" ? "KATAKANA → ROMAJI" : "HIRAGANA → ROMAJI";
      promptEl.textContent = item.kana;
      choicesGrid.hidden = false;
      typeForm.hidden = true;

      s.currentChoices = getDistractors(item, s.pool, "romaji");
      choicesGrid.innerHTML = s.currentChoices
        .map(
          (ch, idx) => `
          <button type="button" class="quiz-choice-btn" data-choice-idx="${idx}">
            <span class="choice-key">${idx + 1}</span>
            <span>${escapeHtml(ch.displayRomaji || ch.romaji)}</span>
          </button>
        `
        )
        .join("");
    } else if (s.type === "romaji-to-kana") {
      const targetLabel = item.script === "katakana" ? "KATAKANA" : "HIRAGANA";
      tagEl.textContent = `PILIH ${targetLabel}`;
      promptEl.className = "quiz-prompt is-romaji";
      promptEl.textContent = item.displayRomaji || item.romaji;
      choicesGrid.hidden = false;
      typeForm.hidden = true;

      const sameScriptPool = s.pool.filter((p) => p.script === item.script);
      s.currentChoices = getDistractors(item, sameScriptPool, "kana");
      choicesGrid.innerHTML = s.currentChoices
        .map(
          (ch, idx) => `
          <button type="button" class="quiz-choice-btn jp-text" data-choice-idx="${idx}">
            <span class="choice-key">${idx + 1}</span>
            <span>${escapeHtml(ch.kana)}</span>
          </button>
        `
        )
        .join("");
    } else if (s.type === "dict-meaning") {
      tagEl.textContent = `KAMUS · ${item.categoryTitle.toUpperCase()}`;
      promptEl.className =
        item.kana.length > 8 ? "quiz-prompt jp-text is-phrase" : "quiz-prompt jp-text is-word";
      promptEl.textContent = item.kana;
      if (item.kanji) {
        subPromptEl.hidden = false;
        subPromptEl.textContent = `Kanji: ${item.kanji}`;
      }
      choicesGrid.hidden = false;
      typeForm.hidden = true;

      s.currentChoices = getDistractors(item, s.pool, "meaning", true);
      choicesGrid.innerHTML = s.currentChoices
        .map(
          (ch, idx) => `
          <button type="button" class="quiz-choice-btn is-meaning-choice" data-choice-idx="${idx}">
            <span class="choice-key">${idx + 1}</span>
            <span>${escapeHtml(ch.meaning)}</span>
          </button>
        `
        )
        .join("");
    } else if (s.type === "type-kana") {
      tagEl.textContent = item.script === "katakana" ? "KETIK ROMAJI (KATAKANA)" : "KETIK ROMAJI (HIRAGANA)";
      promptEl.textContent = item.kana;
      choicesGrid.hidden = true;
      typeForm.hidden = false;
      typeInput.value = "";
      typeInput.disabled = false;
      typeInput.placeholder = "Contoh: ka, shi, tsu...";
      setTimeout(() => typeInput.focus(), 20);
    } else if (s.type === "read-word") {
      tagEl.textContent = "BACA KOMBINASI KATA";
      promptEl.className = "quiz-prompt jp-text is-word";
      promptEl.textContent = item.kana;
      // The meaning stays hidden until the answer is checked, so it cannot give the reading away.
      choicesGrid.hidden = true;
      typeForm.hidden = false;
      typeInput.value = "";
      typeInput.disabled = false;
      typeInput.placeholder = "Ketik romaji + Enter...";
      setTimeout(() => typeInput.focus(), 20);
    }
  }

  function normalizeRomaji(str) {
    return str
      .toLowerCase()
      .trim()
      .replace(/[\s'-]+/g, "")
      .replace(/si/g, "shi")
      .replace(/ti/g, "chi")
      .replace(/tu/g, "tsu")
      .replace(/hu/g, "fu")
      .replace(/zi/g, "ji")
      .replace(/jya/g, "ja")
      .replace(/jyu/g, "ju")
      .replace(/jyo/g, "jo")
      .replace(/zya/g, "ja")
      .replace(/zyu/g, "ju")
      .replace(/zyo/g, "jo")
      .replace(/sya/g, "sha")
      .replace(/syu/g, "shu")
      .replace(/syo/g, "sho")
      .replace(/tya/g, "cha")
      .replace(/tyu/g, "chu")
      .replace(/tyo/g, "cho");
  }

  function collapseLongVowels(str) {
    return str
      .replace(/aa/g, "a")
      .replace(/ii/g, "i")
      .replace(/uu/g, "u")
      .replace(/ee/g, "e")
      .replace(/oo/g, "o")
      .replace(/ou/g, "o");
  }

  function checkTypedAnswer(rawInput, item, type) {
    const cleaned = rawInput.toLowerCase().trim();
    if (!cleaned) return false;

    if (type === "type-kana") {
      const accepts = item.accept || [item.romaji];
      return accepts.includes(cleaned);
    }

    const normInput = normalizeRomaji(cleaned);
    const normExpected = normalizeRomaji(item.romaji);
    if (normInput === normExpected) return true;

    if (item.script === "katakana" && collapseLongVowels(normInput) === collapseLongVowels(normExpected)) {
      return true;
    }

    if (item.kana === "こんにちは" && (normInput === "konnichiwa" || normInput === "konnichiha")) return true;
    if (item.kana === "ほんをよむ" && (normInput === "honoyomu" || normInput === "honwoyomu")) return true;
    return false;
  }

  function submitChoiceAnswer(choiceIndex) {
    const s = state.quizSession;
    if (!s || s.locked) return;
    const chosen = s.currentChoices[choiceIndex];
    if (!chosen) return;

    const matchKey = s.type === "kana-to-romaji" ? "romaji" : s.type === "dict-meaning" ? "meaning" : "kana";
    const isCorrect = chosen[matchKey] === s.currentItem[matchKey];

    const buttons = document.querySelectorAll("#quiz-choices-grid .quiz-choice-btn");
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      const opt = s.currentChoices[idx];
      if (opt[matchKey] === s.currentItem[matchKey]) btn.classList.add("is-correct");
      else if (idx === choiceIndex && !isCorrect) btn.classList.add("is-wrong");
    });

    finalizeQuestionResult(isCorrect);
  }

  function submitTypedAnswer() {
    const s = state.quizSession;
    if (!s || s.locked) return;
    const inputEl = document.getElementById("quiz-type-input");
    const val = inputEl.value.trim();
    if (!val) return;

    inputEl.disabled = true;
    const isCorrect = checkTypedAnswer(val, s.currentItem, s.type);
    inputEl.classList.add(isCorrect ? "is-correct" : "is-wrong");
    finalizeQuestionResult(isCorrect);
  }

  // Called on every keystroke. Only a correct answer is accepted here; a wrong one waits for Enter.
  function autoCheckTypedAnswer(e) {
    const s = state.quizSession;
    if (!s || s.locked || !isTypedQuizType(s.type) || e.isComposing) return;
    if (!checkTypedAnswer(e.target.value, s.currentItem, s.type)) return;
    s.autoCheckedAt = Date.now();
    submitTypedAnswer();
  }

  function finalizeQuestionResult(isCorrect) {
    const s = state.quizSession;
    s.locked = true;
    s.answered++;

    if (isCorrect) {
      s.score++;
      s.streak++;
      if (s.streak > s.bestStreak) s.bestStreak = s.streak;
    } else {
      s.streak = 0;
      s.mistakes.set(s.currentItem.kana, s.currentItem);
    }

    document.getElementById("quiz-score-val").textContent = s.score;
    document.getElementById("quiz-streak-val").textContent = s.streak;

    speakJapanese(s.currentItem.kanji || s.currentItem.kana, { rate: 0.92, silentFail: true });

    const fb = document.getElementById("quiz-feedback");
    const title = document.getElementById("feedback-title");
    const detail = document.getElementById("feedback-detail");

    fb.hidden = false;
    fb.classList.toggle("is-correct", isCorrect);
    fb.classList.toggle("is-wrong", !isCorrect);

    const item = s.currentItem;
    const expectedLabel = item.displayRomaji || item.romaji;

    if (s.type === "dict-meaning") {
      title.textContent = isCorrect ? "Benar!" : "Belum tepat";
      setFeedbackDetail([
        { label: "Arti", text: item.meaning },
        { label: "Dibaca", text: `${item.kana} (${item.romaji})`, jp: true },
        { label: "Catatan", text: item.note },
      ]);
    } else if (s.type === "read-word") {
      title.textContent = isCorrect ? "Benar!" : `Belum tepat — dibaca "${expectedLabel}"`;
      setFeedbackDetail([
        { label: "Arti", text: item.meaning },
        { label: "Dibaca", text: `${item.kana} (${expectedLabel})`, jp: true },
      ]);
    } else {
      title.textContent = isCorrect ? "Benar!" : `Belum tepat — ${item.kana} dibaca "${expectedLabel}"`;
      const example = findExampleWord(item);
      setFeedbackDetail([
        {
          label: "Contoh",
          text: example ? `${example.kana} (${example.romaji}) = ${example.meaning}` : "",
          jp: true,
        },
        { label: "Ingat", text: item.mnemonic || item.pronunciation || "" },
      ]);
    }

    const isLast = s.total > 0 && s.index + 1 >= s.total;
    document.getElementById("quiz-next-label").textContent = isLast ? "Lihat Hasil" : "Lanjut (Enter)";
    const nextBtn = document.getElementById("btn-quiz-next");
    nextBtn.focus();

    if (isCorrect && isTypedQuizType(s.type)) {
      nextBtn.style.setProperty("--auto-next-ms", `${AUTO_NEXT_DELAY_MS}ms`);
      nextBtn.classList.add("is-auto-next");
      quizAutoNextTimer = setTimeout(() => {
        quizAutoNextTimer = null;
        nextQuizQuestion();
      }, AUTO_NEXT_DELAY_MS);
    }
  }

  function nextQuizQuestion() {
    const s = state.quizSession;
    if (!s || !s.locked) return;
    clearQuizAutoNext();
    s.index++;
    renderQuizQuestion();
  }

  function finishQuiz() {
    const s = state.quizSession;
    if (!s) return;
    clearQuizAutoNext();

    document.getElementById("quiz-active-panel").hidden = true;
    document.getElementById("quiz-result-panel").hidden = false;

    const totalAnswered = Math.max(1, s.answered);
    const accuracy = Math.round((s.score / totalAnswered) * 100);

    document.getElementById("result-accuracy").textContent = `${accuracy}%`;
    document.getElementById("result-score").textContent = `${s.score}/${s.answered}`;
    document.getElementById("result-streak").textContent = s.bestStreak;

    const headline = document.getElementById("result-headline");
    if (accuracy === 100) headline.textContent = "Sempurna! Hafalanmu Tajam Banget!";
    else if (accuracy >= 80) headline.textContent = "Mantap! Progresmu Sangat Bagus!";
    else if (accuracy >= 60) headline.textContent = "Cukup Baik — Sedikit Latihan Lagi!";
    else headline.textContent = "Bagus untuk Pemanasan! Ayo Ulangi Lagi!";

    const mistakesArr = Array.from(s.mistakes.values());
    const mistakesWrap = document.getElementById("result-mistakes-wrap");
    const retryMistakesBtn = document.getElementById("btn-quiz-retry-mistakes");

    if (mistakesArr.length > 0) {
      mistakesWrap.hidden = false;
      retryMistakesBtn.hidden = false;
      document.getElementById("result-mistakes-list").innerHTML = mistakesArr
        .map(
          (m) => `
          <span class="mistake-pill">
            <strong class="jp-text">${escapeHtml(m.kana)}</strong>
            <span>${escapeHtml(m.displayRomaji || m.romaji)}${m.meaning ? ` · ${escapeHtml(m.meaning)}` : ""}</span>
          </span>
        `
        )
        .join("");
    } else {
      mistakesWrap.hidden = true;
      retryMistakesBtn.hidden = true;
    }
  }

  // =========================================================================
  // VIEW 5: TABEL LENGKAP GOJŪON (WITH VOWEL HEADERS)
  // =========================================================================
  function renderMatrixSection(containerId, columns) {
    const data = getData();
    const masteredSet = getMasteredSet();
    const container = document.getElementById(containerId);

    const vowelHeader = `
      <div class="matrix-row matrix-vowel-row" aria-hidden="true">
        <div class="matrix-row-head">·</div>
        <div class="matrix-vowel-head">A</div>
        <div class="matrix-vowel-head">I</div>
        <div class="matrix-vowel-head">U</div>
        <div class="matrix-vowel-head">E</div>
        <div class="matrix-vowel-head">O</div>
      </div>
    `;

    const rowsHtml = columns
      .map((col) => {
        const isRowMastered = masteredSet.has(col.rowId);
        const cellsHtml = col.cells
          .map((kana) => {
            if (!kana) return `<div class="matrix-empty" aria-hidden="true"></div>`;
            const info = data.CHAR_MAP[kana];
            const romaji = info ? info.displayRomaji || info.romaji : "";
            return `
              <button
                type="button"
                class="matrix-cell ${isRowMastered ? "is-mastered" : ""}"
                data-chart-kana="${escapeHtml(kana)}"
                data-chart-row="${escapeHtml(col.rowId)}"
              >
                <span class="matrix-kana jp-text">${escapeHtml(kana)}</span>
                <span class="matrix-romaji">${escapeHtml(romaji)}</span>
              </button>
            `;
          })
          .join("");
        return `
          <div class="matrix-row">
            <div class="matrix-row-head jp-text">${escapeHtml(col.label)}</div>
            ${cellsHtml}
          </div>
        `;
      })
      .join("");

    container.innerHTML = vowelHeader + rowsHtml;
  }

  function renderChartView() {
    const data = getData();
    const masteredSet = getMasteredSet();
    const isKata = state.script === "katakana";

    document.getElementById("chart-script-badge").textContent = isKata ? "KATAKANA" : "HIRAGANA";
    document.getElementById("chart-page-title").textContent = isKata
      ? "Peta Lengkap Katakana"
      : "Peta Lengkap Hiragana";
    document.getElementById("chart-sec1-title").textContent = isKata
      ? "Katakana Dasar (Gojūon · 46 Huruf)"
      : "Hiragana Dasar (Gojūon · 46 Huruf)";
    document.getElementById("chart-sec3-title").textContent = isKata
      ? "Kombinasi Bunyi (Yōon & Bunyi Asing · 36 Kombinasi)"
      : "Kombinasi Bunyi (Yōon · 33 Kombinasi)";

    const chartView = document.getElementById("view-chart");
    chartView.classList.toggle("hide-romaji", state.hideChartRomaji);

    renderMatrixSection("chart-basic-grid", data.CHART_BASIC_COLUMNS);
    renderMatrixSection("chart-dakuten-grid", data.CHART_DAKUTEN_COLUMNS);

    const yoonContainer = document.getElementById("chart-yoon-grid");
    yoonContainer.innerHTML = data.CHART_YOON_FULL.map((group) => {
      const cells = group.cells
        .map((item) => {
          const info = data.CHAR_MAP[item.k];
          const targetRow = info ? info.rowId : "yoon_more";
          const isMastered = masteredSet.has(targetRow);
          return `
            <button
              type="button"
              class="matrix-cell ${isMastered ? "is-mastered" : ""}"
              data-chart-kana="${escapeHtml(item.k)}"
              data-chart-romaji="${escapeHtml(item.r)}"
              data-chart-row="${escapeHtml(targetRow)}"
            >
              <span class="matrix-kana jp-text" style="font-size:1.36rem;">${escapeHtml(item.k)}</span>
              <span class="matrix-romaji">${escapeHtml(item.r)}</span>
            </button>
          `;
        })
        .join("");
      return `<div class="yoon-group-row">${cells}</div>`;
    }).join("");
  }

  function openChartModal(kana, fallbackRomaji, rowId) {
    speakJapanese(kana, { rate: 0.9, silentFail: true });
    const data = getData();
    const info = data.CHAR_MAP[kana];
    const row = data.ROWS.find((r) => r.id === (info ? info.rowId : rowId)) || data.ROWS[0];

    state.modalRowId = row.id;
    document.getElementById("modal-kana").textContent = kana;
    document.getElementById("modal-romaji").textContent = info
      ? info.displayRomaji || info.romaji
      : fallbackRomaji || "";
    document.getElementById("modal-row-tag").textContent = `${row.title} · ${row.jpTitle}`;
    document.getElementById("modal-pronunciation").textContent = info
      ? info.pronunciation
      : `Gabungan cepat huruf dasar dengan huruf kecil ${kana[1] || ""} dalam satu ketukan.`;
    document.getElementById("modal-mnemonic").textContent = info
      ? info.mnemonic
      : `${kana[0] || ""} + ${kana[1] || ""} kecil → dibaca "${fallbackRomaji || ""}".`;

    const otherScript = state.script === "hiragana" ? "katakana" : "hiragana";
    const twin = info?.pair || convertKanaTwin(kana, otherScript);
    const pairChip = document.getElementById("modal-pair-chip");
    if (twin) {
      pairChip.hidden = false;
      document.getElementById("modal-pair-char").textContent = twin;
    } else {
      pairChip.hidden = true;
    }

    document.getElementById("chart-modal").hidden = false;
  }

  function closeChartModal() {
    document.getElementById("chart-modal").hidden = true;
  }

  // =========================================================================
  // EVENT LISTENERS
  // =========================================================================
  function bindEvents() {
    document.getElementById("brand-home").addEventListener("click", () => switchView("learn"));
    document.querySelectorAll(".nav-btn, .mnav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    document.querySelectorAll(".script-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchScript(btn.dataset.script));
    });

    document.getElementById("toggle-voice-btn").addEventListener("click", () => {
      state.voiceMode = state.voiceMode === "natural" ? "browser" : "natural";
      applyVoiceMode();
      saveState();
      showToast(
        state.voiceMode === "natural"
          ? "Mode Suara: Natural Neural Jepang"
          : "Mode Suara: Browser (Offline)"
      );
      speakJapanese(getActiveChar().kana, { rate: 0.92, silentFail: true });
    });

    document.getElementById("toggle-mute-btn").addEventListener("click", toggleMute);
    document.getElementById("toggle-theme-btn").addEventListener("click", toggleTheme);

    document.getElementById("toggle-font-btn").addEventListener("click", () => {
      state.kanaFont = state.kanaFont === "print" ? "hand" : "print";
      applyFontMode();
      saveState();
      showToast(
        state.kanaFont === "hand"
          ? "Mode Font: Gaya Tulisan Tangan (Klee One)"
          : "Mode Font: Gaya Cetak Standar (Noto Sans JP)"
      );
    });

    // ---- VIEW 1: LEARN ----
    document.getElementById("row-nav-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-row-id]");
      if (!btn) return;
      stopSpeakingRow();
      setActiveRowId(btn.dataset.rowId);
      state.selectedCharIndex = 0;
      saveState();
      renderLearnView();
    });

    document.getElementById("char-cards-grid").addEventListener("click", (e) => {
      const card = e.target.closest("[data-char-index]");
      if (!card) return;
      stopSpeakingRow();
      const idx = Number(card.dataset.charIndex);
      state.selectedCharIndex = idx;

      document.querySelectorAll("#char-cards-grid .char-card").forEach((el, i) => {
        const isSel = i === idx;
        el.classList.toggle("is-selected", isSel);
        el.setAttribute("aria-selected", String(isSel));
        if (isSel && state.hideCharRomaji) el.classList.toggle("is-revealed");
      });

      const ch = getActiveChar();
      renderCharInspector();
      speakJapanese(ch.kana);
    });

    document.getElementById("toggle-hide-char-romaji").addEventListener("change", (e) => {
      state.hideCharRomaji = e.target.checked;
      const grid = document.getElementById("char-cards-grid");
      grid.classList.toggle("hide-romaji", state.hideCharRomaji);
      if (!state.hideCharRomaji) {
        grid.querySelectorAll(".is-revealed").forEach((el) => el.classList.remove("is-revealed"));
      }
    });

    document.getElementById("btn-speak-row").addEventListener("click", playCurrentRowSequentially);

    document.getElementById("btn-master-row").addEventListener("click", () => {
      const row = getActiveRow();
      const mSet = getMasteredSet();
      if (mSet.has(row.id)) {
        mSet.delete(row.id);
        showToast(`${row.title} ditandai belum dikuasai.`);
      } else {
        mSet.add(row.id);
        showToast(`${row.title} (${row.jpTitle}) ditandai dikuasai!`);
      }
      saveState();
      renderLearnView();
    });

    document.getElementById("btn-quiz-row").addEventListener("click", () => {
      state.quizScript = state.script;
      state.quizSelectedRows = new Set([getActiveRowId()]);
      state.quizType = "kana-to-romaji";
      saveState();
      switchView("quiz");
      startQuiz();
    });

    document.getElementById("btn-speak-char").addEventListener("click", () => {
      speakJapanese(getActiveChar().kana, { rate: 0.92 });
    });
    document.getElementById("btn-speak-slow").addEventListener("click", () => {
      speakJapanese(getActiveChar().kana, { rate: 0.58 });
    });
    document.getElementById("btn-inspect-pair").addEventListener("click", (e) => {
      const targetScript = e.currentTarget.dataset.targetScript;
      const twinKana = e.currentTarget.dataset.twinKana;
      if (!targetScript || !twinKana) return;
      const targetData = getData(targetScript);
      const info = targetData.CHAR_MAP[twinKana];
      state.script = targetScript;
      if (info) {
        state.activeRowByScript[targetScript] = info.rowId;
        const row = targetData.ROWS.find((r) => r.id === info.rowId);
        const idx = row ? row.chars.findIndex((c) => c.kana === twinKana) : 0;
        state.selectedCharIndex = idx >= 0 ? idx : 0;
      } else {
        state.selectedCharIndex = 0;
      }
      saveState();
      applyScriptChrome();
      renderLearnView();
      speakJapanese(twinKana, { rate: 0.9, silentFail: true });
    });

    document.getElementById("btn-clear-canvas").addEventListener("click", clearDrawingCanvas);
    document.getElementById("btn-toggle-guide").addEventListener("click", (e) => {
      state.showCanvasGuide = !state.showCanvasGuide;
      e.currentTarget.innerHTML = `${ico(state.showCanvasGuide ? "eye" : "eye-off", 14)}<span>${
        state.showCanvasGuide ? "Panduan" : "Mati"
      }</span>`;
      e.currentTarget.setAttribute("aria-pressed", String(state.showCanvasGuide));
      document.getElementById("canvas-watermark").classList.toggle("is-hidden", !state.showCanvasGuide);
    });

    document.getElementById("toggle-row-word-romaji").addEventListener("change", (e) => {
      state.hideRowWordRomaji = e.target.checked;
      const g = document.getElementById("row-words-grid");
      g.classList.toggle("hide-romaji", state.hideRowWordRomaji);
      g.querySelectorAll(".is-peeked").forEach((el) => el.classList.remove("is-peeked"));
    });
    document.getElementById("toggle-row-word-meaning").addEventListener("change", (e) => {
      state.hideRowWordMeaning = e.target.checked;
      const g = document.getElementById("row-words-grid");
      g.classList.toggle("hide-meaning", state.hideRowWordMeaning);
      g.querySelectorAll(".is-peeked").forEach((el) => el.classList.remove("is-peeked"));
    });

    const handleWordGridClick = (e) => {
      const audioBtn = e.target.closest("[data-audio-word]");
      if (audioBtn) {
        e.stopPropagation();
        speakJapanese(audioBtn.dataset.audioWord, { rate: 0.9 });
        return;
      }
      const card = e.target.closest(".word-card");
      if (card) {
        card.classList.toggle("is-peeked");
        if (card.dataset.speak) speakJapanese(card.dataset.speak, { rate: 0.9, silentFail: true });
      }
    };
    document.getElementById("row-words-grid").addEventListener("click", handleWordGridClick);
    document.getElementById("lab-words-grid").addEventListener("click", handleWordGridClick);

    document.getElementById("lab-phrases-grid").addEventListener("click", (e) => {
      const audioBtn = e.target.closest("[data-audio-word]");
      if (audioBtn) speakJapanese(audioBtn.dataset.audioWord, { rate: 0.88 });
    });

    document.getElementById("btn-prev-row").addEventListener("click", () => {
      const rows = getData().ROWS;
      const idx = rows.findIndex((r) => r.id === getActiveRowId());
      if (idx > 0) {
        stopSpeakingRow();
        setActiveRowId(rows[idx - 1].id);
        state.selectedCharIndex = 0;
        saveState();
        renderLearnView();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
    document.getElementById("btn-next-row").addEventListener("click", () => {
      const rows = getData().ROWS;
      const idx = rows.findIndex((r) => r.id === getActiveRowId());
      if (idx < rows.length - 1) {
        stopSpeakingRow();
        setActiveRowId(rows[idx + 1].id);
        state.selectedCharIndex = 0;
        saveState();
        renderLearnView();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    // ---- VIEW 2: WORD LAB ----
    document.getElementById("lab-row-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-lab-row]");
      if (!chip) return;
      const id = chip.dataset.labRow;
      const set = getLabSelectedSet();
      if (set.has(id)) set.delete(id);
      else set.add(id);
      saveState();
      renderWordLab();
    });

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.dataset.preset;
        const rows = getData().ROWS;
        if (preset === "a-ka") {
          state.labRowsByScript[state.script] = new Set(["a", "ka"]);
        } else if (preset === "mastered") {
          const m = getMasteredSet();
          if (m.size === 0) {
            showToast("Belum ada baris dikuasai — menampilkan A + KA.");
            state.labRowsByScript[state.script] = new Set(["a", "ka"]);
          } else {
            state.labRowsByScript[state.script] = new Set(m);
          }
        } else if (preset === "basic") {
          state.labRowsByScript[state.script] = new Set(rows.filter((r) => r.group === "basic").map((r) => r.id));
        } else if (preset === "all") {
          state.labRowsByScript[state.script] = new Set(rows.map((r) => r.id));
        }
        saveState();
        renderWordLab();
      });
    });

    document.querySelectorAll("[data-lab-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.labTab = btn.dataset.labTab;
        renderWordLab();
      });
    });

    document.getElementById("lab-search-input").addEventListener("input", (e) => {
      state.labSearch = e.target.value;
      renderWordLab();
    });

    document.getElementById("toggle-lab-romaji").addEventListener("change", (e) => {
      state.hideLabRomaji = e.target.checked;
      const g = document.getElementById("lab-words-grid");
      g.classList.toggle("hide-romaji", state.hideLabRomaji);
      g.querySelectorAll(".is-peeked").forEach((el) => el.classList.remove("is-peeked"));
    });

    document.getElementById("toggle-lab-meaning").addEventListener("change", (e) => {
      state.hideLabMeaning = e.target.checked;
      const g = document.getElementById("lab-words-grid");
      g.classList.toggle("hide-meaning", state.hideLabMeaning);
      g.querySelectorAll(".is-peeked").forEach((el) => el.classList.remove("is-peeked"));
    });

    document.getElementById("toggle-phrase-romaji").addEventListener("change", (e) => {
      state.hidePhraseRomaji = e.target.checked;
      document.getElementById("lab-phrases-grid").classList.toggle("hide-romaji", state.hidePhraseRomaji);
    });

    document.getElementById("btn-quiz-lab-words").addEventListener("click", () => {
      const words = getFilteredLabWords();
      if (!words.length) {
        showToast("Pilih baris yang memiliki kombinasi kata terlebih dulu.");
        return;
      }
      state.quizScript = state.script;
      state.quizSelectedRows = new Set(getLabSelectedSet());
      state.quizType = "read-word";
      saveState();
      switchView("quiz");
      startQuiz(words);
    });

    const flipFlashcard = () => {
      if (!state.flashcardDeck.length) return;
      state.flashcardRevealed = !state.flashcardRevealed;
      renderFlashcard();
      if (state.flashcardRevealed) {
        speakJapanese(state.flashcardDeck[state.flashcardIndex].kana, { rate: 0.9, silentFail: true });
      }
    };

    document.getElementById("flashcard-box").addEventListener("click", (e) => {
      if (e.target.closest("#btn-fc-audio")) return;
      flipFlashcard();
    });
    document.getElementById("btn-fc-flip").addEventListener("click", flipFlashcard);
    document.getElementById("btn-fc-audio").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!state.flashcardDeck.length) return;
      speakJapanese(state.flashcardDeck[state.flashcardIndex].kana, { rate: 0.9 });
    });
    document.getElementById("btn-fc-prev").addEventListener("click", () => {
      if (!state.flashcardDeck.length) return;
      state.flashcardIndex = (state.flashcardIndex - 1 + state.flashcardDeck.length) % state.flashcardDeck.length;
      state.flashcardRevealed = false;
      renderFlashcard();
    });
    document.getElementById("btn-fc-next").addEventListener("click", () => {
      if (!state.flashcardDeck.length) return;
      state.flashcardIndex = (state.flashcardIndex + 1) % state.flashcardDeck.length;
      state.flashcardRevealed = false;
      renderFlashcard();
    });
    document.getElementById("btn-fc-shuffle").addEventListener("click", () => {
      if (!state.flashcardDeck.length) return;
      state.flashcardDeck = shuffleArray(state.flashcardDeck);
      state.flashcardIndex = 0;
      state.flashcardRevealed = false;
      renderFlashcard();
      showToast("Urutan flashcard diacak!");
    });

    // ---- VIEW 3: KAMUS & SITUASI ----
    document.getElementById("dict-category-pills").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-dict-cat]");
      if (!btn) return;
      state.dictCategory = btn.dataset.dictCat;
      state.dictTypeFilter = "all";
      renderDictView();
    });

    document.getElementById("dict-type-filter").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-dict-type]");
      if (!btn) return;
      state.dictTypeFilter = btn.dataset.dictType;
      renderDictView();
    });

    document.getElementById("dict-search-input").addEventListener("input", (e) => {
      state.dictSearch = e.target.value;
      renderDictView();
    });

    document.getElementById("toggle-dict-romaji").addEventListener("change", (e) => {
      state.hideDictRomaji = e.target.checked;
      const g = document.getElementById("dict-entries-grid");
      g.classList.toggle("hide-romaji", state.hideDictRomaji);
      g.querySelectorAll(".is-peeked").forEach((el) => el.classList.remove("is-peeked"));
    });

    document.getElementById("toggle-dict-meaning").addEventListener("change", (e) => {
      state.hideDictMeaning = e.target.checked;
      const g = document.getElementById("dict-entries-grid");
      g.classList.toggle("hide-meaning", state.hideDictMeaning);
      g.querySelectorAll(".is-peeked").forEach((el) => el.classList.remove("is-peeked"));
    });

    document.getElementById("dict-entries-grid").addEventListener("click", (e) => {
      const audioBtn = e.target.closest("[data-dict-audio]");
      if (audioBtn) {
        e.stopPropagation();
        speakJapanese(audioBtn.dataset.dictAudio, { rate: Number(audioBtn.dataset.dictRate) || 0.9 });
        return;
      }
      const favBtn = e.target.closest("[data-dict-fav]");
      if (favBtn) {
        e.stopPropagation();
        const id = favBtn.dataset.dictFav;
        if (state.dictFavorites.has(id)) {
          state.dictFavorites.delete(id);
          showToast("Dihapus dari Favorit.");
        } else {
          state.dictFavorites.add(id);
          showToast("Disimpan ke Favorit.");
        }
        saveState();
        renderDictView();
        return;
      }
      const card = e.target.closest(".dict-card");
      if (card) {
        card.classList.toggle("is-peeked");
        if (card.dataset.speak) speakJapanese(card.dataset.speak, { rate: 0.9, silentFail: true });
      }
    });

    document.getElementById("btn-quiz-dict-cat").addEventListener("click", () => {
      const entries = getFilteredDictEntries();
      if (entries.length < 2) {
        showToast("Minimal perlu 2 entri untuk memulai kuis kamus.");
        return;
      }
      state.quizType = "dict-meaning";
      if (validDictCatIds.has(state.dictCategory)) {
        state.quizDictCats = new Set([state.dictCategory]);
      } else {
        state.quizDictCats = new Set(DICT.CATEGORIES.map((c) => c.id));
      }
      saveState();
      switchView("quiz");
      startQuiz(entries);
    });

    // ---- VIEW 4: QUIZ ----
    document.getElementById("quiz-type-options").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quiz-type]");
      if (!btn) return;
      state.quizType = btn.dataset.quizType;
      renderQuizSetup();
    });

    document.getElementById("quiz-script-options").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quiz-script]");
      if (!btn) return;
      state.quizScript = btn.dataset.quizScript;
      saveState();
      renderQuizSetup();
    });

    document.getElementById("quiz-count-options").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-count]");
      if (!btn) return;
      state.quizCount = Number(btn.dataset.count);
      renderQuizSetup();
    });

    document.getElementById("quiz-row-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-quiz-row]");
      if (!chip) return;
      const id = chip.dataset.quizRow;
      if (state.quizSelectedRows.has(id)) state.quizSelectedRows.delete(id);
      else state.quizSelectedRows.add(id);
      saveState();
      renderQuizSetup();
    });

    document.getElementById("quiz-dict-cat-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-quiz-dict-cat]");
      if (!chip) return;
      const id = chip.dataset.quizDictCat;
      if (state.quizDictCats.has(id)) state.quizDictCats.delete(id);
      else state.quizDictCats.add(id);
      saveState();
      renderQuizSetup();
    });

    document.querySelectorAll("[data-quiz-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scope = btn.dataset.quizScope;
        if (scope === "active") {
          state.quizSelectedRows = new Set([getActiveRowId()]);
        } else if (scope === "mastered") {
          const m = getMasteredSet(state.quizScript === "katakana" ? "katakana" : "hiragana");
          if (m.size === 0) {
            showToast("Belum ada baris dikuasai — memakai Baris Aktif.");
            state.quizSelectedRows = new Set([getActiveRowId()]);
          } else {
            state.quizSelectedRows = new Set(m);
          }
        } else if (scope === "basic") {
          state.quizSelectedRows = new Set(
            SCRIPTS.hiragana.ROWS.filter((r) => r.group === "basic").map((r) => r.id)
          );
        } else if (scope === "all") {
          state.quizSelectedRows = new Set(SCRIPTS.hiragana.ROWS.map((r) => r.id));
        }
        saveState();
        renderQuizSetup();
      });
    });

    document.getElementById("btn-start-quiz").addEventListener("click", () => startQuiz());

    document.getElementById("btn-exit-quiz").addEventListener("click", () => {
      clearQuizAutoNext();
      if (state.quizSession && state.quizSession.answered > 0) {
        finishQuiz();
      } else {
        state.quizSession = null;
        renderQuizSetup();
      }
    });

    document.getElementById("quiz-choices-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-choice-idx]");
      if (!btn) return;
      submitChoiceAnswer(Number(btn.dataset.choiceIdx));
    });

    document.getElementById("quiz-type-form").addEventListener("submit", (e) => {
      e.preventDefault();
      submitTypedAnswer();
    });

    document.getElementById("quiz-type-input").addEventListener("input", autoCheckTypedAnswer);

    document.getElementById("btn-quiz-next").addEventListener("click", nextQuizQuestion);

    document.getElementById("btn-quiz-audio").addEventListener("click", () => {
      if (!state.quizSession || !state.quizSession.currentItem) return;
      const cur = state.quizSession.currentItem;
      speakJapanese(cur.kanji || cur.kana, { rate: 0.92 });
    });

    document.getElementById("btn-quiz-hint").addEventListener("click", () => {
      if (!state.quizSession || !state.quizSession.currentItem) return;
      const item = state.quizSession.currentItem;
      const box = document.getElementById("quiz-hint-box");
      if (state.quizSession.type === "dict-meaning") {
        box.textContent = `Dibaca: "${item.romaji}"${item.note ? ` · ${item.note}` : ""}`;
      } else if (state.quizSession.type === "read-word") {
        const first = item.romaji.slice(0, Math.min(2, item.romaji.length));
        box.textContent = `Petunjuk: dimulai dengan "${first}..." (${item.tokens.length} suku kata)`;
      } else {
        box.textContent = item.mnemonic || item.pronunciation;
      }
      box.hidden = false;
    });

    document.getElementById("btn-quiz-retry").addEventListener("click", () => startQuiz());
    document.getElementById("btn-quiz-retry-mistakes").addEventListener("click", () => {
      if (!state.quizSession) return;
      const mistakes = Array.from(state.quizSession.mistakes.values());
      if (mistakes.length) startQuiz(mistakes);
    });
    document.getElementById("btn-quiz-back-setup").addEventListener("click", () => {
      state.quizSession = null;
      renderQuizSetup();
    });

    // ---- VIEW 5: CHART ----
    document.getElementById("toggle-chart-romaji").addEventListener("change", (e) => {
      state.hideChartRomaji = e.target.checked;
      document.getElementById("view-chart").classList.toggle("hide-romaji", state.hideChartRomaji);
    });

    document.getElementById("view-chart").addEventListener("click", (e) => {
      const cell = e.target.closest("[data-chart-kana]");
      if (!cell) return;
      openChartModal(cell.dataset.chartKana, cell.dataset.chartRomaji, cell.dataset.chartRow);
    });

    document.getElementById("btn-close-modal").addEventListener("click", closeChartModal);
    document.getElementById("chart-modal").addEventListener("click", (e) => {
      if (e.target.id === "chart-modal") closeChartModal();
    });
    document.getElementById("btn-modal-audio").addEventListener("click", () => {
      const kana = document.getElementById("modal-kana").textContent;
      speakJapanese(kana, { rate: 0.88 });
    });
    document.getElementById("btn-modal-goto-row").addEventListener("click", () => {
      const kana = document.getElementById("modal-kana").textContent;
      const targetRowId = state.modalRowId || "a";
      closeChartModal();
      setActiveRowId(targetRowId);
      const row = getActiveRow();
      const idx = row.chars.findIndex((c) => c.kana === kana);
      state.selectedCharIndex = idx >= 0 ? idx : 0;
      saveState();
      switchView("learn");
    });

    // ---- KEYBOARD SHORTCUTS ----
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.getElementById("chart-modal").hidden) {
        closeChartModal();
        return;
      }

      if (state.view === "words" && state.labTab === "flashcard" && document.activeElement.tagName !== "INPUT") {
        if (e.code === "Space") {
          e.preventDefault();
          flipFlashcard();
        } else if (e.key === "ArrowRight") {
          document.getElementById("btn-fc-next").click();
        } else if (e.key === "ArrowLeft") {
          document.getElementById("btn-fc-prev").click();
        }
        return;
      }

      if (state.view === "quiz" && state.quizSession && !document.getElementById("quiz-active-panel").hidden) {
        const s = state.quizSession;
        if (s.locked && e.key === "Enter") {
          e.preventDefault();
          if (s.autoCheckedAt && Date.now() - s.autoCheckedAt < ENTER_GRACE_MS) return;
          nextQuizQuestion();
          return;
        }
        if (
          !s.locked &&
          (s.type === "kana-to-romaji" || s.type === "romaji-to-kana" || s.type === "dict-meaning")
        ) {
          const num = Number(e.key);
          if (num >= 1 && num <= 4) {
            e.preventDefault();
            submitChoiceAnswer(num - 1);
          }
        }
      }
    });

    window.addEventListener("resize", () => {
      if (state.view === "learn") resizeDrawingCanvas();
    });
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================
  hydrateStaticIcons();
  applyTheme(getCurrentTheme());
  applyScriptChrome();
  applyFontMode();
  applyVoiceMode();
  applyMuteMode();
  bindEvents();
  renderLearnView();
  placeAllNavIndicators({ animate: false });
  watchNavIndicatorSizes();
})();
