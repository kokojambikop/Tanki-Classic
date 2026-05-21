#!/usr/bin/env node
/**
 * build-assets.js — ГЕНЕРАТОР АССЕТОВ TANKI CLASSIC
 * 
 * Создаёт декларативные JSON-файлы для:
 *   • Корпусов (hull_*.json)
 *   • Пушек (gun_*.json)
 *   • Карт (silence/sandbox/kungur/polygon/island)
 *
 * Запуск:  node scripts/build-assets.js
 *
 * Формат корпуса/пушки:
 *   {
 *     id, kind, name, tier, stats, ...
 *     // либо procedural-маркер для уже детализированных моделей в game.js
 *     procedural: "hunter"
 *     // либо декларативный список примитивов:
 *     parts: [ {shape:"box", size:[w,h,l], pos:[x,y,z], rot:[rx,ry,rz], mat:"body"}, ... ]
 *   }
 *
 * Формат карты:
 *   {
 *     id, name, mode_hint, sky, fog, ground, lights, spawns, props:[...]
 *     // либо procedural-маркер
 *     procedural: "silence"
 *   }
 */
'use strict';

const fs   = require('fs');
const path = require('path');

const ROOT       = path.resolve(__dirname, '..');
const MODELS_DIR = path.join(ROOT, 'public', 'assets', 'models');
const MAPS_DIR   = path.join(ROOT, 'public', 'assets', 'maps');

fs.mkdirSync(MODELS_DIR, { recursive: true });
fs.mkdirSync(MAPS_DIR,   { recursive: true });

// ────────────────────────────────────────────────────────────────────────────
// УТИЛИТЫ
// ────────────────────────────────────────────────────────────────────────────
const writeJSON = (file, data) => {
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
    console.log('  ✓ ' + path.relative(ROOT, file));
};

// Удобные хелперы для примитивов
const box  = (size, pos, mat = 'body', rot = [0,0,0])         => ({ shape: 'box',  size, pos, rot, mat });
const cyl  = (rt, rb, h, seg, pos, mat = 'metal', rot=[0,0,0])=> ({ shape: 'cyl',  rt, rb, h, seg, pos, rot, mat });
const tor  = (r, tube, segR, segT, pos, mat='metal', rot=[0,0,0])=> ({ shape:'torus', r, tube, segR, segT, pos, rot, mat });
const sph  = (r, segW, segH, pos, mat='metal')                => ({ shape: 'sph',  r, segW, segH, pos, mat });

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  КОРПУСА (hulls)                                                          ║
// ╚══════════════════════════════════════════════════════════════════════════╝

