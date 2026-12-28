/* ==========================================================
   Estimation du prix d'un bien
   Version maquette : modèle « hédonique » simple
     prix = surface × prix de référence du secteur × facteurs
   Le prix de référence mélange une base par wilaya / commune et le prix
   médian des annonces comparables du site.
   ⚠ Les valeurs ci-dessous sont des VALEURS DE DÉMONSTRATION : elles sont
   à remplacer par un modèle entraîné sur les annonces et les ventes réelles
   (voir README, section « Estimation »).
   ========================================================== */

// Prix de vente de référence, DA / m² (démo)
const EST_BASE_M2 = {
  'Alger':230000,'Oran':170000,'Constantine':140000,'Annaba':140000,'Blida':120000,'Tipaza':130000,
  'Béjaïa':120000,'Tizi Ouzou':115000,'Sétif':110000,'Tlemcen':105000,'Jijel':100000,'Boumerdès':125000,
  'Mostaganem':95000,'Batna':90000,'Ghardaïa':80000,'Skikda':95000
};
// Écart d'une commune par rapport à sa wilaya (démo)
const EST_COMMUNE = {
  'Hydra':1.45,'El Biar':1.3,'Dely Brahim':1.3,'Saïd Hamdine':1.25,'Ben Aknoun':1.25,'Chéraga':1.2,'Bir Mourad Raïs':1.15,
  'Kouba':1.05,'Draria':1.0,'Aïn Benian':0.95,'Bab Ezzouar':0.95,'Bordj El Kiffan':0.9,
  'Canastel':1.25,'Akid Lotfi':1.2,'Bir El Djir':1.0,'Ali Mendjeli':0.85,'Seraïdi':0.9,'Cherchell':0.9,'Tichy':1.0,'Ziama Mansouriah':0.85
};
const EST_RENT_YIELD = 0.045;   // loyer annuel ≈ 4,5 % du prix de vente (démo)
const EST_TYPE = {'Appartement':0,'Villa':15,'Niveau de villa':-5,'Duplex':5,'Studio':8,'Terrain':-55,'Local commercial':20,'Bureau':10,'Autre':0};
const EST_COND = {'Neuf':12,'Très bon état':5,'Bon état':0,'À rafraîchir':-10,'À rénover':-22};
const EST_PAPERS = {'Livret foncier':5,'Acte + livret foncier':6,'Acte notarié':0,'Décision':-12,'Autre':-8};
const EST_FEATURES = [ // [clé, libellé i18n, % vente, % location]
  ['seaView','f.view',8,8],['parking','f.parking',4,4],['garage','f.garage',3,2],['terrace','f.terrace',3,2],
  ['garden','f.garden',5,4],['pool','f.pool',6,8],['aircon','f.ac',2,4],['furnished','f.furnished',3,10],['elevator','f.elevator',0,0]
];

