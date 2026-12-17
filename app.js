/* Aboneliklerim: arayüz. Veriler yalnız bu cihazda (localStorage, anahtarlar "ab." ile başlar). */
(function () {
  'use strict';
  var H = Hesap;
  var ANAHTAR = 'ab.veri';
  var KUR_ADRESI = 'https://open.er-api.com/v6/latest/USD';
  var RENKLER = ['#0f766e', '#1d4ed8', '#6d28d9', '#be185d', '#c2410c', '#b45309', '#15803d', '#475569'];
  var AY_BASHARF = ['O', 'Ş', 'M', 'N', 'M', 'H', 'T', 'A', 'E', 'E', 'K', 'A'];
  var GORUNUM = { yillik: 'Yıllık toplam', aylik: 'Aylık toplam', kalan: 'Bu ay kalan' };
  var GORUNUM_SIRA = ['yillik', 'aylik', 'kalan'];
  var SIRALAMA = [['yakin', 'Yakın ödeme'], ['tutar', 'Tutar (yüksekten)'], ['ad', 'Ad (A-Z)']];
  var veri;
  var durum = {
    sekme: 'ozet', kartFiltre: null, katFiltre: null, takvim: null, takvimMod: 'ay', hafta: null, raporAy: null,
    iptalAcik: false, bozukUyari: false, form: null, kartRenk: RENKLER[0], sonIcs: null, detayId: null, gecmisTum: false,
    ozetGorunum: 'yillik', siralama: 'yakin'
  };
  var diyalogCoz = null;
  var bildirimZaman = null;

  /* ---------- yardımcılar ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rk(r) { return /^#[0-9a-fA-F]{3,8}$/.test(r || '') ? r : RENKLER[0]; }
  function bugun() { return H.bugunStr(); }
  function tercih(ad, varsayilan) {
    try { var v = localStorage.getItem('ab.' + ad); return v === null ? varsayilan : v; } catch (x) { return varsayilan; }
  }
  function tercihYaz(ad, v) { try { localStorage.setItem('ab.' + ad, v); } catch (x) { /* yer yok */ } }
  /* Servisin marka rengi (LOGOLAR) varsa o, yoksa aboneliğin kendi rengi. */
  function abRenk(ab) {
    var L = (typeof LOGOLAR !== 'undefined' && ab && ab.logoSlug) ? LOGOLAR[ab.logoSlug] : null;
    return rk(L && L.renk ? L.renk : (ab && ab.renk));
  }
  /* Yuvarlak logo: 1) yüklenen resim, 2) marka logosu (LOGOLAR), 3) renkli harf. */
  /* Paket (iki servis): ikinci logo geçerliyse ve kullanıcı resmi yoksa true. */
  function ciftMi(ab) {
    if (!ab || !ab.logoSlug2 || typeof LOGOLAR === 'undefined' || !LOGOLAR[ab.logoSlug2]) return false;
    return !(typeof ab.logo === 'string' && ab.logo.indexOf('data:image/') === 0);
  }
  function slugAd(slug) {
    for (var i = 0; i < SERVISLER.length; i++) { if (SERVISLER[i].logo === slug) return SERVISLER[i].ad; }
    return '';
  }
  function logoHTML(ab, boyut) {
    boyut = boyut || 44;
    if (ciftMi(ab)) {
      var d = Math.round(boyut * 0.68);
      return '<span class="logo-cift" style="width:' + boyut + 'px;height:' + boyut + 'px" aria-hidden="true">' +
        '<span class="lc-1" style="width:' + d + 'px;height:' + d + 'px">' + logoHTML({ ad: ab.ad, renk: ab.renk, logoSlug: ab.logoSlug }, d) + '</span>' +
        '<span class="lc-2" style="width:' + d + 'px;height:' + d + 'px">' + logoHTML({ ad: ab.ad, renk: ab.renk, logoSlug: ab.logoSlug2 }, d) + '</span></span>';
    }
    var stil = 'width:' + boyut + 'px;height:' + boyut + 'px;border-radius:50%;';
    if (ab && typeof ab.logo === 'string' && ab.logo.indexOf('data:image/') === 0) {
      return '<span class="logo logo-resim" style="' + stil + '" aria-hidden="true"><img src="' + esc(ab.logo) + '" alt=""></span>';
    }
    var L = (typeof LOGOLAR !== 'undefined' && ab && ab.logoSlug) ? LOGOLAR[ab.logoSlug] : null;
    if (L && L.resim) {
      return '<span class="logo logo-resim" style="' + stil + '" aria-hidden="true"><img src="' + L.resim + '" alt=""></span>';
    }
    if (L && L.yol) {
      return '<span class="logo" style="' + stil + 'background-color:' + rk(L.renk) + '" aria-hidden="true"><svg viewBox="' + esc(L.viewBox || '0 0 24 24') +
        '" style="width:58%;height:58%" fill="#fff"><path d="' + esc(L.yol) + '"/></svg></span>';
    }
    var harf = String((ab && ab.ad) || '?').trim().charAt(0).toLocaleUpperCase('tr') || '?';
    return '<span class="logo logo-harf" style="' + stil + 'font-size:' + Math.round(boyut * 0.45) + 'px;background-color:' + rk(ab && ab.renk) + '" aria-hidden="true">' + esc(harf) + '</span>';
  }
  function kisaTarih(s, yil) {
    var t = H.tarihAyir(s);
    if (!t) return '';
    return t.d + ' ' + H.AYLAR[t.m - 1].slice(0, 3) + (yil ? ' ' + t.y : '');
  }
  function kisaTL(n) { return '₺' + H.formatSayi(n, 0); }
  function abBul(id) { return veri.abonelikler.filter(function (a) { return a.id === id; })[0] || null; }
  function kartBul(id) { return veri.kartlar.filter(function (k) { return k.id === id; })[0] || null; }
  function yerelZaman(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return H.tarihGoster(H.bugunStr(d)) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function kurMetni(n) { return n > 0 ? String(n).replace('.', ',') : ''; }
  function gunGoreli(fark) {
    if (fark < 0) return (fark === -1 ? 'Dün' : (-fark) + ' gün önce');
    return H.gunEtiketi(fark);
  }
  function saatKisa(s) { return String(s || '').replace(/^0(\d:)/, '$1'); }
  function periyotAd(d) { return { aylik: 'aylık', '3aylik': '3 aylık', '6aylik': '6 aylık', yillik: 'yıllık' }[d] || ''; }
  function taahhutRozet(ab, b) {
    if (ab.iptal) return '';
    var k = H.taahhutKalan(ab, b);
    return (k !== null && k >= 0 && k <= 60) ? '<span class="rozet deneme">Taahhüt: ' + k + ' gün</span>' : '';
  }
  function tonSinif(fark) { return fark <= 0 ? ' acil' : fark <= 3 ? ' yakin' : ''; }

  function ik(yol, ek) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + ((ek && ek.w) || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + yol + '</svg>';
  }
  var IK = {
    arti: ik('<path d="M12 5v14M5 12h14"/>', { w: 2.5 }),
    sol: ik('<path d="M15 5l-7 7 7 7"/>', { w: 2.5 }),
    sag: ik('<path d="M9 5l7 7-7 7"/>', { w: 2.5 }),
    tik: ik('<path d="M5 12l5 5 9-10"/>', { w: 3 }),
    duzenle: ik('<path d="M4 20h4L19 9l-4-4L4 16v4z"/>'),
    kalem: ik('<path d="M4 20h4L19 9l-4-4L4 16v4z"/>', { w: 2.2 }),
    cop: ik('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
    takvim: ik('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M12 13v4M10 15h4"/>'),
    gosterge: ik('<path d="M4.5 16a8 8 0 1 1 15 0"/><path d="M12 14l3.5-4.5"/><circle cx="12" cy="14" r="1.2"/>'),
    siralaOk: ik('<path d="M8 20V5M5 8l3-3 3 3M16 4v15M13 16l3 3 3-3"/>', { w: 2.2 }),
    izgara: ik('<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>'),
    ayGor: ik('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>'),
    haftaGor: ik('<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M9 6v12M15 6v12"/>'),
    halka: '<svg viewBox="0 0 96 96" fill="none" aria-hidden="true"><circle cx="48" cy="48" r="32" stroke="currentColor" stroke-opacity=".2" stroke-width="12"/><path d="M48 16a32 32 0 0 1 28 48" stroke="currentColor" stroke-width="12" stroke-linecap="round"/></svg>'
  };

  /* Kategori simgesi ve rengi (Rapor çubukları için). */
  var KAT = {
    'Dizi/Film': { r: '#e5484d', y: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>' },
    'Müzik': { r: '#f472b6', y: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="16" r="2"/>' },
    'Yapay Zeka': { r: '#5ccfbf', y: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16v4M17 18h4"/>' },
    'Yazılım': { r: '#60a5fa', y: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/>' },
    'Bulut': { r: '#38bdf8', y: '<path d="M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17 18z"/>' },
    'Oyun': { r: '#a78bfa', y: '<rect x="3" y="8" width="18" height="10" rx="5"/><path d="M8 11v4M6 13h4"/><circle cx="15.5" cy="12" r=".8"/><circle cx="17.5" cy="14" r=".8"/>' },
    'Eğitim': { r: '#f0a04b', y: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c3 2.5 9 2.5 12 0v-4.5"/>' },
    'Spor': { r: '#4ade80', y: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>' },
    'Alışveriş': { r: '#fb923c', y: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>' },
    'Haber/Dergi': { r: '#94a3b8', y: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 16h5"/>' },
    'Diğer': { r: '#8e8e93', y: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>' }
  };
  function katBilgi(k) { return KAT[k] || KAT['Diğer']; }
  function katIk(k) { return ik(katBilgi(k).y, { w: 1.8 }); }

  /* ---------- veri ---------- */
  function yukle() {
    var ham = null;
    try { ham = localStorage.getItem(ANAHTAR); } catch (x) { ham = null; }
    if (ham === null || ham === '') return H.bosVeri();
    try {
      var v = H.veriDogrula(JSON.parse(ham));
      if (!v) throw new Error('geçersiz');
      return v;
    } catch (x) {
      try { localStorage.setItem(ANAHTAR + '.bozuk-' + Date.now(), ham); } catch (y) { /* yer yok */ }
      durum.bozukUyari = true;
      return H.bosVeri();
    }
  }

  function kaydet() {
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(veri));
      return true;
    } catch (x) {
      bildir('Kaydedilemedi. Tarayıcı depolaması dolu olabilir.');
      return false;
    }
  }

  function temaUygula() {
    var t = veri.ayarlar.tema;
    document.documentElement.setAttribute('data-tema', t);
    var metalar = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metalar.length; i++) {
      var acikMeta = (metalar[i].getAttribute('media') || '').indexOf('light') >= 0;
      metalar[i].setAttribute('content', t === 'acik' ? '#ecf6f5' : t === 'koyu' ? '#000000' : (acikMeta ? '#ecf6f5' : '#000000'));
    }
  }

  function bildir(metin) {
    var el = $('bildirim');
    el.textContent = metin;
    el.hidden = false;
    clearTimeout(bildirimZaman);
    bildirimZaman = setTimeout(function () { el.hidden = true; }, 3000);
  }

  /* ---------- katman (tam ekran sayfa) ve diyalog ---------- */
  function katmanAc(html) {
    var k = $('katman');
    k.innerHTML = '<div class="sayfa tam" role="dialog" aria-modal="true">' + html + '</div>';
    k.hidden = false;
    document.body.classList.add('kilit');
    var s = k.firstChild;
    if (s) s.scrollTop = 0;
  }
  function katmanKapat() {
    var k = $('katman');
    k.hidden = true;
    k.innerHTML = '';
    document.body.classList.remove('kilit');
    durum.form = null;
    durum.detayId = null;
    durum.gecmisTum = false;
  }
  function diyalogAc(html) {
    return new Promise(function (coz) {
      diyalogCoz = coz;
      var d = $('diyalog');
      d.innerHTML = '<div class="diyalog" role="dialog" aria-modal="true">' + html + '</div>';
      d.hidden = false;
    });
  }
  function diyalogKapat(sonuc) {
    var d = $('diyalog');
    d.hidden = true;
    d.innerHTML = '';
    var c = diyalogCoz;
    diyalogCoz = null;
    if (c) c(sonuc);
  }
  function onayIste(baslik, metin, etiket) {
    return diyalogAc('<h3>' + esc(baslik) + '</h3><p class="soluk">' + esc(metin) + '</p><div class="dugmeler">' +
      '<button class="dugme" data-e="dsonuc" data-v="0">Vazgeç</button>' +
      '<button class="dugme tehlike" data-e="dsonuc" data-v="1">' + esc(etiket) + '</button></div>');
  }

  /* ---------- Abonelikler (ana ekran) ---------- */
  function halkaHtml(akt, kurlar, toplam) {
    var R = 80, SW = 24, C = 2 * Math.PI * R;
    var dilimler = akt.map(function (a) { return { a: a, v: H.aylikKarsilik(a, kurlar) }; }).filter(function (x) { return x.v > 0; });
    dilimler.sort(function (x, y) { return y.v - x.v; });
    var top = dilimler.reduce(function (s, x) { return s + x.v; }, 0);
    var svg = '<svg viewBox="0 0 200 200" role="img" aria-label="Aylık harcama dağılımı">';
    if (!dilimler.length) svg += '<circle cx="100" cy="100" r="' + R + '" fill="none" stroke="var(--halka-iz)" stroke-width="' + SW + '"/>';
    var ofs = 0, rozetler = '', koniler = [];
    var tek = dilimler.length === 1;
    dilimler.forEach(function (d) {
      var len = d.v / top * C;
      var renk = abRenk(d.a);
      var BOS = 3;
      var dash = tek ? C : Math.max(0.5, len - BOS);
      var bas = tek ? 0 : ofs + BOS / 2;
      svg += '<circle cx="100" cy="100" r="' + R + '" fill="none" stroke="' + renk + '" stroke-width="' + SW + '" stroke-linecap="butt' +
        '" stroke-dasharray="' + dash.toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-bas).toFixed(2) + '" transform="rotate(-90 100 100)"/>';
      var a0 = ofs / C * 360, a1 = (ofs + len) / C * 360, orta = (a0 + a1) / 2;
      koniler.push(renk + ' ' + a0.toFixed(1) + 'deg ' + a1.toFixed(1) + 'deg');
      if (a1 - a0 > 16) {
        var rad = orta * Math.PI / 180;
        var rcift = ciftMi(d.a);
        rozetler += '<span class="halka-rozet' + (rcift ? ' cift' : '') + '" style="left:' + (50 + 40 * Math.sin(rad)).toFixed(2) + '%;top:' + (50 - 40 * Math.cos(rad)).toFixed(2) + '%">' +
          (rcift ? '<span class="rc rc1">' + logoHTML({ ad: d.a.ad, renk: d.a.renk, logoSlug: d.a.logoSlug }, 20) + '</span><span class="rc rc2">' + logoHTML({ ad: d.a.ad, renk: d.a.renk, logoSlug: d.a.logoSlug2 }, 20) + '</span>' : logoHTML(d.a, 26)) + '</span>';
      }
      ofs += len;
    });
    svg += '</svg>';
    var isik = koniler.length ? '<div class="halka-isik" style="background:conic-gradient(from 0deg,' + koniler.join(',') + ')"></div>' : '';
    return '<div class="halka">' + isik + svg + rozetler + '<div class="halka-orta"><span class="etiket">Aylık toplam</span><span class="toplam">' +
      esc(H.formatTL(toplam)) + '</span><span class="alt-e">' + akt.length + ' aktif abonelik</span></div></div>';
  }

  function satirHtml(ab, b, kurlar, iptal) {
    var sonraki = H.sonrakiOdeme(ab, b);
    var fark = sonraki ? H.gunFarki(b, sonraki) : 0;
    var tarih = iptal ? 'İptal edildi' : (sonraki ? (fark <= 30 ? H.gunEtiketi(fark) : kisaTarih(sonraki, sonraki.slice(0, 4) !== b.slice(0, 4))) : '');
    var kur = H.kurAl(ab.para, kurlar);
    var alt = '';
    if (ab.para !== 'TRY') alt = kur > 0 ? '≈ ' + H.formatTL(ab.tutar * kur) : 'Kur girilmedi';
    var kart = ab.kartId ? kartBul(ab.kartId) : null;
    var tonu = iptal ? '' : tonSinif(fark);
    return '<button class="satir' + (iptal ? ' iptal-satir' : '') + '" data-e="detay" data-id="' + esc(ab.id) + '">' +
      logoHTML(ab, 44) +
      '<span class="orta"><span class="ad">' + esc(ab.ad) + '</span><span class="alt-bilgi"><span class="vade' + tonu + '">' + esc(tarih) + '</span>' +
      (H.denemeAktif(ab, b) ? '<span class="rozet deneme">Deneme</span>' : '') + taahhutRozet(ab, b) + '</span>' +
      (kart ? '<span class="kart-cip"><span class="nokta" style="background:' + rk(kart.renk) + '"></span>' + esc(kart.ad) + '</span>' : '') +
      '</span><span class="tutar">' + esc(H.formatPara(ab.tutar, ab.para)) + '<small>' + esc(periyotAd(ab.donem)) + '</small>' +
      (alt ? '<small>' + esc(alt) + '</small>' : '') + '</span><span class="ok">' + IK.sag + '</span></button>';
  }

  function renderOzet() {
    var b = bugun(), kurlar = veri.ayarlar.kurlar;
    var h = '';
    if (durum.bozukUyari) h += '<div class="uyari bildirim-seridi">Kayıtlı veri okunamadı. Eski kayıt ayrıca saklandı, boş liste açıldı.</div>';
    if (!veri.abonelikler.length) {
      return h + '<div class="bos">' + IK.halka + '<h2>Henüz abonelik yok</h2><p class="soluk">İlk aboneliğinizi eklemek için sağ üstteki + düğmesine dokununuz.</p></div>';
    }
    var oz = H.ozet(veri, b);
    var akt = veri.abonelikler.filter(function (a) { return !a.iptal; });
    var ipt = veri.abonelikler.filter(function (a) { return a.iptal; });
    akt.forEach(function (a) {
      var k = H.taahhutKalan(a, b);
      if (k !== null && k >= 0 && k <= 30) {
        h += '<button class="uyari uyari-dugme" data-e="detay" data-id="' + esc(a.id) + '"><span>' + esc(a.ad) + ' taahhüdü ' +
          (k === 0 ? 'bugün bitiyor' : k + ' gün sonra bitiyor') + '</span></button>';
      }
    });
    if (oz.kurEksik > 0) {
      h += '<div class="uyari"><span>Kur girilmedi: ' + oz.kurEksik + ' abonelik toplama katılmıyor.</span><button class="dugme" data-e="kurGuncelle">Kuru güncelle</button></div>';
    }
    h += '<section class="hero">' + halkaHtml(akt, kurlar, oz.aylik) + '</section>';

    var enYakin = null, enYakinTarih = null;
    akt.forEach(function (a) {
      var s = H.sonrakiOdeme(a, b);
      if (s && (enYakinTarih === null || s < enYakinTarih)) { enYakin = a; enYakinTarih = s; }
    });
    var gor = GORUNUM[durum.ozetGorunum] ? durum.ozetGorunum : 'yillik';
    var buyuk = gor === 'yillik' ? oz.yillik : gor === 'aylik' ? oz.aylik : oz.buAyKalan;
    h += '<div class="ozet-satir">';
    if (enYakin) {
      var yk = H.gunFarki(b, enYakinTarih);
      h += '<button class="sonraki" data-e="detay" data-id="' + esc(enYakin.id) + '">' + logoHTML(enYakin, 36) +
        '<span class="sonraki-metin"><span class="sh-ad">' + esc(enYakin.ad) + '</span><span class="sh-alt"><i class="nokta' + (yk <= 0 ? ' kirmizi' : '') + '"></i>Sonraki ödeme · ' + esc(H.gunEtiketi(yk).toLocaleLowerCase('tr')) + '</span></span></button>';
    } else h += '<span></span>';
    h += '<button class="ozet-sag" data-e="ozetDegis" aria-label="Gösterilen toplamı değiştir"><span class="ozet-tutar">' + esc(H.formatTL(buyuk)) + '</span>' +
      '<span class="ozet-et">' + GORUNUM[gor] + IK.siralaOk + '</span></button></div>';

    var bu = oz.butce;
    if (bu.tanimli) {
      var yuzde = Math.round(bu.oran * 100);
      h += '<section class="kart butce' + (bu.asildi ? ' asildi' : '') + '"><div class="butce-ust"><span class="butce-baslik">' + IK.gosterge + '<span>Aylık Bütçe</span>' +
        '<button class="mini-dugme" data-e="butceDuzenle" aria-label="Bütçeyi düzenle">' + IK.kalem + '</button></span><span class="butce-yuzde">%' + yuzde + '</span></div>' +
        '<div class="cubuk" role="progressbar" aria-label="Bütçe kullanımı" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.min(100, yuzde) + '"><i style="width:' + Math.max(2, Math.min(100, bu.oran * 100)).toFixed(1) + '%"></i></div>' +
        '<div class="butce-alt"><span>' + esc(H.formatTL(bu.kullanilan) + ' / ' + H.formatTL(bu.butce)) + '</span><span class="butce-kalan">' +
        esc(bu.asildi ? H.formatTL(-bu.kalan) + ' aştı' : H.formatTL(bu.kalan) + ' kaldı') + '</span></div></section>';
    } else {
      h += '<section class="kart butce butce-bos"><span class="butce-baslik">' + IK.gosterge + '<span>Aylık bütçe belirleyin</span></span>' +
        '<button class="dugme ana-d kucuk-d" data-e="butceDuzenle">Belirle</button></section>';
    }

    h += '<div class="cipler">';
    h += '<button class="cip" data-e="filtreTum" aria-pressed="' + (durum.kartFiltre === null && durum.katFiltre === null) + '">' + IK.izgara + 'Tümü</button>';
    oz.kategoriler.forEach(function (k) {
      h += '<button class="cip" data-e="katFiltre" data-v="' + esc(k.kategori) + '" aria-pressed="' + (durum.katFiltre === k.kategori) + '">' + katIk(k.kategori) + esc(H.katGoster(k.kategori)) + '</button>';
    });
    if (veri.kartlar.length) {
      oz.kartlar.forEach(function (k) {
        var v = k.kartId === null ? 'yok' : k.kartId;
        h += '<button class="cip" data-e="kartFiltre" data-v="' + esc(v) + '" aria-pressed="' + (durum.kartFiltre === v) + '"><span class="nokta" style="background:' + rk(k.renk) + '"></span>' +
          esc(k.ad) + '</button>';
      });
    }
    h += '</div>';

    h += '<div class="bolum-satir"><span class="bolum-et">Abonelikler</span><button class="baglanti" data-e="siralaAc">' + IK.siralaOk + 'Sırala</button></div>';
    var liste = akt.slice();
    if (durum.kartFiltre !== null) {
      liste = liste.filter(function (a) {
        var kid = (a.kartId && kartBul(a.kartId)) ? a.kartId : 'yok';
        return kid === durum.kartFiltre;
      });
    }
    if (durum.katFiltre !== null) liste = liste.filter(function (a) { return (a.kategori || 'Diğer') === durum.katFiltre; });
    liste = H.siralaAbonelikler(liste, durum.siralama, b, kurlar);
    if (liste.length) h += '<div class="liste">' + liste.map(function (a) { return satirHtml(a, b, kurlar, false); }).join('') + '</div>';
    else h += '<div class="kart soluk">Bu filtreye uyan abonelik yok.</div>';

    if (ipt.length) {
      h += '<button class="ac-kapa" data-e="iptalAc" aria-expanded="' + durum.iptalAcik + '"><span>İptal edilenler (' + ipt.length + ')</span><span>' + (durum.iptalAcik ? '−' : '+') + '</span></button>';
      if (durum.iptalAcik) h += '<div class="liste">' + ipt.map(function (a) { return satirHtml(a, b, kurlar, true); }).join('') + '</div>';
    }
    return h;
  }

  /* ---------- Takvim ---------- */
  function odemeSatiri(o, b) {
    var a = o.abonelik;
    var fark = H.gunFarki(b, o.tarih);
    var fiyat = H.fiyatTarihte(a, o.tarih);
    return '<button class="satir" data-e="detay" data-id="' + esc(a.id) + '">' + logoHTML(a, 44) + '<span class="orta"><span class="ad">' + esc(a.ad) +
      '</span><span class="alt-bilgi"><span class="vade' + tonSinif(fark < 0 ? 99 : fark) + '">' + esc(kisaTarih(o.tarih) + ' · ' + gunGoreli(fark).toLocaleLowerCase('tr')) + '</span>' + taahhutRozet(a, b) + '</span></span><span class="tutar">' +
      esc(H.formatPara(fiyat, a.para)) + (a.para !== 'TRY' && o.tutarTL > 0 ? '<small>≈ ' + esc(H.formatTL(o.tutarTL)) + '</small>' : '') + '</span></button>';
  }
  function halkaStilHtml(liste) {
    if (!liste.length) return { stil: '', nokta: '' };
    return { stil: ' style="--r1:' + abRenk(liste[0].abonelik) + '"', nokta: liste.length > 1 ? '<i class="sayi-nokta">' + liste.length + '</i>' : '' };
  }

  function renderTakvim() {
    var b = bugun();
    var bt = H.tarihAyir(b);
    var hafta = durum.takvimMod === 'hafta';
    var h = '<div class="segment-cip" role="group" aria-label="Görünüm">' +
      '<button class="cip" data-e="takvimMod" data-v="ay" aria-pressed="' + !hafta + '">' + IK.ayGor + 'Aylık</button>' +
      '<button class="cip" data-e="takvimMod" data-v="hafta" aria-pressed="' + hafta + '">' + IK.haftaGor + 'Haftalık</button></div>';
    var odemeler, baslikMetin, oncekiE, sonrakiE, govde = '';
    if (!hafta) {
      if (!durum.takvim) durum.takvim = { y: bt.y, m: bt.m };
      var y = durum.takvim.y, m = durum.takvim.m;
      odemeler = H.donemOdemeleri(veri, H.tarihYaz(y, m, 1), H.tarihYaz(y, m, H.ayGun(y, m)));
      baslikMetin = H.AYLAR[m - 1] + ' ' + y;
      oncekiE = 'ayOnce'; sonrakiE = 'ayDaha';
      var gunMap = {};
      odemeler.forEach(function (o) { (gunMap[o.gun] = gunMap[o.gun] || []).push(o); });
      govde += '<div class="kart takvim-kart"><div class="izgara">';
      H.GUNLER_KISA.forEach(function (g) { govde += '<div class="gun-ad">' + g + '</div>'; });
      var bos = H.haftaGunu(y, m, 1);
      for (var i = 0; i < bos; i++) govde += '<div></div>';
      for (var g = 1; g <= H.ayGun(y, m); g++) {
        var bugunMu = (bt.y === y && bt.m === m && bt.d === g);
        var liste = gunMap[g] || [];
        var hs = halkaStilHtml(liste);
        govde += '<div class="hucre' + (bugunMu ? ' bugun' : '') + (liste.length ? ' odemeli' : '') + '"' + hs.stil + (bugunMu ? ' aria-current="date"' : '') +
          (liste.length ? ' aria-label="' + g + ' ' + H.AYLAR[m - 1] + ', ' + liste.length + ' ödeme"' : '') + '><span class="no">' + g + '</span>' + hs.nokta + '</div>';
      }
      govde += '</div><div class="aciklama"><i class="mini-halka"></i>Halkalı günler ödeme günleri</div></div>';
    } else {
      var bas = durum.hafta || H.haftaBasi(b);
      var bit = H.gunKaydir(bas, 6);
      odemeler = H.donemOdemeleri(veri, bas, bit);
      var tb = H.tarihAyir(bas), te = H.tarihAyir(bit);
      baslikMetin = tb.d + (tb.m !== te.m ? ' ' + H.AYLAR[tb.m - 1].slice(0, 3) : '') + ' – ' + te.d + ' ' + H.AYLAR[te.m - 1].slice(0, 3);
      oncekiE = 'haftaOnce'; sonrakiE = 'haftaDaha';
      govde += '<div class="hafta-seri">';
      for (var j = 0; j < 7; j++) {
        var ds = H.gunKaydir(bas, j);
        var dt = H.tarihAyir(ds);
        var dl = odemeler.filter(function (o) { return o.tarih === ds; });
        var hs2 = halkaStilHtml(dl);
        govde += '<div class="gun-hap' + (ds === b ? ' bugun' : '') + (dl.length ? ' odemeli' : '') + '"' + hs2.stil + '><span class="gun-ad">' + H.GUNLER_KISA[j] + '</span><span class="no">' + dt.d + '</span>' + hs2.nokta + '</div>';
      }
      govde += '</div>';
    }
    var toplam = odemeler.reduce(function (s, o) { return s + o.tutarTL; }, 0);
    h += '<div class="ay-ust"><button class="yuvarlak-dugme" data-e="' + oncekiE + '" aria-label="Önceki">' + IK.sol + '</button>' +
      '<h2>' + esc(baslikMetin) + '</h2><button class="yuvarlak-dugme" data-e="' + sonrakiE + '" aria-label="Sonraki">' + IK.sag + '</button></div>';
    h += '<div class="ozet-iki"><div><span class="buyuk-sayi">' + odemeler.length + '</span><span class="etiket-alt">ödeme</span></div>' +
      '<div class="sag"><span class="buyuk-sayi">' + esc(H.formatTL(toplam)) + '</span><span class="etiket-alt">Toplam</span></div></div>';
    h += govde;
    h += '<div class="bolum-satir"><span class="bolum-et">Bu dönemin ödemeleri</span><button class="baglanti" data-e="bugunGit">Bugün</button></div>';
    if (!odemeler.length) h += '<div class="kart soluk">Bu dönemde ödeme yok.</div>';
    else h += '<div class="liste">' + odemeler.map(function (o) { return odemeSatiri(o, b); }).join('') + '</div>';
    return h;
  }

  /* ---------- Rapor ---------- */
  function guzelOlcek(max) {
    if (!(max > 0)) return { tepe: 1000, adim: 250 };
    var ham = max / 4;
    var mag = Math.pow(10, Math.floor(Math.log(ham) / Math.LN10));
    var adaylar = [1, 2, 2.5, 5, 10];
    var adim = mag * 10;
    for (var i = 0; i < adaylar.length; i++) { if (adaylar[i] * mag >= ham - 1e-9) { adim = adaylar[i] * mag; break; } }
    return { tepe: adim * 4, adim: adim };
  }

  function cubukGrafik(rapor, bt, secili) {
    var W = 340, Ht = 210, SOL = 44, SAG = 6, UST = 10, ALT = 28;
    var pw = W - SOL - SAG, ph = Ht - UST - ALT;
    var max = rapor.aylar.reduce(function (s, x) { return Math.max(s, x.toplamTL); }, 0);
    var o = guzelOlcek(max);
    var svg = '<svg class="cubuk-grafik" viewBox="0 0 ' + W + ' ' + Ht + '" role="img" aria-label="Aylık harcama çubuk grafiği">';
    for (var i = 0; i <= 4; i++) {
      var y = UST + ph - (ph * i / 4);
      svg += '<line x1="' + SOL + '" x2="' + (W - SAG) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="izgara-cizgi"/>' +
        '<text x="' + (SOL - 6) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" class="eksen-yazi">' + H.formatSayi(o.adim * i, 0) + '</text>';
    }
    var slot = pw / 12, bw = slot * 0.56;
    rapor.aylar.forEach(function (a, idx) {
      var x = SOL + slot * idx + (slot - bw) / 2;
      var hh = o.tepe > 0 ? a.toplamTL / o.tepe * ph : 0;
      if (a.toplamTL > 0) hh = Math.max(hh, 3);
      var bugunAy = (bt.y === rapor.yil && bt.m === a.ay);
      if (hh > 0) {
        svg += '<rect x="' + x.toFixed(1) + '" y="' + (UST + ph - hh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="4" class="' + (a.odendi ? 'bar-odendi' : 'bar-bekle') + (secili === a.ay ? ' bar-secili' : '') + '"/>';
      }
      svg += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (Ht - 8) + '" text-anchor="middle" class="ay-yazi' + (bugunAy ? ' bu-ay' : '') + '">' + AY_BASHARF[idx] + '</text>';
      svg += '<rect x="' + (SOL + slot * idx).toFixed(1) + '" y="0" width="' + slot.toFixed(1) + '" height="' + Ht + '" fill="transparent" data-e="raporAy" data-v="' + a.ay + '"><title>' + H.AYLAR[idx] + '</title></rect>';
    });
    return svg + '</svg>';
  }

  function dagilimKart(baslik, satirlar) {
    var h = '<section class="kart"><h3 class="kart-baslik">' + baslik + '</h3>';
    if (!satirlar.length) return h + '<p class="soluk">Henüz veri yok.</p></section>';
    satirlar.forEach(function (s) {
      h += '<div class="dag-satir"><div class="dag-ust"><span class="dag-kutu" style="color:' + s.renk + ';background:' + s.renk + '26">' + s.simge + '</span>' +
        '<span class="dag-ad">' + esc(s.ad) + '</span><span class="dag-tutar">' + esc(H.formatTL(s.toplam)) + '</span><span class="dag-yuzde">%' + Math.round(s.yuzde) + '</span></div>' +
        '<div class="dag-cubuk"><i style="width:' + Math.max(1.5, s.yuzde).toFixed(1) + '%;background:' + s.renk + '"></i></div></div>';
    });
    return h + '</section>';
  }

  function renderRapor() {
    var b = bugun(), bt = H.tarihAyir(b);
    var oz = H.ozet(veri, b);
    var rapor = H.yillikRapor(veri, bt.y, b);
    rapor.yil = bt.y;
    if (!durum.raporAy) durum.raporAy = bt.m;
    var sec = durum.raporAy;
    var h = '<div class="ozet-iki"><div><span class="buyuk-sayi">' + esc(H.formatTL(oz.aylik)) + '</span><span class="etiket-alt">Aylık toplam</span></div>' +
      '<div class="sag"><span class="buyuk-sayi">' + esc(H.formatTL(rapor.yilTahmini)) + '</span><span class="etiket-alt">' + bt.y + ' tahmini</span></div></div>';
    h += '<section class="kart"><h3 class="kart-baslik">Aylık harcama</h3><p class="kucuk soluk" style="margin-bottom:8px">Bir aya dokunarak ayrıntısını gör</p>' +
      cubukGrafik(rapor, bt, sec) +
      '<div class="gosterge-satir"><span><i class="nokta mint"></i>Ödendi</span><span><i class="nokta koyu-mint"></i>Beklenen</span></div>';
    var ay = rapor.aylar[sec - 1];
    h += '<div class="ay-panel"><div class="ay-panel-ust"><span>' + H.AYLAR[sec - 1] + ' ' + bt.y + '</span><b>' + esc(H.formatTL(ay.toplamTL)) + '</b></div>';
    if (!ay.odemeler.length) h += '<p class="soluk kucuk">Bu ay ödeme yok.</p>';
    ay.odemeler.forEach(function (o) {
      h += '<button class="mini-satir" data-e="detay" data-id="' + esc(o.abonelik.id) + '">' + logoHTML(o.abonelik, 32) + '<span class="ad">' + esc(o.abonelik.ad) +
        '</span><span class="soluk kucuk">' + esc(kisaTarih(o.tarih)) + '</span><span class="tutar">' + esc(H.formatTL(o.tutarTL)) + '</span></button>';
    });
    h += '</div></section>';
    h += dagilimKart('Kategoriler (aylık)', H.kategoriDagilimi(veri).map(function (k) {
      var bilgi = katBilgi(k.kategori);
      return { ad: H.katGoster(k.kategori), toplam: k.toplam, yuzde: k.yuzde, renk: bilgi.r, simge: katIk(k.kategori) };
    }));
    h += dagilimKart('Kartlara göre (aylık)', H.kartDagilimi(veri).map(function (k) {
      var ad = k.ad + (k.son4 ? ' •••• ' + k.son4 : '');
      return { ad: ad, toplam: k.toplam, yuzde: k.yuzde, renk: rk(k.renk), simge: ik('<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M3 10h18"/>', { w: 1.8 }) };
    }));
    return h;
  }

  /* ---------- Ayarlar ---------- */
  function renderAyarlar() {
    var a = veri.ayarlar;
    var h = '<div class="bolum-baslik" style="margin-top:0">Aylık bütçe</div><div class="kart"><div class="alan" style="margin-bottom:0"><label for="a-butce">Aylık bütçe (₺)</label>' +
      '<input id="a-butce" inputmode="decimal" autocomplete="off" placeholder="Ör. 1.500" value="' + esc(a.butce ? String(a.butce).replace('.', ',') : '') + '"></div></div>';

    h += '<div class="bolum-baslik">Kartlarım</div><div class="kart">';
    if (!veri.kartlar.length) h += '<p class="soluk">Henüz kart eklenmedi. Yalnız kart adı ve son 4 hane saklanır.</p>';
    veri.kartlar.forEach(function (k) {
      h += '<div class="kart-satir"><span class="nokta" style="background:' + rk(k.renk) + ';width:16px;height:16px;border-radius:8px"></span><span class="orta">' + esc(k.ad) +
        (k.son4 ? ' <span class="soluk kart-son4">•••• ' + esc(k.son4) + '</span>' : '') + '</span>' +
        '<button class="ikon-dugme" data-e="kartDuzenle" data-id="' + esc(k.id) + '" aria-label="' + esc(k.ad) + ' kartını düzenle">' + IK.duzenle + '</button>' +
        '<button class="ikon-dugme" data-e="kartSil" data-id="' + esc(k.id) + '" aria-label="' + esc(k.ad) + ' kartını sil">' + IK.cop + '</button></div>';
    });
    h += '<div style="margin-top:16px"><button class="dugme tam" data-e="kartYeni">' + IK.arti + 'Kart ekle</button></div></div>';

    var kurDurum = a.kurlar.tarih ? 'Son güncelleme: ' + yerelZaman(a.kurlar.tarih) : ((a.kurlar.USD > 0 || a.kurlar.EUR > 0) ? 'Elle girildi.' : 'Kur girilmedi.');
    h += '<div class="bolum-baslik">Döviz kurları</div><div class="kart"><div class="iki"><div class="alan"><label for="k-usd">1 $ = ₺</label>' +
      '<input id="k-usd" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(kurMetni(a.kurlar.USD)) + '"></div>' +
      '<div class="alan"><label for="k-eur">1 € = ₺</label><input id="k-eur" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(kurMetni(a.kurlar.EUR)) + '"></div></div>' +
      '<p class="kucuk soluk" id="kurDurum" style="margin-bottom:16px">' + esc(kurDurum) + '</p>' +
      '<button class="dugme tam" data-e="kurGuncelle">Kuru güncelle</button></div>';

    h += '<div class="bolum-baslik">Görünüm</div><div class="kart"><div class="segment" role="group" aria-label="Tema">';
    [['sistem', 'Sistem'], ['acik', 'Açık'], ['koyu', 'Koyu']].forEach(function (t) {
      h += '<button data-e="tema" data-v="' + t[0] + '" aria-pressed="' + (a.tema === t[0]) + '">' + t[1] + '</button>';
    });
    h += '</div></div>';

    h += '<div class="bolum-baslik">Yedek</div><div class="kart dugme-sutun" style="margin-top:0">' +
      '<button class="dugme" data-e="csv">Excel\'e aktar (CSV)</button>' +
      '<button class="dugme" data-e="yedekAl">Yedek dosyası al (JSON)</button>' +
      '<button class="dugme" data-e="yedekYukle">Yedekten geri yükle</button>' +
      '<input type="file" id="yedekDosya" accept=".json,application/json" hidden>' +
      '<button class="dugme tehlike" data-e="hepsiniSil">Tüm verileri sil</button></div>';

    h += '<p class="kucuk soluk" style="text-align:center;margin-top:24px">Aboneliklerim · Veriler yalnız bu telefonda saklanır. Telefon değişirse veya uygulama silinirse veriler gider; bu yüzden ara sıra yedek alınız.</p>';
    return h;
  }

  function render() {
    var sekmeler = document.querySelectorAll('.sekme');
    for (var i = 0; i < sekmeler.length; i++) sekmeler[i].setAttribute('aria-current', sekmeler[i].getAttribute('data-v') === durum.sekme ? 'page' : 'false');
    $('baslik').textContent = { ozet: 'Abonelikler', takvim: 'Takvim', rapor: 'Rapor', ayarlar: 'Ayarlar' }[durum.sekme];
    $('ekleDugme').hidden = durum.sekme === 'ayarlar';
    var g = durum.sekme === 'ozet' ? renderOzet : durum.sekme === 'takvim' ? renderTakvim : durum.sekme === 'rapor' ? renderRapor : renderAyarlar;
    $('icerik').innerHTML = g();
  }

  /* ---------- Detay (tam ekran) ---------- */
  function detayAc(id) {
    var a = abBul(id);
    if (!a) return;
    durum.detayId = id;
    var b = bugun();
    var kurlar = veri.ayarlar.kurlar;
    var kur = H.kurAl(a.para, kurlar);
    var sonraki = H.sonrakiOdeme(a, b);
    var kart = a.kartId ? kartBul(a.kartId) : null;
    var satir = function (e, d) { return '<div class="bilgi-satir"><span>' + esc(e) + '</span><span>' + d + '</span></div>'; };
    var renk = abRenk(a);
    var h = '<div class="detay-zemin" style="--dr:' + renk + '"></div><div class="detay-ic">';
    h += '<div class="detay-ust"><button class="yuvarlak-dugme cam" data-e="katmanKapat" aria-label="Geri">' + IK.sol + '</button><h2>Detay</h2>' +
      '<button class="hap-dugme" data-e="duzenle" data-id="' + esc(a.id) + '">Düzenle</button></div>';
    h += '<div class="detay-kahraman"><span class="detay-logo">' + logoHTML(a, 72) + '</span><h2>' + esc(a.ad) + '</h2>' +
      (ciftMi(a) && slugAd(a.logoSlug) && slugAd(a.logoSlug2) ? '<p class="soluk kucuk">' + esc(slugAd(a.logoSlug)) + ' + ' + esc(slugAd(a.logoSlug2)) + '</p>' : '') +
      '<p class="soluk">' + esc(H.formatPara(a.tutar, a.para)) + '</p>' +
      ((a.iptal || H.denemeAktif(a, b)) ? '<p>' + (a.iptal ? '<span class="rozet iptal">İptal edildi</span>' : '') + (H.denemeAktif(a, b) ? ' <span class="rozet deneme">Deneme</span>' : '') + '</p>' : '') + '</div>';
    var toplam = H.toplamHarcama(a, b);
    var sure = H.abonelikSuresi(a, b);
    var sureMetin = (sure.yil ? sure.yil + ' yıl' : '') + (sure.yil && sure.ay ? ' ' : '') + (sure.ay ? sure.ay + ' ay' : '');
    if (!sureMetin) sureMetin = 'Bir aydan az';
    h += '<div class="kart grup">';
    h += satir('Faturalandırma', esc(H.DONEM_AD[a.donem]));
    if (!a.iptal && sonraki) h += satir('Sonraki ödeme', esc(kisaTarih(sonraki, true)));
    h += satir('Toplam harcama', esc(H.formatPara(toplam, a.para)) + (a.para !== 'TRY' ? (kur > 0 ? '<br><span class="soluk kucuk">≈ ' + esc(H.formatTL(toplam * kur)) + '</span>' : '') : ''));
    h += satir('Abonelik süresi', esc(sureMetin));
    h += satir('Hatırlatma', esc((a.hatirlatGun === 0 ? 'Aynı gün' : a.hatirlatGun + ' gün önce') + ' · ' + saatKisa(a.hatirlatSaat)));
    h += satir('Kategori', esc(H.katGoster(a.kategori)));
    h += satir('Ödeme yöntemi', kart ? esc(kart.ad) + (kart.son4 ? ' •••• ' + esc(kart.son4) : '') : 'Belirtilmedi');
    if (a.not) h += satir('Not', esc(a.not));
    if (a.deneme) h += satir('Deneme bitişi', esc(kisaTarih(a.deneme.bitis, true)));
    var tk = H.taahhutKalan(a, b);
    if (tk !== null) {
      var tkMetin = tk > 0 ? tk + ' gün kaldı' : (tk === 0 ? 'bugün bitiyor' : 'bitti');
      h += satir('Taahhüt bitişi', esc(kisaTarih(a.taahhutBitis, true)) + ' · ' + (tk <= 0 ? '<span style="color:var(--tehlike)">' + esc(tkMetin) + '</span>' : esc(tkMetin)));
    }
    h += '</div>';

    var gecmis = H.odemeGecmisi(a, b).reverse();
    h += '<section class="kart grup"><h3 class="kart-baslik">Ödeme geçmişi</h3>';
    if (!gecmis.length) h += '<p class="soluk">Henüz ödeme yapılmadı.</p>';
    (durum.gecmisTum ? gecmis : gecmis.slice(0, 12)).forEach(function (o) {
      h += '<div class="bilgi-satir"><span class="yazi">' + esc(kisaTarih(o.tarih, true)) + '</span><span>' + esc(H.formatPara(o.tutar, a.para)) + '</span></div>';
    });
    if (!durum.gecmisTum && gecmis.length > 12) h += '<button class="baglanti genis" data-e="gecmisTum">Tümünü göster (' + gecmis.length + ')</button>';
    h += '</section>';

    if (a.fiyatGecmisi && a.fiyatGecmisi.length) {
      var yz = H.fiyatDegisimYuzde(a);
      h += '<section class="kart grup"><div class="kart-baslik-satir"><h3 class="kart-baslik">Fiyat geçmişi</h3>' +
        (yz === null ? '' : '<span class="yuzde-rozet' + (yz < 0 ? ' dusus' : '') + '">' + (yz < 0 ? '-' : '+') + '%' + Math.round(Math.abs(yz)) + '</span>') + '</div>';
      a.fiyatGecmisi.slice().reverse().forEach(function (g) {
        h += '<div class="bilgi-satir"><span class="yazi">' + esc(kisaTarih(g.tarih, true)) + '</span><span>' + esc(H.formatPara(g.eski, a.para)) + ' → ' + esc(H.formatPara(g.yeni, a.para)) + '</span></div>';
      });
      h += '</section>';
    }

    h += '<div class="dugme-sutun">' +
      (a.iptal ? '' : '<button class="dugme" data-e="takvimeEkle" data-id="' + esc(a.id) + '">' + IK.takvim + 'Takvime ekle</button>') +
      (a.iptal ? '<button class="dugme ana-d buyuk-d" data-e="yenidenBaslat" data-id="' + esc(a.id) + '">Yeniden başlat</button>' : '<button class="dugme ana-d buyuk-d" data-e="iptalEt" data-id="' + esc(a.id) + '">İptal olarak işaretle</button>') +
      '<button class="dugme koyu-d" data-e="sil" data-id="' + esc(a.id) + '">Aboneliği sil</button></div></div>';
    katmanAc(h);
  }

  function takvimeEkle(id) {
    var a = abBul(id);
    if (!a) return;
    var ics = H.icsOlustur(a, bugun());
    var ad = (a.ad.replace(/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü_-]+/g, '-').replace(/^-+|-+$/g, '') || 'abonelik');
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = ad + '.ics';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    var paylasilabilir = false;
    durum.sonIcs = null;
    try {
      var dosya = new File([blob], ad + '.ics', { type: 'text/calendar' });
      if (navigator.canShare && navigator.canShare({ files: [dosya] })) { paylasilabilir = true; durum.sonIcs = { dosya: dosya, ad: a.ad }; }
    } catch (x) { paylasilabilir = false; }
    diyalogAc('<h3>Takvime ekle</h3><p class="soluk">Açılan pencerede “Tümünü ekle” seçiniz. Pencere açılmazsa aşağıdaki Paylaş düğmesini deneyiniz.</p><div class="dugmeler">' +
      (paylasilabilir ? '<button class="dugme" data-e="paylas">Paylaş</button>' : '') +
      '<button class="dugme ana-d" data-e="dsonuc" data-v="0">Tamam</button></div>');
  }

  /* ---------- Bütçe ve sıralama pencereleri ---------- */
  function butceDiyalogu() {
    var b = veri.ayarlar.butce;
    diyalogAc('<h3>Aylık bütçe</h3><p class="soluk kucuk">Bir ayda abonelikler için harcamak istediğiniz tutar (₺).</p>' +
      '<div class="alan" style="margin-top:16px;margin-bottom:0"><label for="bd-tutar">Tutar (₺)</label><input id="bd-tutar" inputmode="decimal" autocomplete="off" placeholder="Ör. 2.000" value="' + esc(b ? String(b).replace('.', ',') : '') + '"><div class="hata" id="bd-hata"></div></div>' +
      '<div class="dugmeler"><button class="dugme" data-e="dsonuc" data-v="0">Vazgeç</button>' +
      (b ? '<button class="dugme" data-e="butceKaldir">Kaldır</button>' : '') +
      '<button class="dugme ana-d" data-e="butceKaydet">Kaydet</button></div>');
    setTimeout(function () { var el = $('bd-tutar'); if (el) el.focus(); }, 50);
  }
  function butceKaydetD() {
    var n = H.parseTutar($('bd-tutar').value.trim());
    if (isNaN(n) || n <= 0) { $('bd-hata').textContent = 'Lütfen geçerli bir tutar giriniz (ör. 2.000).'; return; }
    veri.ayarlar.butce = n;
    kaydet();
    diyalogKapat(true);
    render();
    bildir('Bütçe kaydedildi.');
  }
  function siralaDiyalogu() {
    var h = '<h3>Sırala</h3><div class="secenekler">';
    SIRALAMA.forEach(function (s) {
      h += '<button class="secenek" data-e="siralaSec" data-v="' + s[0] + '" aria-pressed="' + (durum.siralama === s[0]) + '"><span>' + s[1] + '</span>' + (durum.siralama === s[0] ? IK.tik : '') + '</button>';
    });
    diyalogAc(h + '</div>');
  }

  /* ---------- Form ---------- */
  function kartSecenekleri(sec) {
    var h = '<option value="">Kart seçilmedi</option>';
    veri.kartlar.forEach(function (k) { h += '<option value="' + esc(k.id) + '"' + (k.id === sec ? ' selected' : '') + '>' + esc(k.ad) + (k.son4 ? ' (' + esc(k.son4) + ')' : '') + '</option>'; });
    return h + '<option value="__yeni">+ Yeni kart ekle</option>';
  }
  function renkHtml(sec, hedef) {
    var liste = RENKLER.slice();
    sec = rk(sec);
    if (liste.indexOf(sec) < 0) liste.unshift(sec);
    return liste.map(function (c) {
      return '<button type="button" class="renk" role="radio" aria-checked="' + (c === sec) + '" aria-label="Renk ' + c + '" data-e="renkSec" data-h="' + hedef + '" data-v="' + c + '" style="background:' + c + '">' + (c === sec ? IK.tik : '') + '</button>';
    }).join('');
  }
  function hazirYaz(q) {
    q = (q || '').toLocaleLowerCase('tr').trim();
    var h = '';
    SERVISLER.forEach(function (s, i) {
      if (q && s.ad.toLocaleLowerCase('tr').indexOf(q) < 0) return;
      h += '<button type="button" class="hazir" data-e="hazir" data-i="' + i + '">' + logoHTML({ ad: s.ad, renk: s.renk, logoSlug: s.logo, logoSlug2: s.logo2 }, 48) + '<span>' + esc(s.ad) + '</span></button>';
    });
    $('hazirlar').innerHTML = h || '<span class="soluk kucuk">Eşleşen servis yok. Adı kendiniz yazabilirsiniz.</span>';
  }

  function logo2Secenekleri(sec) {
    var goruldu = {}, h = '';
    SERVISLER.forEach(function (s) {
      if (!s.logo || s.logo2 || goruldu[s.logo]) return;
      goruldu[s.logo] = true;
      h += '<option value="' + esc(s.logo) + '"' + (s.logo === sec ? ' selected' : '') + '>' + esc(s.ad) + '</option>';
    });
    return h;
  }

  function formAc(id) {
    var a = id ? abBul(id) : null;
    var b = bugun();
    var f = a ? JSON.parse(JSON.stringify(a)) : {
      id: null, ad: '', tutar: '', para: 'TRY', donem: 'aylik', ilkOdeme: b, kategori: 'Diğer', kartId: null, not: '', renk: RENKLER[0],
      hatirlatGun: 1, hatirlatSaat: '10:00', deneme: null, iptal: false, fiyatGecmisi: []
    };
    durum.form = { renk: rk(f.renk), eskiKart: f.kartId || '', logo: f.logo || '', logoSlug: f.logoSlug || '', logoSlug2: f.logoSlug2 || '' };
    var g = f.hatirlatGun;
    var secim = [0, 1, 3, 7].indexOf(g) >= 0 ? String(g) : 'ozel';
    var opt = function (liste, sec) { return liste.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(sec) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
    var h = '<form id="form" novalidate class="form-sayfa"><div class="sayfa-ust"><button type="button" class="metin-dugme gri" data-e="katmanKapat">Vazgeç</button><h2>' + (a ? 'Aboneliği düzenle' : 'Yeni abonelik') + '</h2>' +
      '<button type="submit" class="metin-dugme">Kaydet</button></div><div class="form-ic">';
    if (!a) {
      h += '<div class="alan"><label for="arama">Hazır servis</label><input type="search" id="arama" class="arama" placeholder="Ara (ör. Netflix)" autocomplete="off" enterkeyhint="search"><div class="hazirlar" id="hazirlar"></div></div>';
    }
    h += '<div class="kart"><div class="alan"><label for="f-ad">Ad</label><input id="f-ad" maxlength="40" autocomplete="off" value="' + esc(f.ad) + '"><div class="hata" id="h-ad"></div></div>';
    h += '<div class="alan" style="margin-bottom:0"><span class="etiket">Logo</span><div class="logo-satir"><span id="logo-onizleme">' + logoHTML({ ad: f.ad, renk: f.renk, logo: f.logo, logoSlug: f.logoSlug, logoSlug2: f.logoSlug2 }, 48) + '</span>' +
      '<button type="button" class="dugme" data-e="logoSec">Resim seç</button><button type="button" class="dugme" data-e="logoKaldir">Kaldır</button>' +
      '<input type="file" id="f-logo-dosya" accept="image/*" hidden></div><div class="hata" id="h-logo"></div>' +
      '<label for="f-logo2" style="margin-top:12px">Paket (ikinci servis)</label><select id="f-logo2"><option value="">Yok</option>' + logo2Secenekleri(f.logoSlug2) + '</select></div></div>';
    h += '<div class="kart"><div class="alan"><label for="f-tutar">Tutar</label><div class="iki-tutar"><div style="min-width:0"><input id="f-tutar" inputmode="decimal" autocomplete="off" placeholder="Ör. 229,99" value="' + esc(f.tutar === '' ? '' : String(f.tutar).replace('.', ',')) + '"></div>' +
      '<select id="f-para" aria-label="Para birimi">' + opt([['TRY', '₺ TL'], ['USD', '$ Dolar'], ['EUR', '€ Euro']], f.para) + '</select></div><div class="hata" id="h-tutar"></div></div>';
    h += '<div class="alan"><label for="f-donem">Dönem</label><select id="f-donem">' + opt([['aylik', 'Aylık'], ['3aylik', '3 aylık'], ['6aylik', '6 aylık'], ['yillik', 'Yıllık']], f.donem) + '</select></div>';
    h += '<div class="alan" style="margin-bottom:0"><label for="f-ilk">İlk ödeme tarihi</label><input type="date" id="f-ilk" value="' + esc(f.ilkOdeme) + '"><div class="hata" id="h-ilk"></div></div></div>';
    h += '<div class="kart"><div class="alan"><label for="f-kart">Hangi karttan</label><select id="f-kart">' + kartSecenekleri(f.kartId) + '</select></div>';
    h += '<div class="alan"><label for="f-kat">Kategori</label><select id="f-kat">' + opt(H.KATEGORILER.map(function (k) { return [k, H.katGoster(k)]; }), f.kategori) + '</select></div>';
    h += '<div class="alan" style="margin-bottom:0"><span class="etiket" id="renk-etiket">Renk</span><div class="renkler" role="radiogroup" aria-labelledby="renk-etiket" id="renkler-form">' + renkHtml(f.renk, 'form') + '</div></div></div>';
    h += '<div class="kart"><div class="alan"><label for="f-hatirlat">Hatırlatma</label><select id="f-hatirlat">' + opt([['0', 'Aynı gün'], ['1', '1 gün önce'], ['3', '3 gün önce'], ['7', '7 gün önce'], ['ozel', 'Özel']], secim) + '</select></div>';
    h += '<div class="alan" id="ozel-alan"' + (secim === 'ozel' ? '' : ' hidden') + '><label for="f-hozel">Kaç gün önce (1-30)</label><input id="f-hozel" inputmode="numeric" maxlength="2" value="' + (secim === 'ozel' ? esc(g) : '') + '"><div class="hata" id="h-hozel"></div></div>';
    h += '<div class="alan"><label for="f-hsaat">Hatırlatma saati</label><input type="time" id="f-hsaat" value="' + esc(f.hatirlatSaat) + '"><div class="hata" id="h-hsaat"></div></div>';
    h += '<div class="anahtar-satir"><label for="f-deneme">Ücretsiz deneme</label><span class="anahtar"><input type="checkbox" id="f-deneme"' + (f.deneme ? ' checked' : '') + '><i></i></span></div>';
    h += '<div class="alan" id="deneme-alan"' + (f.deneme ? '' : ' hidden') + ' style="margin-bottom:0"><label for="f-dbitis">Deneme bitiş tarihi</label><input type="date" id="f-dbitis" value="' + esc(f.deneme ? f.deneme.bitis : '') + '"><div class="hata" id="h-dbitis"></div>' +
      '<p class="kucuk soluk" style="margin-top:8px">Deneme sürerken ilk ödeme deneme bitiş tarihinde yapılır.</p></div>';
    h += '<div class="anahtar-satir"><label for="f-taahhut">Taahhüt var</label><span class="anahtar"><input type="checkbox" id="f-taahhut"' + (f.taahhutBitis ? ' checked' : '') + '><i></i></span></div>';
    h += '<div class="alan" id="taahhut-alan"' + (f.taahhutBitis ? '' : ' hidden') + ' style="margin-bottom:0"><label for="f-tbitis">Taahhüt bitişi</label><input type="date" id="f-tbitis" value="' + esc(f.taahhutBitis || '') + '"><div class="hata" id="h-tbitis"></div>' +
      '<p class="kucuk soluk" style="margin-top:8px">Bitişten 30 gün önce ve bitiş gününde takvim hatırlatması eklenir.</p></div></div>';
    h += '<div class="kart"><div class="alan" style="margin-bottom:0"><label for="f-not">Not</label><textarea id="f-not" maxlength="300">' + esc(f.not) + '</textarea></div></div>';
    h += '<input type="hidden" id="f-id" value="' + esc(f.id || '') + '"></div></form>';
    katmanAc(h);
    if (!a) hazirYaz('');
  }

  function logoOnizle() {
    var el = $('logo-onizleme');
    if (!el || !durum.form) return;
    el.innerHTML = logoHTML({ ad: $('f-ad').value, renk: durum.form.renk, logo: durum.form.logo, logoSlug: durum.form.logoSlug, logoSlug2: durum.form.logoSlug2 }, 48);
  }
  function logoHata(m) { var e = $('h-logo'); if (e) e.textContent = m || ''; }
  /* Seçilen resmi ortadan kare kırpıp 128x128 küçültür; veri küçük kalır. */
  function logoYukle(dosya) {
    logoHata('');
    var url = null;
    try { url = URL.createObjectURL(dosya); } catch (x) { logoHata('Resim okunamadı. Başka bir resim deneyiniz.'); return; }
    var img = new Image();
    img.onload = function () {
      try {
        var w = img.naturalWidth, h2 = img.naturalHeight;
        if (!w || !h2) throw new Error('boyut');
        var k = Math.min(w, h2);
        var c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        var cx = c.getContext('2d');
        cx.drawImage(img, (w - k) / 2, (h2 - k) / 2, k, k, 0, 0, 128, 128);
        var png = c.toDataURL('image/png');
        var sonuc = png.length < 30000 ? png : c.toDataURL('image/jpeg', 0.85);
        if (sonuc.indexOf('data:image/') !== 0 || sonuc.length >= 200000) throw new Error('büyük');
        durum.form.logo = sonuc;
        logoOnizle();
      } catch (x) { logoHata('Resim işlenemedi. Başka bir resim deneyiniz.'); }
      URL.revokeObjectURL(url);
    };
    img.onerror = function () { URL.revokeObjectURL(url); logoHata('Resim okunamadı. Başka bir resim deneyiniz.'); };
    img.src = url;
  }

  function formHata(alanlar) {
    ['ad', 'tutar', 'ilk', 'hozel', 'hsaat', 'dbitis'].forEach(function (k) {
      var el = $('h-' + k);
      if (!el) return;
      el.textContent = alanlar[k] || '';
      var p = el.parentNode;
      if (p) p.classList.toggle('gecersiz', !!alanlar[k]);
    });
  }

  function formKaydet() {
    var v = function (id) { return $(id).value; };
    var hata = {};
    var ad = v('f-ad').trim();
    var tutar = H.parseTutar(v('f-tutar'));
    var sec = v('f-hatirlat');
    var gun = sec === 'ozel' ? parseInt(v('f-hozel'), 10) : parseInt(sec, 10);
    var deneme = $('f-deneme').checked;
    if (!ad) hata.ad = 'Lütfen aboneliğin adını yazınız.';
    if (isNaN(tutar) || tutar < 0 || (tutar === 0 && !deneme)) hata.tutar = 'Lütfen geçerli bir tutar giriniz (ör. 229,99). Ücretsiz denemede 0 yazabilirsiniz.';
    if (!H.tarihAyir(v('f-ilk'))) hata.ilk = 'Lütfen ilk ödeme tarihini seçiniz.';
    if (sec === 'ozel' && !(gun >= 1 && gun <= 30)) hata.hozel = 'Lütfen 1 ile 30 arasında bir gün giriniz.';
    if (!H.saatGecerli(v('f-hsaat'))) hata.hsaat = 'Lütfen hatırlatma saatini seçiniz.';
    if (deneme && !H.tarihAyir(v('f-dbitis'))) hata.dbitis = 'Lütfen deneme bitiş tarihini seçiniz.';
    var taahhut = $('f-taahhut').checked;
    if (taahhut && !H.tarihAyir(v('f-tbitis'))) hata.tbitis = 'Lütfen taahhüt bitiş tarihini seçiniz.';
    formHata(hata);
    var ilkHata = Object.keys(hata)[0];
    if (ilkHata) {
      var hedef = $({ ad: 'f-ad', tutar: 'f-tutar', ilk: 'f-ilk', hozel: 'f-hozel', hsaat: 'f-hsaat', dbitis: 'f-dbitis', tbitis: 'f-tbitis' }[ilkHata]);
      hedef.scrollIntoView({ block: 'center' });
      hedef.focus();
      return;
    }
    var id = v('f-id');
    var mevcut = id ? abBul(id) : null;
    var yeni = {
      id: mevcut ? mevcut.id : H.yeniId(), ad: ad, tutar: Math.round(tutar * 100) / 100, para: v('f-para'), donem: v('f-donem'), ilkOdeme: v('f-ilk'),
      kategori: v('f-kat'), kartId: v('f-kart') || null, not: v('f-not').trim(), renk: durum.form.renk, hatirlatGun: gun, hatirlatSaat: v('f-hsaat'),
      deneme: deneme ? { bitis: v('f-dbitis') } : null, iptal: mevcut ? mevcut.iptal : false, fiyatGecmisi: mevcut ? (mevcut.fiyatGecmisi || []).slice() : []
    };
    if (taahhut) yeni.taahhutBitis = v('f-tbitis');
    if (durum.form.logo) yeni.logo = durum.form.logo;
    if (durum.form.logoSlug) yeni.logoSlug = durum.form.logoSlug;
    if (durum.form.logoSlug2) yeni.logoSlug2 = durum.form.logoSlug2;
    if (mevcut && mevcut.tutar !== yeni.tutar && mevcut.para === yeni.para) yeni.fiyatGecmisi.push({ tarih: bugun(), eski: mevcut.tutar, yeni: yeni.tutar });
    if (mevcut) veri.abonelikler[veri.abonelikler.indexOf(mevcut)] = yeni; else veri.abonelikler.push(yeni);
    if (!kaydet()) return;
    katmanKapat();
    render();
    bildir('Kaydedildi.');
    if (yeni.para !== 'TRY' && H.kurAl(yeni.para, veri.ayarlar.kurlar) === 0) kurGuncelle(true);
  }

  /* ---------- Kart ---------- */
  function kartDiyalogu(kart) {
    durum.kartRenk = kart ? rk(kart.renk) : RENKLER[0];
    durum.kartDuzenlenen = kart ? kart.id : null;
    return diyalogAc('<h3>' + (kart ? 'Kartı düzenle' : 'Yeni kart') + '</h3>' +
      '<div class="alan" style="margin-top:16px"><label for="k-ad">Kart adı</label><input id="k-ad" maxlength="30" autocomplete="off" placeholder="Ör. Ziraat Bankkart" value="' + esc(kart ? kart.ad : '') + '"><div class="hata" id="kh-ad"></div></div>' +
      '<div class="alan"><label for="k-son4">Son 4 hane (isteğe bağlı)</label><input id="k-son4" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="1234" value="' + esc(kart ? kart.son4 : '') + '"><div class="hata" id="kh-son4"></div></div>' +
      '<p class="kucuk soluk" style="margin-bottom:16px">Kart numarasının tamamını, son kullanma tarihini veya güvenlik kodunu girmeyiniz.</p>' +
      '<div class="alan"><span class="etiket">Renk</span><div class="renkler" role="radiogroup" id="renkler-kart">' + renkHtml(durum.kartRenk, 'kart') + '</div></div>' +
      '<div class="dugmeler"><button class="dugme" data-e="dsonuc" data-v="0">Vazgeç</button><button class="dugme ana-d" data-e="kartKaydetD">Kaydet</button></div>');
  }

  function kartKaydetD() {
    var ad = $('k-ad').value.trim();
    var son4 = $('k-son4').value.trim();
    var ok = true;
    $('kh-ad').textContent = '';
    $('kh-son4').textContent = '';
    if (!ad) { $('kh-ad').textContent = 'Lütfen kart adını yazınız.'; ok = false; }
    if (!H.son4Gecerli(son4)) { $('kh-son4').textContent = 'Yalnız 4 rakam giriniz veya boş bırakınız.'; ok = false; }
    if (!ok) return;
    var mevcut = durum.kartDuzenlenen ? kartBul(durum.kartDuzenlenen) : null;
    var k = mevcut || { id: H.yeniId() };
    k.ad = ad; k.son4 = son4; k.renk = durum.kartRenk;
    if (!mevcut) veri.kartlar.push(k);
    kaydet();
    diyalogKapat(k);
  }

  function kartSil(id) {
    var k = kartBul(id);
    if (!k) return;
    var kullanan = veri.abonelikler.filter(function (a) { return a.kartId === id; }).length;
    var metin = kullanan ? 'Bu kart ' + kullanan + ' abonelikte kullanılıyor. Silerseniz bu aboneliklerde kart seçilmemiş olacak.' : 'Bu işlem geri alınamaz.';
    onayIste('“' + k.ad + '” silinsin mi?', metin, 'Sil').then(function (evet) {
      if (!evet) return;
      veri.abonelikler.forEach(function (a) { if (a.kartId === id) a.kartId = null; });
      veri.kartlar = veri.kartlar.filter(function (x) { return x.id !== id; });
      if (durum.kartFiltre === id) durum.kartFiltre = null;
      kaydet();
      render();
    });
  }

  /* ---------- Kur ---------- */
  function kurGuncelle(sessiz) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var zaman = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
    if (!sessiz) bildir('Kur alınıyor...');
    return fetch(KUR_ADRESI, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (j) {
        clearTimeout(zaman);
        var tl = j && j.rates && j.rates.TRY, eur = j && j.rates && j.rates.EUR;
        if (j.result !== 'success' || !(tl > 0)) throw new Error('veri');
        veri.ayarlar.kurlar.USD = Math.round(tl * 10000) / 10000;
        if (eur > 0) veri.ayarlar.kurlar.EUR = Math.round(tl / eur * 10000) / 10000;
        veri.ayarlar.kurlar.tarih = new Date().toISOString();
        kaydet();
        render();
        bildir('Kurlar güncellendi.');
      })
      .catch(function () {
        clearTimeout(zaman);
        bildir('Kur alınamadı, elle giriniz.');
        var d = $('kurDurum');
        if (d) d.textContent = 'Kur alınamadı, elle giriniz.';
      });
  }

  /* ---------- Yedek ---------- */
  function dosyaIndir(ad, blob) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = ad;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function yedekYukleDosya(dosya) {
    var okuyucu = new FileReader();
    okuyucu.onload = function () {
      var v = null;
      try { v = H.veriDogrula(JSON.parse(okuyucu.result)); } catch (x) { v = null; }
      if (!v) { bildir('Bu dosya geçerli bir yedek değil.'); return; }
      onayIste('Yedek yüklensin mi?', 'Şu anki veriler silinecek; yerine yedekteki ' + v.abonelikler.length + ' abonelik ve ' + v.kartlar.length + ' kart yüklenecek.', 'Geri yükle').then(function (evet) {
        if (!evet) return;
        veri = v;
        kaydet();
        temaUygula();
        render();
        bildir('Yedek yüklendi.');
      });
    };
    okuyucu.onerror = function () { bildir('Dosya okunamadı.'); };
    okuyucu.readAsText(dosya);
  }

  function hepsiniSil() {
    onayIste('Tüm veriler silinsin mi?', 'Abonelikler, kartlar ve ayarlar silinecek.', 'Devam').then(function (a) {
      if (!a) return;
      onayIste('Son kez soruyoruz', 'Bu işlem geri alınamaz. Önce yedek almanızı öneririz. Gerçekten silinsin mi?', 'Her şeyi sil').then(function (b) {
        if (!b) return;
        var silinecek = [];
        try {
          for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('ab.') === 0) silinecek.push(k); }
          silinecek.forEach(function (k) { localStorage.removeItem(k); });
        } catch (x) { /* yok say */ }
        veri = H.bosVeri();
        durum.kartFiltre = null;
        durum.katFiltre = null;
        durum.ozetGorunum = 'yillik';
        durum.siralama = 'yakin';
        temaUygula();
        render();
        bildir('Tüm veriler silindi.');
      });
    });
  }

  /* ---------- olaylar ---------- */
  function ayKaydirTakvim(n) {
    var d = durum.takvim;
    var idx = d.y * 12 + (d.m - 1) + n;
    durum.takvim = { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('[data-e]') : null;
    if (!t) return;
    var e = t.getAttribute('data-e'), v = t.getAttribute('data-v'), id = t.getAttribute('data-id');
    switch (e) {
      case 'sekme': durum.sekme = v; render(); window.scrollTo(0, 0); break;
      case 'yeni': formAc(null); break;
      case 'detay': detayAc(id); break;
      case 'kartFiltre': durum.kartFiltre = durum.kartFiltre === v ? null : v; render(); break;
      case 'iptalAc': durum.iptalAcik = !durum.iptalAcik; render(); break;
      case 'ayOnce': ayKaydirTakvim(-1); render(); break;
      case 'ayDaha': ayKaydirTakvim(1); render(); break;
      case 'haftaOnce': durum.hafta = H.gunKaydir(durum.hafta || H.haftaBasi(bugun()), -7); render(); break;
      case 'haftaDaha': durum.hafta = H.gunKaydir(durum.hafta || H.haftaBasi(bugun()), 7); render(); break;
      case 'bugunGit': durum.takvim = null; durum.hafta = null; render(); break;
      case 'takvimMod': durum.takvimMod = v === 'hafta' ? 'hafta' : 'ay'; render(); break;
      case 'raporAy': durum.raporAy = parseInt(v, 10); render(); break;
      case 'ozetDegis': {
        var ix = GORUNUM_SIRA.indexOf(durum.ozetGorunum);
        durum.ozetGorunum = GORUNUM_SIRA[(ix + 1) % GORUNUM_SIRA.length];
        tercihYaz('ozetGorunum', durum.ozetGorunum);
        render();
        break;
      }
      case 'siralaAc': siralaDiyalogu(); break;
      case 'siralaSec':
        durum.siralama = v;
        tercihYaz('siralama', v);
        diyalogKapat(true);
        render();
        break;
      case 'butceDuzenle': butceDiyalogu(); break;
      case 'butceKaydet': butceKaydetD(); break;
      case 'butceKaldir':
        veri.ayarlar.butce = null;
        kaydet();
        diyalogKapat(false);
        render();
        bildir('Bütçe kaldırıldı.');
        break;
      case 'gecmisTum': durum.gecmisTum = true; detayAc(durum.detayId); break;
      case 'katmanKapat': katmanKapat(); break;
      case 'duzenle': katmanKapat(); formAc(id); break;
      case 'takvimeEkle': takvimeEkle(id); break;
      case 'paylas':
        if (durum.sonIcs && navigator.share) {
          navigator.share({ files: [durum.sonIcs.dosya], title: durum.sonIcs.ad }).catch(function () { /* iptal */ });
        }
        break;
      case 'iptalEt': {
        var a1 = abBul(id);
        if (a1) { a1.iptal = true; kaydet(); katmanKapat(); render(); bildir('İptal edildi, toplamlardan çıkarıldı.'); }
        break;
      }
      case 'yenidenBaslat': {
        var a2 = abBul(id);
        if (a2) { a2.iptal = false; kaydet(); katmanKapat(); render(); bildir('Abonelik yeniden başlatıldı.'); }
        break;
      }
      case 'sil': {
        var a3 = abBul(id);
        if (a3) onayIste('“' + a3.ad + '” silinsin mi?', 'Bu işlem geri alınamaz.', 'Sil').then(function (evet) {
          if (!evet) return;
          veri.abonelikler = veri.abonelikler.filter(function (x) { return x.id !== id; });
          kaydet(); katmanKapat(); render(); bildir('Silindi.');
        });
        break;
      }
      case 'hazir': {
        var s = SERVISLER[parseInt(t.getAttribute('data-i'), 10)];
        if (!s) break;
        $('f-ad').value = s.ad === 'Diğer abonelik' ? '' : s.ad;
        $('f-kat').value = s.kategori;
        $('f-para').value = s.para;
        durum.form.renk = rk(s.renk);
        $('renkler-form').innerHTML = renkHtml(s.renk, 'form');
        durum.form.logoSlug = s.logo || '';
        durum.form.logoSlug2 = s.logo2 || '';
        if ($('f-logo2')) $('f-logo2').value = durum.form.logoSlug2;
        durum.form.logo = '';
        logoHata('');
        logoOnizle();
        $('f-tutar').focus();
        break;
      }
      case 'logoSec': $('f-logo-dosya').click(); break;
      case 'logoKaldir': durum.form.logo = ''; durum.form.logoSlug = ''; durum.form.logoSlug2 = ''; if ($('f-logo2')) $('f-logo2').value = ''; logoHata(''); logoOnizle(); break;
      case 'filtreTum': durum.kartFiltre = null; durum.katFiltre = null; render(); break;
      case 'katFiltre': durum.katFiltre = durum.katFiltre === v ? null : v; render(); break;
      case 'renkSec':
        if (t.getAttribute('data-h') === 'form') { durum.form.renk = v; $('renkler-form').innerHTML = renkHtml(v, 'form'); logoOnizle(); }
        else { durum.kartRenk = v; $('renkler-kart').innerHTML = renkHtml(v, 'kart'); }
        break;
      case 'kartYeni': kartDiyalogu(null).then(function (k) { if (k) render(); }); break;
      case 'kartDuzenle': kartDiyalogu(kartBul(id)).then(function (k) { if (k) render(); }); break;
      case 'kartSil': kartSil(id); break;
      case 'kartKaydetD': kartKaydetD(); break;
      case 'dsonuc': diyalogKapat(v === '1'); break;
      case 'kurGuncelle': kurGuncelle(false); break;
      case 'tema': veri.ayarlar.tema = v; kaydet(); temaUygula(); render(); break;
      case 'csv': dosyaIndir('aboneliklerim-' + bugun() + '.csv', new Blob([H.csvOlustur(veri, bugun())], { type: 'text/csv;charset=utf-8' })); break;
      case 'yedekAl': dosyaIndir('aboneliklerim-yedek-' + bugun() + '.json', new Blob([JSON.stringify(veri, null, 2)], { type: 'application/json' })); break;
      case 'yedekYukle': $('yedekDosya').click(); break;
      case 'hepsiniSil': hepsiniSil(); break;
    }
  });

  document.addEventListener('submit', function (ev) {
    if (ev.target.id === 'form') { ev.preventDefault(); formKaydet(); }
  });

  document.addEventListener('input', function (ev) {
    var id = ev.target.id;
    if (id === 'arama') hazirYaz(ev.target.value);
    else if (id === 'f-ad') logoOnizle();
    else if (id === 'k-son4') ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 4);
    else if (id === 'f-hozel') ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 2);
  });

  document.addEventListener('change', function (ev) {
    var el = ev.target, id = el.id;
    if (id === 'f-logo-dosya') {
      if (el.files && el.files[0]) logoYukle(el.files[0]);
      el.value = '';
    } else if (id === 'f-logo2') { durum.form.logoSlug2 = el.value; logoOnizle(); }
    else if (id === 'f-hatirlat') $('ozel-alan').hidden = el.value !== 'ozel';
    else if (id === 'f-deneme') $('deneme-alan').hidden = !el.checked;
    else if (id === 'f-taahhut') $('taahhut-alan').hidden = !el.checked;
    else if (id === 'f-kart' && el.value === '__yeni') {
      kartDiyalogu(null).then(function (k) {
        el.innerHTML = kartSecenekleri(k ? k.id : durum.form.eskiKart);
        durum.form.eskiKart = k ? k.id : durum.form.eskiKart;
      });
    } else if (id === 'f-kart') durum.form.eskiKart = el.value;
    else if (id === 'a-butce') {
      var s = el.value.trim();
      if (!s) { veri.ayarlar.butce = null; kaydet(); bildir('Bütçe kaldırıldı.'); return; }
      var n = H.parseTutar(s);
      if (isNaN(n) || n <= 0) { bildir('Geçerli bir tutar giriniz.'); el.value = veri.ayarlar.butce ? String(veri.ayarlar.butce).replace('.', ',') : ''; return; }
      veri.ayarlar.butce = n; kaydet(); bildir('Bütçe kaydedildi.');
    } else if (id === 'k-usd' || id === 'k-eur') {
      var anahtar = id === 'k-usd' ? 'USD' : 'EUR';
      var ham = el.value.trim();
      var kv = ham ? H.parseTutar(ham) : 0;
      if (isNaN(kv) || kv < 0) { bildir('Geçerli bir kur giriniz.'); el.value = kurMetni(veri.ayarlar.kurlar[anahtar]); return; }
      veri.ayarlar.kurlar[anahtar] = kv;
      veri.ayarlar.kurlar.tarih = null;
      kaydet();
      $('kurDurum').textContent = 'Elle girildi.';
      bildir('Kur kaydedildi.');
    } else if (id === 'yedekDosya') {
      if (el.files && el.files[0]) yedekYukleDosya(el.files[0]);
      el.value = '';
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (!$('diyalog').hidden) diyalogKapat(false);
    else if (!$('katman').hidden) katmanKapat();
  });

  /* ---------- başlangıç ---------- */
  veri = yukle();
  durum.ozetGorunum = GORUNUM[tercih('ozetGorunum', 'yillik')] ? tercih('ozetGorunum', 'yillik') : 'yillik';
  durum.siralama = ['yakin', 'tutar', 'ad'].indexOf(tercih('siralama', 'yakin')) >= 0 ? tercih('siralama', 'yakin') : 'yakin';
  temaUygula();
  render();
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* çevrimdışı önbellek yok */ }); });
  }
})();
