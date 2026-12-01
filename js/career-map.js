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

    const terrain = [0x29443f, 0x35534a, 0x436056, 0x4d6452]
        .map((color) => new THREE.MeshLambertMaterial({ color }));
    const routeTerrain = new THREE.MeshLambertMaterial({ color: 0x606d4d });
    const routePaint = new THREE.MeshBasicMaterial({ color: 0xe9a75b });
    const explored = new THREE.MeshBasicMaterial({ color: 0xadc4ad });
    const active = new THREE.MeshBasicMaterial({ color: 0xffda92 });
    const needles = new THREE.MeshLambertMaterial({ color: 0x213f36 });
    const treeGeometry = new THREE.ConeGeometry(0.19, 0.62, 5);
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
        pickable.length = 0;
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
                const ridge = (1 + Math.cos(q * 0.68 + r * 0.87)) / 2;
                const height = onRoute || milestone ? routeHeight : 0.14 + 0.25 * ridge + 0.14 * sample;
                const material = onRoute ? routeTerrain : terrain[Math.floor(sample * terrain.length)];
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

                if (!onRoute && !milestone && ridge > 0.5 && sample > 0.62) {
                    const tree = new THREE.Mesh(treeGeometry, needles);
                    tree.position.copy(point(q, r, height + 0.27));
                    board.add(tree);
                }
            }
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
                float radius = 14.0 * smoothstep(0.98, 8.0, distanceToRoute);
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

        const unitsPerPixel = Math.max(6.3 / slot.height, 10 / slot.width);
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
