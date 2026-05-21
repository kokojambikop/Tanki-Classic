#!/usr/bin/env node
/**
 * Headless-браузерный smoke-test:
 *   1. Открывает http://localhost:3000
 *   2. Ждёт загрузки Assets manifest
 *   3. Переключает гараж → корпус Викинг → пушка Шафт
 *   4. Заходит в битву Кунгур
 *   5. Делает 6 скриншотов
 *   6. Сообщает все runtime-ошибки
 */
'use strict';
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../tmp/smoke');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
    const browser = await puppeteer.launch({
        headless: 'new',
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--enable-webgl',
            '--enable-unsafe-swiftshader',
            '--use-angle=swiftshader',
            '--use-gl=angle',
            '--ignore-gpu-blocklist',
            '--enable-features=Vulkan'
        ]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    const errors = [];
    const warns  = [];
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    page.on('console', msg => {
        const t = msg.type();
        if (t === 'error') errors.push('CONSOLE.error: ' + msg.text());
        else if (t === 'warning') warns.push('CONSOLE.warn: ' + msg.text());
    });
    page.on('requestfailed', r => errors.push('REQFAIL ' + r.url() + ': ' + r.failure().errorText));

    async function shot(name) {
        const p = path.join(OUT, name + '.png');
        await page.screenshot({ path: p, fullPage: false });
        console.log('  📸', name + '.png');
        return p;
    }

    async function clickById(id, label) {
        try {
            await page.click('#' + id);
            console.log('  click #' + id, label || '');
        } catch(e) {
            errors.push('CLICK FAILED #' + id + ': ' + e.message);
        }
    }

    async function clickText(selector, text) {
        const ok = await page.evaluate(({sel, txt}) => {
            const nodes = [...document.querySelectorAll(sel)];
            const el = nodes.find(n => n.textContent.includes(txt));
            if (!el) return false;
            el.click();
            return true;
        }, {sel: selector, txt: text});
        if (!ok) errors.push('CLICK TEXT not found: ' + selector + ' / ' + text);
        else console.log('  click "' + text + '" в', selector);
        return ok;
    }

    console.log('🌐 1. Открываем http://localhost:3000');
    try {
        await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 15000 });
    } catch(e) {
        errors.push('GOTO FAILED: ' + e.message);
    }

    // Ждём что Assets загрузится + соединение к серверу + получение списка битв
    await new Promise(r => setTimeout(r, 4500));
    const assetState = await page.evaluate(() => {
        if (!window.Assets) return { error: 'window.Assets отсутствует' };
        const m = window.Assets.manifest;
        if (!m) return { error: 'manifest не загружен' };
        return {
            hulls: m.hulls?.length || 0,
            guns:  m.guns?.length || 0,
            maps:  m.maps?.length || 0,
            cacheHulls: Object.keys(window.Assets._cache?.hulls || {}),
            cacheGuns:  Object.keys(window.Assets._cache?.guns  || {}),
            cacheMaps:  Object.keys(window.Assets._cache?.maps  || {}),
            battles: Object.keys(window.cachedBattles || {}),
            socketConnected: window.socket?.connected || false,
            isOffline: window.isOffline,
        };
    });
    console.log('  Assets:', JSON.stringify(assetState));
    const lobbyHTML = await page.evaluate(() => document.getElementById('battle-list')?.innerHTML?.substring(0, 200));
    console.log('  battle-list HTML preview:', JSON.stringify(lobbyHTML));
    // Если битв ещё нет — подождём ещё 3 секунды
    if (!assetState.battles || assetState.battles.length === 0) {
        console.log('  ⏳ Битв ещё нет, ждём ещё 3с...');
        await new Promise(r => setTimeout(r, 3000));
    }
    // Прокручиваем — на случай если рендер не сработал из-за порядка операций
    await page.evaluate(() => {
        const el = document.getElementById('battle-list');
        if (el) el.scrollTop = 0;
        // Принудительно перерисовать через requestAnimationFrame
        return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    const lobbyRect = await page.evaluate(() => {
        const row = document.querySelector('.battle-row');
        if (!row) return null;
        const r = row.getBoundingClientRect();
        const cs = getComputedStyle(row);
        return { x: r.x, y: r.y, w: r.width, h: r.height, display: cs.display, visibility: cs.visibility };
    });
    console.log('  first row rect:', JSON.stringify(lobbyRect));
    // Принудительный re-render: клик БИТВЫ + ожидание
    await clickById('btn-lobby', 'force-rerender');
    await new Promise(r => setTimeout(r, 800));
    await shot('01-lobby');

    // ── ГАРАЖ ─────────────────────────────────────────────────────────────
    console.log('\n🏭 2. Гараж');
    await clickById('btn-garage', 'ГАРАЖ');
    await new Promise(r => setTimeout(r, 1500));
    await shot('02-garage-default');

    // Переключаем на ПУШКИ → выбрать Шафт
    console.log('\n🔫 3. Выбираем Шафт');
    await clickText('.g-tab', 'ПУШКИ');
    await new Promise(r => setTimeout(r, 600));
    const shaftCard = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.item-card')];
        for (const c of cards) if (c.textContent.includes('Шафт')) { c.click(); return true; }
        return false;
    });
    console.log('  shaft card click:', shaftCard);
    await new Promise(r => setTimeout(r, 900));
    await shot('03-garage-shaft');

    // КОРПУСА → Викинг
    console.log('\n🛡 4. Выбираем Викинг');
    await clickText('.g-tab', 'КОРПУСА');
    await new Promise(r => setTimeout(r, 600));
    const vikingCard = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.item-card')];
        for (const c of cards) if (c.textContent.includes('Викинг')) { c.click(); return true; }
        return false;
    });
    console.log('  viking card click:', vikingCard);
    await new Promise(r => setTimeout(r, 900));
    await shot('04-garage-viking');

    // ── МАГАЗИН (лутбокс) ──────────────────────────────────────────────────
    console.log('\n📦 5. Магазин');
    await clickById('btn-shop', 'МАГАЗИН');
    await new Promise(r => setTimeout(r, 800));
    await shot('05-shop');

    // Открываем лутбокс
    await clickText('.btn-blue', 'ОТКРЫТЬ');
    console.log('  → лутбокс открывается');
    await new Promise(r => setTimeout(r, 3500));
    await shot('06-lootbox-mid');
    await new Promise(r => setTimeout(r, 2500));
    await shot('07-lootbox-end');

    // Закрываем
    await clickText('#lb-btn-3d', 'ЗАБРАТЬ').catch(() => {});

    // ── БИТВЫ → Кунгур ─────────────────────────────────────────────────────
    console.log('\n⚔ 6. Битвы → Кунгур');
    await clickById('btn-lobby', 'БИТВЫ');
    await new Promise(r => setTimeout(r, 800));

    // Выбираем битву "Кунгур" (в офлайн-моде у нас есть кеш b_kungur)
    const battleClicked = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.battle-row')];
        for (const r of rows) if (r.textContent.includes('Кунгур')) { r.click(); return true; }
        return false;
    });
    console.log('  battle click:', battleClicked);
    await new Promise(r => setTimeout(r, 600));
    await shot('08-battle-selected');

    // ИГРАТЬ!
    await clickById('btn-play', 'ИГРАТЬ').catch(() => {});
    console.log('  Ждём загрузки карты...');
    await new Promise(r => setTimeout(r, 4000));
    await shot('09-battle-kungur');

    // ── ОСТРОВ ─────────────────────────────────────────────────────────────
    console.log('\n🏝 7. Перезагружаем и идём в Остров');
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 15000 });
    await new Promise(r => setTimeout(r, 2500));
    const islandClicked = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.battle-row')];
        for (const r of rows) if (r.textContent.includes('Остров')) { r.click(); return true; }
        return false;
    });
    console.log('  island click:', islandClicked);
    await new Promise(r => setTimeout(r, 500));
    await clickById('btn-play', 'ИГРАТЬ-Остров').catch(() => {});
    await new Promise(r => setTimeout(r, 4000));
    await shot('10-battle-island');

    // ── ПОЛИГОН ────────────────────────────────────────────────────────────
    console.log('\n🎯 8. Перезагружаем и идём в Полигон');
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 15000 });
    await new Promise(r => setTimeout(r, 2500));
    await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.battle-row')];
        for (const r of rows) if (r.textContent.includes('Полигон')) { r.click(); return true; }
    });
    await new Promise(r => setTimeout(r, 500));
    await clickById('btn-play', 'ИГРАТЬ-Полигон').catch(() => {});
    await new Promise(r => setTimeout(r, 4000));
    await shot('11-battle-polygon');

    console.log('\n📊 РЕЗУЛЬТАТ:');
    console.log('  ошибок: ' + errors.length);
    console.log('  предупреждений: ' + warns.length);
    if (errors.length) {
        console.log('\n❌ ОШИБКИ:');
        for (const e of errors) console.log('  ' + e);
    } else {
        console.log('\n✅ Никаких runtime-ошибок');
    }
    if (warns.length && warns.length < 20) {
        console.log('\n⚠ Предупреждения:');
        for (const w of warns) console.log('  ' + w);
    }

    await browser.close();
    process.exit(errors.length ? 1 : 0);
})();
