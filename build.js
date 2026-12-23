#!/usr/bin/env node
/* =====================================================================
   Tooth Shine — static site builder (no dependencies)
   Usage:  node build.js          → writes the website into ./dist
   ===================================================================== */
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const OUT = path.join(ROOT, "dist");
const biz = require("./config/business.js");
const site = require("./content/site.js");
// Equipment not yet confirmed by the clinic is hidden everywhere (config/business.js → features)
const FEAT = biz.features || {};
const hideTech = Object.keys(FEAT).filter((k) => FEAT[k] === false);
const services = require("./content/services.js")
  .filter((s) => !(s.requires || []).some((k) => hideTech.includes(k)))
  .map((s) => ({ ...s, tech: (s.tech || []).filter((id) => !hideTech.includes(id)) }));
const tech = require("./content/technology.js").filter((x) => !hideTech.includes(x.id));
const articles = require("./content/articles.js").slice().sort((a, b) => (a.date < b.date ? 1 : -1));
const icons = require("./src/icons.js");
const diagrams = require("./src/diagrams.js");
const J = require("./content/journeys.js");
const IP = require("./content/implant-page.js");
const XP = require("./content/extra-pages.js");

const LANGS = ["ar", "en"];
const VERSION = Date.now().toString(36);

/* ---------- helpers ---------- */
const t = (o, l) => (o == null ? "" : typeof o === "string" ? o : o[l] ?? o.ar ?? "");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nl2br = (s) => esc(s).replace(/\n/g, "<br>");
const icon = (name, cls = "") => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const prefix = (l) => (l === "ar" ? "" : "/en");
const P = {
  home: (l) => `${prefix(l)}/`,
  services: (l) => `${prefix(l)}/services/`,
  service: (l, s) => `${prefix(l)}/services/${s}/`,
  branches: (l) => `${prefix(l)}/branches/`,
  branch: (l, id) => `${prefix(l)}/branches/${id}/`,
  articles: (l) => `${prefix(l)}/articles/`,
  article: (l, s) => `${prefix(l)}/articles/${s}/`,
  doctor: (l) => `${prefix(l)}/doctor/`,
  cases: (l) => `${prefix(l)}/cases/`,
  expat: (l) => `${prefix(l)}/dental-implants-egypt/`,
  book: (l) => `${prefix(l)}/book/`,
};
const abs = (p) => biz.siteUrl.replace(/\/$/, "") + p;
const featured = services.filter((s) => s.featured).sort((a, b) => (a.rank || 99) - (b.rank || 99));
const others = services.filter((s) => !s.featured);
const isReady = (b) => !!(b.whatsapp || b.phone);
const anyPending = biz.branches.some((b) => !b.whatsapp || !b.phone || !b.mapsUrl || !t(b.address, "ar") || !t(b.hours, "ar"));

function waText(l, serviceName, branch, greeting) {
  return t(site.whatsappTemplate, l)
    .replace("{greeting}", greeting || t(site.greetings.evening, l))
    .replace("{service}", serviceName)
    .replace("{branch}", t(branch.name, l));
}
function svcName(l, s) {
  if (!s) return t(site.ui.generalInquiry, l);
  const n = t(s.title, l);
  return l === "en" ? n.toLowerCase() : n;
}
function waHref(l, branch, s) {
  if (!branch.whatsapp) return "";
  return `https://wa.me/${branch.whatsapp}?text=${encodeURIComponent(waText(l, svcName(l, s), branch))}`;
}

/* ---------- contact buttons ---------- */
function btnWA(l, b, s, cls = "") {
  const href = waHref(l, b, s);
  const pend = href ? "" : ` data-pending aria-disabled="true"`;
  return `<a class="btn btn-wa ${cls}" href="${href || "#"}" target="_blank" rel="noopener" data-act="wa" data-wa data-branch="${b.id}" data-service="${s ? s.slug : ""}"${pend}>${icon("whatsapp")}<span>${t(site.ui.whatsapp, l)}</span></a>`;
}
function btnCall(l, b, cls = "") {
  const pend = b.phone ? "" : ` data-pending aria-disabled="true"`;
  return `<a class="btn btn-line ${cls}" data-act="call" href="${b.phone ? "tel:+" + b.phone : "#"}"${pend}>${icon("phone")}<span>${t(site.ui.call, l)}</span></a>`;
}
function btnMap(l, b, cls = "") {
  const pend = b.mapsUrl ? "" : ` data-pending aria-disabled="true"`;
  return `<a class="btn btn-ghost ${cls}" data-act="map" href="${b.mapsUrl || "#"}" target="_blank" rel="noopener"${pend}>${icon("pin")}<span>${t(site.ui.directions, l)}</span></a>`;
}
function btnSheet(l, label, s, cls = "btn-primary", mode = "") {
  return `<a class="btn ${cls}" href="${P.branches(l)}" data-sheet${mode ? ` data-mode="${mode}"` : ""} data-service="${s ? s.slug : ""}">${icon("whatsapp")}<span>${label}</span></a>`;
}

/* ---------- photo slot ---------- */
function photo(src, alt, cls, fallbackIcon, label) {
  if (src) {
    return `<figure class="photo ${cls}"><img src="/${src.replace(/^\//, "")}" alt="${esc(alt)}" loading="lazy" decoding="async"></figure>`;
  }
  return `<figure class="photo photo--empty ${cls}" aria-hidden="true">${icon(fallbackIcon || "sparkle", "photo-ic")}${label ? `<span class="photo-label">${esc(label)}</span>` : ""}</figure>`;
}

/* ---------- wordmark ---------- */
function wordmark(l, light = false) {
  if (biz.brand.logo) {
    return `<img class="logo-img" src="/${biz.brand.logo}" alt="${esc(t(biz.brand.name, l))}" width="160" height="48">`;
  }
  const main = l === "ar" ? "شاين" : "Tooth Shine";
  const sub = l === "ar" ? "مركز أسنان · د. بشاي مينا" : "Dental Center · Dr. Beshay Mina";
  return `<span class="wm ${light ? "wm--light" : ""}" aria-hidden="true"><span class="wm-mark">${biz.brand.logoMark ? `<img src="/${biz.brand.logoMark}" alt="" width="40" height="41">` : icon("sparkle")}</span><span class="wm-text"><span class="wm-sub">${sub}</span><span class="wm-main">${main}</span></span></span><span class="sr">${esc(t(biz.brand.name, l))}</span>`;
}

/* ---------- tracking (consent-gated; nothing loads while IDs are empty) ---------- */
function trackCfg() { const T = biz.tracking || {}; return { ga4: T.ga4 || "", ads: T.googleAds || "", adsLead: T.googleAdsLead || "", meta: T.metaPixel || "" }; }
function trackingHead() {
  const T = trackCfg();
  if (!T.ga4 && !T.ads && !T.meta) return "";
  const gid = T.ga4 || T.ads;
  return `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500});try{if(localStorage.getItem('ts-consent')==='yes')gtag('consent','update',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'})}catch(e){}gtag('js',new Date());${T.ga4 ? `gtag('config','${T.ga4}');` : ""}${T.ads ? `gtag('config','${T.ads}');` : ""}</script>
${gid ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${gid}"></script>` : ""}`;
}

/* ---------- head ---------- */
function head(l, { title, desc, pathAr, pathEn, jsonld = [] }) {
  const canonical = abs(l === "ar" ? pathAr : pathEn);
  const img = abs("/" + biz.brand.shareImage);
  return `<!doctype html>
<html lang="${l}" dir="${l === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="ar" href="${abs(pathAr)}">
<link rel="alternate" hreflang="en" href="${abs(pathEn)}">
<link rel="alternate" hreflang="x-default" href="${abs(pathAr)}">
<meta name="theme-color" content="#0B2545">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${l === "ar" ? "ar_EG" : "en_US"}">
<meta property="og:locale:alternate" content="${l === "ar" ? "en_US" : "ar_EG"}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/img/favicon-48.png" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alexandria:wght@400;500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600&family=Great+Vibes&display=swap">
<link rel="stylesheet" href="/assets/css/style.css?v=${VERSION}">
${trackingHead()}
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join("\n")}
<script>document.documentElement.classList.add('js')</script>
</head>`;
}

function sprite() {
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(icons)
    .map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`)
    .join("")}</defs></svg>`;
}

/* ---------- header / footer / sheet ---------- */
function header(l, current, altHref) {
  const n = site.ui.nav;
  const items = [
    ["implants", P.service(l, "dental-implants")],
    ["cosmetic", P.service(l, "cosmetic-restorative-dentistry")],
    ["ortho", P.service(l, "orthodontics")],
    ["services", P.services(l)],
    ["doctor", P.doctor(l)],
    ["articles", P.articles(l)],
    ["branches", P.branches(l)],
    ["faq", P.home(l) + "#faq"],
  ];
  return `${anyPending ? `<div class="preview-bar" role="note"><span class="dot"></span>${esc(t(site.ui.previewBanner, l))}</div>` : ""}
<a class="skip" href="#main">${t(site.ui.skip, l)}</a>
<header class="site-header" data-header>
  <div class="wrap header-in">
    <a class="brand" href="${P.home(l)}">${wordmark(l)}</a>
    <nav class="nav" id="site-nav" aria-label="${l === "ar" ? "القائمة الرئيسية" : "Main"}">
      <ul>${items.map(([k, h]) => `<li><a href="${h}"${current === k || (current === "article" && k === "articles") ? ' aria-current="page"' : ""}>${k === "articles" ? t(site.ui.articlesNav, l) : t(n[k], l)}</a></li>`).join("")}</ul>
      <div class="nav-mobile-cta">${btnSheet(l, t(site.ui.chooseBranch, l), null)}</div>
    </nav>
    <div class="header-actions">
      <a class="lang" href="${altHref}" hreflang="${l === "ar" ? "en" : "ar"}" lang="${l === "ar" ? "en" : "ar"}" data-lang-switch="${l === "ar" ? "en" : "ar"}" aria-label="${t(site.ui.langLabel, l)}">${icon("globe")}<span>${t(site.ui.langName, l)}</span></a>
      <a class="btn btn-primary btn-sm header-book" href="${P.book(l)}" data-act="book-page">${icon("clock")}<span class="hb-long">${l === "ar" ? "احجز موعدك" : "Book now"}</span><span class="hb-short">${l === "ar" ? "احجز" : "Book"}</span></a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav" data-menu><span class="sr">${t(site.ui.menu, l)}</span>${icon("menu", "i-open")}${icon("close", "i-close")}</button>
    </div>
  </div>
</header>`;
}

function socialLinks(l) {
  const s = biz.social;
  const list = [
    ["facebook", s.facebook, "Facebook"],
    ["instagram", s.instagram, "Instagram"],
    ["tiktok", s.tiktok, "TikTok"],
    ["youtube", s.youtube, "YouTube"],
  ].filter((x) => x[1]);
  if (!list.length) return "";
  return `<div class="f-col"><h3>${t(site.ui.follow, l)}</h3><div class="social">${list
    .map(([k, h, n]) => `<a href="${h}" target="_blank" rel="noopener" aria-label="${n}">${icon(k)}</a>`)
    .join("")}</div></div>`;
}

function footer(l) {
  const n = site.ui.nav;
  return `<footer class="site-footer">
  <div class="wrap footer-grid">
    <div class="f-brand">
      <a class="brand" href="${P.home(l)}">${wordmark(l, true)}</a>
      <p>${esc(t(biz.brand.tagline, l))}.<br>${esc(t(site.ui.footerNote, l))}</p>
    </div>
    <div class="f-col"><h3>${t(n.services, l)}</h3><ul>
      ${featured.map((s) => `<li><a href="${P.service(l, s.slug)}">${esc(t(s.title, l))}</a></li>`).join("")}
      <li><a href="${P.services(l)}">${t(site.ui.allServices, l)}</a></li></ul></div>
    <div class="f-col"><h3>${t(site.ui.branches, l)}</h3><ul>
      ${biz.branches
        .map(
          (b) => `<li class="f-branch"><a href="${P.branches(l)}#${b.id}"><strong>${esc(t(b.name, l))}</strong></a>
        ${t(b.hours, l) ? `<span class="f-hours">${icon("clock")} ${esc(t(b.hours, l))}</span>` : ""}
        ${b.phone ? `<a href="tel:+${b.phone}">${icon("phone")} <span dir="ltr">${esc(b.phoneDisplay || "+" + b.phone)}</span></a>` : ""}
        ${b.whatsapp ? `<a href="https://wa.me/${b.whatsapp}" target="_blank" rel="noopener">${icon("whatsapp")} <span dir="ltr">${esc(b.whatsappDisplay || "+" + b.whatsapp)}</span></a>` : ""}</li>`
        )
        .join("")}</ul></div>
    <div class="f-col"><h3>${t(site.ui.contact, l)}</h3><ul>
      <li><a href="${P.branches(l)}">${t(n.branches, l)}</a></li>
      <li><a href="${P.home(l)}#faq">${t(n.faq, l)}</a></li>
      <li><a href="${P.articles(l)}">${t(site.ui.articlesNav, l)}</a></li>
      <li><a href="${P.doctor(l)}">${t(n.doctor, l)}</a></li>
      <li><a href="${P.cases(l)}">${t(XP.cases.h1, l)}</a></li>
      <li><a href="${P.expat("en")}" hreflang="en" lang="en">Dental implants in Egypt (expats)</a></li></ul></div>
    ${socialLinks(l)}
  </div>
  <div class="wrap footer-bottom"><span>© ${new Date().getFullYear()} ${esc(t(biz.brand.name, l))}. ${t(site.ui.rights, l)}.</span><span>${esc(t(biz.brand.city, l))}</span></div>
</footer>`;
}

function sheet(l) {
  return `<dialog class="sheet" id="contact-sheet" aria-labelledby="sheet-title">
  <div class="sheet-in">
    <div class="sheet-head">
      <div><h2 id="sheet-title">${t(site.ui.sheetTitle, l)}</h2><p class="sheet-sub" data-sheet-sub>${t(site.ui.sheetSub, l)}</p></div>
      <button class="icon-btn" type="button" data-sheet-close aria-label="${t(site.ui.close, l)}">${icon("close")}</button>
    </div>
    <ul class="sheet-list">
      ${biz.branches
        .map(
          (b) => `<li class="sheet-branch${b.priority ? " is-priority" : ""}">
        <div class="sb-name"><strong>${esc(t(b.name, l))}</strong>
        ${t(b.address, l) ? `<span class="sb-addr">${esc(t(b.address, l))}</span>` : ""}${t(b.hours, l) ? `<span class="sb-hours">${icon("clock")}${esc(t(b.hours, l))}</span>` : ""}</div>
        <div class="sb-actions">${btnWA(l, b, null)}${btnCall(l, b)}${btnMap(l, b)}</div></li>`
        )
        .join("")}
    </ul>
  </div>
</dialog>
<div class="toast" role="status" aria-live="polite" data-toast></div>`;
}

function mobileBar(l, s) {
  return `<div class="mbar" data-mbar>
  <a class="mbar-btn mbar-wa" href="${P.book(l)}" data-act="book-page">${icon("whatsapp")}<span>${l === "ar" ? "احجز موعدك" : "Book now"}</span></a>
  <a class="mbar-btn" href="${P.branches(l)}" data-sheet data-mode="call" data-service="${s ? s.slug : ""}">${icon("phone")}<span>${t(site.ui.call, l)}</span></a>
</div>
<a class="fab-book" href="${P.book(l)}" data-act="book-page" data-fab>${icon("whatsapp")}<span>${l === "ar" ? "احجز موعدك" : "Book now"}</span></a>`;
}

function clientData(l, extraSvc) {
  const data = {
    lang: l,
    template: t(site.whatsappTemplate, l),
    greetings: { morning: t(site.greetings.morning, l), evening: t(site.greetings.evening, l) },
    general: t(site.ui.generalInquiry, l),
    pendingToast: t(site.ui.pendingToast, l),
    sheetSub: t(site.ui.sheetSub, l),
    sheetSubWa: t(site.ui.sheetSubWa, l),
    sheetSubCall: t(site.ui.sheetSubCall, l),
    services: Object.assign(Object.fromEntries(services.map((s) => [s.slug, svcName(l, s)])), extraSvc || {}),
    tracking: trackCfg(),
    branches: Object.fromEntries(biz.branches.map((b) => [b.id, { name: t(b.name, l), wa: b.whatsapp }])),
  };
  return `<script>window.TS=${JSON.stringify(data)}</script>`;
}

function layout(l, opts, body, s) {
  return `${head(l, opts)}
<body class="page-${opts.page}">
${sprite()}
${header(l, opts.page, l === "ar" ? opts.pathEn : opts.pathAr)}
<main id="main">
${body}
</main>
${footer(l)}
${mobileBar(l, s)}
${sheet(l)}
${clientData(l, opts.extraSvc)}
<script src="/assets/js/main.js?v=${VERSION}" defer></script>
</body>
</html>`;
}

/* ---------- shared sections ---------- */
function sectionHead(kicker, title, lead, cls = "") {
  return `<div class="s-head ${cls}">${kicker ? `<p class="kicker">${esc(kicker)}</p>` : ""}<h2>${nl2br(title)}</h2>${lead ? `<p class="lead">${esc(lead)}</p>` : ""}</div>`;
}

function branchCard(l, b, s, headingTag = "h3") {
  const row = (ic, label, val, ltr) =>
    `<div class="b-row">${icon(ic)}<div><span class="b-label">${label}</span>${
      val ? `<span class="b-val"${ltr ? ' dir="ltr"' : ""}>${esc(val)}</span>` : `<span class="b-val muted">${t(site.ui.pending, l)}</span>`
    }</div></div>`;
  const map =
    b.mapEmbedUrl
      ? `<div class="b-map"><iframe src="${b.mapEmbedUrl}" title="${esc(t(b.name, l))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>`
      : "";
  return `<article class="branch${b.priority ? " branch--main" : ""}" id="${b.id}">
    ${b.photo ? photo(b.photo, t(b.name, l), "b-photo") : ""}
    <div class="b-top"><${headingTag} class="b-name">${esc(t(b.name, l))}</${headingTag}></div>
    <p class="b-area">${esc(t(b.area, l))} · ${esc(t(biz.brand.city, l))}${site.branchPages && site.branchPages.enabled && site.branchPages[b.id] ? ` · <a class="b-page" href="${P.branch(l, b.id)}">${esc(t(site.branchPages.pageLink, l))}</a>` : ""}</p>
    <div class="b-rows">
      ${row("pin", t(site.ui.address, l), t(b.address, l))}
      ${row("clock", t(site.ui.hours, l), t(b.hours, l))}
      ${row("phone", t(site.ui.phone, l), [b.phoneDisplay || (b.phone ? "+" + b.phone : ""), b.phone2Display].filter(Boolean).join("  ·  "), true)}
      ${row("whatsapp", t(site.ui.whatsappNumber, l), b.whatsappDisplay || (b.whatsapp ? "+" + b.whatsapp : ""), true)}
    </div>
    ${t(b.bookingNote, l) ? `<p class="b-note">${icon("clock")}<span>${esc(t(b.bookingNote, l))}</span></p>` : ""}
    ${map}
    <div class="b-actions">${btnWA(l, b, s)}${btnCall(l, b)}${btnMap(l, b)}</div>
  </article>`;
}

function branchesBlock(l, s) {
  return `<div class="branches-grid">${biz.branches.map((b) => branchCard(l, b, s)).join("")}</div>`;
}

function faqList(l, list, idp = "q") {
  return `<div class="faq">${list
    .map(
      (f, i) => `<details class="faq-item"${i === 0 ? " open" : ""}><summary><span>${esc(t(f.q, l))}</span><span class="faq-ic">${icon("plus")}</span></summary><div class="faq-a"><p>${esc(t(f.a, l))}</p></div></details>`
    )
    .join("")}</div>`;
}

function techCard(l, x, i) {
  return `<article class="tech-card reveal" style="--d:${i * 70}ms">
    ${photo(biz.photos.equipment[x.id], t(x.title, l), "tech-photo", x.icon)}
    <div class="tech-body"><p class="tech-sub" dir="ltr">${esc(t(x.sub, "en") === t(x.title, "en") ? "" : l === "ar" ? t(x.sub, "ar") : t(x.sub, "en"))}</p><h3>${esc(t(x.title, l))}</h3><p>${esc(t(x.body, l))}</p></div>
  </article>`;
}

function ctaBand(l, s) {
  const H = site.home;
  const title = s ? t(site.ui.serviceCtaTitle, l).replace("{service}", t(s.title, l)) : t(H.ctaTitle, l);
  const body = s ? t(site.ui.serviceCtaSub, l) : t(H.ctaBody, l);
  return `<section class="cta-band"><div class="wrap cta-in reveal">
    <div><h2>${esc(title)}</h2><p>${esc(body)}</p></div>
    <div class="cta-actions">${btnSheet(l, t(site.ui.chooseBranch, l), s, "btn-light")}<a class="btn btn-outline-light" href="${P.branches(l)}">${icon("pin")}<span>${t(site.ui.nav.branches, l)}</span></a></div>
  </div></section>`;
}

