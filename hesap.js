/* Aboneliklerim: saf hesap mantığı (DOM yok). Tarihler 'YYYY-MM-DD' metnidir. */
(function (root) {
  'use strict';

  var AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var GUNLER_KISA = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  var DONEM_AY = { 'aylik': 1, '3aylik': 3, '6aylik': 6, 'yillik': 12 };
  var DONEM_AD = { 'aylik': 'Aylık', '3aylik': '3 aylık', '6aylik': '6 aylık', 'yillik': 'Yıllık' };
  var PARA_SIMGE = { TRY: '₺', USD: '$', EUR: '€' };
  var KATEGORILER = ['Dizi/Film', 'Müzik', 'Yapay Zeka', 'Yazılım', 'Bulut', 'Oyun', 'Eğitim', 'Spor', 'Alışveriş', 'Haber/Dergi', 'Diğer'];
  /* Saklanan değer değişmez; yalnız ekranda gösterilen ad farklıdır. */
  var KATEGORI_AD = { 'Dizi/Film': 'Streaming', 'Bulut': 'Depolama' };
  function katGoster(k) { return KATEGORI_AD[k] || k || 'Diğer'; }

  /* ---------- tarih yardımcıları ---------- */
  function p2(n) { return n < 10 ? '0' + n : '' + n; }

  function tarihAyir(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    return { y: +m[1], m: +m[2], d: +m[3] };
  }

  function tarihYaz(y, m, d) { return y + '-' + p2(m) + '-' + p2(d); }

  function ayGun(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  function ayKaydir(s, n) {
    var t = tarihAyir(s);
    var idx = t.y * 12 + (t.m - 1) + n;
    var y = Math.floor(idx / 12);
    var m = (idx % 12) + 1;
    return tarihYaz(y, m, Math.min(t.d, ayGun(y, m)));
  }

  function gunFarki(a, b) {
    var x = tarihAyir(a), y = tarihAyir(b);
    return Math.round((Date.UTC(y.y, y.m - 1, y.d) - Date.UTC(x.y, x.m - 1, x.d)) / 86400000);
  }

  function haftaGunu(y, m, d) { return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; }

  function bugunStr(dt) {
    dt = dt || new Date();
    return tarihYaz(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }

  /* ---------- ödeme tarihleri ---------- */
  function capa(ab) {
    return (ab.deneme && ab.deneme.bitis) ? ab.deneme.bitis : ab.ilkOdeme;
  }

  function baslangicIndeks(a, bas, p) {
    var b = tarihAyir(bas), t = tarihAyir(a);
    var diff = (b.y * 12 + b.m) - (t.y * 12 + t.m);
    return Math.max(0, Math.floor(diff / p) - 1);
  }

  function ileriOdemeler(ab, bugun, adet) {
    var out = [];
    var a = capa(ab);
    if (!tarihAyir(a)) return out;
    var p = DONEM_AY[ab.donem] || 1;
    for (var i = baslangicIndeks(a, bugun, p); out.length < adet && i < 100000; i++) {
      var d = ayKaydir(a, i * p);
      if (d >= bugun) out.push(d);
    }
    return out;
  }

  function sonrakiOdeme(ab, bugun) {
    return ileriOdemeler(ab, bugun, 1)[0] || null;
  }

  function aralikOdemeleri(ab, bas, bit) {
    var out = [];
    if (ab.iptal) return out;
    var a = capa(ab);
    if (!tarihAyir(a)) return out;
    var p = DONEM_AY[ab.donem] || 1;
    for (var i = baslangicIndeks(a, bas, p); i < 100000; i++) {
      var d = ayKaydir(a, i * p);
      if (d > bit) break;
      if (d >= bas) out.push(d);
    }
    return out;
  }

  function denemeAktif(ab, bugun) {
    return !!(ab.deneme && ab.deneme.bitis && ab.deneme.bitis >= bugun && !ab.iptal);
  }

  /* Taahhüt bitişine kalan gün (geçtiyse negatif). Taahhüt yoksa null. */
  function taahhutKalan(ab, bugun) {
    if (!ab || !tarihAyir(ab.taahhutBitis)) return null;
    return gunFarki(bugun, ab.taahhutBitis);
  }

  /* ---------- tutarlar ---------- */
  function kurAl(para, kurlar) {
    if (!para || para === 'TRY') return 1;
    var k = kurlar && kurlar[para];
    return (typeof k === 'number' && k > 0) ? k : 0;
  }

  function kurEksik(ab, kurlar) {
    return !ab.iptal && ab.para && ab.para !== 'TRY' && kurAl(ab.para, kurlar) === 0;
  }

  function tutarTL(ab, kurlar) {
    return (Number(ab.tutar) || 0) * kurAl(ab.para, kurlar);
  }

  function aylikKarsilik(ab, kurlar) {
    if (ab.iptal) return 0;
    return tutarTL(ab, kurlar) / (DONEM_AY[ab.donem] || 1);
  }

  function ozet(veri, bugun) {
    var kurlar = (veri.ayarlar && veri.ayarlar.kurlar) || {};
    var butce = veri.ayarlar ? veri.ayarlar.butce : null;
    var t = tarihAyir(bugun);
    var aySonu = tarihYaz(t.y, t.m, ayGun(t.y, t.m));
    var aylik = 0, kalan = 0, eksik = 0, aktif = 0;
    var kartMap = {}, katMap = {};
    var kartlar = veri.kartlar || [];
    var kartVar = {};
    kartlar.forEach(function (k) { kartVar[k.id] = k; });

    (veri.abonelikler || []).forEach(function (ab) {
      if (ab.iptal) return;
      aktif++;
      if (kurEksik(ab, kurlar)) eksik++;
      var ak = aylikKarsilik(ab, kurlar);
      aylik += ak;
      aralikOdemeleri(ab, bugun, aySonu).forEach(function () { kalan += tutarTL(ab, kurlar); });
      var kid = (ab.kartId && kartVar[ab.kartId]) ? ab.kartId : '';
      if (!kartMap[kid]) kartMap[kid] = { toplam: 0, sayi: 0 };
      kartMap[kid].toplam += ak;
      kartMap[kid].sayi++;
      var kat = ab.kategori || 'Diğer';
      katMap[kat] = (katMap[kat] || 0) + ak;
    });

    var kartListe = [];
    kartlar.forEach(function (k) {
      if (kartMap[k.id]) kartListe.push({ kartId: k.id, ad: k.ad, son4: k.son4 || '', renk: k.renk, toplam: kartMap[k.id].toplam, sayi: kartMap[k.id].sayi });
    });
    if (kartMap['']) kartListe.push({ kartId: null, ad: 'Kart seçilmemiş', son4: '', renk: '#8a8f98', toplam: kartMap[''].toplam, sayi: kartMap[''].sayi });

    var katListe = Object.keys(katMap).map(function (k) { return { kategori: k, toplam: katMap[k] }; })
      .sort(function (a, b) { return b.toplam - a.toplam; });

    var b = { tanimli: typeof butce === 'number' && butce > 0, butce: butce, kullanilan: aylik, kalan: null, oran: 0, asildi: false };
    if (b.tanimli) {
      b.kalan = butce - aylik;
      b.oran = aylik / butce;
      b.asildi = aylik > butce;
    }
    return { aylik: aylik, yillik: aylik * 12, buAyKalan: kalan, butce: b, kartlar: kartListe, kategoriler: katListe, kurEksik: eksik, aktifSayi: aktif };
  }

  function ayOdemeleri(veri, yil, ay) {
    var kurlar = (veri.ayarlar && veri.ayarlar.kurlar) || {};
    var bas = tarihYaz(yil, ay, 1), bit = tarihYaz(yil, ay, ayGun(yil, ay));
    var out = [];
    (veri.abonelikler || []).forEach(function (ab) {
      aralikOdemeleri(ab, bas, bit).forEach(function (d) {
        out.push({ gun: tarihAyir(d).d, tarih: d, abonelik: ab, tutarTL: tutarTL(ab, kurlar) });
      });
    });
    out.sort(function (a, b) { return a.gun - b.gun || String(a.abonelik.ad).localeCompare(String(b.abonelik.ad), 'tr'); });
    return out;
  }

  /* Belirli bir tarihte geçerli fiyat (abonelik para biriminde). İlk zamdan önceki fiyat = ilk kaydın `eski` değeri. */
  function fiyatTarihte(ab, tarih) {
    var g = (ab.fiyatGecmisi || []).filter(function (x) { return x && tarihAyir(x.tarih); })
      .sort(function (a, b) { return a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0; });
    if (!g.length) return Number(ab.tutar) || 0;
    var fiyat = Number(g[0].eski) || 0;
    for (var i = 0; i < g.length; i++) { if (g[i].tarih <= tarih) fiyat = Number(g[i].yeni) || 0; }
    return fiyat;
  }

  /* Bugüne kadar (bugün dahil) yapılmış çekimler, eskiden yeniye. */
  function odemeGecmisi(ab, bugun) {
    var out = [];
    var a = capa(ab);
    if (!tarihAyir(a) || !tarihAyir(bugun)) return out;
    var p = DONEM_AY[ab.donem] || 1;
    for (var i = 0; i < 100000; i++) {
      var d = ayKaydir(a, i * p);
      if (d > bugun) break;
      out.push({ tarih: d, tutar: fiyatTarihte(ab, d) });
    }
    return out;
  }

  /* Toplam harcama, aboneliğin kendi para biriminde; kurlar verilirse TL. */
  function toplamHarcama(ab, bugun, kurlar) {
    var t = odemeGecmisi(ab, bugun).reduce(function (s, o) { return s + o.tutar; }, 0);
    return kurlar ? t * kurAl(ab.para, kurlar) : t;
  }

  /* İlk ödemeden bugüne geçen tam ay -> {yil, ay}. */
  function abonelikSuresi(ab, bugun) {
    var s = tarihAyir(ab.ilkOdeme), b = tarihAyir(bugun);
    if (!s || !b || bugun < ab.ilkOdeme) return { yil: 0, ay: 0 };
    var ay = (b.y * 12 + b.m) - (s.y * 12 + s.m);
    if (b.d < s.d && b.d < ayGun(b.y, b.m)) ay--;
    if (ay < 0) ay = 0;
    return { yil: Math.floor(ay / 12), ay: ay % 12 };
  }

  /* İlk fiyattan son fiyata yüzde değişim; zam kaydı yoksa null. */
  function fiyatDegisimYuzde(ab) {
    var g = ab.fiyatGecmisi || [];
    if (!g.length) return null;
    var ilk = Number(g[0].eski), son = Number(g[g.length - 1].yeni);
    if (!(ilk > 0) || isNaN(son)) return null;
    return (son - ilk) / ilk * 100;
  }

  /* Tarih aralığındaki tüm ödemeler (iptaller hariç), tarihe göre sıralı. */
  function donemOdemeleri(veri, bas, bit) {
    var kurlar = (veri.ayarlar && veri.ayarlar.kurlar) || {};
    var out = [];
    (veri.abonelikler || []).forEach(function (ab) {
      aralikOdemeleri(ab, bas, bit).forEach(function (d) {
        out.push({ gun: tarihAyir(d).d, tarih: d, abonelik: ab, tutarTL: fiyatTarihte(ab, d) * kurAl(ab.para, kurlar) });
      });
    });
    out.sort(function (a, b) { return a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : String(a.abonelik.ad).localeCompare(String(b.abonelik.ad), 'tr'); });
    return out;
  }

  /* Verilen günün haftasının Pazartesi'si. */
  function haftaBasi(s) {
    var t = tarihAyir(s);
    var u = new Date(Date.UTC(t.y, t.m - 1, t.d - haftaGunu(t.y, t.m, t.d)));
    return tarihYaz(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate());
  }

  function gunKaydir(s, n) {
    var t = tarihAyir(s);
    var u = new Date(Date.UTC(t.y, t.m - 1, t.d + n));
    return tarihYaz(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate());
  }

  /* Yıllık rapor: 12 ay (çekilen + beklenen) ve yıl tahmini (TL). Bugünün ayı dahil olan aylar "ödendi" sayılır. */
  function yillikRapor(veri, yil, bugun) {
    var bt = tarihAyir(bugun);
    var aylar = [], toplam = 0;
    for (var m = 1; m <= 12; m++) {
      var od = donemOdemeleri(veri, tarihYaz(yil, m, 1), tarihYaz(yil, m, ayGun(yil, m)));
      var t = od.reduce(function (s, o) { return s + o.tutarTL; }, 0);
      toplam += t;
      aylar.push({ ay: m, toplamTL: t, odendi: yil < bt.y || (yil === bt.y && m <= bt.m), odemeler: od });
    }
    return { aylar: aylar, yilTahmini: toplam };
  }

  /* Aylık karşılığa göre dağılım (iptaller hariç); yuzde 0-100. */
  function dagilim(veri, anahtarFn) {
    var kurlar = (veri.ayarlar && veri.ayarlar.kurlar) || {};
    var map = {}, sira = [], top = 0;
    (veri.abonelikler || []).forEach(function (ab) {
      if (ab.iptal) return;
      var k = anahtarFn(ab);
      var v = aylikKarsilik(ab, kurlar);
      if (!map[k.id]) { map[k.id] = { k: k, toplam: 0, sayi: 0 }; sira.push(k.id); }
      map[k.id].toplam += v;
      map[k.id].sayi++;
      top += v;
    });
    return sira.map(function (id) {
      var x = map[id];
      var r = {}; for (var p in x.k) r[p] = x.k[p];
      r.toplam = x.toplam; r.sayi = x.sayi; r.yuzde = top > 0 ? x.toplam / top * 100 : 0;
      return r;
    }).sort(function (a, b) { return b.toplam - a.toplam; });
  }

  function kategoriDagilimi(veri) {
    return dagilim(veri, function (ab) { var k = ab.kategori || 'Diğer'; return { id: k, kategori: k }; });
  }

  function kartDagilimi(veri) {
    var kartlar = {};
    (veri.kartlar || []).forEach(function (k) { kartlar[k.id] = k; });
    return dagilim(veri, function (ab) {
      var k = ab.kartId && kartlar[ab.kartId];
      return k ? { id: k.id, kartId: k.id, ad: k.ad, son4: k.son4 || '', renk: k.renk } : { id: '', kartId: null, ad: 'Kart seçilmemiş', son4: '', renk: '#8a8f98' };
    });
  }

  /* Liste sıralama: 'yakin' (varsayılan), 'tutar' (aylık karşılık, yüksekten), 'ad' (A-Z). */
  function siralaAbonelikler(liste, mod, bugun, kurlar) {
    var ad = function (a, b) { return String(a.ad).localeCompare(String(b.ad), 'tr'); };
    return liste.slice().sort(function (x, y) {
      if (mod === 'ad') return ad(x, y);
      if (mod === 'tutar') return (aylikKarsilik(Object.assign({}, y, { iptal: false }), kurlar) - aylikKarsilik(Object.assign({}, x, { iptal: false }), kurlar)) || ad(x, y);
      var a = sonrakiOdeme(x, bugun) || '9999', b = sonrakiOdeme(y, bugun) || '9999';
      return a < b ? -1 : a > b ? 1 : ad(x, y);
    });
  }

  /* ---------- sayı biçimi ---------- */
  function parseTutar(s) {
    if (typeof s === 'number') return isFinite(s) ? s : NaN;
    s = String(s == null ? '' : s).replace(/[\s₺$€]|TL|TRY|USD|EUR/gi, '');
    if (!s) return NaN;
    if (s.indexOf(',') >= 0) {
      if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s)) return NaN;
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    } else if (!/^\d+(\.\d+)?$/.test(s)) {
      return NaN;
    }
    return parseFloat(s);
  }

  function formatSayi(n, ond) {
    if (ond === undefined) ond = 2;
    n = Number(n) || 0;
    var neg = n < 0;
    n = Math.abs(n);
    var f = Math.pow(10, ond);
    var s = (Math.round(n * f + 1e-7) / f).toFixed(ond);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg && parseFloat(s) !== 0 ? '-' : '') + parts.join(',');
  }

  /* Simge sayının önünde: ₺1.784,75 / $20,00 / €9,99 (eksi simgenin önüne gelir). */
  function formatPara(n, para) {
    var s = formatSayi(n, 2);
    var neg = s.charAt(0) === '-';
    return (neg ? '-' : '') + (PARA_SIMGE[para || 'TRY'] || '₺') + (neg ? s.slice(1) : s);
  }

  function formatTL(n) { return formatPara(n, 'TRY'); }

  function gunEtiketi(fark) {
    if (fark === 0) return 'Bugün';
    if (fark === 1) return 'Yarın';
    return fark + ' gün sonra';
  }

  function tarihGoster(s) {
    var t = tarihAyir(s);
    if (!t) return '';
    return t.d + ' ' + AYLAR[t.m - 1] + ' ' + t.y;
  }

  /* ---------- iCalendar ---------- */
  function icsKacis(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  }

  function baytUzunluk(cp) {
    return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }

  function icsKatla(satir) {
    var parcalar = [];
    var cur = '', bayt = 0, limit = 75;
    for (var ch of satir) {
      var b = baytUzunluk(ch.codePointAt(0));
      if (bayt + b > limit) {
        parcalar.push(cur);
        cur = ' ';
        bayt = 1;
        limit = 75;
      }
      cur += ch;
      bayt += b;
    }
    parcalar.push(cur);
    return parcalar.join('\r\n');
  }

  function dtYaz(tarih, saat) {
    return tarih.replace(/-/g, '') + 'T' + saat.replace(':', '') + '00';
  }

  function bitisSaati(saat) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(saat || '');
    var h = m ? +m[1] : 10, mi = m ? +m[2] : 0;
    var top = Math.min(h * 60 + mi + 30, 1439);
    return p2(Math.floor(top / 60)) + ':' + p2(top % 60);
  }

  function saatGecerli(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(s || ''); }

  function olay(uid, tarih, saat, ozetMetin, aciklama, rrule, alarmGun, bugun) {
    var satirlar = [
      'BEGIN:VEVENT',
      'UID:' + uid,
      'DTSTAMP:' + bugun.replace(/-/g, '') + 'T000000Z',
      'DTSTART:' + dtYaz(tarih, saat),
      'DTEND:' + dtYaz(tarih, bitisSaati(saat)),
      'SUMMARY:' + icsKacis(ozetMetin)
    ];
    if (aciklama) satirlar.push('DESCRIPTION:' + icsKacis(aciklama));
    if (rrule) satirlar.push('RRULE:' + rrule);
    satirlar.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsKacis(ozetMetin),
      'TRIGGER:' + (alarmGun > 0 ? '-P' + alarmGun + 'D' : 'PT0S'), 'END:VALARM', 'END:VEVENT');
    return satirlar;
  }

  function icsOlustur(ab, bugun) {
    var saat = saatGecerli(ab.hatirlatSaat) ? ab.hatirlatSaat : '10:00';
    var gun = Math.max(0, Math.min(30, parseInt(ab.hatirlatGun, 10) || 0));
    var ozetMetin = ab.ad + ' yenileniyor: ' + formatPara(ab.tutar, ab.para);
    var aciklama = (DONEM_AD[ab.donem] || '') + ' abonelik. Aboneliklerim uygulaması.' + (ab.not ? ' ' + ab.not : '');
    var s = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aboneliklerim//TR', 'CALSCALE:GREGORIAN'];
    var a = capa(ab);
    var ad = tarihAyir(a);
    var sonraki = sonrakiOdeme(ab, bugun);
    if (ad && sonraki) {
      var p = DONEM_AY[ab.donem] || 1;
      if (ad.d <= 28) {
        var rr = p === 12 ? 'FREQ=YEARLY' : 'FREQ=MONTHLY;INTERVAL=' + p;
        s = s.concat(olay(ab.id + '-yenileme@aboneliklerim', sonraki, saat, ozetMetin, aciklama, rr, gun, bugun));
      } else {
        ileriOdemeler(ab, bugun, 24).forEach(function (d, i) {
          s = s.concat(olay(ab.id + '-yenileme-' + i + '@aboneliklerim', d, saat, ozetMetin, aciklama, null, gun, bugun));
        });
      }
    }
    if (denemeAktif(ab, bugun)) {
      s = s.concat(olay(ab.id + '-deneme@aboneliklerim', ab.deneme.bitis, saat,
        ab.ad + ' ücretsiz deneme bitiyor', 'Ücretsiz deneme bitmeden iptal etmeyi unutmayınız.', null, Math.max(2, gun), bugun));
    }
    if (tarihAyir(ab.taahhutBitis) && ab.taahhutBitis >= bugun) {
      var tb = ab.taahhutBitis;
      var tAciklama = 'Taahhüt bitişi ' + tarihGoster(tb) + '. Yeni fiyat görüşmesi veya iptal için.';
      var otuz = gunKaydir(tb, -30);
      if (otuz >= bugun) {
        s = s.concat(olay(ab.id + '-taahhut-30@aboneliklerim', otuz, saat, ab.ad + ': taahhüt 30 gün sonra bitiyor', tAciklama, null, 0, bugun));
      }
      s = s.concat(olay(ab.id + '-taahhut@aboneliklerim', tb, saat, ab.ad + ': taahhüt bugün bitiyor', tAciklama, null, 0, bugun));
    }
    s.push('END:VCALENDAR');
    return s.map(icsKatla).join('\r\n') + '\r\n';
  }

  /* ---------- CSV ---------- */
  function csvHucre(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s) && isNaN(Number(s.replace(',', '.')))) s = "'" + s;
    if (/[;"\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csvOlustur(veri, bugun) {
    var kurlar = (veri.ayarlar && veri.ayarlar.kurlar) || {};
    var kartAd = {};
    (veri.kartlar || []).forEach(function (k) { kartAd[k.id] = k.ad + (k.son4 ? ' (' + k.son4 + ')' : ''); });
    var satirlar = [['Ad', 'Tutar', 'Para birimi', 'Dönem', 'İlk ödeme', 'Sonraki ödeme', 'Aylık karşılık (TL)', 'Kategori', 'Kart', 'Durum', 'Not', 'Taahhüt bitişi']];
    (veri.abonelikler || []).forEach(function (ab) {
      var durum = ab.iptal ? 'İptal' : (denemeAktif(ab, bugun) ? 'Deneme' : 'Aktif');
      satirlar.push([
        ab.ad, formatSayi(ab.tutar, 2), ab.para, DONEM_AD[ab.donem] || ab.donem, ab.ilkOdeme,
        ab.iptal ? '' : (sonrakiOdeme(ab, bugun) || ''), formatSayi(aylikKarsilik(ab, kurlar), 2),
        ab.kategori, ab.kartId ? (kartAd[ab.kartId] || '') : '', durum, ab.not || '', ab.taahhutBitis || ''
      ]);
    });
    return '\uFEFF' + satirlar.map(function (r) { return r.map(csvHucre).join(';'); }).join('\r\n') + '\r\n';
  }

  /* ---------- veri ---------- */
  function yeniId() {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  function bosVeri() {
    return { surum: 1, abonelikler: [], kartlar: [], ayarlar: { butce: null, kurlar: { USD: 0, EUR: 0, tarih: null }, tema: 'koyu' } };
  }

  function son4Gecerli(s) { return s === '' || s == null || /^\d{4}$/.test(s); }

  /* Yedekten gelen veriyi doğrular ve eksikleri tamamlar. Geçersizse null. */
  function veriDogrula(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.abonelikler) || !Array.isArray(o.kartlar)) return null;
    var v = bosVeri();
    var ay = o.ayarlar || {};
    v.ayarlar.butce = (typeof ay.butce === 'number' && ay.butce > 0) ? ay.butce : null;
    var kr = ay.kurlar || {};
    v.ayarlar.kurlar = { USD: +kr.USD > 0 ? +kr.USD : 0, EUR: +kr.EUR > 0 ? +kr.EUR : 0, tarih: kr.tarih || null };
    v.ayarlar.tema = ['sistem', 'acik', 'koyu'].indexOf(ay.tema) >= 0 ? ay.tema : 'koyu';
    var kartIds = {};
    for (var i = 0; i < o.kartlar.length; i++) {
      var k = o.kartlar[i];
      if (!k || !k.id || !k.ad || !son4Gecerli(k.son4 || '')) return null;
      kartIds[k.id] = true;
      v.kartlar.push({ id: String(k.id), ad: String(k.ad), son4: k.son4 || '', renk: k.renk || '#0f766e' });
    }
    for (var j = 0; j < o.abonelikler.length; j++) {
      var a = o.abonelikler[j];
      if (!a || !a.id || !a.ad || !(Number(a.tutar) >= 0) || !DONEM_AY[a.donem] || !tarihAyir(a.ilkOdeme)) return null;
      if (['TRY', 'USD', 'EUR'].indexOf(a.para) < 0) return null;
      var yeniAb = {
        id: String(a.id), ad: String(a.ad), tutar: Number(a.tutar), para: a.para, donem: a.donem, ilkOdeme: a.ilkOdeme,
        kategori: a.kategori || 'Diğer', kartId: (a.kartId && kartIds[a.kartId]) ? a.kartId : null, not: a.not || '',
        renk: a.renk || '#0f766e', hatirlatGun: Math.max(0, Math.min(30, parseInt(a.hatirlatGun, 10) || 0)),
        hatirlatSaat: saatGecerli(a.hatirlatSaat) ? a.hatirlatSaat : '10:00',
        deneme: (a.deneme && tarihAyir(a.deneme.bitis)) ? { bitis: a.deneme.bitis } : null,
        iptal: !!a.iptal, fiyatGecmisi: Array.isArray(a.fiyatGecmisi) ? a.fiyatGecmisi : []
      };
      if (typeof a.taahhutBitis === 'string' && tarihAyir(a.taahhutBitis)) yeniAb.taahhutBitis = a.taahhutBitis;
      if (typeof a.logo === 'string' && a.logo.indexOf('data:image/') === 0 && a.logo.length < 200000) yeniAb.logo = a.logo;
      if (typeof a.logoSlug === 'string' && /^[a-z0-9]+$/.test(a.logoSlug)) yeniAb.logoSlug = a.logoSlug;
      if (typeof a.logoSlug2 === 'string' && /^[a-z0-9]+$/.test(a.logoSlug2)) yeniAb.logoSlug2 = a.logoSlug2;
      v.abonelikler.push(yeniAb);
    }
    return v;
  }

  var API = {
    AYLAR: AYLAR, GUNLER_KISA: GUNLER_KISA, DONEM_AY: DONEM_AY, DONEM_AD: DONEM_AD, PARA_SIMGE: PARA_SIMGE, KATEGORILER: KATEGORILER,
    tarihAyir: tarihAyir, tarihYaz: tarihYaz, ayGun: ayGun, ayKaydir: ayKaydir, gunFarki: gunFarki, haftaGunu: haftaGunu, bugunStr: bugunStr,
    sonrakiOdeme: sonrakiOdeme, ileriOdemeler: ileriOdemeler, aralikOdemeleri: aralikOdemeleri, denemeAktif: denemeAktif, taahhutKalan: taahhutKalan,
    kurAl: kurAl, kurEksik: kurEksik, tutarTL: tutarTL, aylikKarsilik: aylikKarsilik, ozet: ozet, ayOdemeleri: ayOdemeleri,
    KATEGORI_AD: KATEGORI_AD, katGoster: katGoster, fiyatTarihte: fiyatTarihte, odemeGecmisi: odemeGecmisi, toplamHarcama: toplamHarcama,
    abonelikSuresi: abonelikSuresi, fiyatDegisimYuzde: fiyatDegisimYuzde, donemOdemeleri: donemOdemeleri, haftaBasi: haftaBasi,
    gunKaydir: gunKaydir, yillikRapor: yillikRapor, kategoriDagilimi: kategoriDagilimi, kartDagilimi: kartDagilimi,
    siralaAbonelikler: siralaAbonelikler,
    parseTutar: parseTutar, formatSayi: formatSayi, formatPara: formatPara, formatTL: formatTL, gunEtiketi: gunEtiketi, tarihGoster: tarihGoster,
    icsOlustur: icsOlustur, icsKacis: icsKacis, icsKatla: icsKatla, saatGecerli: saatGecerli, csvOlustur: csvOlustur,
    yeniId: yeniId, bosVeri: bosVeri, son4Gecerli: son4Gecerli, veriDogrula: veriDogrula
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Hesap = API;
})(typeof self !== 'undefined' ? self : this);
