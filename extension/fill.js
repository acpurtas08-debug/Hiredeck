// Bewerbungscockpit – Ausfüll-Skript. Wird per chrome.scripting in die Bewerbungsseite (alle Frames) geladen.
// Füllt Felder aus und lädt PDFs hoch. Klickt NIEMALS auf Absenden – das macht der Mensch.
(() => {
  if (window.__bcFill) return;

  // Reihenfolge wichtig: spezifische Muster zuerst
  const RULES = [
    ["email", /e-?mail/],
    ["linkedin", /linked.?in/],
    ["phone", /phone|telefon|mobil|handy|\btel\b|rufnummer/],
    ["first_name", /first.?name|vorname|given.?name|prénom|prenom/],
    ["last_name", /last.?name|nach.?name|surname|family.?name|\bnom\b/],
    ["city", /\bcity\b|\bort\b|stadt|wohnort|town|locality/],
    ["country", /country|\bland\b|nationalit/],
    ["address", /street|stra(ss|ß)e|address|adresse|anschrift/],
    ["full_name", /full.?name|vollständiger.?name|your.?name|ihr.?name|^name$|\bname\b/],
    ["cover_letter_text", /cover.?letter|anschreiben/],
    ["motivation", /motivation|why .*(us|join|apply)|warum|message|nachricht|additional|comments|bemerkung|zusätzlich/],
  ];
  const AUTOCOMPLETE = {
    "given-name": "first_name", "family-name": "last_name", name: "full_name", email: "email", tel: "phone",
    "tel-national": "phone", "street-address": "address", "address-line1": "address", "address-level2": "city",
    country: "country", "country-name": "country",
  };
  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "checkbox", "radio", "password", "search", "range", "color"]);
  const COUNTRY_ALIASES = { germany: ["germany", "deutschland", "allemagne", "de"], switzerland: ["switzerland", "schweiz", "suisse", "ch"], austria: ["austria", "österreich", "at"] };

  let counter = 0;

  function textOf(el) {
    return (el?.innerText || el?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function describe(el) {
    const parts = [el.getAttribute("autocomplete"), el.name, el.id, el.placeholder, el.getAttribute("aria-label")];
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) parts.push(textOf(l));
    }
    const wrap = el.closest("label");
    if (wrap) parts.push(textOf(wrap));
    const lb = el.getAttribute("aria-labelledby");
    if (lb) lb.split(/\s+/).forEach((id) => parts.push(textOf(document.getElementById(id))));
    // Text direkt davor (häufig bei ATS ohne <label>)
    // nur kleine Container – ein Wrapper ums ganze Formular würde jedes Muster treffen
    const container = el.closest("div,fieldset,li,td,p");
    if (container && container.querySelectorAll("input,textarea,select").length <= 1) parts.push(textOf(container).slice(0, 120));
    return parts.filter(Boolean).join(" | ").toLowerCase().slice(0, 300);
  }

  function visible(el) {
    const r = el.getClientRects();
    return r.length > 0 && getComputedStyle(el).visibility !== "hidden";
  }

  function fillable(el) {
    if (el.disabled || el.readOnly) return false;
    if (el.tagName === "INPUT" && SKIP_TYPES.has((el.type || "text").toLowerCase())) return false;
    if (el.type === "file") return true; // File-Inputs sind oft unsichtbar gestylt
    return visible(el);
  }

  function keyFor(el, desc) {
    const ac = (el.getAttribute("autocomplete") || "").toLowerCase();
    if (AUTOCOMPLETE[ac]) return AUTOCOMPLETE[ac];
    if (el.type === "email") return "email";
    if (el.type === "tel") return "phone";
    // Felder über Dritte (Firma, Referenz, Hochschule …) nie mit eigenen Daten füllen
    if (/company|firma|unternehmen|employer|arbeitgeber|school|universit|hochschule|referen|reference|recruiter|salary|gehalt/.test(desc)) return null;
    for (const [key, re] of RULES) {
      if (re.test(desc)) {
        // Freitext nur in mehrzeilige Felder
        if ((key === "motivation" || key === "cover_letter_text") && el.tagName !== "TEXTAREA" && !el.isContentEditable) continue;
        return key;
      }
    }
    if (el.tagName === "TEXTAREA") return null; // unklar -> KI-Zuordnung
    return null;
  }

  function setNative(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    setter ? setter.call(el, value) : (el.value = value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function setSelect(el, value) {
    const v = String(value).toLowerCase();
    const aliases = Object.values(COUNTRY_ALIASES).find((a) => a.includes(v)) || [v];
    const opt = [...el.options].find((o) => {
      const t = `${o.text} ${o.value}`.toLowerCase();
      return aliases.some((a) => t === a || t.includes(a));
    });
    if (!opt) return false;
    el.value = opt.value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function mark(el) {
    el.style.outline = "2px solid #22c55e";
    el.style.outlineOffset = "1px";
    el.style.backgroundColor = "#f0fdf4";
    el.dataset.bcFilled = "1";
  }

  function valueFor(key, pkg) {
    if (key === "motivation") return pkg.motivation;
    if (key === "cover_letter_text") return pkg.cover_letter_text;
    return pkg.fields?.[key];
  }

  function fillEl(el, key, pkg) {
    const value = valueFor(key, pkg);
    if (!value) return false;
    if (el.tagName === "SELECT") {
      if (!setSelect(el, value)) return false;
    } else if (el.isContentEditable) {
      el.innerText = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      setNative(el, value);
    }
    mark(el);
    return true;
  }

  function b64ToFile(f) {
    const bin = atob(f.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], f.name, { type: "application/pdf" });
  }

  function fillFiles(inputs, pkg) {
    let n = 0;
    const used = new Set();
    const pick = (desc, idx) => {
      if (/cover|anschreiben|motivation|letter/.test(desc)) return "letter_pdf";
      if (/\bcv\b|resume|lebenslauf|curriculum/.test(desc)) return "cv_pdf";
      if (/zeugnis|certificate|transcript|diploma|noten|sonstige|other|weitere|additional/.test(desc)) return null;
      // ohne Hinweis: erstes Feld Lebenslauf, zweites Anschreiben, weitere leer lassen
      return idx === 0 ? "cv_pdf" : idx === 1 ? "letter_pdf" : null;
    };
    inputs.forEach((el, idx) => {
      const key = pick(describe(el), idx);
      if (!key || !pkg.uploads?.[key] || used.has(key)) return;
      const dt = new DataTransfer();
      dt.items.add(b64ToFile(pkg.uploads[key]));
      // Mehrfach-Upload-Feld: beide PDFs hinein
      if (el.multiple && key === "cv_pdf" && pkg.uploads.letter_pdf) dt.items.add(b64ToFile(pkg.uploads.letter_pdf));
      el.files = dt.files;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      used.add(key);
      mark(el.closest("label,div") && !visible(el) ? el.closest("label,div") : el);
      n += 1;
    });
    return n;
  }

  function toast(text) {
    if (window.top !== window) return;
    const d = document.createElement("div");
    d.textContent = text;
    Object.assign(d.style, {
      position: "fixed", right: "20px", bottom: "20px", zIndex: 2147483647, maxWidth: "360px",
      background: "#0f172a", color: "#fff", padding: "14px 18px", borderRadius: "12px",
      font: "14px/1.45 system-ui, sans-serif", boxShadow: "0 10px 30px rgba(0,0,0,.3)", borderLeft: "4px solid #22c55e",
    });
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 9000);
  }

  window.__bcFill = (pkg) => {
    const els = [...document.querySelectorAll("input, textarea, select, [contenteditable=true]")].filter(fillable);
    const fileInputs = els.filter((e) => e.type === "file");
    let filled = 0;
    const unmapped = [];
    const usedKeys = new Set();
    for (const el of els) {
      if (el.type === "file" || el.dataset.bcFilled) continue;
      const desc = describe(el);
      const key = keyFor(el, desc);
      // Freitext nur einmal einsetzen (sonst stünde die Motivation auch unter "Bemerkungen")
      const textUsed = usedKeys.has("motivation") || usedKeys.has("cover_letter_text");
      if ((key === "motivation" || key === "cover_letter_text") && textUsed) continue;
      // full_name nur, wenn es keine getrennten Vor-/Nachnamenfelder gibt
      if (key && !(key === "full_name" && usedKeys.has("first_name"))) {
        if (fillEl(el, key, pkg)) {
          filled += 1;
          usedKeys.add(key);
          continue;
        }
      }
      if (!key && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.tagName === "SELECT") && !el.value) {
        el.dataset.bcIdx = String(++counter);
        unmapped.push({ idx: el.dataset.bcIdx, desc, tag: el.tagName.toLowerCase(), type: el.type || "" });
      }
    }
    const files = fillFiles(fileInputs, pkg);
    return { filled, files, unmapped, url: location.href };
  };

  window.__bcFillMapped = (mapping, pkg) => {
    let n = 0;
    for (const [idx, key] of Object.entries(mapping || {})) {
      const el = document.querySelector(`[data-bc-idx="${CSS.escape(idx)}"]`);
      if (el && key && fillEl(el, key, pkg)) n += 1;
    }
    return n;
  };

  window.__bcToast = toast;
})();