/* ---------- structured data ---------- */
/* WebSite schema: tells Google the preferred site name (shown above the URL in results) */
const SITE_NAME = "Tooth Shine";
function siteLD() {
  return { "@context": "https://schema.org", "@type": "WebSite", "@id": abs("/#website"), name: SITE_NAME, alternateName: ["Tooth Shine Dental Center", "مركز أسنان شاين", "توث شاين"], url: abs("/"), inLanguage: ["ar", "en"], publisher: { "@id": abs("/#org") } };
}
function orgLD(l) {
  const dept = biz.branches.map((b) => {
    const o = {
      "@type": "Dentist",
      "@id": abs(`/#${b.id}`),
      name: `${t(biz.brand.name, l)} – ${t(b.name, l)}`,
      url: abs(site.branchPages && site.branchPages.enabled ? P.branch(l, b.id) : P.branches(l) + "#" + b.id),
      address: {
        "@type": "PostalAddress",
        ...(t(b.schemaAddress || b.address, l) ? { streetAddress: t(b.schemaAddress || b.address, l) } : {}),
        ...(b.postalCode ? { postalCode: b.postalCode } : {}),
        addressLocality: l === "ar" ? `${t(b.area, l)}، الإسكندرية` : `${t(b.area, l)}, Alexandria`,
        addressRegion: l === "ar" ? "الإسكندرية" : "Alexandria",
        addressCountry: "EG",
      },
    };
    if (b.phone) o.telephone = "+" + b.phone;
    if (b.mapsUrl) o.hasMap = b.mapsUrl;
    if (b.gbpName) o.alternateName = [...new Set([b.gbpName, `Tooth Shine – ${t(b.name, "en")}`, `مركز أسنان شاين – ${t(b.name, "ar")}`])].filter((x) => x !== o.name);
    { const sa = [b.gbpCid ? `https://maps.google.com/?cid=${b.gbpCid}` : "", b.mapsUrl || "", ...(b.sameAs || [])].filter(Boolean); if (sa.length) o.sameAs = sa; }
    if (b.open && b.open.opens) o.openingHoursSpecification = [{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].filter((d) => !(b.open.closed || []).includes(d)), opens: b.open.opens, closes: b.open.closes }]
      .concat((b.open.special || []).map((x) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: x.days, opens: x.opens, closes: x.closes })));
    if (b.geo && b.geo.lat) o.geo = { "@type": "GeoCoordinates", latitude: b.geo.lat, longitude: b.geo.lng };
    return o;
  });
  const sameAs = Object.values(biz.social).filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "Dentist",
    "@id": abs("/#org"),
    name: t(biz.brand.name, l),
    alternateName: t(biz.brand.name, l === "ar" ? "en" : "ar"),
    slogan: t(biz.brand.tagline, l),
    url: abs(P.home(l)),
    image: abs("/" + biz.brand.shareImage),
    areaServed: l === "ar" ? "الإسكندرية" : "Alexandria",
    address: { "@type": "PostalAddress", addressLocality: l === "ar" ? "الإسكندرية" : "Alexandria", addressCountry: "EG" },
    department: dept,
    ...(sameAs.length ? { sameAs } : {}),
    founder: {
      "@type": "Person",
      "@id": abs("/#beshay-mina"),
      name: t(biz.team[0].name, l),
      alternateName: t(biz.team[0].name, l === "ar" ? "en" : "ar"),
      jobTitle: t(biz.team[0].role, l),
      image: abs("/" + (biz.team[0].heroPhoto || biz.team[0].photo)),
      url: abs(P.doctor(l)),
      knowsAbout: biz.team[0].interests[l],
      memberOf: biz.team[0].memberships.map((m) => ({ "@type": "Organization", name: t(m, "en").replace(/^Member of (the )?/, ""), alternateName: m.abbr })),
    },
  };
}
const crumbLD = (items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, url], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(url) })),
});
const faqLD = (l, list) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: list.map((f) => ({ "@type": "Question", name: t(f.q, l), acceptedAnswer: { "@type": "Answer", text: t(f.a, l) } })),
});

function fmtDate(l, d) {
  try {
    return new Intl.DateTimeFormat(l === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d + "T12:00:00Z"));
  } catch (e) { return d; }
}
const svcArts = (slug) => articles.filter((a) => a.service === slug || (a.alsoIn || []).includes(slug));
function articleCard(l, a, i = 0) {
  const svc = services.find((x) => x.slug === a.service);
  return `<article class="art-card reveal" style="--d:${i * 70}ms">
    <a class="art-link" href="${P.article(l, a.slug)}">
      <span class="art-meta">${svc ? `<span class="badge">${esc(t(svc.title, l))}</span>` : ""}<time datetime="${a.date}">${fmtDate(l, a.date)}</time></span>
      <h3>${esc(t(a.title, l))}</h3>
      <p>${esc(t(a.excerpt, l))}</p>
      <span class="feat-more">${t(site.ui.readMore, l)}${icon("arrow", "flip")}</span>
    </a>
  </article>`;
}
function implantSystemsSection(l) {
  const list = biz.implantSystems || [];
  if (!list.length) return "";
  const U = site.ui;
  return `<section class="systems reveal" id="implant-systems">
    <p class="kicker">${esc(t(U.systemsKicker, l))}</p>
    <h2>${esc(t(U.systemsTitle, l))}</h2>
    <p>${esc(t(U.systemsLead, l))}</p>
    <ul class="sys-list">${list
      .map((x) => `<li><strong dir="ltr">${esc(x.name)}</strong>${t(x.origin, l) ? `<span>${esc(t(x.origin, l))}</span>` : ""}</li>`)
      .join("")}</ul>
    <div class="sys-choose"><h3>${esc(t(U.systemsChoose, l))}</h3><ul class="ticks">${U.systemsPoints[l]
      .map((r) => `<li>${icon("check")}<span>${esc(r)}</span></li>`)
      .join("")}</ul></div>
    <p class="sys-note">${icon("doc")}<span>${esc(t(U.systemsNote, l))}</span></p>
  </section>`;
}

/* =====================================================================
   3D EXPERIENCES + LANDING PAGES (v15)
   ===================================================================== */
const X = require("./content/experiences.js");
const LP = require("./content/landing.js");
const POSTER = (k) => `/assets/img/3d/${k}.webp`;
function x3dPanel(l, scene) {
  const U = X.ui;
  if (scene === "implant") {
    const E = X.implant;
    const infos = Object.entries(E.info).map(([k, v], i) => `<div class="x3d-info" data-x3d-info="${k}"${k === "implant" ? "" : " hidden"}><h3>${esc(t(v.title, l))}</h3><p>${esc(t(v.body, l))}</p></div>`).join("");
    return `<div class="x3d-panel" data-x3d-panel="implant">
      <div class="seg" role="group" aria-label="${esc(t(E.tab, l))}">${E.modes.map((m, i) => `<button type="button" class="seg-b${i ? "" : " is-on"}" aria-pressed="${i === 0}" data-x3d-set="${m.set}" data-x3d-group="mode" data-x3d-show="${m.info}" data-poster="${i ? "implant-bridge" : "implant"}">${esc(t(m.label, l))}</button>`).join("")}</div>
      <div class="x3d-ctrls">${E.controls.map((c) => `<button type="button" class="x3d-c" data-x3d-set="${c.set}"${c.toggle ? ` data-x3d-toggle="${c.toggle}" aria-pressed="false"` : ""} data-x3d-show="${c.info}"${c.info === "parts" ? ' data-poster="implant-parts"' : c.info === "assemble" ? ' data-poster="implant"' : ' data-poster="implant-tissue"'}>${icon(c.info === "assemble" ? "play" : c.info === "parts" ? "cube" : "xray")}<span>${esc(t(c.label, l))}</span></button>`).join("")}</div>
      ${infos}
    </div>`;
  }
  if (scene === "guided") {
    const G = X.guided;
    return `<div class="x3d-panel" data-x3d-panel="guided">
      <ol class="gs-steps">${G.stages.map((s, i) => `<li><button type="button" class="gs-b${i ? "" : " is-on"}" aria-pressed="${i === 0}" data-x3d-set="stage:${i}" data-x3d-group="stage" data-x3d-show="g${i}" data-poster="guided-${i}"><span class="gs-n">${i + 1}</span><span>${esc(t(s.short, l))}</span></button></li>`).join("")}</ol>
      ${G.stages.map((s, i) => `<div class="x3d-info" data-x3d-info="g${i}"${i ? " hidden" : ""}><p class="x3d-step">${esc(t(G.stepLabel, l))} ${i + 1} / ${G.stages.length}</p><h3>${esc(t(s.title, l))}</h3><p>${esc(t(s.body, l))}</p></div>`).join("")}
      <div class="gs-nav"><button type="button" class="btn btn-line btn-sm" data-gs="-1">${icon("arrow", l === "ar" ? "" : "flip")}<span>${esc(t(G.prev, l))}</span></button><button type="button" class="btn btn-primary btn-sm" data-gs="1"><span>${esc(t(G.next, l))}</span>${icon("arrow", l === "ar" ? "flip" : "")}</button></div>
      <p class="x3d-warn">${icon("shield")}<span>${esc(t(G.note, l))}</span></p>
    </div>`;
  }
  const V = X.veneer;
  return `<div class="x3d-panel" data-x3d-panel="veneer">
    <div class="seg seg--4" role="group" aria-label="${esc(t(V.tab, l))}">${V.layers.map((m, i) => `<button type="button" class="seg-b${i === 2 ? " is-on" : ""}" aria-pressed="${i === 2}" data-x3d-set="${m.set}" data-x3d-group="layer" data-x3d-show="v${i}" data-poster="veneer-${m.set.split(":")[1]}">${esc(t(m.label, l))}</button>`).join("")}</div>
    ${V.layers.map((m, i) => `<div class="x3d-info" data-x3d-info="v${i}"${i === 2 ? "" : " hidden"}><h3>${esc(t(m.title, l))}</h3><p>${esc(t(m.body, l))}</p>${i ? `<p class="x3d-prep"><strong>${esc(t(V.prepLabel, l))}:</strong> ${esc(t(m.prep, l))}</p>` : ""}</div>`).join("")}
    <p class="x3d-warn">${icon("shield")}<span>${esc(t(V.note, l))}</span></p>
  </div>`;
}
const FIRST_POSTER = { implant: "implant", guided: "guided-0", veneer: "veneer-ceramic" };
const ILLU = { implant: "illustrations/implant-parts", guided: "illustrations/guided-implant-planning", veneer: "illustrations/porcelain-veneer" };
/* The 3D explorers were replaced by the clinic's illustration images (doctor's request, Nov 14 2026). */
function x3dBlock(l, scenes, opts = {}) {
  const n = scenes.length;
  return `<div class="ill-grid ill-grid--${n}">${scenes.map((s) => `<figure class="fig ill-fig"><img src="/assets/img/${ILLU[s]}.webp" srcset="/assets/img/${ILLU[s]}-600.webp 600w, /assets/img/${ILLU[s]}.webp 1200w" sizes="(max-width: 860px) 92vw, ${n > 1 ? "380px" : "720px"}" alt="${esc(t(X[s].title, l))}" width="1200" height="900" loading="lazy" decoding="async"><figcaption>${opts.headInside ? `<strong>${esc(t(X[s].title, l))}</strong>` : ""}<span class="fig-tag">${ILL(l)}</span></figcaption></figure>`).join("")}</div>${n === 1 ? x3dInfo(l, scenes[0]) : ""}`;
}
/* the educational text that used to sit beside the 3D model, kept as a static list */
function x3dInfo(l, s) {
  const items = s === "implant" ? ["implant", "parts", "tissue"].map((k) => X.implant.info[k]).filter(Boolean)
    : s === "guided" ? X.guided.stages
    : X.veneer.layers;
  return `<ol class="ill-steps">${items.map((x, i) => `<li><span class="ip-n">${i + 1}</span><div><strong>${esc(t(x.title, l))}</strong><p>${esc(t(x.body, l))}</p></div></li>`).join("")}</ol>`;
}
function termsBlock(l) {
  const T = X.guided.terms;
  return `<div class="terms"><h3 class="sub-title">${esc(t(T.title, l))}</h3><p class="terms-lead">${esc(t(T.lead, l))}</p><ul class="terms-grid">${T.items.map((x) => `<li class="term reveal"><span class="wi-ic">${icon(x.icon)}</span><h3>${esc(t(x.title, l))}</h3>${l === "ar" ? `<p class="tq-en" dir="ltr">${esc(x.name)}</p>` : ""}<p>${esc(t(x.body, l))}</p><p class="term-when">${icon("check")}<span>${esc(t(x.when, l))}</span></p></li>`).join("")}</ul></div>`;
}
/* Computer-controlled anaesthesia: two-lane flow animation (SVG + CSS, reduced-motion aware) */
function ccladAnim(l) {
  const C = X.cclad;
  const rtl = l === "ar";
  const lane = (y, cls, label, sub, path) => `<g class="cc-lane ${cls}" transform="translate(0 ${y})">
      <rect x="0" y="0" width="640" height="118" rx="18" class="cc-bg"/>
      <path d="${path}" class="cc-line"/>
      <path d="${path}" class="cc-flow"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<circle r="5" class="cc-drop" style="--i:${i}" cx="0" cy="0"/>`).join("")}
    </g>`;
  const hand = "M24 86 C70 84 86 30 120 40 S170 96 210 70 S270 18 300 52 S360 92 400 46 S470 30 500 74 S580 60 616 40";
  const dev = "M24 86 C90 86 110 60 160 56 L616 56";
  return `<figure class="cc-fig">
    <div class="cc-legend"><p><strong>${esc(t(C.laneHand, l))}</strong><span>${esc(t(C.laneHandSub, l))}</span></p><p><strong>${esc(t(C.laneDevice, l))}</strong><span>${esc(t(C.laneDeviceSub, l))}</span></p></div>
    <svg class="cc-svg" viewBox="0 0 640 260" role="img" aria-label="${esc(t(C.title, l))}"${rtl ? ' style="transform:scaleX(-1)"' : ""}>
      <defs><linearGradient id="ccg" x1="0" x2="1"><stop offset="0" stop-color="#cfe4fb"/><stop offset="1" stop-color="#0154ba"/></linearGradient></defs>
      ${lane(0, "cc-hand", "", "", hand)}
      ${lane(136, "cc-dev", "", "", dev)}
    </svg>
    <ol class="cc-steps">${C.steps.map((s, i) => `<li><span class="gs-n">${i + 1}</span><span>${esc(t(s, l))}</span></li>`).join("")}</ol>
    <figcaption>${icon("shield")}<span>${esc(t(C.note, l))}</span></figcaption>
  </figure>`;
}
function deviceVisual(l) {
  // Only a real clinic photo of the device is shown; no product shots or drawings.
  const dev = (biz.photos.equipment || {}).anesthesia;
  return dev ? `<figure class="photo dev-clinic"><img src="/${dev}" alt="${esc(t(J.comfortDeviceAlt, l))}" loading="lazy" decoding="async"></figure>` : "";
}

/* ---------- landing pages ---------- */
const PLP = (l, slug) => `${prefix(l)}/lp/${slug}/`;
const lpKey = (pg) => `lp:${pg.slug}`;
function lpWa(l, b, pg, cls = "", label) {
  if (!b.whatsapp) return "";
  const svc = t(pg.waService, l) + " " + t(LP.common.from, l).replace("{page}", t(pg.ref, l));
  const href = `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(waText(l, svc, b))}`;
  return `<a class="btn btn-wa ${cls}" href="${href}" target="_blank" rel="noopener" data-act="wa" data-wa data-branch="${b.id}" data-service="${lpKey(pg)}" data-place="lp">${icon("whatsapp")}<span>${esc(label || t(LP.common.waBranch, l).replace("{branch}", t(b.name, l)))}</span></a>`;
}
function lpCall(l, b, cls = "") {
  return b.phone ? `<a class="btn btn-line ${cls}" data-act="call" data-branch="${b.id}" href="tel:+${b.phone}">${icon("phone")}<span>${esc(t(LP.common.callBranch, l).replace("{branch}", t(b.name, l)))}</span></a>` : "";
}
function lpBook(l, pg, id = "book") {
  const C = LP.common;
  return `<section class="lp-book" id="${id}"><div class="wrap">
    <div class="s-head"><h2>${esc(t(C.bookTitle, l))}</h2><p class="lead">${esc(t(C.bookLead, l))}</p></div>
    <div class="lp-branches">${biz.branches.map((b) => `<article class="lp-br${b.priority ? " is-main" : ""}"><div class="lp-br-top"><h3>${esc(t(b.name, l))}</h3></div>
      <p class="lp-br-meta">${icon("pin")}<span>${esc(t(b.address, l) || t(b.area, l))}</span></p>
      ${t(b.hours, l) ? `<p class="lp-br-meta">${icon("clock")}<span>${esc(t(b.hours, l))}</span></p>` : ""}
      <div class="lp-br-act">${lpWa(l, b, pg, "btn-lg")}${lpCall(l, b)}${b.mapsUrl ? `<a class="btn btn-ghost" data-act="map" data-branch="${b.id}" href="${b.mapsUrl}" target="_blank" rel="noopener">${icon("pin")}<span>${t(site.ui.directions, l)}</span></a>` : ""}</div></article>`).join("")}</div>
    <p class="book-privacy">${icon("shield")}<span>${esc(t(C.privacy, l))}</span></p>
  </div></section>`;
}
function lpCta(l, pg, label) {
  return `<div class="lp-cta"><a class="btn btn-primary btn-lg" href="#book" data-lp-book>${icon("whatsapp")}<span>${esc(label || t(pg.cta, l))}</span></a></div>`;
}
function lpReviews(l, pg) {
  const GR = biz.googleReviews || { items: [] };
  const C = LP.common;
  let own = [], general = [];
  if (pg.reviewNames) own = pg.reviewNames.map((n) => GR.items.find((r) => r.name === n)).filter(Boolean);
  else {
    const svcs = pg.caseServices || [pg.service];
    own = GR.items.filter((r) => (r.services || []).some((x) => svcs.includes(x)));
    general = GR.items.filter((r) => ["Engy H.", "Ahmed K.", "Tasnim M.", "Hassan A."].includes(r.name)).slice(0, Math.max(0, 4 - own.length));
  }
  const bs = GR.branchSummary || {};
  return `<section class="section lp-rv" id="reviews"><div class="wrap">
    <div class="s-head"><h2>${icon("star")}${esc(t(C.reviewsTitle, l))}</h2></div>
    <div class="svc-rv-sum">${biz.branches.filter((b) => bs[b.id]).map((b) => `<a href="${GR.profiles[b.id]}" target="_blank" rel="noopener"><strong>${esc(bs[b.id].rating)}</strong><span class="stars">★★★★★</span><small>${esc(t(b.name, l))} · ${esc(t(site.home.reviewsBased, l).replace("{count}", bs[b.id].count))}</small></a>`).join("")}</div>
    ${own.length ? `<div class="svc-rv-grid">${own.map((r) => reviewCard(l, r)).join("")}</div>` : ""}
    ${general.length ? `<h3 class="svc-rv-general">${esc(t(C.reviewsGeneral, l))}</h3><div class="svc-rv-grid">${general.map((r) => reviewCard(l, r)).join("")}</div>` : ""}
  </div></section>`;
}
function lpCases(l, pg) {
  const svcs = pg.caseServices || [pg.service];
  let list = biz.cases.filter((c) => svcs.includes(c.service));
  if (pg.slug === "veneers") {
    const order = ["smile-1", "composite-veneer", "zirconia-front", "rehab-1", "rehab-2", "porcelain-full", "zirconia-full", "whitening-1"];
    const key = (c) => String((c.images || [])[0].src).split("/").pop().replace(/-(before|1)\.webp$/, "");
    list = order.map((k) => list.find((c) => key(c) === k)).filter(Boolean);
  }
  if (!list.length) return "";
  const C = LP.common;
  return `<section class="section lp-cases" id="cases"><div class="wrap">
    <div class="s-head"><p class="kicker">${esc(t(J.casesKicker, l))}</p><h2>${esc(t(C.casesTitle, l))}</h2><p class="lead">${esc(t(C.casesNote, l))}</p></div>
    <div class="cases-grid cases-grid--lp">${list.map((c) => caseCard(l, c, false).replace('<figure class="case-card"', `<figure class="case-card" data-case-view="${esc(String((c.images || [])[0].src).split("/").pop())}"`)).join("")}</div>
    ${lpCta(l, pg)}
  </div></section>`;
}
function cmpTable(l, T) {
  return `<div class="cmp-wrap"><table class="cmp"><thead><tr>${T.cols.map((c) => `<th scope="col">${esc(t(c, l))}</th>`).join("")}</tr></thead><tbody>${T.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(t(c, l))}</td>` : `<th scope="row">${esc(t(c, l))}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function lpSection(l, pg, key) {
  const s = services.find((x) => x.slug === pg.service);
  const H = (k, ti, le) => `<div class="s-head">${k ? `<p class="kicker">${esc(k)}</p>` : ""}<h2>${esc(ti)}</h2>${le ? `<p class="lead">${esc(le)}</p>` : ""}</div>`;
  switch (key) {
    case "explorer":
      return `<section class="section lp-x3d" id="explorer"><div class="wrap">${H(t(X.implant.kicker, l), t(X.implant.title, l), t(X.implant.lead, l))}${x3dBlock(l, ["implant"], { area: "lp-implant" })}</div></section>`;
    case "compare":
      return `<section class="section lp-cmp" id="compare"><div class="wrap narrow">${H("", t(pg.compare.title, l), t(pg.compare.lead, l))}${cmpTable(l, pg.compare)}${lpCta(l, pg)}</div></section>`;
    case "why":
      return `<section class="section why-impl lp-why"><div class="wrap">${H(t(J.whyKicker, l), t(J.whyTitle, l), "")}<ol class="wi-grid">${J.whyItems.map((x, i) => `<li class="wi-card reveal" style="--d:${(i % 3) * 70}ms"><span class="wi-ic">${icon(x.icon)}</span><h3>${esc(t(x.title, l))}</h3><p>${esc(t(x.body, l))}</p></li>`).join("")}</ol>
        ${(biz.implantSystems || []).length ? `<div class="wi-sys wi-sys--row"><p class="jr-label">${esc(t(J.whySystemsLabel, l))}</p><ul>${biz.implantSystems.map((x) => `<li dir="ltr">${esc(x.name)}</li>`).join("")}</ul></div>` : ""}</div></section>`;
    case "guided":
      return `<section class="section lp-x3d lp-guided" id="guided"><div class="wrap">${H(t(X.guided.kicker, l), t(X.guided.title, l), t(X.guided.lead, l))}${x3dBlock(l, ["guided"], { area: "lp-guided" })}</div></section>`;
    case "terms":
      return `<section class="section lp-terms"><div class="wrap">${termsBlock(l)}${lpCta(l, pg)}</div></section>`;
    case "cases":
      return lpCases(l, pg);
    case "reviews":
      return lpReviews(l, pg);
    case "faq":
      return `<section class="section faq-sec lp-faq" id="faq"><div class="wrap faq-grid">${sectionHead("", t(LP.common.faqTitle, l), "")}<div>${faqList(l, pg.faqs)}${pg.guideLink ? `<p class="lp-guide">${esc(t(LP.common.fullGuide, l))} <a href="${P.service(l, pg.guideLink)}">${esc(t(services.find((x) => x.slug === pg.guideLink).title, l))}${icon("arrow", "flip")}</a></p>` : ""}</div></div></section>`;
    case "book":
      return lpBook(l, pg);
    case "veneer3d":
      return `<section class="section lp-x3d" id="explorer"><div class="wrap">${H(t(X.veneer.kicker, l), t(X.veneer.title, l), t(X.veneer.lead, l))}${x3dBlock(l, ["veneer"], { area: "lp-veneer" })}</div></section>`;
    case "options":
      return `<section class="section lp-cmp"><div class="wrap narrow">${H("", t(pg.options.title, l), "")}${cmpTable(l, pg.options)}<p class="cmp-note">${esc(t(X.veneer.note, l))}</p>${lpCta(l, pg)}</div></section>`;
    case "materials":
      return `<section class="section lp-cmp lp-mat"><div class="wrap narrow">${H("", t(X.veneer.materials.title, l), "")}${cmpTable(l, X.veneer.materials)}<p class="cmp-note">${esc(t(X.veneer.materials.note, l))}</p></div></section>`;
    case "process":
      return `<section class="section lp-process"><div class="wrap narrow">${H("", t(pg.process.title, l), "")}<ol class="steps steps--lp">${pg.process.steps.map((x, i) => `<li class="step reveal" style="--d:${i * 60}ms"><span class="step-n">${i + 1}</span><p>${esc(t(x, l))}</p></li>`).join("")}</ol></div></section>`;
    case "cclad":
      return `<section class="section lp-cclad" id="device"><div class="wrap">${H(t(X.cclad.kicker, l), t(X.cclad.title, l), t(X.cclad.lead, l))}${pg.heroDevice || !deviceVisual(l) ? ccladAnim(l) : `<div class="cc-grid"><div class="cc-dev">${deviceVisual(l)}</div>${ccladAnim(l)}</div>`}</div></section>`;
    case "firstVisit":
      return `<section class="section lp-process"><div class="wrap narrow">${H("", t(pg.firstVisit.title, l), "")}<ol class="steps steps--lp">${pg.firstVisit.steps.map((x, i) => `<li class="step reveal" style="--d:${i * 60}ms"><span class="step-n">${i + 1}</span><p>${esc(t(x, l))}</p></li>`).join("")}</ol>
        <aside class="signal reveal"><span class="signal-ic" aria-hidden="true">✋</span><div><h3>${esc(t(pg.signal.title, l))}</h3><p>${esc(t(pg.signal.body, l))}</p></div></aside>${lpCta(l, pg)}</div></section>`;
    case "approaches":
      return `<section class="section lp-terms"><div class="wrap">${H("", t(pg.approaches.title, l), "")}<ul class="terms-grid">${pg.approaches.items.map((x) => `<li class="term reveal"><span class="wi-ic">${icon(x.icon)}</span><h3>${esc(t(x.title, l))}</h3><p>${esc(t(x.body, l))}</p></li>`).join("")}</ul></div></section>`;
  }
  return "";
}
function lpHero(l, pg) {
  const GR = biz.googleReviews || {};
  const bs = GR.branchSummary || {};
  const rating = biz.branches.filter((b) => bs[b.id]).map((b) => `${bs[b.id].rating}★ ${t(b.name, l)}`).join(" · ");
  const chips = pg.chips.map((c) => `<li>${icon(c.icon)}<span>${esc(t(c, l).replace("{rating}", (l === "ar" ? "تقييمات Google: " : "Google: ") + rating))}</span></li>`).join("");
  let visual = "";
  if (pg.heroPoster) visual = `<figure class="lp-hero-media"><img src="/assets/img/hero-implant.webp" srcset="/assets/img/hero-implant-600.webp 600w, /assets/img/hero-implant.webp 825w" sizes="(max-width: 860px) 92vw, 560px" alt="${esc(l === "ar" ? "صورة توضيحية لزرعة أسنان داخل العظم تحت تاج" : "Illustration of a dental implant in the bone under a crown")}" width="825" height="553" fetchpriority="high" decoding="async"><figcaption>${ILL(l)}</figcaption></figure>`;
  if (pg.heroCase) {
    const c = biz.cases.find((k) => (k.images || [])[0].src.includes(pg.heroCase));
    if (c) visual = `<figure class="lp-hero-media lp-hero-case"><div class="case-set case-set--2">${c.images.map((m, i) => `<div class="case-ph"><img src="/${esc(m.src)}" alt="${esc(t(c.title, l))}: ${esc(t(m.label, l))}" width="600" height="600" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async"><span>${esc(t(m.label, l))}</span></div>`).join("")}</div><figcaption>${esc(t(c.title, l))} · ${esc(t(LP.common.casesNote, l))}</figcaption></figure>`;
  }
  if (pg.heroDevice) visual = deviceVisual(l) ? `<div class="lp-hero-media lp-hero-dev">${deviceVisual(l)}</div>` : `<figure class="lp-hero-media lp-hero-dr"><img src="/assets/img/dr-beshay-mina.jpg" alt="${esc(l === "ar" ? "د. بشاي مينا في مركز أسنان شاين" : "Dr. Beshay Mina at Tooth Shine")}" width="880" height="1100" fetchpriority="high" decoding="async"><figcaption>${esc(l === "ar" ? "د. بشاي مينا · هنمشي معاك خطوة بخطوة" : "Dr. Beshay Mina · we go step by step with you")}</figcaption></figure>`;
  return `<section class="lp-hero"><div class="wrap lp-hero-in">
    <div class="lp-hero-copy">
      <p class="eyebrow">${icon("pin")}<span>${esc(t(J.brandLine, l))}</span></p>
      <h1>${esc(t(pg.h1, l))}<span>${esc(t(pg.h1sub, l))}</span></h1>
      <p class="lp-lead">${esc(t(pg.lead, l))}</p>
      <ul class="lp-chips">${chips}</ul>
      <div class="lp-hero-cta"><a class="btn btn-primary btn-lg" href="#book" data-lp-book>${icon("whatsapp")}<span>${esc(t(pg.cta, l))}</span></a>${biz.branches.filter((b) => b.phone).slice(0, 1).map((b) => `<a class="btn btn-light btn-lg" data-act="call" data-branch="${b.id}" href="tel:+${b.phone}">${icon("phone")}<span>${esc(t(LP.common.call, l))}</span></a>`).join("")}</div>
    </div>
    ${visual}
  </div></section>`;
}
function lpPage(l, pg) {
  const C = LP.common;
  const body = `${lpHero(l, pg)}
${pg.sections.map((k) => lpSection(l, pg, k)).join("\n")}
<p class="wrap disclaimer lp-disc">${esc(t(C.disclaimer, l))}</p>`;
  const pathAr = PLP("ar", pg.slug), pathEn = PLP("en", pg.slug);
  const alt = l === "ar" ? pathEn : pathAr;
  const html = `${head(l, { title: t(pg.title, l), desc: t(pg.meta, l), pathAr, pathEn, jsonld: [faqLD(l, pg.faqs)] })}
<body class="page-lp lp-${pg.slug}" data-page-type="landing" data-lp="${pg.slug}">
${sprite()}
<header class="site-header lp-header" data-header><div class="wrap header-in">
  <a class="brand" href="${P.home(l)}">${wordmark(l)}</a>
  <div class="header-actions"><a class="lang" href="${alt}" hreflang="${l === "ar" ? "en" : "ar"}" lang="${l === "ar" ? "en" : "ar"}" data-lang-switch="${l === "ar" ? "en" : "ar"}" aria-label="${t(site.ui.langLabel, l)}">${icon("globe")}<span>${t(site.ui.langName, l)}</span></a><a class="btn btn-primary btn-sm" href="#book" data-lp-book>${esc(t(site.ui.book, l))}</a></div>
</div></header>
<main id="main">
${body}
</main>
<footer class="lp-foot"><div class="wrap"><p>© ${new Date().getFullYear()} ${esc(t(biz.brand.name, l))} · <a href="${P.home(l)}">${esc(t(site.ui.nav.home, l))}</a> · <a href="${P.branches(l)}">${esc(t(site.ui.nav.branches, l))}</a></p></div></footer>
<div class="mbar mbar--lp" data-mbar>
  <a class="mbar-btn mbar-wa" href="#book" data-lp-book>${icon("whatsapp")}<span>${esc(t(C.stickyWa, l))}</span></a>
  <a class="mbar-btn" href="${P.branches(l)}" data-sheet data-mode="call" data-service="${lpKey(pg)}">${icon("phone")}<span>${esc(t(C.call, l))}</span></a>
</div>
${sheet(l)}
${clientData(l, { [lpKey(pg)]: t(pg.waService, l) + " " + t(C.from, l).replace("{page}", t(pg.ref, l)) })}
<script src="/assets/js/main.js?v=${VERSION}" defer></script>
</body>
</html>`;
  return html.replace("<head>", '<head>\n<meta name="robots" content="noindex, follow">');
}