const hulls = [
    // ── СУЩЕСТВУЮЩИЕ — procedural ──
    {
        id: 'hull_wasp', kind: 'hull', name: 'Оса М0', shortId: 'wasp',
        tier: 'M0', price: 200,
        stats: { hp: 100, speed: 18, rot: 1.8 },
        scale: { w: 1.60, h: 0.68, l: 2.53 },
        tracks: { width: 0.24, wheelRadius: 0.14, wheelCount: 4 },
        desc: 'Самый быстрый корпус. Минимальная броня. Мастер уклонений.',
        procedural: 'wasp',     // используем существующий детализированный код
    },
    {
        id: 'hull_hunter', kind: 'hull', name: 'Хантер М0', shortId: 'hunter',
        tier: 'M0', price: 0,
        stats: { hp: 150, speed: 12, rot: 1.8 },
        scale: { w: 1.85, h: 0.80, l: 3.22 },
        tracks: { width: 0.28, wheelRadius: 0.17, wheelCount: 5 },
        desc: 'Сбалансированный средний корпус. Хорош для любого оружия.',
        procedural: 'hunter',
    },
    {
        id: 'hull_titan', kind: 'hull', name: 'Титан М0', shortId: 'titan',
        tier: 'M0', price: 500,
        stats: { hp: 250, speed: 7, rot: 1.2 },
        scale: { w: 2.30, h: 0.98, l: 3.68 },
        tracks: { width: 0.34, wheelRadius: 0.21, wheelCount: 6 },
        desc: 'Тяжёлый бронированный корпус. Живая крепость.',
        procedural: 'titan',
    },

    // ── НОВЫЕ — декларативные примитивы ──
    {
        id: 'hull_viking', kind: 'hull', name: 'Викинг М0', shortId: 'viking',
        tier: 'M0', price: 350,
        stats: { hp: 130, speed: 14, rot: 2.0 },
        scale: { w: 1.78, h: 0.78, l: 2.95 },
        tracks: { width: 0.26, wheelRadius: 0.16, wheelCount: 5 },
        desc: 'Боевой корпус из северной школы. Острый клиновидный нос, рунические гравировки. Баланс брони и скорости.',
        parts: [
            // основание-платформа
            box([1.78*0.92, 0.78*0.18, 2.95*0.94], [0, 0.78*0.10, 0], 'body'),
            // главный корпус
            box([1.78*0.78, 0.78*0.50, 2.95*0.78], [0, 0.78*0.45, 0.03], 'body'),
            // острый передний клин (Викинг!)
            box([1.78*0.78, 0.78*0.34, 2.95*0.28], [0, 0.78*0.30, -2.95*0.50], 'body', [-0.55, 0, 0]),
            // верхний нос-плита
            box([1.78*0.72, 0.78*0.10, 2.95*0.22], [0, 0.78*0.62, -2.95*0.42], 'metal', [-0.18, 0, 0]),
            // боковые рёбра (рунические гравировки)
            box([0.08, 0.78*0.46, 2.95*0.62], [-1.78*0.42, 0.78*0.42, 0.03], 'metal'),
            box([0.08, 0.78*0.46, 2.95*0.62], [ 1.78*0.42, 0.78*0.42, 0.03], 'metal'),
            // верхняя крышка
            box([1.78*0.70, 0.06, 2.95*0.62], [0, 0.78*0.90, 0.03], 'darkPanel'),
            // центральный гребень
            box([1.78*0.30, 0.78*0.16, 2.95*0.50], [0, 0.78*0.78, 0.03], 'body'),
            // корма — слегка скошена
            box([1.78*0.74, 0.78*0.32, 2.95*0.18], [0, 0.78*0.40, 2.95*0.46], 'body', [0.42, 0, 0]),
            // фары прямоугольные (2 спереди)
            box([0.20, 0.10, 0.06], [-1.78*0.22, 0.78*0.34, -2.95*0.66], 'lampWhite'),
            box([0.20, 0.10, 0.06], [ 1.78*0.22, 0.78*0.34, -2.95*0.66], 'lampWhite'),
            // обрамление фар
            box([0.24, 0.14, 0.05], [-1.78*0.22, 0.78*0.34, -2.95*0.655], 'darkPanel'),
            box([0.24, 0.14, 0.05], [ 1.78*0.22, 0.78*0.34, -2.95*0.655], 'darkPanel'),
            // выхлопы (2 сзади)
            cyl(0.08, 0.10, 0.32, 8, [-1.78*0.16, 0.78*0.52, 2.95*0.55], 'darkPanel', [Math.PI/2,0,0]),
            cyl(0.08, 0.10, 0.32, 8, [ 1.78*0.16, 0.78*0.52, 2.95*0.55], 'darkPanel', [Math.PI/2,0,0]),
            // болты на лобовой плите
            cyl(0.028, 0.028, 0.08, 6, [-0.4, 0.78*0.62, -2.95*0.55], 'metal', [Math.PI/2,0,0]),
            cyl(0.028, 0.028, 0.08, 6, [ 0.4, 0.78*0.62, -2.95*0.55], 'metal', [Math.PI/2,0,0]),
            cyl(0.028, 0.028, 0.08, 6, [-0.4, 0.78*0.30, -2.95*0.62], 'metal', [Math.PI/2,0,0]),
            cyl(0.028, 0.028, 0.08, 6, [ 0.4, 0.78*0.30, -2.95*0.62], 'metal', [Math.PI/2,0,0]),
            // люк сверху
            cyl(0.30, 0.34, 0.08, 14, [0, 0.78*0.94, 0.05], 'metal'),
            // антенна
            cyl(0.025, 0.025, 0.85, 6, [0.4, 0.78*1.30, 0.4], 'metal'),
            sph(0.06, 6, 6, [0.4, 0.78*1.74, 0.4], 'lampRed'),
        ]
    },

    {
        id: 'hull_dictator', kind: 'hull', name: 'Диктатор М0', shortId: 'dictator',
        tier: 'M0', price: 1200,
        stats: { hp: 220, speed: 9, rot: 1.4 },
        scale: { w: 2.15, h: 0.92, l: 3.50 },
        tracks: { width: 0.32, wheelRadius: 0.20, wheelCount: 6 },
        desc: 'Командирский корпус. Высокая броня, мощная огневая база. Антенна-радиомаяк для связи с союзниками.',
        parts: [
            // основание
            box([2.15*0.90, 0.92*0.16, 3.50*0.96], [0, 0.92*0.10, 0], 'body'),
            // главный корпус
            box([2.15*0.74, 0.92*0.66, 3.50*0.84], [0, 0.92*0.54, 0.03], 'body'),
            // лобовая бронеплита
            box([2.15*0.74, 0.92*0.62, 0.12], [0, 0.92*0.54, -3.50*0.435], 'metalDark'),
            // болты на лобовухе
            cyl(0.032, 0.032, 0.10, 6, [-0.6, 0.92*0.78, -3.50*0.51], 'lightMetal', [Math.PI/2,0,0]),
            cyl(0.032, 0.032, 0.10, 6, [ 0.6, 0.92*0.78, -3.50*0.51], 'lightMetal', [Math.PI/2,0,0]),
            cyl(0.032, 0.032, 0.10, 6, [-0.6, 0.92*0.30, -3.50*0.51], 'lightMetal', [Math.PI/2,0,0]),
            cyl(0.032, 0.032, 0.10, 6, [ 0.6, 0.92*0.30, -3.50*0.51], 'lightMetal', [Math.PI/2,0,0]),
            // верхняя плоская крыша
            box([2.15*0.72, 0.08, 3.50*0.80], [0, 0.92*0.90, 0.03], 'darkPanel'),
            // боковые накладки
            box([0.12, 0.92*0.66, 3.50*0.70], [-2.15*0.40, 0.92*0.54, 0.03], 'metal'),
            box([0.12, 0.92*0.66, 3.50*0.70], [ 2.15*0.40, 0.92*0.54, 0.03], 'metal'),
            // боковые жалюзи (3 на каждой стороне)
            ...[-0.25, 0, 0.25].flatMap(zf => [
                box([0.05, 0.92*0.30, 0.18], [-2.15*0.42, 0.92*0.45, 3.50*zf], 'shadow'),
                box([0.05, 0.92*0.30, 0.18], [ 2.15*0.42, 0.92*0.45, 3.50*zf], 'shadow'),
            ]),
            // антенна-радиомаяк
            cyl(0.04, 0.04, 1.20, 6, [0.6, 0.92*1.50, -0.4], 'metal'),
            sph(0.10, 8, 8, [0.6, 0.92*2.16, -0.4], 'lampBlue'),
            // вторая антенна
            cyl(0.03, 0.03, 0.85, 6, [-0.7, 0.92*1.30, 0.5], 'metal'),
            sph(0.08, 8, 8, [-0.7, 0.92*1.78, 0.5], 'lampGreen'),
            // фары
            box([0.22, 0.12, 0.06], [-2.15*0.20, 0.92*0.40, -3.50*0.51], 'lampYellow'),
            box([0.22, 0.12, 0.06], [ 2.15*0.20, 0.92*0.40, -3.50*0.51], 'lampYellow'),
            // выхлопы (4 трубы — командирские)
            cyl(0.07, 0.09, 0.40, 8, [-2.15*0.22, 0.92*0.74, 3.50*0.51], 'darkPanel', [Math.PI/2,0,0]),
            cyl(0.07, 0.09, 0.40, 8, [-2.15*0.08, 0.92*0.74, 3.50*0.51], 'darkPanel', [Math.PI/2,0,0]),
            cyl(0.07, 0.09, 0.40, 8, [ 2.15*0.08, 0.92*0.74, 3.50*0.51], 'darkPanel', [Math.PI/2,0,0]),
            cyl(0.07, 0.09, 0.40, 8, [ 2.15*0.22, 0.92*0.74, 3.50*0.51], 'darkPanel', [Math.PI/2,0,0]),
            // люк-крышка
            cyl(0.38, 0.42, 0.10, 16, [0, 0.92*0.94, 0.10], 'metal'),
            cyl(0.20, 0.20, 0.04, 12, [0, 0.92*1.00, 0.10], 'lightMetal'),
        ]
    },
];

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  ПУШКИ (guns)                                                             ║
// ╚══════════════════════════════════════════════════════════════════════════╝

