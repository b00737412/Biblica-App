// Liens de biblica-app.com : chaque visiteur part tout de suite vers sa boutique
// (iPhone, iPad -> App Store ; Android -> Google Play ; ordinateur ->
// accueil dans sa langue, /fr/ ou /en/), et la visite est comptée avec sa source,
// sans cookie ni adresse IP.
//
// Utilisation : <script src="/go.js" data-source="instagram"></script> sur un lien
// court (data-lang="fr" pour imposer la langue de l'accueil, comme /rejoins),
// <script src="/go.js" data-page="accueil" data-lang="fr"></script> sur un accueil.
// Source : data-source, sinon ?s=..., sinon "direct". Langue : data-lang, sinon
// celle du navigateur si le site l'a, sinon l'anglais.
(function () {
  "use strict";

  var APP_STORE_ID = "6773479188";
  // Identifiant fournisseur (pt) d'App Store Connect : sans lui, Apple ne compte
  // pas les campagnes (ct). App Store Connect > Analytics > Acquisition > Campaigns.
  var APPLE_PT = "128954682";
  // Biblica est sur Google Play depuis le 19 décembre 2026.
  var GOOGLE_PLAY_ID = "com.biblica.app";
  var SUPABASE_URL = "https://dqntclfyjuxnivnuslps.supabase.co";
  // Clé publishable (publique par nature, la même que dans l'app) : elle ne permet
  // que d'ajouter une visite, pas de relire la table.
  var SUPABASE_KEY = "sb_publishable_DWBGGSDfycRVrO28dN_YMA_X6USiaHR";

  var script = document.currentScript;
  var page = (script && script.getAttribute("data-page")) || "lien";

  // Langues du site : un dossier /<code>/ par langue (voir /fr/index.html).
  var LANGS = ["fr", "en"];
  var DEFAULT_LANG = "en";
  function pickLang() {
    var forced = script && script.getAttribute("data-lang");
    if (forced && LANGS.indexOf(forced) >= 0) return forced;
    var wanted = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < wanted.length; i++) {
      var code = String(wanted[i]).slice(0, 2).toLowerCase();
      if (LANGS.indexOf(code) >= 0) return code;
    }
    return DEFAULT_LANG;
  }
  var siteLang = pickLang();
  var params = new URLSearchParams(location.search);

  function clean(value, max) {
    var v = String(value || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, max);
    return v || null;
  }

  var source = clean(script && script.getAttribute("data-source"), 40) || clean(params.get("s"), 40) || "direct";

  var ua = navigator.userAgent || "";
  // iPadOS se présente comme un Mac : on le reconnaît à l'écran tactile.
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);
  var platform = isIOS ? "ios" : isAndroid ? "android" : "desktop";

  // Application qui a ouvert le lien (navigateur intégré).
  var inApp =
    /Instagram/i.test(ua) ? "instagram" :
    /musical_ly|BytedanceWebview|TikTok/i.test(ua) ? "tiktok" :
    /FBAN|FBAV|FB_IAB/i.test(ua) ? "facebook" :
    /Snapchat/i.test(ua) ? "snapchat" :
    /LinkedInApp/i.test(ua) ? "linkedin" :
    /Twitter/i.test(ua) ? "x" : null;

  // Appareil et version du système, lus dans le navigateur. Approximatif : Safari
  // sous iOS 26 annonce encore 18.6, Chrome sous Android annonce 10.
  var isIPad = /iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var device =
    isIPad ? "ipad" :
    /iPhone|iPod/.test(ua) ? "iphone" :
    isAndroid ? (/Mobile/.test(ua) ? "android_phone" : "android_tablet") :
    /Macintosh/.test(ua) ? "mac" :
    /Windows/.test(ua) ? "windows" :
    /Linux|CrOS/.test(ua) ? "linux" : "other";
  var osVersion = null;
  var m;
  if (isIOS) {
    // Safari donne sa version (= celle d'iOS) ; les applis (Instagram…) donnent « OS 18_1 ».
    m = ua.match(/Version\/(\d+(?:\.\d+)?)/) || ua.match(/OS (\d+)[_.](\d+)/);
    if (m) osVersion = m[2] ? m[1] + "." + m[2] : m[1];
  } else if (isAndroid) {
    m = ua.match(/Android (\d+(?:\.\d+)?)/);
    if (m) osVersion = m[1];
  }

  // Pays déduit du fuseau horaire du téléphone : ni géolocalisation ni adresse IP.
  var timezone = null;
  try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (e) {}
  if (timezone && !/^[A-Za-z0-9_+\/-]{1,50}$/.test(timezone)) timezone = null;
  var COUNTRIES = {
    // France, outre-mer, francophonie européenne
    "Europe/Paris": "FR", "Indian/Reunion": "RE", "Indian/Mayotte": "YT", "America/Martinique": "MQ",
    "America/Guadeloupe": "GP", "America/Cayenne": "GF", "Pacific/Noumea": "NC", "Pacific/Tahiti": "PF",
    "America/Miquelon": "PM", "Europe/Brussels": "BE", "Europe/Zurich": "CH", "Europe/Luxembourg": "LU",
    "Europe/Monaco": "MC",
    // Canada
    "America/Montreal": "CA", "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA",
    "America/Winnipeg": "CA", "America/Halifax": "CA", "America/Moncton": "CA", "America/St_Johns": "CA",
    "America/Regina": "CA",
    // Afrique francophone, Haïti, océan Indien
    "Africa/Abidjan": "CI", "Africa/Dakar": "SN", "Africa/Douala": "CM", "Africa/Kinshasa": "CD",
    "Africa/Lubumbashi": "CD", "Africa/Brazzaville": "CG", "Africa/Libreville": "GA", "Africa/Lome": "TG",
    "Africa/Porto-Novo": "BJ", "Africa/Ouagadougou": "BF", "Africa/Bamako": "ML", "Africa/Niamey": "NE",
    "Africa/Conakry": "GN", "Africa/Bangui": "CF", "Africa/Ndjamena": "TD", "Africa/Kigali": "RW",
    "Africa/Bujumbura": "BI", "Africa/Djibouti": "DJ", "Africa/Nouakchott": "MR", "Africa/Algiers": "DZ",
    "Africa/Tunis": "TN", "Africa/Casablanca": "MA", "Indian/Antananarivo": "MG", "Indian/Mauritius": "MU",
    "Indian/Comoro": "KM", "Indian/Mahe": "SC", "America/Port-au-Prince": "HT", "Asia/Beirut": "LB",
    // Ailleurs
    "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Madrid": "ES", "Europe/Lisbon": "PT",
    "Europe/Rome": "IT", "Europe/Berlin": "DE", "Europe/Amsterdam": "NL", "Europe/Vienna": "AT",
    "Europe/Warsaw": "PL", "Europe/Vatican": "VA", "America/New_York": "US", "America/Chicago": "US",
    "America/Denver": "US", "America/Phoenix": "US", "America/Los_Angeles": "US", "America/Anchorage": "US",
    "Pacific/Honolulu": "US", "America/Mexico_City": "MX", "America/Sao_Paulo": "BR",
    "America/Argentina/Buenos_Aires": "AR", "America/Bogota": "CO", "America/Lima": "PE",
    "Africa/Lagos": "NG", "Africa/Nairobi": "KE", "Africa/Johannesburg": "ZA", "Asia/Manila": "PH",
    "Asia/Kolkata": "IN", "Asia/Seoul": "KR", "Australia/Sydney": "AU", "Australia/Melbourne": "AU",
    "Australia/Brisbane": "AU", "Australia/Perth": "AU", "Pacific/Auckland": "NZ"
  };
  var country = (timezone && COUNTRIES[timezone]) || null;

  var referrerHost = null;
  try { if (document.referrer) referrerHost = new URL(document.referrer).hostname.slice(0, 100); } catch (e) {}
  var internal = referrerHost === location.hostname;

  var appStoreUrl = "https://apps.apple.com/app/apple-store/id" + APP_STORE_ID + "?" +
    (APPLE_PT ? "pt=" + APPLE_PT + "&" : "") + "ct=" + source + "&mt=8";
  var playUrl = GOOGLE_PLAY_ID
    ? "https://play.google.com/store/apps/details?id=" + GOOGLE_PLAY_ID +
      "&referrer=" + encodeURIComponent("utm_source=" + source + "&utm_medium=lien")
    : "";
  var target = isIOS ? appStoreUrl : (isAndroid && playUrl) ? playUrl : null;
  var destination = isIOS ? "app_store" : target ? "google_play" : "site";

  window.BIBLICA = { source: source, platform: platform, appStoreUrl: appStoreUrl, playUrl: playUrl };

  function log() {
    try {
      return fetch(SUPABASE_URL + "/rest/v1/LINK_VISIT", {
        method: "POST",
        keepalive: true,
        headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          source: source,
          platform: platform,
          device: device,
          os_version: osVersion,
          timezone: timezone,
          country: country,
          in_app: inApp,
          referrer_host: referrerHost,
          lang: (navigator.language || "").slice(0, 12) || null,
          destination: destination
        })
      }).catch(function () {});
    } catch (e) {
      return Promise.resolve();
    }
  }

  // Part dès que la visite est enregistrée, au plus tard après 700 ms.
  function go(url) {
    var gone = false;
    function leave() { if (!gone) { gone = true; location.replace(url); } }
    log().then(leave);
    setTimeout(leave, 700);
  }

  function tidyUrl() {
    if (params.has("s") && history.replaceState) history.replaceState(null, "", location.pathname);
  }

  if (target) {
    // Rien à afficher : le visiteur part vers sa boutique.
    document.documentElement.className += " going";
    go(target);
  } else if (page === "accueil") {
    // Arrivée depuis un lien court : déjà comptée là-bas.
    if (!internal) log();
    tidyUrl();
  } else {
    go("/" + siteLang + "/?s=" + source);
  }
})();