/* =====================================================================
   PAGES
   ===================================================================== */
const reviewTotal = () => { const bs = (biz.googleReviews || {}).branchSummary || {}; return String(Object.values(bs).reduce((n, x) => n + (+x.count || 0), 0) || ""); };
const rvLink = (l, r) => `<a class="rv-g" href="${((biz.googleReviews || {}).profiles || {})[r.profile || r.branch] || "#"}" target="_blank" rel="noopener">${icon("check")}${l === "ar" ? "تقييم حقيقي على Google" : "Real Google review"}</a>`;
function reviewCard(l, r) {
  const br = biz.branches.find((b) => b.id === r.branch);
  const sv = services.find((x) => x.slug === ((r.services || [])[0] || r.service));
  return `<figure class="rv"><div class="rv-top">${r.noStars ? "" : `<span class="stars" aria-label="${r.stars || 5}/5">${"★".repeat(r.stars || 5)}</span>`}${r.noStars || r.linkBadge ? rvLink(l, r) : `<span class="rv-g">${icon("check")}${t(site.home.reviewsBadge, l)}</span>`}</div>
    <blockquote lang="${r.lang || "ar"}" dir="${(r.lang || "ar") === "ar" ? "rtl" : "ltr"}">${esc(r.text)}</blockquote>
    <figcaption><span class="rv-av" aria-hidden="true">${esc(String(r.name || "?").trim().charAt(0))}</span><span><strong dir="auto">${esc(r.name)}</strong><small>${[sv ? t(sv.title, l) : "", br ? t(br.name, l) : "", r.date && l === "ar" ? r.date : ""].filter(Boolean).map(esc).join(" · ")}</small></span></figcaption></figure>`;
}
function serviceReviews(l, s) {
  const GR = biz.googleReviews || { items: [] };
  if (!GR.items || !GR.items.length) return "";
  const ok = (r) => !/ليزر|laser/i.test(r.text || ""); // the anaesthesia device is not a laser: skip reviews that call it one
  const own = GR.items.filter((r) => ok(r) && (r.services || []).includes(s.slug));
  const fill = GR.items.filter((r) => ok(r) && !r.noStars && !own.includes(r)).slice(0, Math.max(0, 4 - own.length));
  const bs = GR.branchSummary || {};
  const H = site.home;
  return `<section class="svc-reviews reveal" id="reviews"><h2>${icon("star")}${esc(t(own.length ? H.svcReviewsTitle : H.reviewsKicker, l))}</h2>
    <div class="svc-rv-sum">${biz.branches.filter((b) => bs[b.id]).map((b) => `<a href="${GR.profiles[b.id]}" target="_blank" rel="noopener"><strong>${esc(bs[b.id].rating)}</strong><span class="stars">★★★★★</span><small>${esc(t(b.name, l))} · ${esc(t(H.reviewsBased, l).replace("{count}", bs[b.id].count))}</small></a>`).join("")}</div>
    ${own.length ? `<div class="svc-rv-grid">${own.map((r) => reviewCard(l, r)).join("")}</div>` : ""}
    ${fill.length ? `<h3 class="svc-rv-general">${esc(t(H.generalReviews, l))}</h3><div class="svc-rv-grid">${fill.map((r) => reviewCard(l, r)).join("")}</div>` : ""}
  </section>`;
}
const SIG = [
  { svc: "dental-implants", case: "implant-rehab-2",
    title: { ar: "زراعة الأسنان", en: "Dental implants" },
    body: { ar: "تعويض السن المفقودة بزرعة ثابتة، بعد تقييم كامل وتخطيط رقمي يبدأ من شكل السنة النهائية.", en: "Replacing missing teeth with fixed implants, after a full assessment and digital planning that starts from the final tooth." },
    tags: [{ ar: "تخطيط رقمي", en: "Digital planning" }, { ar: "دليل جراحي", en: "Surgical guide" }, { ar: "زراعة فورية في الحالات المناسبة", en: "Immediate placement when suitable" }, { ar: "All-on-4 / All-on-6", en: "All-on-4 / All-on-6" }],
    cta: { ar: "احجز تقييم زراعة", en: "Book an implant assessment" }, more: { ar: "صفحة زراعة الأسنان", en: "Dental implants page" } },
  { svc: "cosmetic-restorative-dentistry", case: "smile-1", stack: true,
    title: { ar: "فينير E.max وتجميل الأسنان", en: "E.max veneers and cosmetic dentistry" },
    body: { ar: "قشور خزف رفيعة (E.max) لتعديل لون وشكل الأسنان الأمامية، مع تخطيط الابتسامة ومقاس رقمي بالماسح الضوئي.", en: "Thin E.max ceramic veneers to improve the shade and shape of the front teeth, with smile planning and a digital scan." },
    tags: [{ ar: "فينير E.max", en: "E.max veneers" }, { ar: "فينير كومبوزيت", en: "Composite veneers" }, { ar: "تبييض", en: "Whitening" }, { ar: "تركيبات زيركونيا", en: "Zirconia crowns" }],
    cta: { ar: "احجز استشارة تجميل", en: "Book a cosmetic consultation" }, more: { ar: "صفحة تجميل الأسنان", en: "Cosmetic dentistry page" } },
];
function bookForm(l, opts = {}) {
  const H = site.home;
  return `<form class="book-card reveal" data-book novalidate>
    <div class="book-head"><p class="kicker">${esc(t(H.book.kicker, l))}</p><h2>${esc(t(H.book.title, l))}</h2><p>${esc(t(H.book.lead, l))}</p>${opts.page ? "" : `<p class="book-more"><a href="${P.book(l)}">${esc(t(H.book.pageLink, l))}${icon("arrow", "flip")}</a></p>`}<p class="appt-note appt-note--sm">${icon("clock")}<span>${esc(t(H.apptNote, l))}</span></p></div>
    <fieldset class="book-field"><legend>${esc(t(H.book.service, l))}</legend><div class="chips-pick">${H.book.options.map((o, i) => `<label><input type="radio" name="service" value="${esc(t(o, l))}"${i === 0 ? " checked" : ""}><span>${esc(t(o, l))}</span></label>`).join("")}</div></fieldset>
    <fieldset class="book-field"><legend>${esc(t(H.book.branch, l))}</legend><div class="chips-pick">${biz.branches.filter((x) => x.whatsapp).map((x, i) => `<label><input type="radio" name="branch" value="${esc(x.whatsapp)}" data-name="${esc(t(x.name, l))}"${i === 0 ? " checked" : ""}><span>${esc(t(x.name, l))}</span></label>`).join("")}</div></fieldset>
    <fieldset class="book-field"><legend>${esc(t(H.book.day, l))}</legend><div class="chips-pick">${H.book.days.map((o, i) => `<label><input type="radio" name="day" value="${esc(t(o, l))}"${i === 0 ? " checked" : ""}><span>${esc(t(o, l))}</span></label>`).join("")}</div></fieldset>
    <fieldset class="book-field"><legend>${esc(t(H.book.period, l))}</legend><div class="chips-pick">${H.book.periods.map((o, i) => `<label><input type="radio" name="period" value="${esc(t(o, l))}"${i === 0 ? " checked" : ""}><span>${esc(t(o, l))}</span></label>`).join("")}</div><p class="book-note">${esc(t(H.book.whenNote, l))}</p></fieldset>
    <div class="book-inputs">
      <label class="book-in"><span>${esc(t(H.book.name, l))}</span><input type="text" name="name" autocomplete="name" required maxlength="60"><em class="book-err">${esc(t(H.book.errName, l))}</em></label>
      <label class="book-in"><span>${esc(t(H.book.phone, l))}</span><input type="tel" name="phone" autocomplete="tel" inputmode="tel" dir="ltr" placeholder="01x xxxx xxxx" required maxlength="20"><em class="book-err">${esc(t(H.book.errPhone, l))}</em></label>
    </div>
    <button class="btn btn-primary btn-lg book-submit" type="submit">${icon("whatsapp")}<span>${esc(t(H.book.submit, l))}</span></button>
    <p class="book-privacy">${icon("shield")}<span>${esc(t(H.book.privacy, l))}</span></p>
    <script type="application/json" data-book-msg>${JSON.stringify(t(H.book.msg, l)).replace(/</g, "\\u003c")}</script>
  </form>`;
}
function homePage(l) {
  const H = site.home;
  const doc = biz.team[0];
  const heroVisual = biz.photos.heroClinic
    ? `<figure class="photo hero-photo"><img src="/${biz.photos.heroClinic}" alt="${esc(t(biz.photos.heroAlt, l))}" width="825" height="553" fetchpriority="high"><span class="ask-tag">${l === "ar" ? "صورة توضيحية" : "Illustration"}</span></figure>`
    : `<div class="hero-art" aria-hidden="true"><span class="hero-glyph">${l === "ar" ? "شاين" : "Shine"}</span>${icon("sparkle", "hero-spark")}<span class="hero-ring"></span></div>`;

  const svcOf = (slug) => services.find((x) => x.slug === slug);
  const carousel = (cards, cls) => `<div class="carousel ${cls}" data-carousel><div class="car-track" tabindex="0">${cards}</div>
      <div class="car-nav"><button class="icon-btn" type="button" data-car-prev aria-label="${t(H.prev, l)}">${icon("arrow", "flip car-prev")}</button><button class="icon-btn" type="button" data-car-next aria-label="${t(H.next, l)}">${icon("arrow", "flip")}</button></div></div>`;
  const testimonials = biz.testimonials.length
    ? `<section class="section stories" id="stories"><div class="wrap">${sectionHead(t(H.storiesKicker, l), t(H.storiesTitle, l), t(H.storiesNote, l))}
      ${carousel(
        biz.testimonials
          .map((v) => {
            const sv = svcOf(v.service);
            const media = v.youtubeId
              ? `<iframe src="https://www.youtube-nocookie.com/embed/${v.youtubeId}" title="${esc(t(v.title, l))}" loading="lazy" allowfullscreen></iframe>`
              : `<video controls preload="none" playsinline${v.poster ? ` poster="/${v.poster}"` : ""}><source src="/${v.video}" type="video/mp4"></video>`;
            return `<article class="story">
          <div class="story-media">${media}</div>
          <div class="story-body">${sv ? `<span class="badge">${esc(t(sv.title, l))}</span>` : ""}
            <h3>${esc(t(v.title, l))}</h3>
            ${v.quote ? `<blockquote>«${esc(t(v.quote, l))}»</blockquote>` : ""}
            ${v.name ? `<p class="story-name">${esc(t(v.name, l))}</p>` : ""}
            <div class="story-actions">${btnSheet(l, t(H.bookLikeThis, l), sv, "btn-primary btn-sm")}${v.instagram ? `<a class="btn btn-line btn-sm" href="${v.instagram}" target="_blank" rel="noopener">${icon("instagram")}<span>${t(H.watchInstagram, l)}</span></a>` : ""}</div>
          </div></article>`;
          })
          .join(""),
        "car--stories"
      )}
    </div></section>`
    : "";
  const LV = biz.latestVideos || [];
  const lvItem = (v) => {
    const u = String(v.url || "").split("?")[0];
    if (/facebook\.com\//.test(u)) return `<div class="lv-item lv-item--fb"><iframe src="https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u)}&show_text=false&width=320" title="${esc(t(H.videosTitle, l))}" loading="lazy" allow="encrypted-media; picture-in-picture; web-share" allowfullscreen></iframe></div>`;
    return `<div class="lv-item lv-item--ig"><blockquote class="instagram-media" data-instgrm-permalink="${esc(u)}?utm_source=ig_embed&amp;utm_campaign=loading" data-instgrm-version="14"><a class="lv-fallback" href="${esc(u)}" target="_blank" rel="noopener">${icon("instagram")}<span>${t(H.videosOpen, l)}</span></a></blockquote></div>`;
  };
  const latestVideos = LV.length
    ? `<section class="section latest-videos" id="videos"><div class="wrap">${sectionHead(t(H.videosKicker, l), t(H.videosTitle, l), t(H.videosNote, l))}
      <div class="lv-grid reveal"${LV.some((v) => /instagram\.com\//.test(v.url)) ? " data-ig-embeds" : ""}>${LV.map(lvItem).join("")}</div>
      <div class="lv-more">${biz.social.instagram ? `<a class="btn btn-line btn-sm" href="${biz.social.instagram}" target="_blank" rel="noopener">${icon("instagram")}<span>${t(H.videosFollow, l)}</span></a>` : ""}${biz.social.facebook ? `<a class="btn btn-line btn-sm" href="${biz.social.facebook}" target="_blank" rel="noopener">${icon("facebook")}<span>${t(H.videosFollowFb, l)}</span></a>` : ""}</div>
    </div></section>`
    : "";
  const GR = biz.googleReviews || { items: [], profiles: {}, summary: {} };
  const stars = (n) => `<span class="stars" aria-label="${n}/5">${"★".repeat(n)}<span class="stars-off">${"★".repeat(5 - n)}</span></span>`;
  const gLink = biz.branches.map((b) => GR.profiles && GR.profiles[b.id]).find(Boolean);
  const reviews = GR.items && GR.items.length
    ? `<section class="section reviews" id="reviews"><div class="wrap rv-layout">
      <aside class="rv-panel reveal">
        <p class="kicker">${esc(t(H.reviewsKicker, l))}</p>
        <h2>${esc(t(H.reviewsTitle, l).replace("{total}", reviewTotal()))}</h2>
        ${GR.branchSummary ? `<div class="rv-branches">${biz.branches.filter((b) => GR.branchSummary[b.id]).map((b) => `<a class="rv-score rv-score--br" href="${GR.profiles[b.id] || "#"}" target="_blank" rel="noopener"><strong>${esc(GR.branchSummary[b.id].rating)}</strong><div>${stars(Math.round(+GR.branchSummary[b.id].rating))}<span>${esc(t(b.name, l))} · ${esc(t(H.reviewsBased, l).replace("{count}", GR.branchSummary[b.id].count))}</span></div></a>`).join("")}</div>` : ""}
        ${GR.summary && GR.summary.rating ? `<div class="rv-score"><strong>${esc(GR.summary.rating)}</strong><div>${stars(Math.round(+GR.summary.rating))}<span>${esc(t(H.reviewsBased, l).replace("{count}", GR.summary.count))}</span></div></div>` : ""}
        <p class="rv-note">${esc(t(H.reviewsNote, l))}</p>
        <div class="rv-links">${biz.branches
          .filter((b) => GR.profiles && GR.profiles[b.id])
          .map((b) => `<a class="btn btn-light btn-sm" href="${GR.profiles[b.id]}" target="_blank" rel="noopener">${esc(t(H.reviewsAll, l).replace("{branch}", t(b.name, l)))}</a>`)
          .join("")}${GR.writeReview ? `<a class="btn btn-outline-light btn-sm" href="${GR.writeReview}" target="_blank" rel="noopener">${t(H.reviewsWrite, l)}</a>` : ""}</div>
      </aside>
      ${carousel(
        GR.items
          .filter((r) => !r.noStars && !/ليزر|laser/i.test(r.text || ""))
          .slice(0, 6)
          .map((r) => {
            const br = biz.branches.find((b) => b.id === r.branch);
            const sv = svcOf((r.services || [])[0] || r.service);
            return `<figure class="rv"><div class="rv-top">${r.noStars ? "" : stars(r.stars || 5)}${r.linkBadge ? rvLink(l, r) : `<span class="rv-g">${icon("check")}${t(H.reviewsBadge, l)}</span>`}</div>
            <blockquote lang="${r.lang || "ar"}" dir="${(r.lang || "ar") === "ar" ? "rtl" : "ltr"}">${esc(r.text)}</blockquote>
            <figcaption><span class="rv-av" aria-hidden="true">${esc(String(r.name || "?").trim().charAt(0))}</span><span><strong dir="auto">${esc(r.name)}</strong><small>${[sv ? t(sv.title, l) : "", br ? t(br.name, l) : ""].filter(Boolean).map(esc).join(" · ")}</small></span></figcaption></figure>`;
          })
          .join(""),
        "car--reviews"
      )}
    </div></section>`
    : "";
  const jrCases = J.items.map((x) => (x.caseIndex !== undefined ? biz.cases[x.caseIndex] : x.caseService ? biz.cases.find((k) => k.service === x.caseService) : null)).filter(Boolean);
  // Home gallery order (doctor, Nov 14 2026): 2 implant cases, rehab cases, zirconia, porcelain, then the E.max veneer case
  const emax = biz.cases.find((c) => String(c.images[0].src).includes("smile-1"));
  const galleryCases = biz.cases.filter((c) => !jrCases.includes(c) && c !== emax);
  if (emax) { const pi = galleryCases.findIndex((c) => String(c.images[0].src).includes("porcelain-full")); galleryCases.splice(pi + 1, 0, emax); }
  const caseCats = [...new Set(galleryCases.map((c) => c.service))];
  const cases = galleryCases.length
    ? `<section class="section cases" id="cases"><div class="wrap">
      <div class="s-head s-head--row">${sectionHead(t(J.casesKicker, l), t(H.casesTitle, l), t(H.casesNote, l))}${btnSheet(l, t(H.casesAll, l), null, "btn-line")}</div>
      <div class="case-filters" role="group" aria-label="${esc(t(J.casesKicker, l))}"><button type="button" class="cf is-on" data-cf="" aria-pressed="true">${esc(t(J.casesAllFilter, l))}</button>${caseCats.map((c) => `<button type="button" class="cf" data-cf="${c}" aria-pressed="false">${esc(t(svcOf(c).title, l))}</button>`).join("")}</div>
      ${carousel(galleryCases.map((c) => caseCard(l, c, true).replace('<figure class="case-card"', `<figure class="case-card" data-case="${c.service}"`)).join(""), "car--cases")}
    </div></section>`
    : "";
  const midCta = biz.cases.length || biz.testimonials.length || (GR.items && GR.items.length)
    ? `<section class="mid-cta"><div class="wrap mid-cta-in reveal"><div><h2>${esc(t(H.midCtaTitle, l))}</h2><p>${esc(t(H.midCtaBody, l))}</p></div>${btnSheet(l, t(H.diagnosisCta, l), null, "btn-primary btn-lg")}</div></section>`
    : "";
  const offers = biz.offers.length
    ? `<section class="section offers"><div class="wrap">${sectionHead(t(H.offersKicker, l), "", "")}<div class="offer-grid">${biz.offers
        .map((o) => `<article class="offer"><h3>${esc(t(o.title, l))}</h3><p>${esc(t(o.details, l))}</p>${o.validUntil ? `<p class="muted">${l === "ar" ? "ساري حتى" : "Valid until"} ${esc(o.validUntil)}</p>` : ""}</article>`)
        .join("")}</div></div></section>`
    : "";

  const implSvc = svcOf("dental-implants");
  const whyImplant = `<section class="section why-impl fold-sec" id="why-implants"><div class="wrap">
    ${sectionHead(t(J.whyKicker, l), t(J.whyTitle, l), t(J.whyLead, l))}
    <div class="wi-layout">
      <ol class="wi-grid">${J.whyItems.map((x, i) => `<li class="wi-card reveal" style="--d:${(i % 3) * 70}ms"><span class="wi-ic">${icon(x.icon)}</span><h3>${esc(t(x.title, l))}</h3><p>${esc(t(x.body, l))}</p></li>`).join("")}</ol>
      <aside class="wi-side reveal">
        <figure class="fig wi-fig"><img src="/assets/img/illustrations/guided-implant-planning.webp" alt="${esc(l === "ar" ? "صورة توضيحية لتخطيط مكان الزرعة ودليل جراحي" : "Illustration of implant planning and a surgical guide")}" width="1200" height="900" loading="lazy" decoding="async"><figcaption>${esc(l === "ar" ? "التخطيط بيبدأ من شكل السنة النهائية، وبعدين مكان الزرعة." : "Planning starts from the final tooth, then the implant position.")}<span class="fig-tag">${ILL(l)}</span></figcaption></figure>
        ${(biz.implantSystems || []).length ? `<div class="wi-sys"><p class="jr-label">${esc(t(J.whySystemsLabel, l))}</p><ul>${biz.implantSystems.map((x) => `<li dir="ltr">${esc(x.name)}</li>`).join("")}</ul></div>` : ""}
        <div class="wi-cta">${btnSheet(l, t(J.whyCta, l), implSvc, "btn-primary btn-lg", "wa")}<a class="btn btn-line" href="${P.service(l, "dental-implants")}">${esc(t(J.whyMore, l))}${icon("arrow", "flip")}</a></div>
      </aside>
    </div>
  </div></section>`;
  const orthoArts = articles.filter((a) => a.service === "orthodontics");
  const ortho = `<section class="section ortho-sig fold-sec" id="clear-aligners"><div class="wrap os-grid">
    <div class="os-copy reveal">
      <p class="kicker">${esc(t(J.orthoKicker, l))}</p>
      <h2>${esc(t(J.orthoTitle, l))}</h2>
      <p class="lead">${esc(t(J.orthoLead, l))}</p>
      <ul class="os-points">${J.orthoPoints.map((x) => `<li><span class="wi-ic">${icon(x.icon)}</span><div><strong>${esc(t(x.title, l))}</strong><span>${esc(t(x.body, l))}</span></div></li>`).join("")}</ul>
      <p class="jr-note">${icon("shield")}<span>${esc(t(J.orthoNote, l))}</span></p>
      <div class="wi-cta">${btnSheet(l, t(J.orthoCta, l), svcOf("orthodontics"), "btn-primary btn-lg", "wa")}<a class="btn btn-line" href="${P.service(l, "orthodontics")}">${esc(t(J.orthoMore, l))}${icon("arrow", "flip")}</a></div>
    </div>
    <div class="os-side reveal" style="--d:80ms">
      <figure class="fig wi-fig"><img src="/assets/img/illustrations/clear-aligner-600.webp" alt="${esc(l === "ar" ? "قالب تقويم شفاف" : "A clear aligner tray")}" width="600" height="450" loading="lazy" decoding="async"><figcaption>${esc(l === "ar" ? "قوالب شفافة بتتغير على مراحل." : "Clear trays changed in stages.")}<span class="fig-tag">${ILL(l)}</span></figcaption></figure>
      ${orthoArts.length ? `<div class="os-reads"><p class="jr-label">${esc(t(J.orthoReads, l))}</p><ul>${orthoArts.map((a) => `<li><a href="${P.article(l, a.slug)}">${esc(t(a.title, l))}${icon("arrow", "flip")}</a></li>`).join("")}</ul></div>` : ""}
    </div>
  </div></section>`;
  const devPhoto = (biz.photos.equipment || {}).anesthesia;
  const comfort = `<section class="section comfort-sig fold-sec" id="comfort"><div class="wrap cs-grid">
    <div class="cs-media reveal">${devPhoto ? deviceVisual(l) : `<div class="cs-art" aria-hidden="true"><span class="cs-ring"></span>${icon("pen", "cs-pen")}<span class="cs-flow"><i></i><i></i><i></i></span></div>`}</div>
    <div class="cs-copy reveal" style="--d:80ms">
      <p class="kicker">${esc(t(J.comfortKicker, l))}</p>
      <h2>${esc(t(J.comfortTitle, l))}</h2>
      <p class="cs-en" dir="ltr" lang="en">Computer-Controlled Local Anesthesia</p>
      <p class="lead">${esc(t(J.comfortLead, l))}</p>
      <ul class="cs-points">${J.comfortPoints.map((x) => `<li><span class="cs-ic">${icon(x.icon)}</span><div><strong>${esc(t(x.title, l))}</strong><span>${esc(t(x.body, l))}</span></div></li>`).join("")}</ul>
      <p class="cs-note">${icon("shield")}<span>${esc(t(J.comfortNote, l))}</span></p>
      <div class="cs-cta"><p>${esc(t(J.comfortCtaTitle, l))}</p>${btnSheet(l, t(J.comfortCta, l), svcOf("dental-examination"), "btn-primary btn-lg", "wa")}<a class="btn btn-outline-light" href="${PLP(l, "dental-anxiety")}">${esc(t(J.lpLink, l))}${icon("arrow", "flip")}</a></div>
    </div>
  </div></section>`;

  const body = `
<section class="hero hero--ask">
  <div class="hero-glow" aria-hidden="true"></div>
  <div class="wrap">
    <p class="eyebrow">${icon("pin")}<span>${esc(t(J.brandLine, l))}</span></p>
    <h1 class="hero-title hero-title--ask">${esc(t(J.title, l))}</h1>
    <p class="hero-lead">${esc(t(J.sub, l))}</p>
    <p class="ask-pick">${esc(t(J.pick, l))}</p>
    <ul class="ask-grid">${J.items.map((x) => `<li><a class="ask-card" href="#j-${x.id}" data-journey="${x.id}">${x.img ? `<span class="ask-media"><img src="/${x.img}" alt="" width="600" height="450" ${x.id === "missing" ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">${x.imgTag ? `<em class="ask-tag">${x.imgTag === "case" ? (l === "ar" ? "حالة حقيقية" : "Real case") : x.imgTag === "ill" ? (l === "ar" ? "صورة توضيحية" : "Illustration") : x.imgTag === "dr" ? (l === "ar" ? "د. بشاي مينا" : "Dr. Beshay Mina") : "3D"}</em>` : ""}</span>` : `<span class="ask-ic">${icon(x.icon)}</span>`}<span class="ask-t"><strong>${esc(t(x.label, l))}</strong><small>${esc(t(x.hint, l))}</small></span>${icon("arrow", "flip ask-arrow")}</a></li>`).join("")}</ul>
    <div class="ask-direct"><a class="btn btn-light btn-lg" href="#book">${icon("whatsapp")}<span>${esc(t(J.direct, l))}</span></a><a class="hero-founder" href="#doctor"><span class="hf-label">${esc(t(H.heroFounder, l))}</span><strong>${esc(t(doc.name, l))}</strong><span class="hf-members" dir="ltr">${doc.memberships.map((m) => esc(m.abbr)).join(" · ")}</span></a></div>
  </div>
</section>

<section class="feat-strip" aria-label="${l === "ar" ? "مميزات المركز" : "Why Tooth Shine"}"><div class="wrap"><ul class="fs-list">${[
  ["center", "كل تخصص بأخصائي", "A specialist for every field", "#doctor"],
  ["shield", "أحدث تقنيات التعقيم", "Up-to-date sterilisation", "#why-implants"],
  ["scanner", "تخطيط رقمي وماسح ضوئي", "Digital planning & scanner", "#digital"],
  ["pen", "بنج إلكتروني أخف", "Gentler electronic anaesthesia", "#comfort"],
  ["doc", "تقسيط valU وأمان وسهولة", "Instalments: valU, Aman, Souhoola", P.book(l)],
].map(([ic, ar, en, h]) => `<li><a href="${h}">${icon(ic)}<span>${l === "ar" ? ar : en}</span></a></li>`).join("")}</ul></div></section>

<section class="section doctor doctor--early" id="doctor">
  <div class="wrap doctor-grid">
    <div class="doc-portrait reveal">
      ${doc.photo ? photo(doc.photo, t(doc.name, l), "arch") : `<div class="arch arch--empty" aria-hidden="true"><span class="mono">${l === "ar" ? "ب.م" : "BM"}</span></div>`}
    </div>
    <div class="doc-copy reveal" style="--d:80ms">
      <p class="kicker">${esc(t(H.doctorKicker, l))}</p>
      <h2>${esc(t(doc.name, l))}</h2>
      <p class="doc-role">${esc(t(doc.role, l))}</p>
      <p>${esc(t(H.doctorShort, l))}</p>
      <blockquote class="doc-vision doc-vision--sm"><p>${esc(t(H.drVision, l))}</p><p class="hd-sign" dir="ltr" aria-hidden="true">Dr. Beshay Mina</p></blockquote>
      ${doc.qualifications.length ? `<ul class="quals">${doc.qualifications.map((q) => `<li>${esc(t(q, l))}</li>`).join("")}</ul>` : ""}
      <p class="mini-label">${t(H.interestsLabel, l)}</p>
      ${interestChips(l, doc)}
      <p class="mini-label">${t(H.membershipsLabel, l)}</p>
      <ul class="members">${doc.memberships
        .map((m) => `<li><span class="m-abbr" dir="ltr">${m.abbr}</span><span>${esc(t(m, l))}</span></li>`)
        .join("")}</ul>
      <div class="doc-cta">${btnSheet(l, t(J.whyCta, l), svcOf("dental-implants"), "btn-primary", "wa")}<a class="btn btn-line" href="${P.service(l, "dental-implants")}">${esc(t(J.whyMore, l))}${icon("arrow", "flip")}</a></div>
    </div>
  </div>
  ${biz.team.length > 1
    ? `<div class="wrap team-grid">${biz.team
        .slice(1)
        .map((p) => `<article class="team-card">${photo(p.photo, t(p.name, l), "team-photo", "sparkle")}<h3>${esc(t(p.name, l))}</h3><p>${esc(t(p.role, l))}</p></article>`)
        .join("")}</div>`
    : ""}
</section>

<section class="section signature" id="signature"><div class="wrap">
  ${sectionHead(l === "ar" ? "أهم خدماتنا" : "Our main treatments", l === "ar" ? "زراعة الأسنان وتجميل الأسنان" : "Dental implants and cosmetic dentistry", "")}
  <div class="sig-grid">${SIG.map((g) => { const c = biz.cases.find((k) => String(k.images[0].src).includes(g.case)); return `<article class="sig-card reveal">
    ${c ? `<div class="ip-pair${g.stack ? " ip-pair--stack" : ""}">${c.images.slice(0, 2).map((m, i) => `<div class="ip-pair-ph"><img src="/${esc(m.src)}" srcset="/${esc(m.src.replace(".webp", "-600.webp"))} 600w, /${esc(m.src)} 1200w" sizes="(max-width: 860px) 46vw, 300px" alt="${esc(t(c.title, l))}: ${esc(t(m.label, l))}" width="1200" height="800" loading="lazy" decoding="async"><span class="ba-tag ${i ? "ba-tag--a" : "ba-tag--b"}">${esc(t(m.label, l))}</span></div>`).join("")}</div><p class="sig-real">${icon("check")}<span>${l === "ar" ? "حالة حقيقية من المركز، بموافقة المريض" : "A real case from our centre, with the patient's consent"}</span></p>` : ""}
    <h2 class="sig-h">${esc(t(g.title, l))}</h2>
    <p class="sig-p">${esc(t(g.body, l))}</p>
    <ul class="sig-tags">${g.tags.map((x) => `<li>${esc(t(x, l))}</li>`).join("")}</ul>
    <div class="sig-cta">${btnSheet(l, t(g.cta, l), svcOf(g.svc), "btn-primary", "wa")}<a class="btn btn-line" href="${P.service(l, g.svc)}">${esc(t(g.more, l))}${icon("arrow", "flip")}</a></div>
  </article>`; }).join("")}</div>
</div></section>


<section class="section jr" id="journey">
  <div class="wrap">
    ${sectionHead(t(J.journeyKicker, l), t(J.journeyTitle, l), t(J.journeyNote, l))}
    <div class="jr-tabs" data-tabs data-jr>
      <div class="jr-list" role="tablist" aria-label="${esc(t(J.journeyTitle, l))}">${J.items.map((x, i) => `<button class="jr-tab" type="button" role="tab" id="jt-${x.id}" aria-controls="j-${x.id}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ""} data-track="journey" data-label="${x.id}">${icon(x.icon)}<span>${esc(t(x.label, l))}</span></button>`).join("")}</div>
      ${J.items.map((x) => journeyPanel(l, x)).join("")}
    </div>
  </div>
</section>

${latestVideos}

${cases}

${reviews}
${testimonials}

${whyImplant}

<section class="section digital fold-sec" id="digital">
  <div class="wrap">
    ${sectionHead(t(J.digitalKicker, l), t(J.digitalTitle, l), t(J.digitalLead, l))}
    <ol class="dg-steps">${J.digitalSteps.map((x, i) => `<li class="reveal" style="--d:${i * 70}ms"><span class="dg-n">${i + 1}</span>${icon(x.icon)}<strong>${esc(t(x.title, l))}</strong><span>${esc(t(x.body, l))}</span></li>`).join("")}</ol>
    <div class="x3d-home reveal" id="experience">${x3dBlock(l, ["implant", "guided", "veneer"], { area: "home", headInside: true })}</div>
  </div>
</section>

${comfort}



<section class="section services-sec fold-sec" id="services">
  <div class="wrap">
    ${sectionHead(t(H.servicesKicker, l), t(H.servicesTitle, l), t(H.servicesLead, l), "s-head--split")}
    <div class="svc-tabs reveal" data-tabs>
      <div class="tabs-list" role="tablist" aria-label="${esc(t(H.servicesKicker, l))}">
        ${featured
          .map(
            (s, i) => `<button class="tab" type="button" role="tab" id="tab-${s.slug}" aria-controls="panel-${s.slug}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ""}>
          <span class="tab-n">${i + 1}</span><span class="tab-t"><strong>${esc(t(s.title, l))}</strong><small>${esc(t(s.kicker, l))}</small></span>${icon(s.icon, "tab-ic")}</button>`
          )
          .join("")}
      </div>
      ${featured
        .map(
          (s, i) => `<div class="tab-panel" role="tabpanel" id="panel-${s.slug}" aria-labelledby="tab-${s.slug}" tabindex="0">
        <div class="tp-main">
          <p class="tp-kicker"><span class="tp-n">${i + 1}</span>${esc(t(s.kicker, l))}</p>
          <h3>${esc(t(s.title, l))}</h3>
          <p class="tp-lead">${esc(t(s.intro, l)[0])}</p>
          <div class="tp-actions"><a class="btn btn-primary" href="${P.service(l, s.slug)}">${t(site.ui.learnMore, l)}${icon("arrow", "flip")}</a>${btnSheet(l, t(site.ui.chooseBranch, l), s, "btn-line")}</div>
        </div>
        <div class="tp-side">
          ${s.slug === "dental-implants" && biz.photos.heroClinic ? `<figure class="tp-img"><img src="/${biz.photos.heroClinic}" alt="${esc(t(biz.photos.heroAlt, l))}" loading="lazy" width="1200" height="750"><span class="ask-tag">${l === "ar" ? "صورة توضيحية" : "Illustration"}</span></figure>` : ""}
          <p class="tp-label">${t(site.ui.whyTitle, l)}</p>
          <ul class="ticks">${s.reasons[l].slice(0, 4).map((r) => `<li>${icon("check")}<span>${esc(r)}</span></li>`).join("")}</ul>
        </div>
      </div>`
        )
        .join("")}
    </div>
    <h3 class="sub-title">${esc(t(H.moreServicesTitle, l))}</h3>
    <ul class="mini-grid">
      ${others
        .map(
          (s, i) => `<li class="reveal" style="--d:${(i % 4) * 50}ms"><a class="mini" href="${P.service(l, s.slug)}"><span class="mini-ic">${icon(s.icon)}</span><span class="mini-t"><strong>${esc(t(s.title, l))}</strong><span>${esc(t(s.short, l))}</span></span>${icon("arrow", "flip mini-arrow")}</a></li>`
        )
        .join("")}
    </ul>
  </div>
</section>




${ortho}

${offers}

<section class="book-sec" id="book"><div class="wrap">
  ${bookForm(l)}
</div></section>

<section class="section branches-sec" id="branches">
  <div class="wrap">
    ${sectionHead(t(H.branchesKicker, l), t(H.branchesTitle, l), "")}
    <p class="appt-note reveal">${icon("clock")}<span>${esc(t(H.apptNote, l))}</span></p>
    ${branchesBlock(l, null)}
  </div>
</section>


<section class="section faq-sec" id="faq">
  <div class="wrap faq-grid">
    ${sectionHead(t(H.faqKicker, l), t(H.faqTitle, l), "")}
    ${faqList(l, site.faqs)}
  </div>
</section>

`;

  return layout(
    l,
    { page: "home", title: t(H.title, l), desc: t(H.meta, l), pathAr: P.home("ar"), pathEn: P.home("en"), jsonld: [siteLD(), orgLD(l), faqLD(l, site.faqs)] },
    body,
    null
  );
}

function pageHero(l, crumbs, h1, lead, extra = "") {
  return `<section class="page-hero"><div class="wrap">
    <nav class="crumbs" aria-label="breadcrumb"><ol>${crumbs
      .map(([n, h], i) => (i < crumbs.length - 1 ? `<li><a href="${h}">${esc(n)}</a></li>` : `<li aria-current="page">${esc(n)}</li>`))
      .join("")}</ol></nav>
    <h1>${esc(h1)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ""}${extra}
  </div></section>`;
}

function servicesPage(l) {
  const S = site.servicesPage;
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(S.h1, l), P.services(l)]];
  const body = `${pageHero(l, crumbs, t(S.h1, l), t(S.lead, l))}
<section class="section"><div class="wrap">
  <div class="feat-grid">${featured
    .map(
      (s, i) => `<a class="feat reveal feat--${i + 1}" href="${P.service(l, s.slug)}"><span class="feat-num">${i + 1}</span><span class="feat-ic">${icon(s.icon)}</span><span class="feat-kicker">${esc(t(s.kicker, l))}</span><h2 class="h3">${esc(t(s.title, l))}</h2><p>${esc(t(s.short, l))}</p><span class="feat-more">${t(site.ui.learnMore, l)}${icon("arrow", "flip")}</span></a>`
    )
    .join("")}</div>
  <h2 class="sub-title">${esc(t(site.home.moreServicesTitle, l))}</h2>
  <ul class="mini-grid">${others
    .map(
      (s) => `<li class="reveal"><a class="mini" href="${P.service(l, s.slug)}"><span class="mini-ic">${icon(s.icon)}</span><span class="mini-t"><strong>${esc(t(s.title, l))}</strong><span>${esc(t(s.short, l))}</span></span>${icon("arrow", "flip mini-arrow")}</a></li>`
    )
    .join("")}</ul>
</div></section>
${ctaBand(l, null)}`;
  return layout(
    l,
    { page: "services", title: t(S.title, l), desc: t(S.meta, l), pathAr: P.services("ar"), pathEn: P.services("en"), jsonld: [crumbLD(crumbs)] },
    body,
    null
  );
}

/* ---------- home concern journeys ---------- */
function journeyPanel(l, x) {
  const sv = services.find((y) => y.slug === x.service);
  const c = x.caseIndex !== undefined ? biz.cases[x.caseIndex] : x.caseService ? biz.cases.find((k) => k.service === x.caseService) : null;
  const more = (x.moreCases || []).map((key) => biz.cases.find((k) => String(k.images[0].src).includes(key))).filter((k) => k && k !== c);
  const media = x.x3d ? `<figure class="fig jr-x3d"><a href="#experience" data-open-x3d="${x.x3d}"><img src="/assets/img/3d/${x.x3dPoster}.webp" alt="${esc(t(x.caption, l))}" width="1200" height="800" loading="lazy" decoding="async"><span class="jr-x3d-btn">${icon("cube")}${esc(t(J.open3d, l))}</span></a><figcaption>${esc(t(x.caption, l))}<span class="fig-tag">${esc(t(X.ui.posterTag, l))}</span></figcaption></figure>`
    : x.diagram ? `<figure class="fig g-dg">${diagrams[x.diagram](l)}<figcaption>${esc(t(x.caption, l))}<span class="fig-tag">${l === "ar" ? "رسم توضيحي" : "Diagram"}</span></figcaption></figure>`
    : x.fig ? `<figure class="fig"><img src="/${esc(x.fig.src.replace(".webp", "-600.webp"))}" alt="${esc(t(x.fig.alt, l))}" width="600" height="450" loading="lazy" decoding="async"><figcaption>${esc(t(x.caption, l))}<span class="fig-tag">${l === "ar" ? "صورة توضيحية، وليست حالة مريض" : "Illustration, not a patient case"}</span></figcaption></figure>` : "";
  return `<div class="jr-panel" role="tabpanel" id="j-${x.id}" aria-labelledby="jt-${x.id}" tabindex="0">
    <div class="jr-main">
      <h3>${esc(t(x.label, l))}</h3>
      <p>${esc(t(x.explain, l))}</p>
      <p class="jr-label">${esc(t(J.optionsLabel, l))}</p>
      <ul class="jr-opts">${x.options.map((o) => `<li>${icon("check")}<span>${o.link ? `<a href="${P.service(l, o.link)}">${esc(t(o, l))}</a>` : esc(t(o, l))}</span></li>`).join("")}</ul>
      ${x.comfortLink ? `<a class="jr-comfort" href="#comfort">${icon("pen")}<span>${esc(t(x.comfortLink, l))}</span>${icon("arrow", "flip")}</a><a class="jr-comfort" href="${PLP(l, "dental-anxiety")}">${icon("ear")}<span>${esc(t(J.lpLink, l))}</span>${icon("arrow", "flip")}</a>` : ""}
      <div class="jr-cta">${btnSheet(l, esc(t(x.cta, l)), sv, "btn-primary btn-lg", "wa")}${sv ? `<a class="btn btn-line" href="${P.service(l, sv.slug)}">${esc(t(J.readMore, l))}${icon("arrow", "flip")}</a>` : ""}</div>
      <p class="jr-note">${icon("shield")}<span>${esc(t(J.journeyNote, l))}</span></p>
    </div>
    <div class="jr-side">${media}${c ? `<p class="jr-label">${esc(t(more.length ? J.casesLabel || J.caseLabel : J.caseLabel, l))}</p>${caseCard(l, c, false)}${more.map((k) => caseCard(l, k, false)).join("")}` : ""}</div>
  </div>`;
}

/* ---------- real clinic cases ---------- */
const CS = require("./content/case-stories.js");
function caseStory(l, c) {
  const imgs = c.images || [{ src: c.before }];
  const key = String(imgs[0].src).split("/").pop().replace(/\.[a-z]+$/, "");
  const st = CS[key];
  if (!st) return "";
  return `<details class="case-story"><summary>${esc(t(CS.label, l))}</summary><p class="cs-concern">${esc(t(st.concern, l))}</p><ol>${st.steps.map((x) => `<li>${esc(t(x, l))}</li>`).join("")}</ol><p class="cs-result">${icon("check")}<span>${esc(t(st.result, l))}</span></p></details>`;
}
function caseCard(l, c, badge) {
  const sv = services.find((x) => x.slug === c.service);
  const imgs = c.images || [{ src: c.before, label: { ar: "قبل", en: "Before" } }, { src: c.after, label: { ar: "بعد", en: "After" } }];
  const n = imgs.length;
  return `<figure class="case-card"><div class="case-set case-set--${n}">${imgs.map((m) => `<div class="case-ph"><img src="/${esc(m.src)}" alt="${esc(t(c.title, l))}: ${esc(t(m.label, l))}" loading="lazy" decoding="async"><span>${esc(t(m.label, l))}</span></div>`).join("")}</div><figcaption>${badge && sv ? `<a class="badge" href="${P.service(l, sv.slug)}">${esc(t(sv.title, l))}</a>` : ""}<h3>${esc(t(c.title, l))}</h3>${caseStory(l, c)}</figcaption></figure>`;
}
/* extra service sections (Nov 14 2026): surgical extraction, extraction for orthodontics */
function extraSections(l, s) {
  return (s.extra || []).map((x) => `<section class="svc-tq svc-extra reveal" id="${x.id}"><h2>${esc(t(x.title, l))}</h2>${x.lead ? `<p class="svc-tq-lead">${esc(t(x.lead, l))}</p>` : ""}
    ${x.when ? `<p class="mini-label">${esc(t(x.whenLabel, l))}</p><ul class="ticks">${x.when.map((r) => `<li>${icon("check")}<span>${esc(t(r, l))}</span></li>`).join("")}</ul>` : ""}
    <div class="tq-grid">${x.items.map((it, i) => `<article class="tq-card${x.steps ? " tq-step" : ""}"><span class="mini-ic">${icon(it.icon)}</span>${x.steps ? `<span class="tq-num">${i + 1}</span>` : ""}<h3>${esc(t(it.title, l))}</h3><p>${esc(t(it.body, l))}</p></article>`).join("")}</div>
    ${x.note ? `<p class="svc-cases-note">${icon("shield")} ${esc(t(x.note, l))}</p>` : ""}${x.casesLink ? `<p><a class="ip-link" href="#cases">${esc(t(x.casesLink, l))}${icon("arrow", "flip")}</a></p>` : ""}</section>`).join("");
}
function serviceCases(l, s) {
  const list = biz.cases.filter((c) => c.service !== s.slug && (c.alsoIn || []).includes(s.slug)).concat(biz.cases.filter((c) => c.service === s.slug));
  if (!list.length) return "";
  return `<section class="svc-cases reveal" id="cases"><h2>${esc(t(site.home.casesTitle, l))}</h2><p class="svc-cases-note">${esc(t(site.home.casesNote, l))}</p><div class="cases-grid">${list.map((c) => caseCard(l, c, false)).join("")}</div></section>`;
}

/* ---------- explained guide (implants) ---------- */
const md = (x) => esc(x).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
const ILL = (l) => (l === "ar" ? "صورة توضيحية، وليست حالة مريض" : "Illustration, not a patient case");
function guideToc(l, s) {
  const G = s.guide;
  return `<nav class="g-toc reveal" aria-label="${esc(t(G.tocTitle, l))}"><p class="kicker">${esc(t(G.tocTitle, l))}</p><ol>${G.sections.map((x) => `<li><a href="#${x.id}">${esc(t(x.title, l))}</a></li>`).join("")}${biz.cases.some((c) => c.service === s.slug) ? `<li><a href="#cases">${esc(t(site.home.casesTitle, l))}</a></li>` : ""}<li><a href="#faq">${t(site.ui.faqTitle, l)}</a></li></ol>${btnSheet(l, esc(t(G.cta, l)), s, "btn-primary", "wa")}</nav>`;
}
function guideBlock(l, s, b) {
  if (b.p) return `<p>${md(t(b.p, l))}</p>`;
  if (b.h) return `<h3>${esc(t(b.h, l))}</h3>`;
  if (b.ul) return `<ul class="ticks">${b.ul[l].map((x) => `<li>${icon("check")}<span>${md(x)}</span></li>`).join("")}</ul>`;
  if (b.ol) return `<ol class="g-steps">${b.ol[l].map((x) => `<li>${md(x)}</li>`).join("")}</ol>`;
  if (b.table) { const T = b.table[l]; return `<div class="cmp-wrap"><table class="cmp"><thead><tr>${T.cols.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${T.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${md(c)}</td>` : `<th scope="row">${md(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`; }
  if (b.fig) { const f = b.fig; return `<figure class="fig g-fig"><img src="/${esc(f.src)}" srcset="/${esc(f.src.replace(".webp", "-600.webp"))} 600w, /${esc(f.src)} 1200w" sizes="(max-width: 640px) 92vw, 640px" alt="${esc(t(f.alt, l))}" width="1200" height="900" loading="lazy" decoding="async"><figcaption>${esc(t(f.caption, l))}<span class="fig-tag">${ILL(l)}</span></figcaption></figure>`; }
  if (b.diagram) return `<figure class="fig g-fig g-dg">${diagrams[b.diagram](l)}<figcaption>${esc(t(b.caption, l))}<span class="fig-tag">${l === "ar" ? "رسم توضيحي، وليس حالة مريض" : "Diagram, not a patient case"}</span></figcaption></figure>`;
  if (b.links) return `<nav class="see-also" aria-label="${esc(t(site.ui.seeAlso, l))}"><span>${esc(t(site.ui.seeAlso, l))}</span>${b.links.map((x) => { const o = services.find((y) => y.slug === x); return o ? `<a href="${P.service(l, o.slug)}">${esc(t(o.title, l))}${icon("arrow", "flip")}</a>` : ""; }).join("")}</nav>`;
  if (b.cta) return `<div class="g-cta">${btnSheet(l, esc(t(s.guide.cta, l)), s, "btn-primary", "wa")}</div>`;
  return "";
}
function guideSections(l, s) {
  return s.guide.sections.map((x, i) => `<section class="g-sec reveal" id="${x.id}"><h2><span class="g-num">${i + 1}</span>${esc(t(x.title, l))}</h2>${x.blocks.map((b) => guideBlock(l, s, b)).join("")}</section>`).join("");
}

/* ---------- dental implant page (patient-first) ---------- */
const IPKEY = "implant-eval";
function ipWa(l, b, cls = "") {
  if (!b.whatsapp) return "";
  const href = `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(waText(l, t(IP.waService, l), b))}`;
  return `<a class="btn btn-wa ${cls}" href="${href}" target="_blank" rel="noopener" data-act="wa" data-wa data-branch="${b.id}" data-service="${IPKEY}">${icon("whatsapp")}<span>${esc(t(LP.common.waBranch, l).replace("{branch}", t(b.name, l)))}</span></a>`;
}
function ipBookBtn(l, label, cls = "btn-primary btn-lg") {
  return `<a class="btn ${cls}" href="${P.branches(l)}" data-sheet data-mode="wa" data-service="${IPKEY}">${icon("whatsapp")}<span>${esc(label)}</span></a>`;
}
function baSlider(l, c, eager) {
  const [b, a] = c.images;
  const lz = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  const src6 = (x) => x.replace(".webp", "-600.webp");
  const im = (m, cls) => `<img class="${cls}" src="/${esc(m.src)}" srcset="/${esc(src6(m.src))} 600w, /${esc(m.src)} 1200w" sizes="(max-width: 860px) 94vw, 560px" alt="${esc(t(c.title, l))}: ${esc(t(m.label, l))}" width="1200" height="800" ${lz} decoding="async">`;
  return `<div class="ba" data-ba style="--p:50%">${im(a, "ba-after")}<div class="ba-before">${im(b, "")}</div>
    <span class="ba-tag ba-tag--b">${esc(t(b.label, l))}</span><span class="ba-tag ba-tag--a">${esc(t(a.label, l))}</span>
    <span class="ba-handle" aria-hidden="true"><i></i></span>
    <input type="range" min="0" max="100" value="50" aria-label="${esc(t(IP.cases.slide, l))}" data-ba-range></div>`;
}
function ipCaseCard(l, c, i) {
  const n = (c.images || []).length;
  const media = c.slider ? baSlider(l, c, false)
    : `<div class="case-set case-set--${n}">${c.images.map((m) => `<div class="case-ph"><img src="/${esc(m.src)}" alt="${esc(t(c.title, l))}: ${esc(t(m.label, l))}" loading="lazy" decoding="async"><span>${esc(t(m.label, l))}</span></div>`).join("")}</div>`;
  return `<figure class="case-card ip-case${c.slider ? " ip-case--wide" : ""}" data-case-view="${esc(String(c.images[0].src).split("/").pop())}">${media}<figcaption><span class="ip-real">${icon("check")}${l === "ar" ? "حالة حقيقية" : "Real case"}</span><h3>${esc(t(c.title, l))}</h3>${caseStory(l, c)}</figcaption></figure>`;
}
function implantPage(l, s) {
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(site.ui.nav.services, l), P.services(l)], [t(s.title, l), P.service(l, s.slug)]];
  const H = IP.hero;
  const cases = biz.cases.filter((c) => c.service === s.slug);
  const heroCase = cases.find((c) => c.hero);
  const GR = biz.googleReviews || {};
  const bs = GR.branchSummary || {};
  const rating = biz.branches.filter((b) => bs[b.id]).map((b) => `${bs[b.id].rating}★ ${t(b.name, l)}`).join(" · ");
  const doc = biz.team[0] || {};
  const mem = (doc.memberships || []).map((m) => m.abbr).join(" · ");
  const sec = (id, cls, inner) => `<section class="section ${cls}"${id ? ` id="${id}"` : ""}><div class="wrap">${inner}</div></section>`;
  const head2 = (k, ti, le) => `<div class="s-head">${k ? `<p class="kicker">${esc(t(k, l))}</p>` : ""}<h2>${esc(t(ti, l))}</h2>${le ? `<p class="lead">${esc(t(le, l))}</p>` : ""}</div>`;
  const hero = `<section class="ip-hero"><div class="wrap">
    <nav class="crumbs" aria-label="breadcrumb"><ol>${crumbs.map(([n, h], i) => (i < crumbs.length - 1 ? `<li><a href="${h}">${esc(n)}</a></li>` : `<li aria-current="page">${esc(n)}</li>`)).join("")}</ol></nav>
    <div class="ip-hero-in">
      <div class="ip-hero-copy">
        <h1><span class="ip-kw">${esc(t(H.kw, l))}</span>${esc(t(H.h1, l))}</h1>
        <p class="ip-lead">${esc(t(H.lead, l))}</p>
        <div class="ip-hero-cta">${ipBookBtn(l, t(H.cta, l))}<a class="btn btn-line btn-lg" href="#cases">${icon("check")}<span>${esc(t(H.cta2, l))}</span></a></div>
        <ul class="ip-trust">${rating ? `<li>${icon("star")}<span>${esc((l === "ar" ? "تقييمات Google الحقيقية: " : "Real Google reviews: ") + rating)}</span></li>` : ""}${mem ? `<li>${icon("shield")}<span>${esc((l === "ar" ? "د. بشاي مينا · عضو " : "Dr. Beshay Mina · member of ") + mem)}</span></li>` : ""}<li>${icon("pin")}<span>${esc(l === "ar" ? "فرعين: سبورتنج والعجمي" : "Two branches: Sporting and Agami")}</span></li></ul>
      </div>
      ${heroCase ? `<figure class="ip-hero-media">${heroCase.slider ? baSlider(l, heroCase, true) : `<div class="ip-pair">${heroCase.images.map((m, i) => `<div class="ip-pair-ph"><img src="/${esc(m.src)}" srcset="/${esc(m.src.replace(".webp", "-600.webp"))} 600w, /${esc(m.src)} 1200w" sizes="(max-width: 960px) 47vw, 300px" alt="${esc(t(heroCase.title, l))}: ${esc(t(m.label, l))}" width="1200" height="800" fetchpriority="high" decoding="async"><span class="ba-tag ${i ? "ba-tag--a" : "ba-tag--b"}">${esc(t(m.label, l))}</span></div>`).join("")}</div>`}<figcaption>${icon("check")}<span>${esc(t(H.caseNote, l))}</span></figcaption></figure>` : ""}
    </div>
  </div></section>`;
  const gallery = sec("cases", "ip-cases", `${head2(IP.cases.kicker, IP.cases.title, IP.cases.lead)}
    <div class="ip-case-grid">${cases.filter((c) => c !== heroCase).map((c, i) => ipCaseCard(l, c, i)).join("")}</div>
    <p class="ip-note">${esc(t(IP.cases.note, l))}</p>
    <div class="ip-cta">${ipBookBtn(l, t(IP.cases.cta, l))}</div>`);
  const why = sec("why", "ip-why", `${head2(IP.why.kicker, IP.why.title, "")}
    <ol class="wi-grid">${J.whyItems.map((x, i) => `<li class="wi-card reveal" style="--d:${(i % 3) * 70}ms"><span class="wi-ic">${icon(x.icon)}</span><h3>${esc(t(x.title, l))}</h3><p>${esc(t(x.body, l))}</p></li>`).join("")}</ol>
    ${(biz.implantSystems || []).length ? `<div class="wi-sys wi-sys--row"><p class="jr-label">${esc(t(IP.why.systemsLabel, l))}</p><ul>${biz.implantSystems.map((x) => `<li dir="ltr">${esc(x.name)}</li>`).join("")}</ul></div>` : ""}`);
  const C = IP.comfort;
  const comfort = sec("comfort", "ip-comfort", `<div class="ip-comfort-in">
    <div>${head2(C.kicker, C.title, "")}<p class="ip-p">${esc(t(C.body, l))}</p>
      <ul class="ticks">${C.points.map((x) => `<li>${icon("check")}<span>${esc(t(x, l))}</span></li>`).join("")}</ul>
      <p class="ip-small">${esc(t(C.note, l))}</p>
      <a class="ip-link" href="${PLP(l, "dental-anxiety")}">${esc(t(C.link, l))}${icon("arrow", "flip")}</a></div>
    <div class="ip-comfort-art">${ccladAnim(l)}</div></div>`);
  const W = IP.what;
  const what = sec("what", "ip-what", `<div class="ip-what-in">
    <figure class="fig ip-fig"><img src="/assets/img/illustrations/implant-parts.webp" srcset="/assets/img/illustrations/implant-parts-600.webp 600w, /assets/img/illustrations/implant-parts.webp 1200w" sizes="(max-width: 860px) 94vw, 520px" alt="${esc(t(W.alt, l))}" width="1200" height="900" loading="lazy" decoding="async"><figcaption><span class="fig-tag">${ILL(l)}</span></figcaption></figure>
    <div>${head2(W.kicker, W.title, "")}<p class="ip-p">${esc(t(W.body, l))}</p><ul class="ticks">${W.parts.map((x) => `<li>${icon("check")}<span>${esc(t(x, l))}</span></li>`).join("")}</ul></div></div>`);
  const compare = sec("implant-vs-bridge", "ip-compare", `<div class="narrow">${head2("", IP.compare.title, IP.compare.lead)}${cmpTable(l, IP.compare)}<p class="cmp-note">${esc(t(IP.compare.note, l))}</p></div>`);
  const journey = sec("journey", "ip-journey", `${head2("", IP.journey.title, "")}<ol class="ip-steps">${IP.journey.steps.map((x, i) => `<li class="reveal" style="--d:${i * 50}ms"><span class="ip-n">${i + 1}</span><h3>${esc(t(x.t, l))}</h3><p>${esc(t(x.d, l))}</p></li>`).join("")}</ol><p class="ip-note">${esc(t(IP.journey.note, l))}</p><div class="ip-cta">${ipBookBtn(l, t(H.cta, l))}</div>`);
  const faq = `<section class="section faq-sec ip-faq" id="faq"><div class="wrap faq-grid">${sectionHead("", t(IP.faqTitle, l), "")}${faqList(l, IP.faqs)}</div></section>`;
  const B = IP.book;
  const book = `<section class="lp-book ip-book" id="book"><div class="wrap">
    <div class="s-head"><h2>${esc(t(IP.book2.title, l))}</h2><p class="lead">${esc(t(B.lead, l))}</p></div>
    <div class="lp-branches">${biz.branches.map((b) => `<article class="lp-br${b.priority ? " is-main" : ""}"><div class="lp-br-top"><h3>${esc(t(b.name, l))}</h3></div>
      <p class="lp-br-meta">${icon("pin")}<span>${esc(t(b.address, l) || t(b.area, l))}</span></p>
      ${t(b.hours, l) ? `<p class="lp-br-meta">${icon("clock")}<span>${esc(t(b.hours, l))}</span></p>` : ""}
      <div class="lp-br-act">${ipWa(l, b, "btn-lg")}${lpCall(l, b)}${b.mapsUrl ? `<a class="btn btn-ghost" data-act="map" data-branch="${b.id}" href="${b.mapsUrl}" target="_blank" rel="noopener">${icon("pin")}<span>${t(site.ui.directions, l)}</span></a>` : ""}</div></article>`).join("")}</div>
    <p class="book-privacy">${icon("shield")}<span>${esc(t(B.privacy, l))}</span></p>
  </div></section>`;
  const guide = s.guide ? sec("guide", "ip-guide", `<div class="narrow">${head2("", IP.guide.title, IP.guide.lead)}
    <div class="ip-acc">${s.guide.sections.filter((x) => x.id !== "implant-vs-bridge").map((x) => `<details class="ip-acc-item" id="${x.id}"><summary><h3>${esc(t(x.title, l))}</h3><span class="faq-ic">${icon("plus")}</span></summary><div class="ip-acc-body">${x.blocks.filter((b) => !b.cta).map((b) => guideBlock(l, s, b)).join("")}</div></details>`).join("")}</div>
    ${(s.seeAlso || []).length ? `<nav class="see-also" aria-label="${esc(t(site.ui.seeAlso, l))}"><span>${esc(t(site.ui.seeAlso, l))}</span>${s.seeAlso.map((x) => { const o = services.find((y) => y.slug === x); return o ? `<a href="${P.service(l, o.slug)}">${esc(t(o.title, l))}${icon("arrow", "flip")}</a>` : ""; }).join("")}</nav>` : ""}
    <p class="g-reviewed">${icon("check")}<span>${esc(t(IP.reviewed, l))}</span></p></div>`) : "";
  const reviews = `<section class="section ip-reviews"><div class="wrap narrow">${serviceReviews(l, s)}</div></section>`;
  const img = (src, alt, w, h, sizes, tag, extra = "") => {
    const s6 = src.replace(/\.(webp|jpg)$/, "-600.webp");
    return `<figure class="ip-fig2${tag ? "" : " ip-fig2--photo"}"><img src="/${src}" srcset="/${s6} 600w, /${src} ${w}w" sizes="${sizes}" alt="${esc(alt)}" width="${w}" height="${h}" ${extra || 'loading="lazy"'} decoding="async">${tag ? `<figcaption><span class="fig-tag">${tag}</span></figcaption>` : ""}</figure>`;
  };
  const sents = (arr) => arr.map((x) => `<p>${esc(t(x, l))}</p>`).join("");
  const feat = (id, cls, title, body, media, after = "") => `<section class="section ip-feat ${cls}" id="${id}"><div class="wrap ip-feat-in"><div class="ip-feat-media reveal">${media}</div><div class="ip-feat-copy reveal"><h2>${esc(t(title, l))}</h2>${sents(body)}${after}</div></div></section>`;

  // Doctor introduction (after the hero, not replacing it)
  const D = IP.dr, E = IP.exp;
  const drIntro = `<section class="section ip-drsec" id="doctor"><div class="wrap ip-feat-in">
    <figure class="ip-dr-photo reveal"><img src="/assets/img/dr-beshay-hero.webp" srcset="/assets/img/dr-beshay-hero-600.webp 600w, /assets/img/dr-beshay-hero.webp 900w" sizes="(max-width: 860px) 80vw, 420px" alt="${esc(t(D.alt, l))}" width="900" height="1165" loading="lazy" decoding="async"><figcaption><strong>${esc(t(doc.name, l))}</strong><span>${esc(t(doc.role, l))}</span></figcaption></figure>
    <div class="ip-feat-copy reveal"><p class="kicker">${esc(t(D.kicker, l))}</p><h2>${esc(t(doc.name, l))}</h2><ul class="ip-members">${doc.memberships.map((m) => `<li>${icon("shield")}<span><strong>${esc(t(m, l))}</strong><em dir="ltr">${esc(m.abbr)}</em></span></li>`).join("")}</ul><p>${esc(t(D.lead, l))}</p><p>${esc(t(site.home.drVision, l))}</p>
      <div class="ip-hero-cta">${ipBookBtn(l, t(H.cta, l))}</div></div>
  </div></section>`;
  // 2. Experience & memberships
  const exp = `<section class="section ip-exp" id="experience"><div class="wrap">
    <div class="s-head"><h2>${esc(t(E.title, l))}</h2></div>
    <ul class="ip-exp-grid">
      ${E.items.map((m) => `<li class="reveal"><span class="ip-exp-abbr" dir="ltr">${m.abbr}</span><span>${esc(t(m, l))}</span></li>`).join("")}
      <li class="reveal"><span class="ip-exp-ic">${icon("center")}</span><span>${esc(t(E.founder, l))}</span></li>
      ${biz.branches.filter((b) => bs[b.id]).length ? `<li class="reveal"><span class="ip-exp-ic">${icon("star")}</span><span>${esc(t(E.reviews, l))}: ${biz.branches.filter((b) => bs[b.id]).map((b) => `${esc(bs[b.id].rating)}★ ${esc(t(b.name, l))}`).join(" · ")}</span></li>` : ""}
    </ul>
  </div></section>`;

  // 3. Digital planning
  const PL = IP.plan;
  const plan = feat("planning", "", PL.title, PL.body, img("assets/img/illustrations/guided-implant-planning.webp", t(PL.alt, l), 1200, 900, "(max-width: 860px) 92vw, 540px", ILL(l)));

  // 5. Flapless  6. Immediate
  const FL = IP.flapless, IM = IP.immediate;
  const flapless = feat("flapless", "", FL.title, FL.body, img("assets/img/hero-implant.webp", t(FL.alt, l), 825, 553, "(max-width: 860px) 92vw, 540px", ILL(l)));
  const immediate = feat("immediate", "ip-feat--rev", IM.title, IM.body, img("assets/img/hero-implant-photo.webp", t(IM.alt, l), 1200, 750, "(max-width: 860px) 92vw, 540px", ILL(l)));

  const ED = IP.edu;
  const suit = `<section class="section ip-edu" id="suitability"><div class="wrap narrow"><div class="s-head"><h2>${esc(t(ED.suitTitle, l))}</h2></div><ul class="ip-suit ip-suit--wide">${ED.suit.map((x) => `<li class="reveal">${icon(x.icon)}<span>${esc(t(x, l))}</span></li>`).join("")}</ul><p class="ip-note">${esc(t(ED.suitNote, l))}</p></div></section>`;
  const ivb = videoBlock(l, "services", s.slug);
  const body = `${hero}
<div class="wrap">${mrLine(l)}</div>
${drIntro}
${exp}
${why}
${plan}
${comfort}
${flapless}
${immediate}
${gallery}
${what}
${compare}
${journey}
${suit}
${reviews}
${ivb.html ? `<section class="section"><div class="wrap">${ivb.html}</div></section>` : ""}
${svcArts(s.slug).length ? `<section class="section ip-guide-arts" id="guide"><div class="wrap">${sectionHead("", t(site.ui.hubArticles, l).replace("{service}", t(s.title, l)), "")}<div class="art-grid">${svcArts(s.slug).map((a, i) => articleCard(l, a, i % 3)).join("")}</div></div></section>` : ""}
${faq}
${book}
${guide}
<p class="wrap disclaimer">${esc(t(site.ui.disclaimer, l))}</p>`;
  const procLD = { "@context": "https://schema.org", "@type": "MedicalProcedure", name: t(s.title, l), procedureType: "https://schema.org/SurgicalProcedure", bodyLocation: l === "ar" ? "الفك والأسنان" : "Jaw and teeth", url: abs(P.service(l, s.slug)), description: t(IP.meta, l) };
  return layout(l, { page: "service page-implant", title: t(IP.title, l), desc: t(IP.meta, l), pathAr: P.service("ar", s.slug), pathEn: P.service("en", s.slug), jsonld: [crumbLD(crumbs), faqLD(l, IP.faqs), procLD, ...ivb.ld], extraSvc: { [IPKEY]: t(IP.waService, l) } }, body, s);
}

function servicePage(l, s) {
  if (s.slug === "dental-implants") return implantPage(l, s);
  const crumbs = [
    [t(site.ui.breadcrumbHome, l), P.home(l)],
    [t(site.ui.nav.services, l), P.services(l)],
    [t(s.title, l), P.service(l, s.slug)],
  ];
  const techItems = s.tech.map((id) => tech.find((x) => x.id === id)).filter(Boolean);
  const related = (s.featured ? featured.filter((x) => x.slug !== s.slug) : [...featured.slice(0, 2), ...others.filter((x) => x.slug !== s.slug).slice(0, 1)]).slice(0, 3);
  const extra = `<div class="hero-actions">${btnSheet(l, t(site.ui.chooseBranch, l), s)}<a class="btn btn-line" href="#faq">${t(site.ui.faqTitle, l)}</a></div>`;
  const vb = videoBlock(l, "services", s.slug);
  const body = `${pageHero(l, crumbs, t(s.title, l), t(s.short, l), extra + mrLine(l))}
<section class="section svc"><div class="wrap svc-grid">
  <article class="svc-main">
    <div class="svc-intro reveal">${t(s.intro, l).map((p) => `<p>${esc(p)}</p>`).join("")}</div>
    ${s.guide ? guideToc(l, s) : ""}
    ${s.highlight ? `<aside class="svc-hl reveal"><p class="kicker">${esc(t(s.highlight.kicker, l))}</p><h2>${esc(t(s.highlight.title, l))}</h2><p>${esc(t(s.highlight.body, l))}</p><a class="btn btn-primary" href="#techniques">${esc(t(s.highlight.cta, l))}${icon("arrow", "flip")}</a></aside>` : ""}
    <div class="svc-two">
      <section class="svc-block reveal"><h2>${icon("list")}${t(site.ui.whyTitle, l)}</h2><ul class="ticks">${s.reasons[l].map((r) => `<li>${icon("check")}<span>${esc(r)}</span></li>`).join("")}</ul></section>
      <section class="svc-block reveal"><h2>${icon("doc")}${t(site.ui.assessTitle, l)}</h2><ol class="nums">${s.assessment[l].map((r) => `<li><span>${esc(r)}</span></li>`).join("")}</ol></section>
    </div>
    ${s.techniques ? `<section class="svc-tq reveal" id="techniques"><h2>${esc(t(s.techniques.title, l))}</h2>${s.techniques.lead ? `<p class="svc-tq-lead">${esc(t(s.techniques.lead, l))}</p>` : ""}<div class="tq-grid">${s.techniques.items.map((x, i) => `<article class="tq-card${s.techniques.steps ? " tq-step" : ""}"><span class="mini-ic">${icon(x.icon)}</span>${s.techniques.steps ? `<span class="tq-num">${i + 1}</span>` : ""}<h3>${esc(t(x.title, l))}</h3>${l === "ar" ? `<p class="tq-en" dir="ltr">${esc(x.name)}</p>` : ""}<p>${esc(t(x.body, l))}</p></article>`).join("")}</div></section>` : ""}
    ${extraSections(l, s)}
    ${s.guide ? guideSections(l, s) : ""}
    ${(s.figures || []).length ? `<section class="svc-figs reveal"><div class="figs">${s.figures.map((f) => `<figure class="fig"><img src="/${esc(f.src)}" srcset="/${esc(f.src.replace(".webp", "-600.webp"))} 600w, /${esc(f.src)} 1200w" sizes="(max-width: 640px) 92vw, (max-width: 1100px) 45vw, 380px" alt="${esc(t(f.alt, l))}" width="1200" height="900" loading="lazy" decoding="async"><figcaption>${esc(t(f.caption, l))}<span class="fig-tag">${l === "ar" ? "صورة توضيحية، وليست حالة مريض" : "Illustration, not a patient case"}</span></figcaption></figure>`).join("")}</div></section>` : ""}
    ${serviceCases(l, s)}
    ${vb.html}
    ${s.compare ? `<section class="svc-cmp reveal"><h2>${esc(t(s.compare.title, l))}</h2><div class="cmp-wrap"><table class="cmp"><thead><tr>${s.compare.cols.map((c) => `<th scope="col">${esc(t(c, l))}</th>`).join("")}</tr></thead><tbody>${s.compare.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(t(c, l))}</td>` : `<th scope="row">${esc(t(c, l))}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>${s.compare.note ? `<p class="cmp-note">${esc(t(s.compare.note, l))}</p>` : ""}</section>` : ""}
    ${(s.seeAlso || []).length ? `<nav class="see-also reveal" aria-label="${esc(t(site.ui.seeAlso, l))}"><span>${esc(t(site.ui.seeAlso, l))}</span>${s.seeAlso.map((x) => { const o = services.find((y) => y.slug === x); return o ? `<a href="${P.service(l, o.slug)}">${esc(t(o.title, l))}${icon("arrow", "flip")}</a>` : ""; }).join("")}</nav>` : ""}
    ${techItems.length ? `<section class="svc-tech reveal"><h2>${t(site.ui.techTitle, l)}</h2><div class="svc-tech-list">${techItems.map((x) => `<a class="svc-tech-item" href="${P.home(l)}#experience"><span class="mini-ic">${icon(x.icon)}</span><span><strong>${esc(t(x.title, l))}</strong><span>${esc(t(x.body, l))}</span></span></a>`).join("")}</div></section>` : ""}
    ${s.showImplantSystems ? implantSystemsSection(l) : ""}
    ${serviceReviews(l, s)}
    <section class="svc-faq" id="faq"><h2>${t(site.ui.faqTitle, l)}</h2>${faqList(l, s.faqs)}</section>
    ${s.guide && s.guide.reviewed ? `<p class="g-reviewed">${icon("check")}<span>${esc(t(s.guide.reviewed, l))}</span></p>` : ""}
    ${svcArts(s.slug).length ? `<section class="svc-articles" id="guide"><h2>${esc(t(site.ui.hubArticles, l).replace("{service}", t(s.title, l)))}</h2><div class="art-grid art-grid--2">${svcArts(s.slug).map((a, i) => articleCard(l, a, i % 2)).join("")}</div></section>` : ""}
    <p class="disclaimer">${esc(t(site.ui.disclaimer, l))}</p>
  </article>
  <aside class="svc-aside" aria-label="${t(site.ui.branches, l)}">
    <div class="aside-card">
      <p class="kicker">${t(site.ui.contactVia, l)}</p>
      <h2 class="h4">${esc(t(site.ui.serviceCtaTitle, l).replace("{service}", t(s.title, l)))}</h2>
      ${biz.branches
        .map(
          (b) => `<div class="aside-branch${b.priority ? " is-priority" : ""}"><div class="ab-name"><strong>${esc(t(b.name, l))}</strong></div><div class="ab-actions">${btnWA(l, b, s, "btn-sm")}${btnCall(l, b, "btn-sm")}</div></div>`
        )
        .join("")}
      <a class="aside-link" href="${P.branches(l)}">${icon("pin")}${t(site.ui.nav.branches, l)}</a>
    </div>
  </aside>
</div></section>
<section class="section related"><div class="wrap">
  <h2 class="sub-title">${t(site.ui.relatedTitle, l)}</h2>
  <ul class="mini-grid">${related
    .map((x) => `<li><a class="mini" href="${P.service(l, x.slug)}"><span class="mini-ic">${icon(x.icon)}</span><span class="mini-t"><strong>${esc(t(x.title, l))}</strong><span>${esc(t(x.short, l))}</span></span>${icon("arrow", "flip mini-arrow")}</a></li>`)
    .join("")}</ul>
</div></section>
${ctaBand(l, s)}`;
  const title = `${t(s.title, l)} ${l === "ar" ? "في الإسكندرية" : "in Alexandria"} | ${t(biz.brand.name, l)}`;
  return layout(
    l,
    { page: "service", title, desc: t(s.meta, l), pathAr: P.service("ar", s.slug), pathEn: P.service("en", s.slug), jsonld: [crumbLD(crumbs), faqLD(l, s.faqs), ...vb.ld] },
    body,
    s
  );
}

function branchesPage(l) {
  const B = site.branchesPage;
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(B.h1, l), P.branches(l)]];
  const body = `${pageHero(l, crumbs, t(B.h1, l), t(B.lead, l))}
<section class="section"><div class="wrap">
  <p class="appt-note reveal">${icon("clock")}<span>${esc(t(site.home.apptNote, l))}</span></p>
  <div class="branches-grid branches-grid--page">${biz.branches.map((b) => branchCard(l, b, null, "h2")).join("")}</div>
  <div class="how reveal"><h2>${t(B.howTitle, l)}</h2><ol class="how-steps">${B.how.map((x, i) => `<li><span class="step-n">${i + 1}</span><span>${esc(t(x, l))}</span></li>`).join("")}</ol></div>
</div></section>
<section class="section faq-sec"><div class="wrap faq-grid">
  ${sectionHead(t(site.home.faqKicker, l), t(site.home.faqTitle, l), "")}
  ${faqList(l, site.faqs.slice(0, 3).concat(site.faqs.slice(5)))}
</div></section>`;
  return layout(
    l,
    { page: "branches", title: t(B.title, l), desc: t(B.meta, l), pathAr: P.branches("ar"), pathEn: P.branches("en"), jsonld: [orgLD(l), crumbLD(crumbs)] },
    body,
    null
  );
}

/* Dec 1 2026 (doctor's request): doctor, reasons, technology and real cases on each branch page */
function branchExtras(l, b) {
  const D = biz.team[0];
  const ar = l === "ar";
  const bn = t(b.name, l);
  const whyT = ar ? `ليه تختار Tooth Shine في ${bn.replace(/^فرع /, "")}؟` : `Why choose Tooth Shine in ${bn.replace(/ Branch$/, "")}?`;
  const why = ar ? [
    "مركز قائم على التخصصات: أخصائي تقويم وأخصائي أسنان أطفال، ود. بشاي مينا للزراعة والتجميل",
    "أشعة قبل وبعد كل حشو وكل خلع، علشان نتأكد إن الشغل اتعمل صح",
    "أحدث تقنيات التعقيم لكل أداة ولكل مريض",
    "أحدث تقنيات طب الأسنان على مستوى العالم: ماسح ضوئي داخل الفم، وتخطيط رقمي للزراعة، وبنج إلكتروني",
    "بنسترشد بإرشادات ITI والإرشادات البريطانية في التشخيص والعلاج",
    "شرح واضح لكل الخيارات قبل أي إجراء، وإنت اللي بتختار",
  ] : [
    "A specialty-based centre: an orthodontic specialist, a paediatric dentistry specialist, and Dr. Beshay Mina for implants and cosmetic work",
    "An X-ray before and after every filling and every extraction, to confirm the work is right",
    "Up-to-date sterilisation for every instrument and every patient",
    "The latest dental technology available worldwide: intraoral scanning, digital implant planning and electronic anaesthesia",
    "Guided by ITI and British guidelines in diagnosis and treatment",
    "A clear explanation of every option before any procedure, and you choose",
  ];
  const pick = { agami: [0, 1, 3, 13], sporting: [2, 4, 5, 6] }[b.id] || [0, 1, 3, 4]; // different real cases on each branch page (doctor, Dec 6 2026)
  const cases = pick.map((i) => biz.cases[i]).filter(Boolean);
  return `<section class="section doctor"><div class="wrap doctor-grid">
  <div class="doc-portrait reveal">${D.photo ? photo(D.photo, t(D.name, l), "arch") : ""}</div>
  <div class="doc-copy reveal">
    <p class="kicker">${esc(t(XP.doctor.kicker, l))}</p>
    <h2>${esc(t(D.name, l))}</h2>
    <p>${esc(t(XP.doctor.bio[0], l))}</p>
    <p>${esc(t(XP.doctor.bio[1], l))}</p>
    <ul class="members">${D.memberships.map((m) => `<li><span class="m-abbr" dir="ltr">${m.abbr}</span><span>${esc(t(m, l))}</span></li>`).join("")}</ul>
    <p><a class="btn btn-line" href="${P.doctor(l)}">${esc(ar ? "اتعرّف على د. بشاي أكتر" : "More about Dr. Beshay")}${icon("arrow", "flip")}</a></p>
  </div>
</div></section>
<section class="section"><div class="wrap">
  ${sectionHead("", whyT, "")}
  <ul class="ticks why-list reveal">${why.map((x) => `<li>${icon("check")}<span>${esc(x)}</span></li>`).join("")}</ul>
</div></section>
${tech.length ? `<section class="section"><div class="wrap">
  ${sectionHead("", ar ? "إمكانيات العيادة" : "Clinic technology", "")}
  <ul class="ticks reveal">${tech.map((x) => `<li>${icon("check")}<span><strong>${esc(t(x.title, l))}</strong>: ${esc(t(x.body, l))}</span></li>`).join("")}</ul>
</div></section>` : ""}
${cases.length ? `<section class="section"><div class="wrap">
  ${sectionHead("", ar ? "حالات حقيقية من شغل د. بشاي" : "Real cases by Dr. Beshay", t(site.home.casesNote, l))}
  <div class="cases-grid">${cases.map((c) => caseCard(l, c, false)).join("")}</div>
</div></section>` : ""}`;
}
function branchPage(l, b) {
  const BP = site.branchPages, X = BP[b.id];
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(site.branchesPage.h1, l), P.branches(l)], [t(b.name, l), P.branch(l, b.id)]];
  const GR = biz.googleReviews || { items: [] };
  const rv = (GR.items || []).filter((r) => r.branch === b.id && !r.noStars && !/ليزر|laser/i.test(r.text || "")).slice(0, 6);
  const bs = (GR.branchSummary || {})[b.id];
  const other = biz.branches.filter((x) => x.id !== b.id);
  const svcList = featured.concat(others);
  const body = `${pageHero(l, crumbs, t(X.h1, l), t(X.lead, l))}
<section class="section"><div class="wrap">
  <p class="appt-note reveal">${icon("clock")}<span>${esc(t(site.home.apptNote, l))}</span></p>
  <div class="branches-grid branches-grid--page">${branchCard(l, b, null, "h2")}</div>
  <div class="how reveal"><h2>${esc(t(BP.findTitle, l))}</h2><ol class="how-steps">${X.find.map((x, i) => `<li><span class="step-n">${i + 1}</span><span>${esc(t(x, l))}</span></li>`).join("")}</ol></div>
</div></section>
<section class="section"><div class="wrap">
  ${sectionHead("", t(BP.servicesTitle, l), t(BP.servicesLead, l))}
  <ul class="ticks">${svcList.map((s) => `<li>${icon("check")}<a href="${P.service(l, s.slug)}">${esc(t(s.title, l))}</a></li>`).join("")}</ul>
</div></section>
${branchExtras(l, b)}
${rv.length ? `<section class="section"><div class="wrap"><section class="svc-reviews reveal" id="reviews"><h2>${icon("star")}${esc(t(BP.reviewsTitle, l))}</h2>
  ${bs ? `<div class="svc-rv-sum"><a href="${GR.profiles[b.id]}" target="_blank" rel="noopener"><strong>${esc(bs.rating)}</strong><span class="stars">★★★★★</span><small>${esc(t(b.name, l))} · ${esc(t(site.home.reviewsBased, l).replace("{count}", bs.count))}</small></a></div>` : ""}
  <div class="svc-rv-grid">${rv.map((r) => reviewCard(l, r)).join("")}</div></section></div></section>` : ""}
${other.length ? `<section class="section"><div class="wrap"><h2 class="sub-title">${esc(t(BP.otherTitle, l))}</h2><div class="branches-grid">${other.map((x) => branchCard(l, x, null)).join("")}</div></div></section>` : ""}
${ctaBand(l, null)}`;
  const org = orgLD(l);
  const ld = Object.assign({ "@context": "https://schema.org" }, org.department.find((d) => d["@id"] === abs(`/#${b.id}`)), {
    image: abs("/" + biz.brand.shareImage),
    priceRange: b.priceRange || undefined,
    parentOrganization: { "@id": abs("/#org") },
    ...(X.areas ? { areaServed: X.areas.map((x) => ({ "@type": "Place", name: t(x, l) })) } : {}),
    ...(bs ? {} : {}),
  });
  if (!ld.priceRange) delete ld.priceRange;
  return layout(
    l,
    { page: "branches", title: t(X.title, l), desc: t(X.meta, l), pathAr: P.branch("ar", b.id), pathEn: P.branch("en", b.id), jsonld: [ld, crumbLD(crumbs)] },
    body,
    null
  );
}


/* ---------- Nov 24 2026 brief: medical review line, videos, price box, doctor/cases/expat pages ---------- */
const DOC = biz.team[0];
const docPerson = (l) => ({ "@type": "Person", "@id": abs("/#beshay-mina"), name: t(DOC.name, l), url: abs(P.doctor(l)), jobTitle: t(DOC.role, l), image: abs("/" + (DOC.heroPhoto || DOC.photo)), memberOf: DOC.memberships.map((m) => ({ "@type": "Organization", name: t(m, "en").replace(/^Member of (the )?/, ""), alternateName: m.abbr })) });
function mrLine(l, date) {
  return `<p class="mr-line">${icon("check")}<span>${esc(t(XP.reviewed.label, l))} <a href="${P.doctor(l)}">${esc(t(DOC.name, l))}</a>${date ? ` · <time datetime="${date}">${fmtDate(l, date)}</time>` : ""}</span></p>`;
}
const DOC_AUTHORED = new Set(["tooth-decay-treatment-preventive-fillings-alexandria", "tooth-decay-filling-or-root-canal", "composite-veneers-cosmetic-fillings-alexandria", "yellow-teeth-whitening-or-veneers", "zirconia-vs-emax"]);
function byDoctor(a) { return a.service !== "orthodontics"; } // every non-orthodontic article is written by Dr. Beshay (doctor, Dec 1 2026)
function authorLine(l) { return `<p class="mr-line">${icon("check")}<span>${l === "ar" ? "كتابة" : "Written by"} <a href="${P.doctor(l)}">${esc(t(DOC.name, l))}</a></span></p>`; }
const stagingNote = (txt) => (STAGING ? `<p class="ph-note">${esc(txt)}</p>` : "");
function videoBlock(l, kind, slug) {
  const list = XP.videos.filter((v) => (v[kind] || []).includes(slug));
  const ready = list.filter((v) => v.youtubeId);
  const items = list.map((v) => v.youtubeId
    ? `<figure class="vid"><div class="vid-frame"><iframe src="https://www.youtube-nocookie.com/embed/${esc(v.youtubeId)}" title="${esc(t(v.title, l))}" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div><figcaption><strong>${esc(t(v.title, l))}</strong><span>${esc(t(v.desc, l))}</span></figcaption></figure>`
    : STAGING ? `<figure class="vid vid--ph"><div class="vid-frame vid-ph">${icon("play")}<span>${esc(t(XP.videoUi.soon, l))}</span></div><figcaption><strong>${esc(t(v.title, l))}</strong><span>${esc(t(v.desc, l))}</span></figcaption></figure>` : "").filter(Boolean);
  const html = items.length ? `<section class="vid-sec reveal" id="video"><h2>${icon("play")}${esc(t(XP.videoUi.title, l))}</h2><div class="vid-grid">${items.join("")}</div></section>` : "";
  const ld = ready.map((v) => ({ "@context": "https://schema.org", "@type": "VideoObject", name: t(v.title, l), description: t(v.desc, l), thumbnailUrl: `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`, uploadDate: v.uploadDate, embedUrl: `https://www.youtube-nocookie.com/embed/${v.youtubeId}`, contentUrl: `https://www.youtube.com/watch?v=${v.youtubeId}`, publisher: { "@id": abs("/#org") } }));
  return { html, ld };
}
function priceBox(l, key) {
  const v = t(XP.prices[key] || {}, l);
  if (!v && !STAGING) return "";
  return `<aside class="price-box"><p class="kicker">${esc(t(XP.priceUi.label, l))}</p>${v ? `<p class="price-v">${esc(v)}</p>` : `<p class="ph-note">${esc(t(XP.priceUi.missing, l))}</p>`}<p class="price-n">${icon("check")}<span>${esc(t(XP.priceUi.note, l))}</span></p></aside>`;
}
function docReviews(l) {
  const GR = biz.googleReviews || { items: [] };
  const rv = (GR.items || []).filter((r) => !r.noStars && /بشا[يى]|beshay|bashey|bishai/i.test(r.text || "") && !/ليزر|laser/i.test(r.text || "")).slice(0, 8);
  // doctor's request: the 3rd card is a real review that mentions the electronic anaesthesia device
  const dev = (GR.items || []).find((r) => !r.noStars && /جهاز البنج|البنج الإلكتروني|البنج الالكتروني|بنج إلكتروني/.test(r.text || "") && !/ليزر|laser/i.test(r.text || ""));
  if (dev) { const k = rv.indexOf(dev); if (k >= 0) rv.splice(k, 1); else rv.pop(); rv.splice(2, 0, dev); }
  if (!rv.length) return "";
  const bs = GR.branchSummary || {};
  return `<section class="section"><div class="wrap"><section class="svc-reviews reveal" id="reviews"><h2>${icon("star")}${esc(l === "ar" ? "المرضى بيقولوا إيه عن د. بشاي" : "What patients say about Dr. Beshay")}</h2>
    <div class="svc-rv-sum">${biz.branches.filter((b) => bs[b.id]).map((b) => `<a href="${GR.profiles[b.id]}" target="_blank" rel="noopener"><strong>${esc(bs[b.id].rating)}</strong><span class="stars">★★★★★</span><small>${esc(t(b.name, l))} · ${esc(t(site.home.reviewsBased, l).replace("{count}", bs[b.id].count))}</small></a>`).join("")}</div>
    <div class="svc-rv-grid">${rv.map((r) => reviewCard(l, r)).join("")}</div>
  </section></div></section>`;
}
function doctorPage(l) {
  const D = XP.doctor;
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(DOC.name, l), P.doctor(l)]];
  const myCases = biz.cases.slice(0, 6);
  const reviewedArts = articles.slice(0, 6);
  const facts = [t(D.education, l), D.experienceYears ? (l === "ar" ? `${D.experienceYears} سنة خبرة` : `${D.experienceYears} years of experience`) : ""].filter(Boolean);
  const body = `${pageHero(l, crumbs, t(DOC.name, l), t(DOC.role, l))}
<section class="section doctor"><div class="wrap doctor-grid">
  <div class="doc-portrait reveal">${DOC.photo ? photo(DOC.photo, t(DOC.name, l), "arch") : ""}</div>
  <div class="doc-copy reveal">
    <p class="kicker">${esc(t(D.kicker, l))}</p>
    <h2>${esc(t(D.bioTitle, l))}</h2>
    ${D.bio.map((x) => `<p>${esc(t(x, l))}</p>`).join("")}
    ${facts.length ? `<ul class="quals">${facts.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    ${STAGING && !facts.length ? `<div class="ph-note"><strong>${l === "ar" ? "ناقص من د. بشاي:" : "Missing from Dr. Beshay:"}</strong> ${D.placeholders.map((x) => esc(t(x, l))).join(" · ")}</div>` : ""}
    <blockquote class="doc-vision doc-vision--sm"><p>${esc(t(site.home.drVision, l))}</p><ul class="ticks doc-points">${(l === "ar" ? ["شرح واضح لكل الخيارات قبل أي إجراء", "خطة علاج تختار منها وإنت مطمّن", "كل تخصصات الأسنان في مكان واحد", "أحدث تقنيات طب الأسنان على مستوى العالم"] : ["A clear explanation of every option before any procedure", "A treatment plan you choose with confidence", "Every dental specialty under one roof", "The latest dental technology available worldwide"]).map((x) => `<li>${icon("check")}<span>${esc(x)}</span></li>`).join("")}</ul><p class="hd-sign" dir="ltr" aria-hidden="true">Dr. Beshay Mina</p></blockquote>
    <p class="mini-label">${t(site.home.membershipsLabel, l)}</p>
    <ul class="members">${DOC.memberships.map((m) => `<li><span class="m-abbr" dir="ltr">${m.abbr}</span><span>${esc(t(m, l))}</span></li>`).join("")}</ul>
    <p class="mini-label">${t(site.home.interestsLabel, l)}</p>
    ${interestChips(l, DOC)}
    ${(biz.implantSystems || []).length ? `<p class="mini-label">${esc(t(D.systemsTitle, l))}</p><ul class="chips" dir="ltr">${biz.implantSystems.map((x) => `<li>${esc(x.name)}</li>`).join("")}</ul>` : ""}
    <div class="doc-cta">${btnSheet(l, t(site.ui.chooseBranch, l), null, "btn-primary")}<a class="btn btn-line" href="${P.service(l, "dental-implants")}">${esc(t(site.ui.nav.implants, l))}${icon("arrow", "flip")}</a></div>
  </div>
</div></section>
${docReviews(l)}
<section class="section"><div class="wrap">
  <div class="s-head s-head--row">${sectionHead("", t(D.casesTitle, l), t(site.home.casesNote, l))}<a class="btn btn-line" href="${P.cases(l)}">${esc(t(D.casesAll, l))}${icon("arrow", "flip")}</a></div>
  <div class="cases-grid">${myCases.map((c) => caseCard(l, c, true)).join("")}</div>
</div></section>
<section class="section related"><div class="wrap"><h2 class="sub-title">${esc(t(D.articlesTitle, l))}</h2><div class="art-grid">${reviewedArts.map((a, i) => articleCard(l, a, i % 3)).join("")}</div></div></section>
${ctaBand(l, null)}`;
  const ld = Object.assign({ "@context": "https://schema.org" }, docPerson(l), {
    alternateName: t(DOC.name, l === "ar" ? "en" : "ar"),
    description: t(D.bio[0], l),
    knowsAbout: DOC.interests[l],
    worksFor: { "@id": abs("/#org") },
    workLocation: biz.branches.map((b) => ({ "@id": abs(`/#${b.id}`) })),
    mainEntityOfPage: abs(P.doctor(l)),
  });
  return layout(l, { page: "doctor", title: t(D.title, l), desc: t(D.meta, l), pathAr: P.doctor("ar"), pathEn: P.doctor("en"), jsonld: [ld, crumbLD(crumbs)] }, body, null);
}
function casesPage(l) {
  const C = XP.cases;
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(C.h1, l), P.cases(l)]];
  const cats = [...new Set(biz.cases.map((c) => c.service))].filter((c) => services.find((x) => x.slug === c));
  const body = `${pageHero(l, crumbs, t(C.h1, l), t(C.lead, l))}
<section class="section cases cases-page"><div class="wrap">
  <div class="case-filters" role="group" aria-label="${esc(t(C.h1, l))}"><button type="button" class="cf is-on" data-cf="" aria-pressed="true">${esc(t(C.all, l))}</button>${cats.map((c) => `<button type="button" class="cf" data-cf="${c}" aria-pressed="false">${esc(t(services.find((x) => x.slug === c).title, l))}</button>`).join("")}</div>
  <div class="cases-grid">${biz.cases.map((c) => caseCard(l, c, true).replace('<figure class="case-card"', `<figure class="case-card" data-case="${c.service}"`)).join("")}</div>
  <p class="svc-cases-note">${esc(t(site.home.casesNote, l))}</p>
</div></section>
${ctaBand(l, null)}`;
  return layout(l, { page: "cases", title: t(C.title, l), desc: t(C.meta, l), pathAr: P.cases("ar"), pathEn: P.cases("en"), jsonld: [crumbLD(crumbs)] }, body, null);
}
function expatPage(l) {
  const E = XP.expat;
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(site.ui.nav.implants, l), P.service(l, "dental-implants")], [t(E.h1, l), P.expat(l)]];
  const b = biz.branches.find((x) => x.priority) || biz.branches[0];
  const wa = `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(t(E.waMsg, l))}`;
  const waBtn = (cls) => `<a class="btn btn-wa ${cls}" href="${wa}" target="_blank" rel="noopener" data-track="wa_remote_consult">${icon("whatsapp")}<span>${esc(t(E.waCta, l))}</span></a>`;
  const body = `${pageHero(l, crumbs, t(E.h1, l), t(E.lead, l), `<div class="hero-actions">${waBtn("btn-lg")}</div>`)}
<section class="section svc"><div class="wrap svc-grid">
  <article class="prose">
    ${mrLine(l)}
    ${E.sections.map((x) => `<h2>${esc(t(x.h, l))}</h2>${x.p ? `<p>${esc(t(x.p, l))}</p>` : ""}${x.list ? `<ul class="ticks">${x.list.map((y) => `<li>${icon("check")}<span>${esc(t(y, l))}</span></li>`).join("")}</ul>` : ""}${x.link && articles.find((a) => a.slug === x.link) ? `<p><a class="ip-link" href="${P.article(l, x.link)}">${esc(t(articles.find((a) => a.slug === x.link).title, l))}${icon("arrow", "flip")}</a></p>` : ""}`).join("")}
    <div class="cases-grid">${biz.cases.filter((c) => c.service === "dental-implants").slice(0, 2).map((c) => caseCard(l, c, false)).join("")}</div>
    <section class="svc-faq" id="faq"><h2>${t(site.ui.faqTitle, l)}</h2>${faqList(l, E.faqs, "xq")}</section>
    <p>${waBtn("btn-lg")}</p>
    <p class="disclaimer">${esc(t(site.ui.disclaimer, l))}</p>
  </article>
  <aside class="svc-aside"><div class="aside-card"><p class="kicker">${t(site.ui.contactVia, l)}</p><h2 class="h4">${esc(t(E.waCta, l))}</h2>${waBtn("btn-sm")}<a class="aside-link" href="${P.doctor(l)}">${icon("check")}${esc(t(DOC.name, l))}</a><a class="aside-link" href="${P.branches(l)}">${icon("pin")}${t(site.ui.nav.branches, l)}</a></div></aside>
</div></section>
${ctaBand(l, services.find((x) => x.slug === "dental-implants"))}`;
  return layout(l, { page: "expat", title: t(E.title, l), desc: t(E.meta, l), pathAr: P.expat("ar"), pathEn: P.expat("en"), jsonld: [crumbLD(crumbs), faqLD(l, E.faqs)] }, body, services.find((x) => x.slug === "dental-implants"));
}
function articlesPage(l) {
  const A = site.articlesPage;
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(site.ui.articlesNav, l), P.articles(l)]];
  const body = `${pageHero(l, crumbs, t(A.h1, l), t(site.ui.articlesLead, l))}
<section class="section"><div class="wrap"><div class="art-grid">${articles.map((a, i) => articleCard(l, a, i % 3)).join("")}</div></div></section>
${ctaBand(l, null)}`;
  return layout(l, { page: "articles", title: t(A.title, l), desc: t(A.meta, l), pathAr: P.articles("ar"), pathEn: P.articles("en"), jsonld: [crumbLD(crumbs)] }, body, null);
}