const guns = [
    // ── СУЩЕСТВУЮЩИЕ — procedural ──
    {
        id: 'gun_smoky', kind: 'gun', name: 'Смоки М0', shortId: 'smoky',
        tier: 'M0', price: 0,
        stats: { dmg: 35, reload: 1.5, rotSpeed: 1.5, range: 250, critChance: 0.25, critMult: 2.5 },
        type: 'hitscan', input: 'press', autofire: true,
        desc: 'Классическая пушка среднего калибра. Hitscan. 25% шанс крита (2.5× урон).',
        procedural: 'smoky',
    },
    {
        id: 'gun_twins', kind: 'gun', name: 'Твинс М0', shortId: 'twins',
        tier: 'M0', price: 150,
        stats: { dmg: 12, reload: 0.3, rotSpeed: 2.0, range: 140, projSpeed: 80 },
        type: 'projectile', input: 'hold', autofire: true,
        desc: 'Два плазменных орудия. Снаряды летят по дуге. Идеал для ближнего боя.',
        procedural: 'twins',
    },
    {
        id: 'gun_railgun', kind: 'gun', name: 'Рельса М0', shortId: 'railgun',
        tier: 'M0', price: 800,
        stats: { dmg: 100, reload: 5.0, rotSpeed: 0.8, range: 350, charge: 1.1, pierce: true },
        type: 'hitscan', input: 'charge', autofire: false, recoil: -3.5,
        desc: 'Электромагнитная пушка. 1.1 сек зарядки. Пробивает насквозь.',
        procedural: 'railgun',
    },
    {
        id: 'gun_thunder', kind: 'gun', name: 'Гром М0', shortId: 'thunder',
        tier: 'M0', price: 1000,
        stats: { dmg: 60, reload: 2.8, rotSpeed: 1.0, range: 220, splash: 12 },
        type: 'hitscan', input: 'press', autofire: true,
        desc: 'Фугасная пушка. Взрыв наносит урон в радиусе 12 единиц.',
        procedural: 'thunder',
    },
    {
        id: 'gun_freeze', kind: 'gun', name: 'Фриз М0', shortId: 'freeze',
        tier: 'M0', price: 600,
        stats: { dmg: 10, reload: 0.08, rotSpeed: 1.8, range: 25, energyMax: 5.0, energyRegen: 1.8, energyDrain: 1.0, slowAmount: 0.45 },
        type: 'cone', input: 'hold', autofire: false,
        desc: 'Криогенная пушка-луч. Замораживает противника, снижая скорость на 60%.',
        procedural: 'freeze',
    },
    {
        id: 'gun_isida', kind: 'gun', name: 'Изида М0', shortId: 'isida',
        tier: 'M0', price: 700,
        stats: { dmg: 18, reload: 0.1, rotSpeed: 2.5, range: 25, energyMax: 4.0, energyRegen: 2.2, energyDrain: 1.0, vampire: 0.5 },
        type: 'cone', input: 'hold', autofire: false,
        desc: 'Наноботы. Электрический луч лечит союзников, крадёт ХП у врагов (50% вампиризм).',
        procedural: 'isida',
    },

    // ── НОВЫЕ ДЕКЛАРАТИВНЫЕ ПУШКИ ──
    {
        id: 'gun_ricochet', kind: 'gun', name: 'Рикошет М0', shortId: 'ricochet',
        tier: 'M0', price: 900,
        stats: { dmg: 25, reload: 0.7, rotSpeed: 1.7, range: 180, projSpeed: 100, bounce: 3 },
        type: 'projectile', input: 'press', autofire: true,
        desc: 'Кинетическая пушка. Снаряд отскакивает от стен (до 3 раз). Тактическое оружие.',
        parts: [
            // основа башни (плоская)
            box([1.0, 0.10, 0.95], [0, 0.08, 0], 'metal'),
            // главный корпус
            box([0.98, 0.40, 0.88], [0, 0.28, 0], 'body'),
            // фронтальная плита
            box([0.98, 0.36, 0.10], [0, 0.28, -0.49], 'metalDark'),
            // верхняя крышка
            box([0.92, 0.06, 0.82], [0, 0.51, 0], 'darkPanel'),
            // боковые рёбра жёсткости
            box([0.05, 0.36, 0.78], [-0.50, 0.30, 0], 'metal'),
            box([0.05, 0.36, 0.78], [ 0.50, 0.30, 0], 'metal'),
            // маска ствола
            box([0.40, 0.36, 0.20], [0, 0.30, -0.55], 'metal'),
            // ствол — короткий мощный
            cyl(0.13, 0.15, 0.6, 12, [0, 0.30, -0.85], 'darkPanel', [Math.PI/2,0,0]),
            cyl(0.10, 0.13, 0.7, 12, [0, 0.30, -1.50], 'darkPanel', [Math.PI/2,0,0]),
            // дульный тормоз (4 щели сделаем дальше)
            cyl(0.18, 0.16, 0.32, 12, [0, 0.30, -1.92], 'metal', [Math.PI/2,0,0]),
            // тормоз — щели
            box([0.32, 0.08, 0.05], [0, 0.30, -1.92], 'shadow'),
            box([0.08, 0.32, 0.05], [0, 0.30, -1.92], 'shadow'),
            // дульный срез
            cyl(0.09, 0.10, 0.08, 10, [0, 0.30, -2.08], 'darkPanel', [Math.PI/2,0,0]),
            // эмблема рикошета (треугольник)
            box([0.18, 0.18, 0.04], [0, 0.45, -0.48], 'emissiveBlue'),
            // антенны-целеуказатели (2 шт)
            cyl(0.018, 0.018, 0.40, 6, [-0.30, 0.66, 0.10], 'metal'),
            cyl(0.018, 0.018, 0.40, 6, [ 0.30, 0.66, 0.10], 'metal'),
            sph(0.04, 6, 6, [-0.30, 0.86, 0.10], 'emissiveYellow'),
            sph(0.04, 6, 6, [ 0.30, 0.86, 0.10], 'emissiveYellow'),
        ],
        muzzleOffset: [0, 0.30, -2.15],
    },

    {
        id: 'gun_shaft', kind: 'gun', name: 'Шафт М0', shortId: 'shaft',
        tier: 'M0', price: 1500,
        stats: { dmg: 80, reload: 3.5, rotSpeed: 0.7, range: 400, charge: 0.9, sniper: true },
        type: 'hitscan', input: 'charge', autofire: false, recoil: -2.5,
        desc: 'Снайперская винтовка. Длинный точный ствол, режим прицела. Высокий урон с дальней дистанции.',
        parts: [
            // основа башни — узкая длинная (снайперская)
            box([0.9, 0.10, 1.0], [0, 0.08, 0], 'metal'),
            // главный корпус — компактный
            box([0.85, 0.36, 0.95], [0, 0.26, 0], 'body'),
            // верхняя крышка
            box([0.80, 0.06, 0.90], [0, 0.47, 0], 'darkPanel'),
            // оптический прицел — длинный цилиндр сверху
            cyl(0.10, 0.10, 0.85, 12, [0, 0.62, -0.10], 'darkPanel', [Math.PI/2,0,0]),
            // линза прицела
            cyl(0.11, 0.11, 0.04, 12, [0, 0.62, -0.53], 'emissiveBlue', [Math.PI/2,0,0]),
            // окуляр
            cyl(0.07, 0.09, 0.10, 12, [0, 0.62, 0.36], 'metal', [Math.PI/2,0,0]),
            // крепление прицела
            box([0.10, 0.10, 0.10], [0, 0.55, -0.30], 'metal'),
            box([0.10, 0.10, 0.10], [0, 0.55, 0.20], 'metal'),
            // маска
            box([0.40, 0.34, 0.18], [0, 0.28, -0.53], 'metal'),
            // ствол — очень длинный, тонкий (снайпер!)
            cyl(0.075, 0.085, 0.7, 12, [0, 0.28, -0.92], 'darkPanel', [Math.PI/2,0,0]),
            cyl(0.065, 0.075, 0.9, 12, [0, 0.28, -1.72], 'darkPanel', [Math.PI/2,0,0]),
            cyl(0.058, 0.065, 0.8, 12, [0, 0.28, -2.62], 'darkPanel', [Math.PI/2,0,0]),
            // кольца усиления (4 шт по стволу)
            cyl(0.10, 0.10, 0.08, 12, [0, 0.28, -1.10], 'metal', [Math.PI/2,0,0]),
            cyl(0.095, 0.095, 0.08, 12, [0, 0.28, -1.65], 'metal', [Math.PI/2,0,0]),
            cyl(0.085, 0.085, 0.08, 12, [0, 0.28, -2.20], 'metal', [Math.PI/2,0,0]),
            cyl(0.075, 0.075, 0.08, 12, [0, 0.28, -2.85], 'metal', [Math.PI/2,0,0]),
            // дульный тормоз
            cyl(0.10, 0.085, 0.25, 12, [0, 0.28, -3.15], 'metal', [Math.PI/2,0,0]),
            // дульный срез
            cyl(0.052, 0.062, 0.05, 10, [0, 0.28, -3.30], 'darkPanel', [Math.PI/2,0,0]),
            // боковые ручки
            box([0.04, 0.16, 0.15], [-0.42, 0.22, 0.30], 'darkPanel'),
            box([0.04, 0.16, 0.15], [ 0.42, 0.22, 0.30], 'darkPanel'),
        ],
        muzzleOffset: [0, 0.28, -3.35],
    },
];

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  КАРТЫ (maps)                                                             ║
// ╚══════════════════════════════════════════════════════════════════════════╝