document.addEventListener('darek:ready', ()=>{
  const form = document.getElementById('estForm'), out = document.getElementById('estOut'), compsBox = document.getElementById('estComps');
  const st = {mode:'vente', city:'', district:'', type:'Appartement', surface:'', rooms:'', cond:'Bon état', year:'', floor:'', papers:'', feats:{}};
  const da = n => fmtNum(Math.round(n/10000)*10000) + (LANG==='ar'?' دج':LANG==='en'?' DZD':' DA');
  const opt = (list, cur, any) => (any?`<option value="">—</option>`:'') + list.map(v=>`<option value="${v}" ${v===cur?'selected':''}>${tv(v)}</option>`).join('');

  function drawForm(err){
    const isSale = st.mode==='vente';
    form.innerHTML = `
      <div class="est-modes" role="group" aria-label="${t('est.mode')}">
        <button type="button" data-m="vente" class="${isSale?'on':''}">${t('est.sale')}</button>
        <button type="button" data-m="location" class="${!isSale?'on':''}">${t('est.rent')}</button>
      </div>
      <h2>${t('p.s2h')}</h2>
      <div class="est-grid">
        <div class="form-row"><label for="eCity">${t('p.wilaya')} *</label><select id="eCity" data-k="city">${opt(Object.keys(EST_BASE_M2), st.city, true)}</select></div>
        <div class="form-row"><label for="eDist">${t('p.commune')}</label><input id="eDist" data-k="district" list="eDistList" value="${st.district}" placeholder="Hydra, Kouba…"><datalist id="eDistList">${COMMUNES.map(c=>`<option value="${c}">`).join('')}</datalist></div>
        <div class="form-row"><label for="eType">${t('f.type')} *</label><select id="eType" data-k="type">${opt(TYPES.vente, st.type)}</select></div>
        <div class="form-row"><label for="eSurf">${t('f.surface')} *</label><input id="eSurf" data-k="surface" type="number" min="10" value="${st.surface}" placeholder="95"></div>
        <div class="form-row"><label for="eRooms">${t('f.rooms')}</label><input id="eRooms" data-k="rooms" type="number" min="0" value="${st.rooms}" placeholder="3"></div>
        <div class="form-row"><label for="eCond">${t('f.condition')}</label><select id="eCond" data-k="cond">${opt(ETATS, st.cond)}</select></div>
        <div class="form-row"><label for="eYear">${t('est.age')}</label><input id="eYear" data-k="year" type="number" min="1900" max="2030" value="${st.year}" placeholder="2012"></div>
        <div class="form-row"><label for="eFloor">${t('f.floor')}</label><select id="eFloor" data-k="floor">${opt(ETAGES, st.floor, true)}</select></div>
        ${isSale?`<div class="form-row full"><label for="ePap">${t('f.papers')}</label><select id="ePap" data-k="papers">${opt(PAPIERS, st.papers, true)}</select></div>`:''}
      </div>
      <h2>${t('d.features')}</h2>
      <div class="est-checks">${EST_FEATURES.map(([k,l])=>`<label><input type="checkbox" data-f="${k}" ${st.feats[k]?'checked':''}> ${t(l)}</label>`).join('')}</div>
      <div class="est-submit"><button class="btn btn-primary btn-lg" type="submit">${t('est.go')}</button>${err?`<span class="est-err" role="alert">${err}</span>`:''}</div>`;
  }

  function sectorM2(){
    // base par wilaya × commune, en DA/m² de vente
    let base = EST_BASE_M2[st.city] * (EST_COMMUNE[st.district] || 1);
    // annonces comparables : même type d'annonce, même wilaya
    const comps = LISTINGS.filter(l=>l.mode===st.mode && l.city===st.city && l.surface>0 && (st.type==='Terrain') === (l.type==='Terrain'));
    const perM2 = comps.map(l=> st.mode==='vente' ? l.price/l.surface : (l.price*12/EST_RENT_YIELD)/l.surface).sort((a,b)=>a-b);
    let blended = base;
    if(perM2.length){ const med = perM2[Math.floor(perM2.length/2)]; blended = (base*2 + med*perM2.length)/(2+perM2.length); }
    return {base, blended, comps};
  }

  function estimate(){
    const sec = sectorM2(), f = [];
    const add = (label, pct) => { if(pct) f.push([label, pct]); };
    add(tv(st.type), EST_TYPE[st.type]||0);
    add(tv(st.cond), EST_COND[st.cond]||0);
    const y = +st.year;
    if(y) add(`${t('est.age')} ${y}`, y>=2020?5 : y>=2010?0 : y>=2000?-4 : y>=1990?-8 : -12);
    const surf = +st.surface;
    if(surf>200) add('> 200 m²', -5); else if(surf<40) add('< 40 m²', 5);
    if(st.floor){
      if(st.floor==='Rez-de-chaussée') add(tv(st.floor), -5);
      else if(st.floor!=='1er au 3e' && !st.feats.elevator) add(`${tv(st.floor)} · ${t('f.elevator')} : ${t('f.no')}`, -8);
      else if(st.floor==='8e et plus') add(tv(st.floor), 3);
    }
    if(st.mode==='vente' && st.papers) add(tv(st.papers), EST_PAPERS[st.papers]);
    EST_FEATURES.forEach(([k,l,ps,pr])=>{ if(st.feats[k]) add(t(l), st.mode==='vente'?ps:pr); });
    const mult = f.reduce((m,[,p])=>m*(1+p/100), 1);
    let price = surf * sec.blended * mult;
    if(st.mode==='location') price = price * EST_RENT_YIELD / 12;
    const n = sec.comps.length, spread = n>=3 ? .08 : n>=1 ? .12 : .18;
    return {price, low:price*(1-spread), high:price*(1+spread), m2:price/surf, conf: n>=3?'high':n>=1?'mid':'low', factors:f, sec};
  }

  function drawOut(r){
    if(!r){ out.innerHTML = `<p class="kicker">${t('est.result')}</p><p class="est-empty">${t('est.empty')}</p><p class="est-note">${t('est.demo')}</p>`; compsBox.innerHTML=''; return; }
    const per = st.mode==='location' ? ` <small class="muted" style="font-size:16px;font-weight:600">${t('card.month')}</small>` : '';
    const pos = 50; // la valeur estimée est au milieu de la fourchette
    out.innerHTML = `
      <p class="kicker">${t('est.result')} · ${tv(st.type)}, ${st.surface} m² · ${st.district?st.district+', ':''}${st.city}</p>
      <div class="est-price">${da(r.price)}${per}</div>
      <div class="est-bar"><span style="left:8%;right:8%"></span><i style="left:calc(${pos}% - 2px)"></i></div>
      <div class="est-ends"><span>${da(r.low)}</span><span>${t('est.range')}</span><span>${da(r.high)}</span></div>
      <div class="est-kpis">
        <div><b>${da(r.m2)}</b><span>${t('est.m2')}${st.mode==='location'?' '+t('card.month'):''}</span></div>
        <div><b>${t('est.'+r.conf)}</b><span>${t('est.conf')} · ${r.sec.comps.length} ${t('res.title')}</span></div>
      </div>
      <p class="kicker" style="margin-bottom:6px">${t('est.factors')}</p>
      <table class="est-factors"><tbody>
        <tr><td>${t('est.base')}</td><td>${da(r.sec.blended)} / m²</td></tr>
        ${r.factors.map(([l,p])=>`<tr><td>${l}</td><td class="${p>0?'up':'down'}">${p>0?'+':''}${p} %</td></tr>`).join('')}
      </tbody></table>
      <a class="btn btn-primary btn-lg" href="publier.html">${t('est.publish')}</a>
      <p class="est-note">${t('est.demo')}</p>`;
    const comps = r.sec.comps.slice(0,4);
    compsBox.innerHTML = `<div class="section-head"><h2>${t('est.comps')}</h2></div>` +
      (comps.length ? `<div class="grid-listings">${comps.map(cardHTML).join('')}</div>` : `<p class="empty">${t('est.nocomps')}</p>`);
  }

  form.addEventListener('click', e=>{ const b = e.target.closest('[data-m]'); if(b){ st.mode = b.dataset.m; drawForm(); } });
  form.addEventListener('input', e=>{ const k = e.target.dataset.k, fk = e.target.dataset.f; if(k) st[k] = e.target.value; if(fk) st.feats[fk] = e.target.checked; });
  form.addEventListener('change', e=>{ const k = e.target.dataset.k, fk = e.target.dataset.f; if(k) st[k] = e.target.value; if(fk) st.feats[fk] = e.target.checked; });
  form.addEventListener('submit', e=>{
    e.preventDefault();
    if(!st.city || !st.type || !(+st.surface>0)){ drawForm(t('est.need')); return; }
    drawOut(estimate()); if(matchMedia('(max-width:1000px)').matches) out.scrollIntoView({behavior:'smooth'});
  });
  drawForm(); drawOut(null);
});