/* ---------- Dec 3 2026 (doctor): every article gets real Google reviews (never repeated across articles), instalments and an author box ---------- */
const RV_TOPIC = {
  "dental-implants": /زرع|زراعة|امبلانت|implant/i, "root-canal-treatment": /عصب|root canal/i, "tooth-colored-fillings": /حشو|filling/i,
  "composite-veneers": /فينير|كومبوزيت|veneer/i, "cosmetic-restorative-dentistry": /تركيب|فينير|ابتسام|veneer|crown/i, "teeth-whitening": /تبييض|whiten/i,
  "tooth-extraction": /خلع|ضرس العقل|extract|wisdom/i, "scaling-polishing": /تنظيف|اللثة|لثة/i, orthodontics: /تقويم|braces|aligner/i,
};
const RV_GENERAL = /بنج|أجهز|اجهز|تقني|مواعيد|متابع|تعقيم|خايف|بخاف|اشرح|شرح/;
const ART_RV = (() => {
  const pool = ((biz.googleReviews || {}).items || []).filter((r) => !r.noStars && (r.stars || 5) === 5 && !/د\. ?منة|دكتوره/.test(r.text));
  const key = (s) => String(s).replace(/[^\u0621-\u064Aa-zA-Z]/g, "").slice(0, 24);
  const idxOf = (txt) => pool.findIndex((r) => key(r.text) === key(txt));
  const used = new Set(), out = {};
  const src = require("./content/articles.js").slice().sort((a, b) => (a.date < b.date ? -1 : 1)); // older articles keep their quotes
  src.forEach((a) => {
    const o = (out[a.slug] = { swap: {}, add: [] });
    (a.body.ar || []).filter((b) => b[0] === "quote").forEach((b, qi) => {
      const i = idxOf(b[1].text);
      if (i < 0) return;
      if (used.has(i)) o.swap[qi] = true; else used.add(i);
    });
  });
  const pick = (a, strict) => {
    const topic = RV_TOPIC[a.service], ortho = a.service === "orthodontics";
    const ok = (r, i) => !used.has(i) && (!ortho || !/بشا[يى]|بيشاي/.test(r.text));
    const other = (r) => Object.entries(RV_TOPIC).some(([k, re]) => k !== a.service && re.test(r.text));
    const tiers = [(r) => topic && topic.test(r.text), (r) => RV_GENERAL.test(r.text) && r.text.length > 40 && !other(r), (r) => r.text.length > 40 && !other(r), (r) => r.text.length > 40, (r) => !strict || r.text.length >= 20];
    for (const f of tiers) { const i = pool.findIndex((r, j) => ok(r, j) && f(r)); if (i >= 0) { used.add(i); return pool[i]; } }
    return null;
  };
  // Articles published up to RV_FREEZE keep their live reviews: newest-first among them, and later articles take what is left
  // (so adding a new article never reshuffles reviews on pages that are already live).
  const RV_FREEZE = "2026-12-13";
  const count = (a) => (a.body.ar || []).filter((b) => b[0] === "quote").length + out[a.slug].add.length;
  const rev = src.slice().reverse(); // within each group, newest articles choose first
  [rev.filter((a) => a.date <= RV_FREEZE), rev.filter((a) => a.date > RV_FREEZE)].forEach((newest) => {
    newest.forEach((a) => { const o = out[a.slug]; Object.keys(o.swap).forEach((qi) => { o.swap[qi] = pick(a); }); });
    [1, 2].forEach((target) => newest.forEach((a) => { if (count(a) < target) { const r = pick(a, target === 2); if (r) out[a.slug].add.push(r); } }));
  });
  return out;
})();
const rvBranch = (l, r) => { const b = biz.branches.find((x) => x.id === (r.profile || r.branch)); return b ? t(b.name, l) : ""; };
function artReviewQuote(l, r) {
  const by = l === "ar" ? `${r.name} — ${rvBranch(l, r)}، تقييم حقيقي على Google` : `${r.name} — ${rvBranch(l, r)} branch, real Google review${(r.lang || "ar") === "ar" ? " (in Arabic)" : ""}`;
  return `<blockquote class="art-quote"><span class="art-quote-stars" aria-label="5/5">★★★★★</span><p lang="${r.lang || "ar"}" dir="${(r.lang || "ar") === "ar" ? "rtl" : "ltr"}">${esc(r.text)}</p><cite>${esc(by)}</cite></blockquote>`;
}
function artReviews(l, a) {
  const list = (ART_RV[a.slug] || {}).add || [];
  if (!list.length) return "";
  return `<section class="art-rv"><h2>${l === "ar" ? "تجارب مرضى حقيقية من تقييمات Google" : "Real patient experiences from Google reviews"}</h2>${list.map((r) => artReviewQuote(l, r)).join("")}</section>`;
}
const INST = { ar: "التقسيط متاح من خلال valU وأمان وسهولة. اعرف خطة العلاج والتكلفة الإجمالية بعد الكشف، وتفاصيل وشروط التقسيط بنوضحها لك في الفرع.", en: "Instalments are available through valU, Aman and Souhoola. Know your plan and total cost after the examination; we explain instalment details and conditions at the branch." };
function artInstal(l, a) {
  if (/valU(, Aman| وأمان)/.test(JSON.stringify(a.body[l] || ""))) return "";
  return `<aside class="art-inst"><p><strong>${l === "ar" ? "تقسيط مريح" : "Instalments"}</strong><span>${esc(INST[l])}</span></p></aside>`;
}
// Doctor interests as links to their service pages (doctor, Dec 23 2026)
const INTEREST_SVC = { "تجميل الأسنان": "cosmetic-restorative-dentistry", "Cosmetic dentistry": "cosmetic-restorative-dentistry", "التركيبات الثابتة": "cosmetic-restorative-dentistry", "Fixed prosthodontics": "cosmetic-restorative-dentistry", "زراعة الأسنان": "dental-implants", "Implant dentistry": "dental-implants" };
function interestChips(l, d) {
  return `<ul class="chips chips--links">${d.interests[l].map((x) => INTEREST_SVC[x] ? `<li><a href="${P.service(l, INTEREST_SVC[x])}">${esc(x)}${icon("arrow", "flip")}</a></li>` : `<li>${esc(x)}</li>`).join("")}</ul>`;
}
function authorBox(l, a) {
  const bio = XP.doctor.bio[0], mem = DOC.memberships;
  const lbl = byDoctor(a) ? (l === "ar" ? "كتابة" : "Written by") : (l === "ar" ? "مراجعة طبية" : "Medically reviewed by");
  return `<aside class="art-abox"><img src="/${esc(DOC.photo)}" alt="${esc(t(DOC.name, l))}" width="88" height="88" loading="lazy" decoding="async"><div><p class="aa-lbl">${lbl}</p><p class="aa-name" dir="ltr">Dr. Beshay Mina</p><p class="aa-role">${esc(t(DOC.role, l))}</p><p>${esc(t(bio, l))}</p><ul class="aa-mem">${mem.map((m) => `<li>${esc(t(m, l))} (${esc(m.abbr)})</li>`).join("")}</ul><a href="${P.doctor(l)}">${l === "ar" ? "اعرف أكتر عن د. بشاي مينا" : "More about Dr. Beshay Mina"}${icon("arrow", "flip")}</a></div></aside>`;
}

