const map = document.querySelector(".career-map");
const milestones = Array.from(map.querySelectorAll("[data-hex]"), (link) => ({
    link,
    panel: document.getElementById(link.hash.slice(1)),
    date: link.dataset.date,
    hex: link.dataset.hex.split(",").map(Number),
}));
const newest = milestones.reduce((latest, milestone) => milestone.date > latest.date ? milestone : latest);
let selected;
let updateScene = () => {};

function select(milestone) {
    selected = milestone;
    for (const entry of milestones) {
        entry.panel.hidden = entry !== milestone;
        if (entry === milestone) {
            entry.link.setAttribute("aria-current", "true");
        } else {
            entry.link.removeAttribute("aria-current");
        }
    }
    updateScene();
}

function selectFromLocation() {
    const target = document.getElementById(location.hash.slice(1));
    select(milestones.find(({ panel }) => panel.contains(target)) ?? newest);
}

function navigateTo(milestone) {
    if (location.hash !== milestone.link.hash) {
        history.pushState(null, "", milestone.link.hash);
    }
    select(milestone);
}

for (const milestone of milestones) {
    milestone.link.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigateTo(milestone);
    });
}
window.addEventListener("hashchange", selectFromLocation);
selectFromLocation();
document.getElementById("career").classList.add("has-map");
map.hidden = false;

const canvasHost = document.querySelector(".career-map-canvas");
const canvas = document.createElement("canvas");
const context = canvas.getContext("webgl2", { antialias: false, depth: false, alpha: false });

// Keep the HTML timeline usable if WebGL or the Three.js module is unavailable.
if (context) {
    import("https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.min.js")
        .then(createScene)
        .catch((error) => console.warn("Could not load the 3D career map.", error));
}

