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

const canvasHost = map.querySelector(".career-map-canvas");
const canvas = document.createElement("canvas");
const context = canvas.getContext("webgl2", { antialias: true, alpha: false });

// Keep the HTML timeline usable if WebGL or the Three.js module is unavailable.
if (context) {
    import("https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.min.js")
        .then(createScene)
        .catch((error) => console.warn("Could not load the 3D career map.", error));
}

function createScene(THREE) {
    const renderer = new THREE.WebGLRenderer({ canvas, context });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x101f21);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x101f21, 13, 30);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
    camera.position.set(0, 10, 11);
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

    for (let r = -9; r <= 9; r++) {
        for (let q = -13; q <= 13; q++) {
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
            scene.add(tile);

            if (milestone) {
                const rim = new THREE.Mesh(rimGeometry, explored);
                rim.position.copy(point(q, r, height + 0.015));
                scene.add(rim);
                milestone.rim = rim;
                tile.userData.milestone = milestone;
                pickable.push(tile);
            }

            if (!onRoute && !milestone && ridge > 0.5 && sample > 0.62) {
                const tree = new THREE.Mesh(treeGeometry, needles);
                tree.position.copy(point(q, r, height + 0.27));
                scene.add(tree);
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

    updateScene = () => {
        for (const entry of milestones) {
            entry.rim.material = entry === selected ? active : explored;
        }
        renderer.render(scene, camera);
    };

    function resize() {
        const { clientWidth: width, clientHeight: height } = canvasHost;
        if (!width || !height) return;
        const aspect = width / height;
        const viewHeight = Math.max(6.3, 10 / aspect);
        camera.top = viewHeight / 2;
        camera.bottom = -camera.top;
        camera.right = camera.top * aspect;
        camera.left = -camera.right;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
        updateScene();
        for (const { hex: [q, r], link } of milestones) {
            const anchor = point(q, r, routeHeight + 0.1).project(camera);
            link.style.setProperty("--marker-x", `${(anchor.x + 1) * 50}%`);
            link.style.setProperty("--marker-y", `${(1 - anchor.y) * 50}%`);
        }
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

    canvas.addEventListener("pointermove", (event) => {
        canvas.style.cursor = pick(event) ? "pointer" : "";
    });
    canvas.addEventListener("click", (event) => {
        const milestone = pick(event);
        if (milestone) navigateTo(milestone);
    });

    canvasHost.append(canvas);
    map.classList.add("has-scene");
    resize();
    new ResizeObserver(resize).observe(canvasHost);
}