const maps = [
    // ── СУЩЕСТВУЮЩИЕ ──
    {
        id: 'silence', name: 'Тишина',
        modeHint: ['DM','TDM','CTF','CP'], thumb: '#5e7240',
        sky: '#384450', fog: { type: 'exp2', color: '#3d4a55', density: 0.0042 },
        ground: { texture: 'grass', tint: '#3a4a28' },
        size: 600, spawnRadius: 80,
        desc: 'Заброшенная промышленная зона на закате. Бочки, контейнеры, заброшенные здания.',
        procedural: 'silence',
    },
    {
        id: 'sandbox', name: 'Песочница',
        modeHint: ['DM','TDM','CTF','CP'], thumb: '#c4a55a',
        sky: '#b8cce0', fog: { type: 'exp2', color: '#c0ccda', density: 0.0028 },
        ground: { texture: 'sand', tint: '#c4a55a' },
        size: 600, spawnRadius: 90,
        desc: 'Песчаная арена. Контейнеры, ящики, нефтяные вышки. Открытое пространство для PvP.',
        procedural: 'sandbox',
    },

    // ── НОВЫЕ КАРТЫ ──
    {
        id: 'kungur', name: 'Кунгур',
        modeHint: ['DM','TDM','CP'], thumb: '#8a6a40',
        sky: '#c2a878', fog: { type: 'exp2', color: '#c2a878', density: 0.0034 },
        ground: { texture: 'desert', tint: '#a07840' },
        size: 600, spawnRadius: 110,
        desc: 'Пустынный каньон Кунгурской степи. Высокие скалы, обломки техники, ущелья.',
        lights: [
            { type: 'ambient',     color: '#fff5e0', intensity: 0.55 },
            { type: 'directional', color: '#fff0a0', intensity: 1.10, pos: [120, 200, 80] },
            { type: 'directional', color: '#ffaa66', intensity: 0.30, pos: [-80, 60, -100] },
        ],
        // Пропсы по координатам (генератор расставит)
        props: [
            // Каньонные стены (длинные блоки скал по периметру)
            ...[-180,-90, 0, 90, 180].flatMap(x => [
                { type: 'rock_big', pos: [x, 0,  220], rot: Math.random()*Math.PI },
                { type: 'rock_big', pos: [x, 0, -220], rot: Math.random()*Math.PI },
            ]),
            ...[-180,-90, 0, 90, 180].flatMap(z => [
                { type: 'rock_big', pos: [ 220, 0, z], rot: Math.random()*Math.PI },
                { type: 'rock_big', pos: [-220, 0, z], rot: Math.random()*Math.PI },
            ]),
            // Центральная скала-обелиск
            { type: 'rock_pillar', pos: [  0, 0, 0],  scale: 1.4 },
            { type: 'rock_pillar', pos: [-60, 0, 40], scale: 1.0 },
            { type: 'rock_pillar', pos: [ 70, 0,-50], scale: 1.1 },
            { type: 'rock_pillar', pos: [-50, 0,-90], scale: 0.9 },
            { type: 'rock_pillar', pos: [ 80, 0, 80], scale: 1.2 },
            // Каменные глыбы (укрытия)
            { type: 'rock_med', pos: [ 30, 0, 20],  rot: 0.7 },
            { type: 'rock_med', pos: [-30, 0, 30],  rot: 1.3 },
            { type: 'rock_med', pos: [ 50, 0,-30],  rot: 2.1 },
            { type: 'rock_med', pos: [-70, 0, 60],  rot: 0.4 },
            { type: 'rock_med', pos: [ 90, 0,-10],  rot: 1.8 },
            { type: 'rock_med', pos: [-90, 0,-30],  rot: 2.6 },
            { type: 'rock_med', pos: [110, 0, 50],  rot: 0.9 },
            { type: 'rock_med', pos: [-110, 0,-50], rot: 1.6 },
            // Кактусы
            ...Array.from({length: 18}, (_,i) => ({
                type: 'cactus',
                pos: [(Math.sin(i*1.7)*150), 0, (Math.cos(i*2.3)*150)],
                scale: 0.7 + Math.random()*0.6,
            })),
            // Бочки (обломки)
            { type: 'barrel_rust', pos: [40, 0, 10], rot: 0.3 },
            { type: 'barrel_rust', pos: [-20, 0, 50] },
            { type: 'barrel_rust', pos: [60, 0,-60] },
            { type: 'barrel_rust', pos: [-80, 0, 90] },
            { type: 'barrel_rust', pos: [100, 0,-80] },
            // Обломки техники (контейнеры)
            { type: 'container_rust', pos: [-130, 0,  20], rot: 0.4 },
            { type: 'container_rust', pos: [ 120, 0, -80], rot: 1.1 },
            { type: 'container_rust', pos: [-60,  0, 130], rot: 2.0 },
        ],
        spawns: [
            { x: -160, y: 4, z: -160 }, { x: 160, y: 4,  z: 160 },
            { x:  160, y: 4, z: -160 }, { x: -160, y: 4, z: 160 },
            { x:    0, y: 4, z: -160 }, { x:    0, y: 4, z: 160 },
            { x:  160, y: 4,  z:   0 }, { x: -160, y: 4, z:   0 },
        ],
    },

    {
        id: 'polygon', name: 'Полигон',
        modeHint: ['DM','TDM','CTF','CP'], thumb: '#6a6e54',
        sky: '#9aa4b0', fog: { type: 'exp2', color: '#a5adb8', density: 0.0030 },
        ground: { texture: 'asphalt', tint: '#404040' },
        size: 600, spawnRadius: 100,
        desc: 'Военный полигон. Бетонные бункеры, мишени, наблюдательные вышки. Симметричная карта для TDM/CTF.',
        lights: [
            { type: 'ambient',     color: '#ffffff', intensity: 0.65 },
            { type: 'directional', color: '#ffffe8', intensity: 0.95, pos: [80, 180, 60] },
            { type: 'directional', color: '#88aacc', intensity: 0.25, pos: [-60, 80,-80] },
        ],
        props: [
            // Центральная стена-разделитель с проходами
            { type: 'wall_concrete', pos: [-60, 0, 0], size: [4, 6, 20] },
            { type: 'wall_concrete', pos: [ 60, 0, 0], size: [4, 6, 20] },
            { type: 'wall_concrete', pos: [  0, 0,-60], size: [20, 6, 4] },
            { type: 'wall_concrete', pos: [  0, 0, 60], size: [20, 6, 4] },
            // 4 угловых бункера
            { type: 'bunker', pos: [-100, 0,-100] },
            { type: 'bunker', pos: [ 100, 0,-100] },
            { type: 'bunker', pos: [-100, 0, 100] },
            { type: 'bunker', pos: [ 100, 0, 100] },
            // 4 наблюдательные вышки
            { type: 'tower_obs', pos: [-150, 0,    0] },
            { type: 'tower_obs', pos: [ 150, 0,    0] },
            { type: 'tower_obs', pos: [   0, 0, -150] },
            { type: 'tower_obs', pos: [   0, 0,  150] },
            // Мишени-щиты для упражнений
            { type: 'target',  pos: [-40, 0, 30],  rot: 0 },
            { type: 'target',  pos: [-40, 0, 50],  rot: 0 },
            { type: 'target',  pos: [-40, 0, 70],  rot: 0 },
            { type: 'target',  pos: [ 40, 0, 30],  rot: Math.PI },
            { type: 'target',  pos: [ 40, 0, 50],  rot: Math.PI },
            { type: 'target',  pos: [ 40, 0, 70],  rot: Math.PI },
            // Колючая проволока + бочки
            { type: 'barrel_green', pos: [-30, 0, 0]  },
            { type: 'barrel_green', pos: [ 30, 0, 0]  },
            { type: 'barrel_green', pos: [-15, 0,-15] },
            { type: 'barrel_green', pos: [ 15, 0, 15] },
            // Контейнеры (стены укрытий)
            { type: 'container_olive', pos: [-80, 0, 0],  rot: 0.0 },
            { type: 'container_olive', pos: [ 80, 0, 0],  rot: 0.0 },
            { type: 'container_olive', pos: [  0, 0,-80], rot: Math.PI/2 },
            { type: 'container_olive', pos: [  0, 0, 80], rot: Math.PI/2 },
            // Прожекторы по периметру
            { type: 'searchlight', pos: [-180, 0,-180], rot: 0.8 },
            { type: 'searchlight', pos: [ 180, 0,-180], rot:-0.8 },
            { type: 'searchlight', pos: [-180, 0, 180], rot: 2.4 },
            { type: 'searchlight', pos: [ 180, 0, 180], rot:-2.4 },
        ],
        spawns: [
            { x: -150, y: 1, z: -150 }, { x: 150, y: 1,  z: 150 },
            { x:  150, y: 1, z: -150 }, { x: -150, y: 1, z: 150 },
            { x:    0, y: 1, z: -150 }, { x:    0, y: 1, z: 150 },
            { x:  150, y: 1,    z: 0 }, { x: -150, y: 1, z:   0 },
        ],
    },

    {
        id: 'island', name: 'Остров',
        modeHint: ['DM','TDM','CTF'], thumb: '#3aa07a',
        sky: '#5ab8ee', fog: { type: 'exp2', color: '#8acce8', density: 0.0020 },
        ground: { texture: 'sand', tint: '#e8d088' },
        size: 600, spawnRadius: 120,
        desc: 'Тропический остров. Бирюзовая вода вокруг, пальмы, песчаные дюны. Открытая карта для манёвров.',
        lights: [
            { type: 'ambient',     color: '#fffcde', intensity: 0.75 },
            { type: 'directional', color: '#fffacf', intensity: 1.10, pos: [60, 200, 90] },
            { type: 'directional', color: '#7adcff', intensity: 0.30, pos: [-100, 60, -50] },
        ],
        props: [
            // Вода вокруг острова (4 больших плоских блока)
            { type: 'water', pos: [-260, 0,   0], size: [120, 0.5, 600] },
            { type: 'water', pos: [ 260, 0,   0], size: [120, 0.5, 600] },
            { type: 'water', pos: [   0, 0,-260], size: [400, 0.5, 120] },
            { type: 'water', pos: [   0, 0, 260], size: [400, 0.5, 120] },
            // Песчаные дюны в центре (для рельефа)
            { type: 'dune', pos: [-60, 0,-20], scale: 1.6 },
            { type: 'dune', pos: [ 60, 0, 30], scale: 1.4 },
            { type: 'dune', pos: [  0, 0, 80], scale: 1.2 },
            { type: 'dune', pos: [-80, 0, 60], scale: 1.0 },
            { type: 'dune', pos: [ 80, 0,-70], scale: 1.3 },
            // Пальмы (раскиданы по острову)
            ...Array.from({length: 24}, (_,i) => {
                const angle = (i / 24) * Math.PI * 2;
                const r = 60 + Math.sin(i*3.7) * 80;
                return {
                    type: 'palm',
                    pos: [Math.cos(angle)*r, 0, Math.sin(angle)*r],
                    scale: 0.85 + Math.random()*0.4,
                };
            }),
            // Бревенчатые брусья (укрытия)
            { type: 'log_pile', pos: [-40, 0, 0], rot: 0.4 },
            { type: 'log_pile', pos: [ 40, 0, 0], rot: 1.2 },
            { type: 'log_pile', pos: [  0, 0,-40], rot: 0.9 },
            { type: 'log_pile', pos: [  0, 0, 40], rot: 1.8 },
            // Маяк (для ориентира)
            { type: 'lighthouse', pos: [-180, 0, 0] },
            // Заброшенная лодка
            { type: 'boat_wreck', pos: [150, 0, 150], rot: 0.7 },
            { type: 'boat_wreck', pos: [-150, 0,-150], rot: 2.4 },
            // Бочки на берегу
            { type: 'barrel_wood', pos: [-30, 0,-60] },
            { type: 'barrel_wood', pos: [ 30, 0, 70] },
            { type: 'barrel_wood', pos: [100, 0,-40] },
            { type: 'barrel_wood', pos: [-100, 0, 40] },
            // Камни прибрежные
            { type: 'rock_med', pos: [180, 0, -100], rot: 0.3 },
            { type: 'rock_med', pos: [-180, 0, 100], rot: 1.6 },
            { type: 'rock_med', pos: [100, 0, 180], rot: 2.0 },
        ],
        spawns: [
            { x: -150, y: 1, z: -150 }, { x: 150, y: 1,  z: 150 },
            { x:  150, y: 1, z: -150 }, { x: -150, y: 1, z: 150 },
            { x:   80, y: 1,  z:    0 }, { x: -80, y: 1, z:    0 },
            { x:    0, y: 1,  z:   80 }, { x:   0, y: 1, z:  -80 },
        ],
    },
];

