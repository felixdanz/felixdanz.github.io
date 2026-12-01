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
map.closest("#experience").classList.add("has-map");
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

    const school = milestones.find(({ panel }) => panel.id === "games");
    const studio = milestones.find(({ panel }) => panel.id === "stratosphere");
    const route = [school.hex, [-1, 1], [0, 1], [1, 0], studio.hex];
    const routeTiles = new Set(route.map(String));
    const milestonesByHex = new Map(milestones.map((entry) => [String(entry.hex), entry]));
    const tileGeometry = new THREE.CylinderGeometry(0.979, 0.979, 1, 6);
    const rimGeometry = new THREE.RingGeometry(0.82, 0.96, 6);
    rimGeometry.rotateZ(Math.PI / 6);
    rimGeometry.rotateX(-Math.PI / 2);

    function palette(...colors) {
        return colors.map((color) => new THREE.MeshLambertMaterial({ color }));
    }
    const grass = palette(0x527447, 0x55774a, 0x58794b);
    const alpine = palette(0xa6b8bf, 0xb9c9cd, 0xccd6d5);
    const sand = palette(0xc09a65, 0xcaa571, 0xd2ad78);
    const routePaint = new THREE.MeshBasicMaterial({ color: 0xe9a75b });
    const explored = new THREE.MeshBasicMaterial({ color: 0xadc4ad });
    const active = new THREE.MeshBasicMaterial({ color: 0xffda92 });
    const shapes = {
        cone: new THREE.ConeGeometry(0.5, 1, 6),
        pillar: new THREE.CylinderGeometry(0.46, 0.5, 1, 6),
        gem: new THREE.OctahedronGeometry(0.5),
    };
    const sceneryMaterial = new THREE.MeshLambertMaterial({ flatShading: true });
    const scenery = new THREE.Group();
    scene.add(scenery);
    const transform = new THREE.Object3D();
    function decorate(parts, biome, origin, sample, variant, oasis) {
        function add(shape, color, x, y, z, width, height, depth = width, yaw = 0, tilt = 0) {
            transform.position.set(origin.x + x, origin.y + y, origin.z + z);
            transform.rotation.set(0, yaw, tilt, "YXZ");
            transform.scale.set(width, height, depth);
            transform.updateMatrix();
            parts[shape].push({ matrix: transform.matrix.clone(), color });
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
        } else if (biome === alpine && sample > 0.38) {
            const h = 0.9 + variant * 0.85;
            add("cone", 0x627785, -0.12, h / 2, 0, 1.32, h);
            add("cone", 0xe7eeec, -0.12, h * 0.81, 0, 0.52, h * 0.39);
            add("cone", 0x83939a, 0.36, 0.28, 0.16, 0.66, 0.56);
        } else if (biome === sand && sample > 0.73) {
            add("gem", 0xb68357, -0.19, 0.1, 0.08, 0.64, 0.42, 0.43, variant);
            add("gem", 0xd1a073, 0.19, 0.08, -0.08, 0.36, 0.28, 0.31);
        }
    }

    const routeHeight = 0.49;
    const pickable = [];

    function point(q, r, height) {
        return new THREE.Vector3(Math.sqrt(3) * (q + r / 2), height, 1.5 * r);
    }

    const board = new THREE.Group();
    scene.add(board);
    const groundScale = camera.position.y / camera.position.length();

    function fitTerrain() {
        board.clear();
        for (const batch of scenery.children) batch.dispose();
        scenery.clear();
        const parts = Object.fromEntries(Object.keys(shapes).map((shape) => [shape, []]));
        pickable.length = 0;
        // Anchor the oasis inside the visible desert, including on narrow screens.
        const oasisRow = 1;
        const oasisColumn = Math.round(camera.right * 0.78 / Math.sqrt(3) - oasisRow / 2);
        const firstRow = Math.floor(-camera.top / (1.5 * groundScale)) - 2;
        const lastRow = Math.ceil(-camera.bottom / (1.5 * groundScale)) + 2;
        for (let r = firstRow; r <= lastRow; r++) {
            const firstColumn = Math.floor(camera.left / Math.sqrt(3) - r / 2) - 1;
            const lastColumn = Math.ceil(camera.right / Math.sqrt(3) - r / 2) + 1;
            for (let q = firstColumn; q <= lastColumn; q++) {
                const key = String([q, r]);
                const onRoute = routeTiles.has(key);
                const milestone = milestonesByHex.get(key);
                const noise = Math.sin(q * 127.1 + r * 311.7) * 43758.5453;
                const sample = noise - Math.floor(noise);
                const origin = point(q, r, 0);
                const border = 3.45 + 0.38 * Math.sin(origin.z * 0.52);
                const west = Math.max(0, -origin.x - border);
                const east = Math.max(0, origin.x - border);
                const biome = west > 0 ? alpine : east > 0 ? sand : grass;
                const height = routeHeight + Math.min(1.7, west * 0.32) - Math.min(0.39, east * 0.12);
                const material = biome[Math.floor(sample * biome.length)];
                const tile = new THREE.Mesh(tileGeometry, material);
                tile.scale.y = height;
                tile.position.copy(point(q, r, height / 2));
                board.add(tile);

                if (milestone) {
                    const rim = new THREE.Mesh(rimGeometry, explored);
                    rim.position.copy(point(q, r, height + 0.015));
                    board.add(rim);
                    milestone.rim = rim;
                    tile.userData.milestone = milestone;
                    pickable.push(tile);
                }

                if (biome !== grass && !onRoute && !milestone) {
                    origin.y = height;
                    const variant = Math.abs(Math.sin(q * 45.7 + r * 18.3));
                    decorate(parts, biome, origin, sample, variant, q === oasisColumn && r === oasisRow);
                }
            }
        }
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
                gl_FragColor = vec4(color / totalWeight, 1.0);
                #include <colorspace_fragment>
            }`,
        depthTest: false,
        depthWrite: false,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), focus);
    screen.frustumCulled = false;

    updateScene = () => {
        for (const entry of milestones) {
            entry.rim.material = entry === selected ? active : explored;
        }
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        const ratio = renderer.getPixelRatio();
        focus.uniforms.terrainImage.value = target.texture;
        focus.uniforms.blurAxis.value.set(ratio / target.width, 0);
        renderer.setRenderTarget(horizontalBlur);
        renderer.render(screen, camera);
        focus.uniforms.terrainImage.value = horizontalBlur.texture;
        focus.uniforms.blurAxis.value.set(0, ratio / target.height);
        renderer.setRenderTarget(null);
        renderer.render(screen, camera);
    };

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
}