/* article figure: { src | srcs: [..], labels: [..], alt, cap, tag: "case" | "ill" } */
function artFig(l, v) {
  const srcs = v.srcs || [v.src];
  const tag = v.tag === "case" ? (l === "ar" ? "حالة حقيقية من المركز، منشورة بموافقة المريض" : "A real case from our centre, shared with the patient's consent") : ILL(l);
  const one = (src, i) => { const s6 = src.replace(/\.(webp|jpg)$/, "-600.webp"); const has6 = fs.existsSync(path.join(__dirname, "public", s6)); return `<div class="art-ph"><img src="/${esc(src)}"${has6 ? ` srcset="/${esc(s6)} 600w, /${esc(src)} 1200w" sizes="(max-width: 860px) 92vw, 680px"` : ""} alt="${esc(v.alt)}${v.labels ? ": " + esc(v.labels[i]) : ""}" loading="lazy" decoding="async">${v.labels ? `<span class="ba-tag ${i ? "ba-tag--a" : "ba-tag--b"}">${esc(v.labels[i])}</span>` : ""}</div>`; };
  return `<figure class="art-fig${srcs.length > 1 ? " art-fig--" + srcs.length : ""}${v.portrait ? " art-fig--portrait" : ""}"><div class="art-fig-in">${srcs.map(one).join("")}</div><figcaption>${v.cap ? `<span>${esc(v.cap)}</span>` : ""}<span class="fig-tag">${esc(tag)}</span></figcaption></figure>`;
}
// Q&A articles (faqLD: true): each ["h2", question?] followed by ["p", answer] becomes FAQPage structured data.
function artFaq(l, a) {
  if (!a.faqLD) return [];
  const b = a.body[l] || a.body.ar, list = [];
  for (let i = 0; i < b.length - 1; i++) {
    if (b[i][0] === "h2" && /[?؟]$/.test(b[i][1].trim()) && b[i + 1][0] === "p") list.push({ q: { [l]: b[i][1] }, a: { [l]: b[i + 1][1] } });
  }
  return list.length ? [faqLD(l, list)] : [];
}
/* landing-ready layout (a.lp): first real case + first review move up under the intro, booking CTA after them and every 4 questions. Nothing is removed. */
function lpBody(body) {
  const caseIdx = body.findIndex((b) => b[0] === "img" && b[1].tag === "case" && b[1].srcs);
  const quoteIdx = body.findIndex((b) => b[0] === "quote");
  const moved = [caseIdx, quoteIdx].filter((i) => i >= 0);
  const rest = body.filter((_, i) => !moved.includes(i));
  const firstH2 = rest.findIndex((b) => b[0] === "h2");
  const out = [...rest.slice(0, firstH2), ...moved.map((i) => body[i]), ["cta"]];
  let q = 0;
  rest.slice(firstH2).forEach((b) => {
    if (b[0] === "h2" && /[?؟]$/.test(b[1].trim())) { q++; if (q > 1 && q % 4 === 1) out.push(["cta"]); }
    out.push(b);
  });
  return out;
}
function artCta(l, v, svc) {
  const txt = (v && v[l]) || (l === "ar" ? "عندك سؤال عن حالتك؟ ابعتلنا على واتساب واحجز كشف زراعة مع د. بشاي مينا في الفرع الأقرب ليك." : "Have a question about your case? Message us on WhatsApp and book an implant consultation with Dr. Beshay Mina at the nearest branch.");
  return `<aside class="art-cta"><p>${icon("whatsapp")}<span>${esc(txt)}</span></p><div class="art-cta-btns">${biz.branches.map((b) => `<a class="btn btn-wa btn-sm" href="${waHref(l, b, svc) || "#"}" target="_blank" rel="noopener" data-act="wa" data-branch="${b.id}" data-service="${svc ? svc.slug : ""}">${icon("whatsapp")}<span>${esc(t(b.name, l))}</span></a>`).join("")}</div></aside>`;
}
function articlePage(l, a) {
  const svc = services.find((x) => x.slug === a.service);
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(site.ui.articlesNav, l), P.articles(l)], [t(a.title, l), P.article(l, a.slug)]];
  let qn = 0;
  const swaps = (ART_RV[a.slug] || {}).swap || {};
  const blocks = (a.lp ? lpBody(a.body[l]) : a.body[l])
    .map(([type, v]) => type === "quote" && swaps[qn++] ? artReviewQuote(l, swaps[qn - 1]) : (type === "h2" ? `<h2>${esc(v)}</h2>` : type === "ul" ? `<ul class="ticks">${v.map((x) => `<li>${icon("check")}<span>${esc(x)}</span></li>`).join("")}</ul>` : type === "img" ? artFig(l, v) : type === "price" ? priceBox(l, v) : type === "cta" ? artCta(l, v, svc) : type === "links" ? `<ul class="ticks art-links">${v.map((x) => `<li>${icon("arrow", "flip")}<a href="${x.a ? P.article(l, x.a) : x.s ? P.service(l, x.s) : x.b ? P.branch(l, x.b) : x.d ? P.doctor(l) : "#"}">${esc(x.t)}</a></li>`).join("")}</ul>` : type === "quote" ? `<blockquote class="art-quote"><span class="art-quote-stars" aria-label="5/5">★★★★★</span><p>${esc(v.text)}</p><cite>${esc(v.by)}</cite></blockquote>` : `<p>${esc(v)}</p>`))
    .join("\n");
  const meta = `<p class="art-head-meta"><time datetime="${a.date}">${t(site.ui.publishedOn, l)} ${fmtDate(l, a.date)}</time></p>${byDoctor(a) ? authorLine(l) : mrLine(l)}`;
  const vb = videoBlock(l, "articles", a.slug);
  const same = svc ? svcArts(svc.slug).filter((x) => x.slug !== a.slug) : [];
  const others = [...same, ...articles.filter((x) => x.slug !== a.slug && !same.includes(x))].slice(0, 2);
  const hubNote = svc ? `<p class="hub-note">${icon("check")}<span>${esc(t(site.ui.hubNote, l).replace("{service}", t(svc.title, l)))} <a href="${P.service(l, svc.slug)}#guide">${esc(t(site.ui.hubLink, l))}</a></span></p>` : "";
  const body = `${pageHero(l, crumbs, t(a.title, l), t(a.excerpt, l), meta)}
<section class="section svc"><div class="wrap svc-grid">
  <article class="prose">${hubNote}${blocks}
    ${artReviews(l, a)}
    ${vb.html}
    ${artInstal(l, a)}
    <aside class="art-book"><h2>${icon("whatsapp")}<span>${esc(t(site.ui.bookNow, l))}</span></h2><p>${esc(t(site.ui.artBookSub, l))}</p><div class="art-book-btns">${biz.branches.map((b) => `<a class="btn btn-wa" href="${waHref(l, b, svc)}" target="_blank" rel="noopener" data-act="wa" data-branch="${b.id}" data-service="${svc ? svc.slug : ""}">${icon("whatsapp")}<span>${esc(t(b.name, l))}</span></a>`).join("")}</div></aside>
    ${authorBox(l, a)}
    <p class="disclaimer">${esc(t(site.ui.disclaimer, l))}</p>
  </article>
  <aside class="svc-aside">
    <div class="aside-card">
      ${svc ? `<p class="kicker">${t(site.ui.relatedService, l)}</p><h2 class="h4"><a href="${P.service(l, svc.slug)}">${esc(t(svc.title, l))}</a></h2>` : ""}
      ${biz.branches
        .map((b) => `<div class="aside-branch${b.priority ? " is-priority" : ""}"><div class="ab-name"><strong>${esc(t(b.name, l))}</strong></div><div class="ab-actions">${btnWA(l, b, svc, "btn-sm")}${btnCall(l, b, "btn-sm")}</div></div>`)
        .join("")}
    </div>
  </aside>
</div></section>
${others.length ? `<section class="section related"><div class="wrap"><h2 class="sub-title">${t(site.ui.articlesKicker, l)}</h2><div class="art-grid art-grid--2">${others.map((x, i) => articleCard(l, x, i)).join("")}</div></div></section>` : ""}
${ctaBand(l, svc)}`;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: t(a.title, l),
    description: t(a.excerpt, l),
    inLanguage: l,
    datePublished: a.date,
    dateModified: a.updated || a.date,
    mainEntityOfPage: abs(P.article(l, a.slug)),
    image: abs("/" + (a.cover || biz.brand.shareImage)),
    author: docPerson(l),
    ...(byDoctor(a) ? {} : { reviewedBy: { "@id": abs("/#beshay-mina") } }),
    publisher: { "@type": "Organization", name: t(biz.brand.name, l), logo: { "@type": "ImageObject", url: abs("/assets/img/apple-touch-icon.png") } },
  };
  return layout(l, { page: "article", title: `${t(a.title, l)} | ${t(biz.brand.name, l)}`, desc: t(a.excerpt, l), pathAr: P.article("ar", a.slug), pathEn: P.article("en", a.slug), jsonld: [crumbLD(crumbs), ld, ...vb.ld, ...artFaq(l, a)] }, body, svc);
}