function createScene(THREE) {
    const renderer = new THREE.WebGLRenderer({ canvas, context });
    renderer.setClearColor(0x101f21);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
    camera.position.set(0, 100, 110);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xffefd7, 0x546d72, 1.55));
    const sun = new THREE.DirectionalLight(0xffe6bd, 1.9);
    sun.position.set(-5, 9, 3);
    scene.add(sun);

    const school = milestones.find(({ panel }) => panel.id === "s4g");
    const studio = milestones.find(({ panel }) => panel.id === "stratosphere");
    // Both waypoints share hex row 0, so the route runs straight across the screen.
    const route = [school.hex, [-1, 0], [0, 0], [1, 0], studio.hex];
    const milestonesByHex = new Map(milestones.map((entry) => [String(entry.hex), entry]));
    const tileGeometry = new THREE.CylinderGeometry(0.985, 0.985, 1, 6);
    const tileMaterial = new THREE.MeshLambertMaterial();
    const rimGeometry = new THREE.RingGeometry(0.82, 0.96, 6);
    rimGeometry.rotateZ(Math.PI / 6);
    rimGeometry.rotateX(-Math.PI / 2);

    const routePaint = new THREE.MeshBasicMaterial({ color: 0x6b93e7 });
    const explored = new THREE.MeshBasicMaterial({ color: 0x66c3cc });
    const active = new THREE.MeshBasicMaterial({ color: 0xe1bfff });
    const shapes = {
        cone: new THREE.ConeGeometry(0.5, 1, 6),
        pillar: new THREE.CylinderGeometry(0.46, 0.5, 1, 6),
        gem: new THREE.OctahedronGeometry(0.5),
        blob: new THREE.IcosahedronGeometry(0.5, 0),
    };
    const sceneryMaterial = new THREE.MeshLambertMaterial({ flatShading: true });
    const scenery = new THREE.Group();
    scene.add(scenery);
    const transform = new THREE.Object3D();

    function hash(x, z, seed = 0) {
        const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
        return n - Math.floor(n);
    }
    function valueNoise(x, z) {
        const xi = Math.floor(x);
        const zi = Math.floor(z);
        const fx = x - xi;
        const fz = z - zi;
        const u = fx * fx * (3 - 2 * fx);
        const v = fz * fz * (3 - 2 * fz);
        const a = hash(xi, zi);
        const b = hash(xi + 1, zi);
        const c = hash(xi, zi + 1);
        const d = hash(xi + 1, zi + 1);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function fbm(x, z) {
        return (4 * valueNoise(x, z)
            + 2 * valueNoise(x * 2 + 5.2, z * 2 + 1.3)
            + valueNoise(x * 4 + 9.7, z * 4 + 3.1)) / 7;
    }
    function smoothstep(from, to, value) {
        const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
        return t * t * (3 - 2 * t);
    }

    // Ground colors along a cold-to-hot gradient; tiles sample it so biomes bleed into each other.
    const climate = [
        [-6.8, 0x9eabae], [-5.1, 0x7e8d8a], [-3.7, 0x5d7c5c], [-1.8, 0x3f6940],
        [1.2, 0x5a8944], [3.1, 0x90954e], [4.4, 0xc19c66], [6.4, 0xd6b07a],
    ].map(([t, color]) => [t, new THREE.Color(color)]);
    function climateColor(t, out) {
        if (t <= climate[0][0]) return out.copy(climate[0][1]);
        for (let i = 1; i < climate.length; i++) {
            const [to, toColor] = climate[i];
            const [from, fromColor] = climate[i - 1];
            if (t <= to) return out.lerpColors(fromColor, toColor, smoothstep(from, to, t));
        }
        return out.copy(climate[climate.length - 1][1]);
    }
    const snow = new THREE.Color(0xe4ecea);
    const water = new THREE.Color(0x3d8892);
    const oasisSand = new THREE.Color(0xd2ad78);

    function decorate(parts, tile) {
        const { origin, biome, sample, near, relief, forest, oasis } = tile;
        let seed = 0;
        const rand = () => hash(tile.q, tile.r, ++seed);
        const color = new THREE.Color();
        function add(shape, hex, x, y, z, width, height, depth = width, yaw = 0, tilt = 0) {
            transform.position.set(origin.x + x, origin.y + y, origin.z + z);
            transform.rotation.set(0, yaw, tilt, "YXZ");
            transform.scale.set(width, height, depth);
            transform.updateMatrix();
            color.set(hex).offsetHSL(0, 0, (rand() - 0.5) * 0.06);
            parts[shape].push({ matrix: transform.matrix.clone(), color: color.clone() });
        }
        function spot(reach = 0.55) {
            const angle = rand() * Math.PI * 2;
            const distance = Math.sqrt(rand()) * reach;
            return [distance * Math.cos(angle), distance * Math.sin(angle)];
        }
        function pine(size, snowy) {
            const [x, z] = spot();
            add("pillar", 0x6b4a32, x, 0.09 * size, z, 0.08, 0.18 * size);
            add("cone", 0x2f5a3e, x, 0.5 * size, z, 0.5 * size, 0.68 * size);
            add("cone", snowy ? 0xe4ecea : 0x3a6a46, x, 0.8 * size, z, 0.34 * size, 0.46 * size);
        }
        function leafy(size) {
            const [x, z] = spot();
            const crown = rand() < 0.12 ? 0xc48b3c : rand() < 0.5 ? 0x4f8a3e : 0x6b9b45;
            add("pillar", 0x7a5636, x, 0.13 * size, z, 0.08, 0.26 * size);
            add("blob", crown, x, 0.42 * size, z, 0.46 * size, 0.42 * size, 0.46 * size, rand() * 3);
        }
        function bush() {
            const [x, z] = spot();
            add("blob", rand() < 0.5 ? 0x4d7d3c : 0x5f8f42, x, 0.07, z, 0.24, 0.17, 0.24, rand() * 3);
        }
        function flowers() {
            const hue = [0xf2d16b, 0xe98aa0, 0xf4f1e6, 0xb39ae8][Math.floor(rand() * 4)];
            const [cx, cz] = spot(0.4);
            for (let i = 0; i < 5; i++) {
                const [x, z] = spot(0.22);
                add("gem", hue, cx + x, 0.03, cz + z, 0.07, 0.07);
            }
        }
        function rock(hex = 0x8c8f88) {
            const [x, z] = spot();
            add("gem", hex, x, 0.05, z, 0.24, 0.16, 0.2, rand() * 3);
        }

        if (oasis) {
            add("pillar", 0x839951, 0, 0.02, 0, 1.65, 0.04, 1.38);
            add("pillar", 0x358e93, -0.07, 0.05, 0.04, 1.38, 0.04, 1.04);
            add("pillar", 0x68b6af, -0.22, 0.075, 0.08, 0.60, 0.02, 0.39);
            for (const [x, z, h] of [[0.35, -0.23, 0.94], [-0.48, -0.18, 0.63]]) {
                add("pillar", 0x94653f, x, h / 2, z, 0.11, h);
                for (let i = 0; i < 6; i++) {
                    const angle = i * Math.PI / 3 + x;
                    const reach = 0.24 * h;
                    add("gem", i % 2 ? 0x488357 : 0x67934f,
                        x + reach * Math.cos(angle), h - 0.045, z - reach * Math.sin(angle),
                        reach * 2.4, 0.12, reach, angle, -0.26);
                }
            }
        } else if (biome === "alpine") {
            // Tiles next to the journey only get low scenery, so nothing hides the route.
            const peak = tile.height - routeHeight;
            if (near >= 3 && peak > 0.7 && sample > 0.45) {
                const h = 0.5 + peak * 0.45 + rand() * 0.35;
                const w = 1.0 + rand() * 0.35;
                const yaw = rand() * Math.PI;
                add("cone", 0x627785, -0.12, h / 2, 0, w, h, w, yaw);
                add("cone", 0xe7eeec, -0.12, h * 0.81, 0, w * 0.39, h * 0.39, w * 0.39, yaw);
                if (rand() < 0.6) add("cone", 0x83939a, 0.36, 0.25, 0.16, 0.6, 0.5, 0.6, yaw);
            } else if (near >= 2 && sample > 0.3) {
                const count = 1 + Math.floor(sample * 3);
                for (let i = 0; i < count; i++) pine(0.8 + rand() * 0.5, peak > 0.9);
            } else if (sample > 0.5) {
                rock(0x7d8a8c);
            }
        } else if (biome === "grass") {
            if (near >= 2 && forest > 0.56) {
                const count = 2 + Math.floor(sample * 2);
                for (let i = 0; i < count; i++) {
                    if (rand() < 0.45) pine(0.8 + rand() * 0.4);
                    else leafy(0.8 + rand() * 0.45);
                }
            } else if (near >= 2 && sample > 0.72) {
                leafy(0.75 + rand() * 0.4);
                if (rand() < 0.5) bush();
            } else if (sample > 0.5) {
                bush();
                if (rand() < 0.5) bush();
            } else if (sample > 0.3) {
                flowers();
            } else if (sample > 0.2) {
                rock();
            }
        } else if (biome === "desert") {
            if (near >= 2 && sample > 0.78) {
                add("gem", 0xb68357, -0.19, 0.1, 0.08, 0.64, 0.42, 0.43, relief * 6);
                add("gem", 0xd1a073, 0.19, 0.08, -0.08, 0.36, 0.28, 0.31);
            } else if (near >= 2 && sample > 0.6) {
                const [x, z] = spot(0.4);
                const h = 0.4 + rand() * 0.25;
                add("pillar", 0x5f8a4f, x, h / 2, z, 0.11, h);
                add("pillar", 0x6c9757, x + 0.09, h * 0.55, z, 0.07, h * 0.4);
            } else if (sample > 0.42) {
                rock(0xb48a5e);
            }
        }
    }

    const routeHeight = 0.49;
    const pickable = [];

    function point(q, r, height) {
        return new THREE.Vector3(Math.sqrt(3) * (q + r / 2), height, 1.5 * r);
    }
    function routeDistance(q, r) {
        return Math.min(...route.map(([rq, rr]) =>
            (Math.abs(q - rq) + Math.abs(r - rr) + Math.abs(q + r - rq - rr)) / 2));
    }

    const board = new THREE.Group();
    scene.add(board);
    const groundScale = camera.position.y / camera.position.length();
    let tiles;
    // Distance between two deserts along the diagonal, and an arbitrary phase for the bands.
    const climatePeriod = 28;
    const climateOffset = 5.3;

    function fitTerrain() {
        board.clear();
        tiles?.dispose();
        for (const batch of scenery.children) batch.dispose();
        scenery.clear();
        const parts = Object.fromEntries(Object.keys(shapes).map((shape) => [shape, []]));
        const ground = [];
        pickable.length = 0;
        const firstRow = Math.floor(-camera.top / (1.5 * groundScale)) - 2;
        const lastRow = Math.ceil(-camera.bottom / (1.5 * groundScale)) + 2;
        for (let r = firstRow; r <= lastRow; r++) {
            const firstColumn = Math.floor(camera.left / Math.sqrt(3) - r / 2) - 1;
            const lastColumn = Math.ceil(camera.right / Math.sqrt(3) - r / 2) + 1;
            for (let q = firstColumn; q <= lastColumn; q++) {
                const key = String([q, r]);
                const milestone = milestonesByHex.get(key);
                const near = Math.min(3, routeDistance(q, r));
                const sample = hash(q, r);
                const origin = point(q, r, 0);
                const { x, z } = origin;

                // Climate bands run diagonally (45° on screen) and repeat down the page. Their phase
                // is unrelated to the route, so waypoints land on whatever terrain is there.
                // Noise warps the bands so borders meander and overlap.
                const diagonal = (x + z * groundScale) / Math.SQRT2 + climateOffset;
                const wave = 1 - 4 * Math.abs(diagonal / climatePeriod - Math.floor(diagonal / climatePeriod) - 0.5);
                const t = Math.max(-7, Math.min(7, wave * 8)) + (fbm(x * 0.16, z * 0.16) - 0.5) * 5.5;
                const alpine = smoothstep(-3, -6.8, t);
                const desert = smoothstep(3.1, 5.8, t);
                // Occasional oases deep inside a desert.
                const oasis = near >= 3 && desert > 0.97 && hash(q, r, 5) < 0.05;
                const meadow = 1 - alpine - desert;
                const relief = fbm(x * 0.32 + 40, z * 0.32 + 40);
                const moisture = fbm(x * 0.22 + 90, z * 0.22 + 20);
                const forest = fbm(x * 0.45 + 13, z * 0.45 + 71);
                const lake = !oasis && near >= 2 && Math.abs(t) < 2 && moisture > 0.68;

                let height = routeHeight
                    + alpine * (0.3 + 1.7 * relief)
                    - desert * (0.34 - 0.22 * relief)
                    + meadow * (relief - 0.5) * 0.35;
                if (lake) height = routeHeight - 0.14;
                height = Math.max(0.12, routeHeight + (height - routeHeight) * [0, 0.25, 0.7, 1][near]);

                const color = climateColor(t, new THREE.Color());
                color.offsetHSL(0, meadow * (moisture - 0.5) * 0.12,
                    (0.5 - moisture) * 0.07 + (sample - 0.5) * 0.04);
                color.lerp(snow, 0.85 * smoothstep(routeHeight + 1.0, routeHeight + 1.7, height));
                if (lake) color.copy(water).offsetHSL(0, 0, (sample - 0.5) * 0.03);
                if (oasis) color.copy(oasisSand);

                transform.position.copy(point(q, r, height / 2));
                transform.rotation.set(0, 0, 0);
                transform.scale.set(1, height, 1);
                transform.updateMatrix();
                ground.push({ matrix: transform.matrix.clone(), color });

                if (milestone) {
                    const rim = new THREE.Mesh(rimGeometry, explored);
                    rim.position.copy(point(q, r, height + 0.015));
                    board.add(rim);
                    milestone.rim = rim;
                    const hitArea = new THREE.Mesh(tileGeometry);
                    hitArea.matrix.copy(transform.matrix);
                    hitArea.matrixWorld.copy(transform.matrix);
                    hitArea.matrixAutoUpdate = false;
                    hitArea.userData.milestone = milestone;
                    pickable.push(hitArea);
                }

                if (near > 0 && !lake) {
                    const roll = hash(q, r, 9);
                    const biome = oasis || roll > 1 - desert ? "desert" : roll < alpine ? "alpine" : "grass";
                    origin.y = height;
                    decorate(parts, { q, r, origin, height, biome, sample, near, relief, forest, oasis });
                }
            }
        }
        tiles = new THREE.InstancedMesh(tileGeometry, tileMaterial, ground.length);
        ground.forEach(({ matrix, color }, index) => {
            tiles.setMatrixAt(index, matrix);
            tiles.setColorAt(index, color);
        });
        board.add(tiles);
        for (const [shape, instances] of Object.entries(parts)) {
            if (!instances.length) continue;
            const batch = new THREE.InstancedMesh(shapes[shape], sceneryMaterial, instances.length);
            instances.forEach(({ matrix, color }, index) => {
                batch.setMatrixAt(index, matrix);
                batch.setColorAt(index, new THREE.Color(color));
            });
            scenery.add(batch);
        }
    }

    const routePoints = route.map(([q, r]) => point(q, r, routeHeight + 0.018));
    for (let i = 1; i < routePoints.length; i++) {
        const from = routePoints[i - 1];
        const to = routePoints[i];
        const direction = to.clone().sub(from);
        const segment = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.047, direction.length(), 2, 6),
            routePaint,
        );
        segment.position.copy(from).lerp(to, 0.5);
        segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
        scene.add(segment);
    }

    const target = new THREE.WebGLRenderTarget(1, 1, {
        samples: Math.min(4, renderer.capabilities.maxSamples),
        resolveDepthBuffer: false,
        colorSpace: THREE.SRGBColorSpace,
    });
    const horizontalBlur = new THREE.WebGLRenderTarget(1, 1, {
        depthBuffer: false,
        colorSpace: THREE.SRGBColorSpace,
    });
    const focus = new THREE.ShaderMaterial({
        uniforms: {
            terrainImage: { value: target.texture },
            route: { value: routePoints.map(() => new THREE.Vector2()) },
            groundSize: { value: new THREE.Vector2() },
            blurAxis: { value: new THREE.Vector2() },
            time: { value: 0 },
            cloudShadow: { value: 0 },
        },
        vertexShader: `
            varying vec2 screenUV;
            void main() {
                screenUV = uv;
                gl_Position = vec4(position.xy, 0.0, 1.0);
            }`,
        fragmentShader: `
            varying vec2 screenUV;
            uniform sampler2D terrainImage;
            uniform vec2 route[${routePoints.length}];
            uniform vec2 groundSize;
            uniform vec2 blurAxis;
            uniform float time;
            uniform float cloudShadow;

            float hash(vec2 p) {
                return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
            }
            float noise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                vec2 u = f * f * (3.0 - 2.0 * f);
                return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                           mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
            }

            void main() {
                float distanceToRoute = 1e5;
                for (int i = 1; i < ${routePoints.length}; i++) {
                    vec2 offset = (screenUV - route[i - 1]) * groundSize;
                    vec2 segment = (route[i] - route[i - 1]) * groundSize;
                    float t = clamp(dot(offset, segment) / dot(segment, segment), 0.0, 1.0);
                    distanceToRoute = min(distanceToRoute, length(offset - t * segment));
                }
                float radius = 6.0 * smoothstep(0.98, 8.0, distanceToRoute);
                vec3 color = texture2D(terrainImage, screenUV).rgb;
                float totalWeight = 1.0;
                if (radius > 0.01) {
                    // This pass spans three Gaussian standard deviations on either side.
                    for (int i = 1; i <= 12; i++) {
                        float t = float(i) / 12.0;
                        float weight = exp(-4.5 * t * t);
                        vec2 offset = blurAxis * (radius * t);
                        color += weight * (texture2D(terrainImage, screenUV - offset).rgb
                                         + texture2D(terrainImage, screenUV + offset).rgb);
                        totalWeight += 2.0 * weight;
                    }
                }
                color /= totalWeight;
                if (cloudShadow > 0.0) {
                    // Soft shadows of clouds drifting over the ground.
                    vec2 sky = screenUV * groundSize * 0.08 + time * vec2(0.03, 0.012);
                    float cloud = 0.6 * noise(sky) + 0.3 * noise(sky * 2.1 + 3.7) + 0.1 * noise(sky * 4.3 + 8.1);
                    color *= 1.0 - cloudShadow * smoothstep(0.5, 0.78, cloud);
                }
                gl_FragColor = vec4(color, 1.0);
                #include <colorspace_fragment>
            }`,
        depthTest: false,
        depthWrite: false,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), focus);
    screen.frustumCulled = false;

    updateScene = () => {
        // The terrain is built on the first resize with a visible map; until the Career tab
        // has been opened there is nothing to draw.
        if (!milestones.every((entry) => entry.rim)) return;
        for (const entry of milestones) {
            entry.rim.material = entry === selected ? active : explored;
        }
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        focus.uniforms.terrainImage.value = target.texture;
        focus.uniforms.blurAxis.value.set(renderer.getPixelRatio() / target.width, 0);
        focus.uniforms.cloudShadow.value = 0;
        renderer.setRenderTarget(horizontalBlur);
        renderer.render(screen, camera);
        present();
    };

    // The terrain is static, so animating clouds only repeats the final blur pass.
    function present() {
        focus.uniforms.terrainImage.value = horizontalBlur.texture;
        focus.uniforms.blurAxis.value.set(0, renderer.getPixelRatio() / target.height);
        focus.uniforms.cloudShadow.value = 0.16;
        renderer.setRenderTarget(null);
        renderer.render(screen, camera);
    }

    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let lastFrame = 0;
    function animate(now) {
        requestAnimationFrame(animate);
        if (reducedMotion.matches || now - lastFrame < 33) return;
        lastFrame = now;
        focus.uniforms.time.value = now / 1000;
        present();
    }

    function resize() {
        const bounds = canvasHost.getBoundingClientRect();
        const slot = map.getBoundingClientRect();
        const { width, height } = bounds;
        if (!width || !height || !slot.width || !slot.height) return;

        const unitsPerPixel = Math.max(6.3 / slot.height, 13.5 / slot.width);
        const left = slot.left - bounds.left;
        const top = slot.top - bounds.top;
        camera.left = -(left + slot.width / 2) * unitsPerPixel;
        camera.top = (top + slot.height / 2) * unitsPerPixel;
        camera.right = camera.left + width * unitsPerPixel;
        camera.bottom = camera.top - height * unitsPerPixel;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        fitTerrain();

        const maxSize = renderer.capabilities.maxTextureSize;
        const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(5e6 / (width * height)),
            maxSize / width, maxSize / height);
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
        target.setSize(canvas.width, canvas.height);
        horizontalBlur.setSize(canvas.width, canvas.height);
        focus.uniforms.groundSize.value.set(width * unitsPerPixel, height * unitsPerPixel / groundScale);
        routePoints.forEach((point, index) => {
            const anchor = point.clone().project(camera);
            focus.uniforms.route.value[index].set((anchor.x + 1) / 2, (anchor.y + 1) / 2);
        });
        canvasHost.style.setProperty("--map-top", `${top}px`);
        canvasHost.style.setProperty("--map-bottom", `${top + slot.height}px`);
        for (const { hex: [q, r], link } of milestones) {
            const anchor = point(q, r, routeHeight + 0.1).project(camera);
            link.style.setProperty("--marker-x", `${(anchor.x + 1) * width / 2 - left}px`);
            link.style.setProperty("--marker-y", `${(1 - anchor.y) * height / 2 - top}px`);
        }
        updateScene();
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    function pick(event) {
        const bounds = canvas.getBoundingClientRect();
        pointer.set(
            ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
            1 - ((event.clientY - bounds.top) / bounds.height) * 2,
        );
        raycaster.setFromCamera(pointer, camera);
        return raycaster.intersectObjects(pickable, false)[0]?.object.userData.milestone;
    }

    map.addEventListener("pointermove", (event) => {
        map.style.cursor = pick(event) ? "pointer" : "";
    });
    map.addEventListener("click", (event) => {
        if (event.target.closest("a")) return;
        const milestone = pick(event);
        if (milestone) navigateTo(milestone);
    });

    canvasHost.append(canvas);
    document.body.classList.add("has-terrain");
    map.classList.add("has-scene");
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvasHost);
    observer.observe(map);
    requestAnimationFrame(animate);
}
