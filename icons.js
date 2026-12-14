/**
 * Limau Kana — Custom Geometric SVG Icon Set
 * Crisp 24x24 viewBox, uniform 2px–2.2px strokes, zero external dependencies.
 */
(function () {
  const PATHS = {
    // Navigation & Sections
    "nav-rows":
      '<rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="12" height="4" rx="1"/>',
    "nav-words":
      '<rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="18" height="7" rx="1"/>',
    "nav-dict":
      '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/><path d="M9 7.5h6M9 11h4"/>',
    "nav-quiz":
      '<path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12z"/>',
    "nav-chart":
      '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',

    // Audio & Study Controls
    "volume":
      '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    "volume-off":
      '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
    "stop":
      '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>',
    "slow":
      '<circle cx="12" cy="13" r="8"/><path d="M12 13 9 10"/><path d="M9.5 2.5h5M12 2.5V5"/>',
    "bolt":
      '<path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12z"/>',
    "check":
      '<path d="M5 12.5 10 17.5 19.5 7"/>',
    "check-circle":
      '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7.5 12.2 10.6 15.3 16.8 9"/>',
    "circle":
      '<rect x="4" y="4" width="16" height="16" rx="3"/>',
    "bulb":
      '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.1 1.4 1.3 2.4h5c.2-1 .6-1.8 1.3-2.4A6 6 0 0 0 12 3z"/>',
    "font":
      '<path d="M4 7V5h16v2M12 5v14M8.5 19h7"/>',
    "eye":
      '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/>',
    "eye-off":
      '<path d="M3 3l18 18"/><path d="M10.6 6.2A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.3 3.9"/><path d="M6.4 6.7A16.5 16.5 0 0 0 2.5 12s3.5 6 9.5 6c1.5 0 2.8-.3 4-.9"/>',
    "eraser":
      '<path d="m7 21-4.3-4.3a2 2 0 0 1 0-2.8l9.2-9.2a2 2 0 0 1 2.8 0l6.6 6.6a2 2 0 0 1 0 2.8L14.4 21H7z"/><path d="m9.5 7.5 7 7M2 21h20"/>',
    "pen":
      '<path d="m16.5 3.5 4 4L8 20H4v-4z"/><path d="m13.5 6.5 4 4"/>',
    "swap":
      '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
    "shuffle":
      '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    "flip":
      '<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>',
    "search":
      '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
    "star":
      '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
    "star-filled":
      '<path fill="currentColor" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
    "arrow-left":
      '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    "arrow-right":
      '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "close":
      '<path d="M6 6l12 12M18 6 6 18"/>',
    "flame":
      '<path d="M12 2.5c2.2 3 5.5 5.4 5.5 10a5.5 5.5 0 1 1-11 0c0-2.1.8-3.8 2-5.2.3 1.4 1.2 2.2 2 2.4-.5-2.6.2-5 1.5-7.2z"/>',
    "keyboard":
      '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M6.5 9.5h.01M10 9.5h.01M13.5 9.5h.01M17 9.5h.01M6.5 13h.01M17 13h.01M9.5 13h5"/>',
    "cards":
      '<rect x="3" y="4" width="8" height="8" rx="1.5"/><rect x="13" y="4" width="8" height="8" rx="1.5"/><rect x="3" y="14" width="8" height="6" rx="1.5"/><rect x="13" y="14" width="8" height="6" rx="1.5"/>',
    "target":
      '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    "layers":
      '<path d="m12 3 9 4.5-9 4.5-9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',

    // Dictionary Categories (Bespoke Minimal Brutalist Icons)
    "cat-all":
      '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    "cat-konbini":
      '<path d="M4 9h16l-1.2 11H5.2z"/><path d="M3 9l1.8-5h14.4L21 9"/><path d="M9 13v3a3 3 0 0 0 6 0v-3"/>',
    "cat-daily":
      '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"/><path d="M8.5 11.5h7M8.5 14.2h4"/>',
    "cat-food":
      '<path d="M3 12h18a8.5 8.5 0 0 1-18 0z"/><path d="M8 20.5h8M14 4l7-1.5M14 7.5l7-.8"/>',
    "cat-transport":
      '<rect x="5" y="3" width="14" height="14" rx="2.5"/><path d="M5 10h14M8.5 13.5h.01M15.5 13.5h.01M7.5 17 5 21M16.5 17 19 21M7 19.5h10"/>',
    "cat-numbers":
      '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    "cat-verbs":
      '<path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    "cat-survival":
      '<path d="M12 3 4.5 6.2v5.3c0 4.6 3.2 8.4 7.5 9.8 4.3-1.4 7.5-5.2 7.5-9.8V6.2z"/><path d="M12 8.5v6M9 11.5h6"/>',
    "cat-intro":
      '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.5a3.4 3.4 0 0 1 6.4 0M14.5 10h4M14.5 13.5h3"/>',
    "cat-shopping":
      '<path d="M15.5 3.5 21 6.5l-2 4-2.5-1.2v11.2h-9V9.3L5 10.5l-2-4 5.5-3a3.5 3.5 0 0 0 7 0z"/>',
    "cat-health":
      '<path d="M5.36 13.7 13.7 5.36a3.5 3.5 0 0 1 4.94 4.94L10.3 18.64a3.5 3.5 0 0 1-4.94-4.94z"/><path d="M9.5 9.5l5 5"/>',
    "cat-weather":
      '<path d="M7 16a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 7a4.5 4.5 0 0 1 0 9z"/><path d="M8 19.5l-1 2M12.5 19.5l-1 2M17 19.5l-1 2"/>',
    "cat-family":
      '<circle cx="9" cy="7.5" r="3"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="17" cy="10" r="2.2"/><path d="M17 14.5a4 4 0 0 1 4 4v1"/>',
  };

  function getIconSvg(name, { size = 18, cls = "" } = {}) {
    const body = PATHS[name] || PATHS["bolt"];
    const classAttr = cls ? `ico ${cls}` : "ico";
    return `<svg class="${classAttr}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  window.KANA_ICONS = {
    get: getIconSvg,
    PATHS,
  };
})();