/* ---------- Dec 11 2026: dedicated booking page /book/ (doctor asked for the best booking features; adapted, not copied) ---------- */
const BK = {
  title: { ar: "احجز موعدك في مركز أسنان شاين – سبورتنج والعجمي", en: "Book your appointment at Tooth Shine – Sporting & Agami" },
  meta: { ar: "احجز كشف أسنان في مركز أسنان شاين بالإسكندرية في 3 خطوات: اختار الفرع والخدمة والميعاد المناسب، والفرع يأكد لك على واتساب. فرع سبورتنج وفرع العجمي الكيلو 21.", en: "Book a dental visit at Tooth Shine, Alexandria, in 3 steps: choose the branch, service and preferred time, and the branch confirms on WhatsApp. Sporting and Agami Km 21 branches." },
  h1: { ar: "احجز موعدك", en: "Book your appointment" },
  lead: { ar: "اختار الفرع والخدمة والميعاد المناسب ليك، وفريق الفرع هيتواصل معاك على واتساب لتأكيد الحجز.", en: "Choose your branch, service and preferred time, and the branch team will contact you on WhatsApp to confirm your booking." },
  steps: [
    { ar: "اختار الفرع والخدمة", en: "Choose branch and service", d: { ar: "سبورتنج أو العجمي. مش متأكد من الخدمة؟ اختار «كشف وتشخيص».", en: "Sporting or Agami. Not sure which service? Choose check-up." } },
    { ar: "اختار الميعاد المناسب واكتب بياناتك", en: "Pick a time and add your details", d: { ar: "اليوم والوقت اللي يناسبوك، واسمك ورقم موبايلك.", en: "Your preferred day and time, your name and mobile." } },
    { ar: "الفرع يأكد لك على واتساب", en: "The branch confirms on WhatsApp", d: { ar: "بنرد عليك بأقرب ميعاد متاح ونأكده معاك.", en: "We reply with the nearest available slot and confirm it with you." } },
  ],
  visitTitle: { ar: "في أول زيارة هيحصل إيه؟", en: "What happens at your first visit?" },
  visit: [
    { ar: "كشف كامل على الأسنان واللثة، وأشعة لو الحالة محتاجة.", en: "A full check of teeth and gums, with X-rays if needed." },
    { ar: "د. بشاي أو الأخصائي بيشرحلك حالتك والاختيارات المتاحة.", en: "Dr. Beshay or the specialist explains your condition and the available options." },
    { ar: "بتعرف خطة العلاج وتكلفة كل اختيار قبل ما تبدأ أي علاج، وتقرر براحتك.", en: "You get the plan and the cost of each option before any treatment, and decide in your own time." },
    { ar: "تقدر تقسّط من خلال valU وأمان وسهولة، والتفاصيل بتتوضح في الفرع.", en: "Instalments are available through valU, Aman and Souhoola; details at the branch." },
  ],
  reviewsTitle: { ar: "قبل ما تحجز: آراء مرضانا على Google", en: "Before you book: our patients on Google" },
  contactTitle: { ar: "تفضّل تكلّمنا على طول؟", en: "Prefer to talk to us directly?" },
  faqTitle: { ar: "أسئلة عن الحجز", en: "Booking questions" },
  faqs: [
    { q: { ar: "إيه اللي بيحصل بعد ما أبعت الطلب؟", en: "What happens after I send the request?" }, a: { ar: "واتساب بيفتح برسالة جاهزة فيها بياناتك، تبعتها، والفرع بيرد عليك يأكد أقرب ميعاد متاح. الميعاد مش بيتأكد إلا بعد رد الفرع.", en: "WhatsApp opens with a ready message containing your details; send it and the branch replies to confirm the nearest available slot. The appointment is confirmed only once the branch replies." } },
    { q: { ar: "المواعيد بالحجز المسبق؟", en: "Do I need to book in advance?" }, a: { ar: "أيوه، المواعيد بالحجز المسبق علشان ميبقاش فيه انتظار. ولو عندك ألم شديد قولّنا في الرسالة.", en: "Yes, visits are by appointment to avoid waiting. If you are in severe pain, say so in your message." } },
    { q: { ar: "مواعيد الفروع إيه؟", en: "What are the branch hours?" }, a: { ar: "سبورتنج: من السبت للخميس من 2 الضهر لـ 10 بالليل، والجمعة إجازة. العجمي: من السبت للخميس من 12 الضهر لـ 11 بالليل، والجمعة من 2 لـ 8 بالليل.", en: "Sporting: Saturday–Thursday 2 PM–10 PM, closed Friday. Agami: Saturday–Thursday 12 PM–11 PM, Friday 2 PM–8 PM." } },
    { q: { ar: "إيه طرق الدفع؟ وفيه تقسيط؟", en: "How can I pay? Are instalments available?" }, a: { ar: "نقدًا أو بالفيزا، والتقسيط متاح من خلال valU وأمان وسهولة. تفاصيل وشروط التقسيط بنوضحها لك في الفرع.", en: "Cash or Visa card, and instalments through valU, Aman and Souhoola. We explain the details and conditions at the branch." } },
    { q: { ar: "مش عارف محتاج أنهي خدمة، أعمل إيه؟", en: "I don't know which service I need. What should I choose?" }, a: { ar: "اختار «كشف وتشخيص»، والدكتور هيحدد اللي محتاجه بعد الكشف.", en: "Choose check-up and diagnosis; the dentist decides what you need after the examination." } },
    { q: { ar: "بياناتي بتتحفظ على الموقع؟", en: "Are my details stored on the website?" }, a: { ar: "لأ. البيانات بتتبعت من موبايلك لواتساب الفرع مباشرة، ومش بتتسجل على الموقع. ومتبعتش صور أشعة أو تفاصيل طبية في أول رسالة.", en: "No. Your details go from your phone straight to the branch's WhatsApp and are not stored on the site. Please don't send X-rays or medical details in the first message." } },
  ],
};
function bookPage(l) {
  const crumbs = [[t(site.ui.breadcrumbHome, l), P.home(l)], [t(BK.h1, l), P.book(l)]];
  const revs = ((biz.googleReviews || {}).items || []).filter((r) => !r.noStars && String(r.text).length > 90).slice(0, 3);
  const body = `${pageHero(l, crumbs, t(BK.h1, l), t(BK.lead, l))}
<section class="section bk-steps-sec"><div class="wrap">
  <ol class="bk-steps reveal">${BK.steps.map((x, i) => `<li><span class="bk-num">${i + 1}</span><strong>${esc(t(x, l))}</strong><small>${esc(t(x.d, l))}</small></li>`).join("")}</ol>
</div></section>
<section class="book-sec book-sec--page" id="book"><div class="wrap">
  ${bookForm(l, { page: true })}
</div></section>
<section class="section"><div class="wrap bk-grid">
  <div class="bk-visit reveal"><h2>${esc(t(BK.visitTitle, l))}</h2><ul class="ticks">${BK.visit.map((x) => `<li>${icon("check")}<span>${esc(t(x, l))}</span></li>`).join("")}</ul>
    <p><a href="${P.doctor(l)}">${l === "ar" ? "اعرف أكتر عن د. بشاي مينا" : "More about Dr. Beshay Mina"}${icon("arrow", "flip")}</a></p></div>
  <div class="bk-contact reveal"><h2>${esc(t(BK.contactTitle, l))}</h2>${biz.branches.map((b) => `<div class="aside-branch"><div class="ab-name"><strong>${esc(t(b.name, l))}</strong><small>${esc(t(b.hours, l))}</small></div><div class="ab-actions">${btnWA(l, b, null, "btn-sm")}${btnCall(l, b, "btn-sm")}${btnMap(l, b, "btn-sm")}</div></div>`).join("")}</div>
</div></section>
${revs.length ? `<section class="section reviews-sec"><div class="wrap"><h2 class="sub-title">${esc(t(BK.reviewsTitle, l))}</h2><div class="svc-rv-grid">${revs.map((r) => reviewCard(l, r)).join("")}</div></div></section>` : ""}
<section class="section faq-sec"><div class="wrap bk-faq"><h2 class="sub-title">${esc(t(BK.faqTitle, l))}</h2>
  ${faqList(l, BK.faqs, "bk")}
</div></section>`;
  return layout(l, { page: "book", title: t(BK.title, l), desc: t(BK.meta, l), pathAr: P.book("ar"), pathEn: P.book("en"), jsonld: [crumbLD(crumbs), faqLD(l, BK.faqs)] }, body, null);
}

