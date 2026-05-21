/* ==========================================================================
 * TANKI CLASSIC — ASSETS LOADER
 *
 *  • Загружает JSON-описания корпусов/пушек/карт из /assets/
 *  • Кэширует результат (одна загрузка на сессию)
 *  • Собирает THREE.Group из декларативных primitive parts
 *  • Поддерживает procedural-маркеры — делегирует существующий код в game.js
 *
 *  Глобально экспортирует:
 *      window.Assets = {
 *          manifest,                     // загруженный manifest.json
 *          loadHull(id),                 // → Promise<spec>
 *          loadGun(id),                  // → Promise<spec>
 *          loadMap(id),                  // → Promise<spec>
 *          buildModelGroup(spec, opts),  // → THREE.Group (только для parts[])
 *          buildMapFromSpec(spec, env),  // → расставляет props (только декларативные)
 *          init()                        // → Promise<void>  (грузит manifest)
 *      };
 * ========================================================================== */
'use strict';

window.Assets = (function () {

    // ── КЭШ ─────────────────────────────────────────────────────────────────
    const cache   = { hulls: {}, guns: {}, maps: {} };
    let   manifest = null;

    // ── СЕТЕВОЙ FETCH JSON ─────────────────────────────────────────────────
    async function fetchJSON(url) {
        const r = await fetch(url, { cache: 'no-cache' });
        if (!r.ok) throw new Error('[Assets] HTTP ' + r.status + ' для ' + url);
        return r.json();
    }

    // ── ИНИЦИАЛИЗАЦИЯ — ГРУЗИМ MANIFEST + ВСЕ JSON ─────────────────────────
    async function init() {
        if (manifest) return manifest;
        try {
            manifest = await fetchJSON('/assets/manifest.json');
        } catch (e) {
            console.warn('[Assets] manifest.json недоступен — JSON-загрузка отключена');
            manifest = { hulls: [], guns: [], maps: [] };
            return manifest;
        }

        // Предзагрузка всех корпусов/пушек/карт (мелкие JSON, быстро)
        const all = [
            ...manifest.hulls.map(x => ({ kind: 'hulls', file: x.file, id: x.shortId || x.id })),
            ...manifest.guns .map(x => ({ kind: 'guns',  file: x.file, id: x.shortId || x.id })),
            ...manifest.maps .map(x => ({ kind: 'maps',  file: x.file, id: x.id })),
        ];
        const results = await Promise.allSettled(
            all.map(a => fetchJSON('/assets/' + a.file).then(j => ({ ...a, json: j })))
        );
        for (const r of results) {
            if (r.status === 'fulfilled' && r.value) {
                cache[r.value.kind][r.value.id] = r.value.json;
            } else if (r.status === 'rejected') {
                console.warn('[Assets] не удалось загрузить:', r.reason && r.reason.message);
            }
        }
        console.log('[Assets] загружено:',
            Object.keys(cache.hulls).length, 'корпусов,',
            Object.keys(cache.guns).length, 'пушек,',
            Object.keys(cache.maps).length, 'карт');
        return manifest;
    }

    // ── ДОСТУП К SPEC ──────────────────────────────────────────────────────
    function getHull(id) { return cache.hulls[id] || null; }
    function getGun (id) { return cache.guns [id] || null; }
    function getMap (id) { return cache.maps [id] || null; }

    // ── ПОСТРОИТЕЛЬ ГРУППЫ ИЗ PARTS[] ──────────────────────────────────────
    // Палитра материалов (общие для всех JSON-моделей)
    function makeMaterials(paintHex) {
        const camo = (typeof makeCamoTexture === 'function')
            ? makeCamoTexture('#' + paintHex.toString(16).padStart(6, '0'))
            : null;

        const matBody = camo
            ? new THREE.MeshLambertMaterial({ map: camo })
            : new THREE.MeshLambertMaterial({ color: paintHex });

        return {
            body:           matBody,
            metal:          new THREE.MeshLambertMaterial({ color: 0x4a4a4a }),
            metalDark:      new THREE.MeshLambertMaterial({ color: 0x2a2a2a }),
            lightMetal:     new THREE.MeshLambertMaterial({ color: 0x787878 }),
            darkPanel:      new THREE.MeshLambertMaterial({ color: 0x1e1e1e }),
            shadow:         new THREE.MeshBasicMaterial  ({ color: 0x080808 }),

            lampWhite:      new THREE.MeshBasicMaterial  ({ color: 0xfff5cc }),
            lampYellow:     new THREE.MeshBasicMaterial  ({ color: 0xffd866 }),
            lampRed:        new THREE.MeshBasicMaterial  ({ color: 0xff3333 }),
            lampBlue:       new THREE.MeshBasicMaterial  ({ color: 0x4488ff }),
            lampGreen:      new THREE.MeshBasicMaterial  ({ color: 0x6cce00 }),

            emissiveBlue:   new THREE.MeshLambertMaterial({ color: 0x0088ff, emissive: 0x0088ff, emissiveIntensity: 0.7 }),
            emissiveYellow: new THREE.MeshLambertMaterial({ color: 0xffcc44, emissive: 0xffcc44, emissiveIntensity: 0.6 }),
            emissiveRed:    new THREE.MeshLambertMaterial({ color: 0xff3322, emissive: 0xff3322, emissiveIntensity: 0.6 }),
            emissiveGreen:  new THREE.MeshLambertMaterial({ color: 0x33ff66, emissive: 0x33ff66, emissiveIntensity: 0.6 }),
        };
    }

    function applyPart(group, part, mats) {
        const matKey = part.mat || 'body';
        let mat = mats[matKey] || mats.body;
        // polygonOffset для накладок (чтобы не мерцало)
        if (part.overlay) {
            mat = mat.clone();
            mat.polygonOffset = true;
            mat.polygonOffsetFactor = -1;
            mat.polygonOffsetUnits  = -2;
        }
        let mesh = null;
        switch (part.shape) {
            case 'box': {
                const [w,h,l] = part.size;
                mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
                break;
            }
            case 'cyl': {
                mesh = new THREE.Mesh(
                    new THREE.CylinderGeometry(part.rt, part.rb, part.h, part.seg || 12),
                    mat
                );
                break;
            }
            case 'sph': {
                mesh = new THREE.Mesh(
                    new THREE.SphereGeometry(part.r, part.segW || 12, part.segH || 8),
                    mat
                );
                break;
            }
            case 'torus': {
                mesh = new THREE.Mesh(
                    new THREE.TorusGeometry(part.r, part.tube, part.segR || 8, part.segT || 24),
                    mat
                );
                break;
            }
            default:
                console.warn('[Assets] неизвестная форма:', part.shape);
                return;
        }
        if (part.pos) mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
        if (part.rot) {
            mesh.rotation.set(part.rot[0] || 0, part.rot[1] || 0, part.rot[2] || 0);
        }
        if (part.scale) {
            if (Array.isArray(part.scale)) mesh.scale.set(part.scale[0], part.scale[1], part.scale[2]);
            else mesh.scale.setScalar(part.scale);
        }
        group.add(mesh);
    }

    /** Собирает THREE.Group из декларативного parts[] */
    function buildModelGroup(spec, opts) {
        opts = opts || {};
        const paintHex = (typeof opts.paint === 'number') ? opts.paint : 0x4ca800;
        const mats     = makeMaterials(paintHex);
        const g        = new THREE.Group();
        if (!spec || !Array.isArray(spec.parts)) return g;
        for (const part of spec.parts) applyPart(g, part, mats);
        // Для пушек — позиция «дула» (для muzzle flash и т.д.)
        if (spec.muzzleOffset) {
            const mp = new THREE.Object3D();
            mp.position.fromArray(spec.muzzleOffset);
            mp.name = 'muzzlePoint';
            g.add(mp);
        }
        return g;
    }

    // ── ПОСТРОИТЕЛЬ КАРТЫ ─────────────────────────────────────────────────
    /**
     * Стандартные конструкторы пропсов карты.
     * Каждый возвращает THREE.Group (или Mesh), уже спозиционированный.
     */
    const propFactories = {
        rock_big(p) {
            const mat = new THREE.MeshLambertMaterial({ color: 0x9a8060 });
            const g = new THREE.Group();
            const main = new THREE.Mesh(new THREE.DodecahedronGeometry(8 + Math.random()*4, 0), mat);
            main.position.y = 5 + Math.random()*2;
            main.rotation.set(Math.random(), p.rot || 0, Math.random()*0.4);
            main.scale.set(1.2, 0.8 + Math.random()*0.6, 1.0);
            g.add(main);
            // Маленькие камни вокруг
            for (let i = 0; i < 3; i++) {
                const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + Math.random()*1.5, 0),
                    new THREE.MeshLambertMaterial({ color: 0x80684c }));
                rk.position.set((Math.random()-0.5)*8, 1, (Math.random()-0.5)*8);
                rk.rotation.set(Math.random(), Math.random(), Math.random());
                g.add(rk);
            }
            g.position.fromArray(p.pos);
            return g;
        },
        rock_pillar(p) {
            const g = new THREE.Group();
            const scale = p.scale || 1.0;
            const mat = new THREE.MeshLambertMaterial({ color: 0x8a7660 });
            const matLight = new THREE.MeshLambertMaterial({ color: 0x9a866c });
            // Базовая массивная колонна
            const main = new THREE.Mesh(new THREE.CylinderGeometry(5*scale, 6*scale, 22*scale, 6), mat);
            main.position.y = 11*scale;
            g.add(main);
            // Верхняя «шляпа»
            const top = new THREE.Mesh(new THREE.CylinderGeometry(4.5*scale, 5.2*scale, 4*scale, 6), matLight);
            top.position.y = (22 + 2)*scale;
            g.add(top);
            // Поясок
            const belt = new THREE.Mesh(new THREE.CylinderGeometry(5.8*scale, 5.8*scale, 1*scale, 6), matLight);
            belt.position.y = 12*scale;
            g.add(belt);
            g.position.fromArray(p.pos);
            return g;
        },
        rock_med(p) {
            const mat = new THREE.MeshLambertMaterial({ color: 0x807060 });
            const m = new THREE.Mesh(new THREE.DodecahedronGeometry(3.5, 0), mat);
            m.position.set(p.pos[0], 2, p.pos[2]);
            m.rotation.set(Math.random()*0.4, p.rot || 0, Math.random()*0.4);
            m.scale.set(1.2, 1.0, 1.2);
            return m;
        },
        cactus(p) {
            const g = new THREE.Group();
            const mat = new THREE.MeshLambertMaterial({ color: 0x3a6020 });
            const main = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 4, 8), mat);
            main.position.y = 2;
            g.add(main);
            // Боковая ветвь L
            const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 1.6, 8), mat);
            armL.position.set(-0.55, 2.3, 0); armL.rotation.z = Math.PI/2.4;
            g.add(armL);
            const armLup = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.30, 1.4, 8), mat);
            armLup.position.set(-1.05, 3.0, 0);
            g.add(armLup);
            // Правая ветвь
            const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 1.2, 8), mat);
            armR.position.set(0.5, 2.6, 0); armR.rotation.z = -Math.PI/2.4;
            g.add(armR);
            const armRup = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 8), mat);
            armRup.position.set(0.95, 3.25, 0);
            g.add(armRup);
            g.position.fromArray(p.pos);
            const s = p.scale || 1;
            g.scale.setScalar(s);
            return g;
        },
        barrel_rust(p) {
            const g = new THREE.Group();
            const mat = new THREE.MeshLambertMaterial({ color: 0x8a4a20 });
            const band = new THREE.MeshLambertMaterial({ color: 0x5a3010 });
            const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.5, 12), mat);
            body.position.y = 0.75;
            g.add(body);
            const t = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.12, 12), band);
            t.position.y = 1.3; g.add(t);
            const b = t.clone(); b.position.y = 0.2; g.add(b);
            g.position.fromArray(p.pos);
            g.rotation.y = p.rot || 0;
            return g;
        },
        barrel_green(p) {
            const g = propFactories.barrel_rust(p);
            // переокрашиваем
            g.children[0].material = new THREE.MeshLambertMaterial({ color: 0x4a6a20 });
            g.children[1].material = new THREE.MeshLambertMaterial({ color: 0x2e4810 });
            g.children[2].material = g.children[1].material;
            return g;
        },
        barrel_wood(p) {
            const g = propFactories.barrel_rust(p);
            g.children[0].material = new THREE.MeshLambertMaterial({ color: 0x8c5a30 });
            g.children[1].material = new THREE.MeshLambertMaterial({ color: 0x3a2818 });
            g.children[2].material = g.children[1].material;
            return g;
        },
        container_rust(p) {
            const g = new THREE.Group();
            const mat = new THREE.MeshLambertMaterial({ color: 0x9a4818 });
            const dark = new THREE.MeshLambertMaterial({ color: 0x3a1808 });
            const body = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.6), mat);
            body.position.y = 1.3; g.add(body);
            // Рёбра (горизонтальные полосы)
            for (let y of [0.4, 1.0, 1.6, 2.2]) {
                const r = new THREE.Mesh(new THREE.BoxGeometry(6.05, 0.08, 2.65), dark);
                r.position.y = y; g.add(r);
            }
            g.position.fromArray(p.pos);
            g.rotation.y = p.rot || 0;
            return g;
        },
        container_olive(p) {
            const g = propFactories.container_rust(p);
            g.children[0].material = new THREE.MeshLambertMaterial({ color: 0x4a5828 });
            for (let i = 1; i < g.children.length; i++) {
                g.children[i].material = new THREE.MeshLambertMaterial({ color: 0x1e2810 });
            }
            return g;
        },
        wall_concrete(p) {
            const mat = new THREE.MeshLambertMaterial({ color: 0x8a8478 });
            const [w, h, d] = p.size;
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
            m.position.set(p.pos[0], h/2, p.pos[2]);
            return m;
        },
        bunker(p) {
            const g = new THREE.Group();
            const wall = new THREE.MeshLambertMaterial({ color: 0x7a7468 });
            const roof = new THREE.MeshLambertMaterial({ color: 0x3a4438 });
            const dark = new THREE.MeshLambertMaterial({ color: 0x1a1810 });
            const base = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 10), wall);
            base.position.y = 2; g.add(base);
            const r = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.8, 11.5), roof);
            r.position.y = 4.4; g.add(r);
            // Бойницы
            for (let dx of [-3.5, 0, 3.5]) {
                const sl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.3), dark);
                sl.position.set(dx, 2.5, -5.1); g.add(sl);
                const sl2 = sl.clone(); sl2.position.z = 5.1; g.add(sl2);
            }
            // Дверь сзади
            const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.3), dark);
            door.position.set(0, 1.1, 5.1); g.add(door);
            g.position.fromArray(p.pos);
            return g;
        },
        tower_obs(p) {
            const g = new THREE.Group();
            const beam = new THREE.MeshLambertMaterial({ color: 0x5a5044 });
            const cab  = new THREE.MeshLambertMaterial({ color: 0x6a6048 });
            const dark = new THREE.MeshLambertMaterial({ color: 0x1a1818 });
            const lamp = new THREE.MeshBasicMaterial  ({ color: 0xffe066 });
            // 4 опоры
            for (let dx of [-2.5, 2.5]) for (let dz of [-2.5, 2.5]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 11, 0.4), beam);
                post.position.set(dx, 5.5, dz); g.add(post);
            }
            // Кросс-балки
            for (let y of [3, 6.5]) {
                const xb = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.25, 0.25), beam);
                xb.position.set(0, y, -2.5); g.add(xb);
                const xb2 = xb.clone(); xb2.position.z = 2.5; g.add(xb2);
                const zb = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 5.3), beam);
                zb.position.set(-2.5, y, 0); g.add(zb);
                const zb2 = zb.clone(); zb2.position.x = 2.5; g.add(zb2);
            }
            // Кабина наверху
            const cabin = new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 6), cab);
            cabin.position.y = 12; g.add(cabin);
            const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(7, 0.4, 7), dark);
            cabRoof.position.y = 13.4; g.add(cabRoof);
            // Окна
            for (let side of [-1, 1]) {
                const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 4), new THREE.MeshBasicMaterial({color:0x88aacc}));
                win.position.set(side*3.05, 12, 0); g.add(win);
            }
            // Прожектор сверху
            const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.8, 10), lamp);
            sp.position.set(0, 14, 0); sp.rotation.x = Math.PI/2.5; g.add(sp);
            g.position.fromArray(p.pos);
            return g;
        },
        target(p) {
            const g = new THREE.Group();
            const post = new THREE.MeshLambertMaterial({ color: 0x4a3a28 });
            const white = new THREE.MeshLambertMaterial({ color: 0xeeeee0 });
            const red = new THREE.MeshLambertMaterial({ color: 0xcc2222 });
            const black = new THREE.MeshLambertMaterial({ color: 0x111111 });
            const pst = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.0, 0.2), post);
            pst.position.y = 1.5; g.add(pst);
            const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 0.18), white);
            board.position.y = 2.8; g.add(board);
            // Кольца мишени
            const ring1 = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 24), red);
            ring1.position.set(0, 2.8, 0.10); g.add(ring1);
            const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.55, 24), red);
            ring2.position.set(0, 2.8, 0.11); g.add(ring2);
            const center = new THREE.Mesh(new THREE.CircleGeometry(0.20, 16), black);
            center.position.set(0, 2.8, 0.12); g.add(center);
            g.position.fromArray(p.pos);
            g.rotation.y = p.rot || 0;
            return g;
        },
        searchlight(p) {
            const g = new THREE.Group();
            const base = new THREE.MeshLambertMaterial({ color: 0x2a2a2a });
            const beam = new THREE.MeshLambertMaterial({ color: 0x4a4844 });
            const lamp = new THREE.MeshBasicMaterial  ({ color: 0xfffce0 });
            const pst = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3), beam);
            pst.position.y = 3; g.add(pst);
            const head = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 12), base);
            head.position.y = 6.4; head.rotation.x = -Math.PI/3;
            head.rotation.y = p.rot || 0;
            g.add(head);
            const glow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), lamp);
            glow.position.set(Math.sin(p.rot||0)*0.5, 6.55, Math.cos(p.rot||0)*0.5);
            glow.rotation.y = p.rot || 0;
            g.add(glow);
            g.position.fromArray(p.pos);
            return g;
        },
        water(p) {
            const mat = new THREE.MeshLambertMaterial({ color: 0x2a8fcc, transparent: true, opacity: 0.85 });
            const [w, h, d] = p.size;
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
            m.position.set(p.pos[0], -0.25, p.pos[2]); // чуть ниже земли
            return m;
        },
        dune(p) {
            const mat = new THREE.MeshLambertMaterial({ color: 0xe8c878 });
            const m = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 6, 0, Math.PI*2, 0, Math.PI/2), mat);
            m.position.set(p.pos[0], 0, p.pos[2]);
            m.scale.set((p.scale||1)*1.4, (p.scale||1)*0.45, (p.scale||1)*1.0);
            return m;
        },
        palm(p) {
            const g = new THREE.Group();
            const trunk = new THREE.MeshLambertMaterial({ color: 0x6a4818 });
            const leaf  = new THREE.MeshLambertMaterial({ color: 0x2e8030 });
            // Изогнутый ствол (из 5 сегментов)
            for (let i = 0; i < 5; i++) {
                const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 1.4, 8), trunk);
                seg.position.set(Math.sin(i*0.4)*0.4, 0.7 + i*1.3, 0);
                seg.rotation.z = Math.sin(i*0.4)*0.25;
                g.add(seg);
            }
            // Листья — 6 расходящихся пластин
            for (let i = 0; i < 6; i++) {
                const ang = (i / 6) * Math.PI * 2;
                const lf = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 3.8), leaf);
                lf.position.set(Math.cos(ang)*1.5, 7, Math.sin(ang)*1.5);
                lf.rotation.y = ang;
                lf.rotation.x = -0.35;
                g.add(lf);
            }
            // Кокосы
            for (let i = 0; i < 3; i++) {
                const c = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshLambertMaterial({color:0x4a3010}));
                c.position.set(Math.cos(i*2)*0.4, 6.6, Math.sin(i*2)*0.4); g.add(c);
            }
            g.position.fromArray(p.pos);
            g.scale.setScalar(p.scale || 1);
            return g;
        },
        log_pile(p) {
            const g = new THREE.Group();
            const mat = new THREE.MeshLambertMaterial({ color: 0x7a5028 });
            const dark = new THREE.MeshLambertMaterial({ color: 0x4a2810 });
            // Нижний ряд 3 бревна
            for (let i = 0; i < 3; i++) {
                const log = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3.2, 8), mat);
                log.rotation.z = Math.PI/2;
                log.position.set(0, 0.4, -0.8 + i*0.8); g.add(log);
                // Торцы (тёмные)
                const ec = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.05, 8), dark);
                ec.rotation.z = Math.PI/2;
                ec.position.set(1.61, 0.4, -0.8 + i*0.8); g.add(ec);
            }
            // Верхний ряд 2 бревна
            for (let i = 0; i < 2; i++) {
                const log = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3.2, 8), mat);
                log.rotation.z = Math.PI/2;
                log.position.set(0, 1.15, -0.4 + i*0.8); g.add(log);
            }
            g.position.fromArray(p.pos);
            g.rotation.y = p.rot || 0;
            return g;
        },
        lighthouse(p) {
            const g = new THREE.Group();
            const wall = new THREE.MeshLambertMaterial({ color: 0xeeeeee });
            const stripe = new THREE.MeshLambertMaterial({ color: 0xdd2222 });
            const dark = new THREE.MeshLambertMaterial({ color: 0x222222 });
            const lamp = new THREE.MeshBasicMaterial  ({ color: 0xffeeaa });
            // Основание
            const base = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 1, 16), dark);
            base.position.y = 0.5; g.add(base);
            // Тело маяка
            for (let i = 0; i < 4; i++) {
                const m = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 4, 16), i%2===0 ? wall : stripe);
                m.position.y = 3 + i*4; g.add(m);
            }
            // Верхняя площадка
            const top = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.6, 0.6, 16), dark);
            top.position.y = 19; g.add(top);
            // Лампа маяка
            const lampHouse = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 2.5, 16), new THREE.MeshLambertMaterial({color:0x444444}));
            lampHouse.position.y = 20.5; g.add(lampHouse);
            const lightBulb = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), lamp);
            lightBulb.position.y = 20.5; g.add(lightBulb);
            // Купол
            const dome = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2, 16), stripe);
            dome.position.y = 22.7; g.add(dome);
            g.position.fromArray(p.pos);
            return g;
        },
        boat_wreck(p) {
            const g = new THREE.Group();
            const mat = new THREE.MeshLambertMaterial({ color: 0x6a4828 });
            const dark = new THREE.MeshLambertMaterial({ color: 0x3a2010 });
            const body = new THREE.Mesh(new THREE.BoxGeometry(8, 1.6, 2.8), mat);
            body.position.y = 0.8; g.add(body);
            // Передний скос (нос)
            const nose = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 2.8), mat);
            nose.position.set(-4.5, 0.7, 0); nose.rotation.z = 0.3;
            g.add(nose);
            // Палуба
            const deck = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.18, 2.5), dark);
            deck.position.y = 1.7; g.add(deck);
            // Мачта (упавшая)
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6, 8), mat);
            mast.position.set(1, 2, 0); mast.rotation.z = -1.2;
            g.add(mast);
            g.position.fromArray(p.pos);
            g.rotation.y = p.rot || 0;
            // Слегка наклонён
            g.rotation.z = 0.18;
            return g;
        },
    };

    /**
     * Применяет map-spec (sky/fog/lights/props) к сцене.
     *   @param spec — JSON карты
     *   @param env  — { scene, mapGroup, mapObjects[], THREE }
     */
    function buildMapFromSpec(spec, env) {
        const { scene, mapGroup, mapObjects } = env;

        // SKY / FOG
        if (spec.sky)        scene.background = new THREE.Color(spec.sky);
        if (spec.fog) {
            if (spec.fog.type === 'exp2') scene.fog = new THREE.FogExp2(spec.fog.color, spec.fog.density);
            else                          scene.fog = new THREE.Fog(spec.fog.color, spec.fog.near || 50, spec.fog.far || 300);
        }

        // LIGHTS
        if (Array.isArray(spec.lights)) {
            for (const l of spec.lights) {
                let light = null;
                if (l.type === 'ambient') {
                    light = new THREE.AmbientLight(l.color, l.intensity);
                } else if (l.type === 'directional') {
                    light = new THREE.DirectionalLight(l.color, l.intensity);
                    if (l.pos) light.position.set(l.pos[0], l.pos[1], l.pos[2]);
                } else if (l.type === 'point') {
                    light = new THREE.PointLight(l.color, l.intensity, l.distance || 100);
                    if (l.pos) light.position.set(l.pos[0], l.pos[1], l.pos[2]);
                }
                if (light) scene.add(light);
            }
        }

        // GROUND — простой плоский пол (текстура зависит от типа)
        if (spec.ground) {
            const groundColor = parseInt((spec.ground.tint || '#5a5a44').replace('#',''), 16);
            const size = spec.size || 600;
            const groundMat = new THREE.MeshLambertMaterial({ color: groundColor });
            const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1), groundMat);
            ground.rotation.x = -Math.PI/2;
            ground.position.y = 0;
            mapGroup.add(ground);
        }

        // PROPS
        if (Array.isArray(spec.props)) {
            for (const p of spec.props) {
                const factory = propFactories[p.type];
                if (!factory) {
                    console.warn('[Assets] неизвестный prop:', p.type);
                    continue;
                }
                const obj = factory(p);
                if (!obj) continue;
                mapGroup.add(obj);
                // Bounding box для коллизий (опционально, если prop не «прозрачный»)
                const skipColl = (p.type === 'water' || p.type === 'dune');
                if (!skipColl && mapObjects) {
                    obj.updateMatrixWorld(true);
                    mapObjects.push(new THREE.Box3().setFromObject(obj));
                }
            }
        }

        // Стены-границы карты
        const boundMat = new THREE.MeshLambertMaterial({ color: 0x1a1a14 });
        const boundSize = spec.size || 600;
        const half = boundSize / 2;
        for (const [x, z, w, d] of [
            [   0, -half+1, boundSize, 2],
            [   0,  half-1, boundSize, 2],
            [-half+1,    0, 2, boundSize],
            [ half-1,    0, 2, boundSize],
        ]) {
            const bw = new THREE.Mesh(new THREE.BoxGeometry(w, 12, d), boundMat);
            bw.position.set(x, 6, z);
            mapGroup.add(bw);
            mapObjects && mapObjects.push(new THREE.Box3().setFromObject(bw));
        }

        return { spec };
    }

    // ── ПУБЛИЧНЫЙ API ─────────────────────────────────────────────────────
    return {
        init,
        get manifest() { return manifest; },
        getHull, getGun, getMap,
        loadHull: async (id) => getHull(id) || null,
        loadGun:  async (id) => getGun(id)  || null,
        loadMap:  async (id) => getMap(id)  || null,
        buildModelGroup,
        buildMapFromSpec,
        // полезно для отладки
        _cache: cache,
    };
})();
