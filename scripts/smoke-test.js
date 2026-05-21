#!/usr/bin/env node
/**
 * Smoke-test: проверяет что все ассеты валидно сериализуются,
 * содержат ожидаемые поля, и что parts[] имеют корректную форму.
 * Также проверяет, что в game.js упомянуты все нужные ID.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const MAN  = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/manifest.json'), 'utf8'));

const ok = (msg) => console.log('  ✓', msg);
const bad = (msg) => { console.error('  ✗', msg); process.exitCode = 1; };

console.log('\n📦 Манифест:');
ok('schema = ' + MAN.schema);
ok('hulls = ' + MAN.hulls.length);
ok('guns  = ' + MAN.guns.length);
ok('maps  = ' + MAN.maps.length);

function loadFile(p) {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets', p), 'utf8'));
}

console.log('\n🛡  Проверка корпусов:');
for (const h of MAN.hulls) {
    const j = loadFile(h.file);
    if (!j.id)       bad(h.id + ': нет id');
    if (!j.name)     bad(h.id + ': нет name');
    if (!j.stats || j.stats.hp === undefined || j.stats.speed === undefined)
        bad(h.id + ': нет stats.hp/speed');
    if (!j.scale)    bad(h.id + ': нет scale');
    if (!j.procedural && !Array.isArray(j.parts))
        bad(h.id + ': нет ни procedural, ни parts[]');
    if (Array.isArray(j.parts)) {
        for (const p of j.parts) {
            if (!['box','cyl','sph','torus'].includes(p.shape))
                bad(h.id + ': неизвестная shape: ' + p.shape);
            if (!Array.isArray(p.pos) || p.pos.length !== 3)
                bad(h.id + ': pos не массив длины 3');
        }
        ok(h.id + ': ' + j.parts.length + ' частей');
    } else {
        ok(h.id + ': procedural=' + j.procedural);
    }
}

console.log('\n🔫 Проверка пушек:');
for (const g of MAN.guns) {
    const j = loadFile(g.file);
    if (!j.id || !j.name) bad(g.id + ': missing id/name');
    if (!j.stats || j.stats.dmg === undefined) bad(g.id + ': stats.dmg missing');
    if (!j.procedural && !Array.isArray(j.parts))
        bad(g.id + ': no procedural/no parts');
    if (Array.isArray(j.parts)) {
        ok(g.id + ': ' + j.parts.length + ' частей' + (j.muzzleOffset ? ', muzzle@' + j.muzzleOffset.join(',') : ''));
    } else {
        ok(g.id + ': procedural=' + j.procedural);
    }
}

console.log('\n🗺  Проверка карт:');
for (const m of MAN.maps) {
    const j = loadFile(m.file);
    if (!j.id || !j.name) bad(m.id + ': missing id/name');
    if (!j.procedural && !Array.isArray(j.props))
        bad(m.id + ': no procedural/no props');
    if (Array.isArray(j.props)) {
        const types = {};
        for (const p of j.props) types[p.type] = (types[p.type] || 0) + 1;
        ok(m.id + ': ' + j.props.length + ' пропсов — ' + JSON.stringify(types));
    } else {
        ok(m.id + ': procedural=' + j.procedural);
    }
}

// Проверка что в game.js упоминаются новые ID
console.log('\n🧬 Проверка интеграции в game.js:');
const gameJs = fs.readFileSync(path.join(ROOT, 'public/game.js'), 'utf8');
const refsRequired = [
    "viking:", "dictator:", "ricochet:", "shaft:",
    "kungur", "polygon", "island",
    "Assets", "buildModelGroup", "buildMapFromSpec",
    "screenShake", "showDamageNumber", "spawnGroundShockwave",
    "spawnGarageDust", "showKillBanner"
];
for (const ref of refsRequired) {
    if (gameJs.includes(ref)) ok('содержит "' + ref + '"');
    else bad('НЕТ "' + ref + '" в game.js');
}

const serverJs = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
for (const ref of ['viking', 'dictator', 'ricochet', 'shaft', 'kungur', 'polygon', 'island', 'MAPS']) {
    if (serverJs.includes(ref)) ok('server.js: содержит "' + ref + '"');
    else bad('server.js: НЕТ "' + ref + '"');
}

const indexHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
for (const ref of ['assets-loader.js', 'Кунгур', 'Полигон', 'Остров', 'dmg-num', 'frag-banner', 'assets-status']) {
    if (indexHtml.includes(ref)) ok('index.html: содержит "' + ref + '"');
    else bad('index.html: НЕТ "' + ref + '"');
}

// HTTP-проверка живого сервера
console.log('\n🌐 Проверка живого сервера:');
function get(url) {
    return new Promise((resolve, reject) => {
        http.get(url, res => {
            let buf = ''; res.on('data', c => buf += c);
            res.on('end', () => resolve({ status: res.statusCode, body: buf, ctype: res.headers['content-type'] }));
        }).on('error', reject);
    });
}

(async () => {
    try {
        const r1 = await get('http://localhost:3000/');
        if (r1.status === 200 && r1.body.includes('Танки Онлайн Classic 2012')) ok('GET / → 200 (page title найден)');
        else bad('GET / → ' + r1.status);

        const r2 = await get('http://localhost:3000/assets/manifest.json');
        if (r2.status === 200 && JSON.parse(r2.body).hulls.length === 5) ok('GET /assets/manifest.json → 200 (5 корпусов)');
        else bad('GET /assets/manifest.json: ' + r2.status);

        const r3 = await get('http://localhost:3000/assets/maps/kungur.json');
        if (r3.status === 200 && JSON.parse(r3.body).props && JSON.parse(r3.body).props.length > 30) ok('GET /assets/maps/kungur.json → 200 (' + JSON.parse(r3.body).props.length + ' пропсов)');
        else bad('GET /assets/maps/kungur.json: ' + r3.status);

        const r4 = await get('http://localhost:3000/assets-loader.js');
        if (r4.status === 200 && r4.body.includes('buildModelGroup')) ok('GET /assets-loader.js → 200');
        else bad('GET /assets-loader.js: ' + r4.status);

        const r5 = await get('http://localhost:3000/assets/models/hull_viking.json');
        const vk = JSON.parse(r5.body);
        if (vk.shortId === 'viking' && vk.parts && vk.parts.length >= 15) ok('Viking: ' + vk.parts.length + ' частей');
        else bad('hull_viking структура');

        const r6 = await get('http://localhost:3000/assets/models/gun_shaft.json');
        const sf = JSON.parse(r6.body);
        if (sf.shortId === 'shaft' && sf.parts && sf.parts.length >= 12) ok('Shaft: ' + sf.parts.length + ' частей');
        else bad('gun_shaft структура');

    } catch(e) {
        bad('HTTP error: ' + e.message);
    }
    console.log('\n' + (process.exitCode ? '❌ ЕСТЬ ОШИБКИ' : '✅ ВСЁ В ПОРЯДКЕ'));
})();