// ────────────────────────────────────────────────────────────────────────────
// ЗАПИСЬ ФАЙЛОВ
// ────────────────────────────────────────────────────────────────────────────
console.log('\n🛠  Генерация ассетов TANKI CLASSIC\n');

console.log('▸ Корпуса (' + hulls.length + '):');
for (const h of hulls) {
    h.schema = 'tanki-classic.hull/1';
    writeJSON(path.join(MODELS_DIR, h.id + '.json'), h);
}

console.log('\n▸ Пушки (' + guns.length + '):');
for (const g of guns) {
    g.schema = 'tanki-classic.gun/1';
    writeJSON(path.join(MODELS_DIR, g.id + '.json'), g);
}

console.log('\n▸ Карты (' + maps.length + '):');
for (const m of maps) {
    m.schema = 'tanki-classic.map/1';
    writeJSON(path.join(MAPS_DIR, m.id + '.json'), m);
}

// Сводный манифест — список всех ассетов
const manifest = {
    schema: 'tanki-classic.manifest/1',
    version: 1,
    generatedAt: new Date().toISOString(),
    hulls:  hulls.map(h => ({ id: h.id, shortId: h.shortId, name: h.name, file: 'models/' + h.id + '.json' })),
    guns:   guns.map(g  => ({ id: g.id,  shortId: g.shortId, name: g.name, file: 'models/' + g.id + '.json' })),
    maps:   maps.map(m  => ({ id: m.id,                       name: m.name, file: 'maps/'   + m.id + '.json' })),
};
writeJSON(path.join(ROOT, 'public', 'assets', 'manifest.json'), manifest);

console.log('\n✅  Готово!');
console.log('   Файлов: ' + (hulls.length + guns.length + maps.length + 1));
console.log('   Пути:');
console.log('     models/  → ' + MODELS_DIR);
console.log('     maps/    → ' + MAPS_DIR);