function notFound() {
  const l = "ar";
  const body = `<section class="page-hero nf"><div class="wrap">
    <h1>${t(site.ui.notFoundTitle, "ar")}</h1><p class="lead">${t(site.ui.notFoundBody, "ar")}</p>
    <p class="lead" lang="en" dir="ltr">${t(site.ui.notFoundTitle, "en")} — ${t(site.ui.notFoundBody, "en")}</p>
    <div class="hero-actions"><a class="btn btn-primary" href="/">${t(site.ui.nav.home, "ar")}</a><a class="btn btn-line" href="/en/" lang="en">${t(site.ui.nav.home, "en")}</a></div>
  </div></section>`;
  return layout(l, { page: "notfound", title: `404 | ${t(biz.brand.name, l)}`, desc: t(site.home.meta, l), pathAr: "/", pathEn: "/en/" }, body, null).replace(
    "<head>",
    '<head>\n<meta name="robots" content="noindex">'
  );
}

/* =====================================================================
   WRITE
   ===================================================================== */
/* Staging: any non-main branch build (Cloudflare sets WORKERS_CI_BRANCH) or STAGING=1.
   Staging pages are noindex and carry a visible banner; robots.txt blocks everything. */
const STAGING = process.env.STAGING === "1" || (!!process.env.WORKERS_CI_BRANCH && process.env.WORKERS_CI_BRANCH !== "main");
function write(p, html) {
  if (STAGING && /\.html$|\/$/.test(p)) {
    html = html.replace("<head>", '<head>\n<meta name="robots" content="noindex, nofollow">')
      .replace(/<body([^>]*)>/, '<body$1><div style="position:sticky;top:0;z-index:9999;background:#b45309;color:#fff;text-align:center;font:600 13px/1.6 system-ui;padding:6px 12px">نسخة تجريبية للمراجعة، مش الموقع الرسمي · Staging preview, not the live site</div>');
  }
  const file = path.join(OUT, p.endsWith("/") ? p + "index.html" : p);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    const s = path.join(src, f), d = path.join(dst, f);
    fs.statSync(s).isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
copyDir(path.join(ROOT, "public"), OUT);

const urls = [];
for (const l of LANGS) {
  write(P.home(l), homePage(l));
  write(P.services(l), servicesPage(l));
  write(P.branches(l), branchesPage(l));
  for (const b of biz.branches) if (site.branchPages && site.branchPages.enabled && site.branchPages[b.id]) write(P.branch(l, b.id), branchPage(l, b));
  write(P.articles(l), articlesPage(l));
  for (const a of articles) write(P.article(l, a.slug), articlePage(l, a));
  for (const s of services) write(P.service(l, s.slug), servicePage(l, s));
  for (const pg of LP.pages) write(PLP(l, pg.slug), lpPage(l, pg));
  write(P.doctor(l), doctorPage(l));
  write(P.book(l), bookPage(l));
  write(P.cases(l), casesPage(l));
  write(P.expat(l), expatPage(l));
}
write("404.html", notFound());

urls.push(["home"], ["services"], ["branches"], ...biz.branches.filter((b) => site.branchPages && site.branchPages.enabled && site.branchPages[b.id]).map((b) => ["branch", b.id]), ["articles"], ["doctor"], ["book"], ["cases"], ["expat"], ...services.map((s) => ["service", s.slug]), ...articles.map((a) => ["article", a.slug]));
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls
  .flatMap(([k, slug]) =>
    LANGS.map((l) => {
      const pa = P[k]("ar", slug), pe = P[k]("en", slug);
      return `  <url><loc>${abs(l === "ar" ? pa : pe)}</loc><xhtml:link rel="alternate" hreflang="ar" href="${abs(pa)}"/><xhtml:link rel="alternate" hreflang="en" href="${abs(pe)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${abs(pa)}"/></url>`;
    })
  )
  .join("\n")}
</urlset>`;
write("sitemap.xml", sitemap);
write("robots.txt", STAGING ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\n\nSitemap: ${abs("/sitemap.xml")}\n`);
if (STAGING) fs.appendFileSync(path.join(OUT, "_headers"), "\n/*\n  X-Robots-Tag: noindex, nofollow\n");

const count = LANGS.length * (4 + services.length + articles.length + LP.pages.length) + 1;
console.log(`Built ${count} pages into dist/  (site URL: ${biz.siteUrl})${STAGING ? "  [STAGING: noindex]" : ""}`);
if (anyPending) console.log("Note: some branch contact details are still empty — preview notice is shown.");
