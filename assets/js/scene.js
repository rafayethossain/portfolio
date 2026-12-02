/* ==========================================================================
   Rafayet Hossain — Three.js scenes
   Two restrained scenes: hero constellation, handoff network.
   Static-first: pause when hidden, one frame under reduced motion.
   ========================================================================== */

import * as THREE from "three";

const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE_POINTER = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

const COLORS = {
	lavSoft: 0x8d7fcf,
	lav: 0x574a93,
	lavDeep: 0x412f6b,
	copper: 0x9b5828,
	copperSoft: 0xc98a52,
	paper: 0xfbf8f1,
};

/* Shared: pause a scene when its canvas leaves the viewport. */
function watchVisibility(canvas, onShow, onHide) {
	if (!("IntersectionObserver" in window)) {
		onShow();
		return null;
	}
	const io = new IntersectionObserver(
		(entries) => {
			entries.forEach((entry) => {
				if (entry.isIntersecting) onShow();
				else onHide();
			});
		},
		{ rootMargin: "120px" }
	);
	io.observe(canvas);
	return io;
}

/* --------------------------------------------------------------------------
   1. Hero constellation — sparse nodes, faint links, slow drift
   -------------------------------------------------------------------------- */
function initHero(canvas) {
	const renderer = new THREE.WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
	camera.position.set(0, 0, 26);

	const group = new THREE.Group();
	scene.add(group);

	const COUNT = 46;
	const SPREAD = { x: 26, y: 15, z: 9 };
	const points = [];
	const positions = [];

	const dotGeo = new THREE.SphereGeometry(0.09, 6, 5);
	const dotMat = new THREE.MeshBasicMaterial({
		color: COLORS.lavSoft,
		transparent: true,
		opacity: 0.55,
		depthWrite: false,
	});

	for (let i = 0; i < COUNT; i++) {
		const p = new THREE.Vector3(
			(Math.random() - 0.5) * SPREAD.x,
			(Math.random() - 0.5) * SPREAD.y,
			(Math.random() - 0.5) * SPREAD.z
		);
		points.push(p);
		positions.push(p.x, p.y, p.z);

		const isAccent = i % 9 === 0;
		const mesh = new THREE.Mesh(dotGeo, isAccent ? dotMat.clone() : dotMat);
		if (isAccent) {
			mesh.material.color.setHex(COLORS.copperSoft);
			mesh.material.opacity = 0.5;
			mesh.scale.setScalar(1.9);
		}
		mesh.position.copy(p);
		group.add(mesh);
	}

	// links only between near neighbours, so the field stays sparse
	const linkVerts = [];
	const MAX_DIST = 7.5;
	for (let i = 0; i < points.length; i++) {
		for (let j = i + 1; j < points.length; j++) {
			if (points[i].distanceTo(points[j]) < MAX_DIST) {
				linkVerts.push(
					points[i].x, points[i].y, points[i].z,
					points[j].x, points[j].y, points[j].z
				);
			}
		}
	}

	const linkGeo = new THREE.BufferGeometry();
	linkGeo.setAttribute("position", new THREE.Float32BufferAttribute(linkVerts, 3));
	const linkMat = new THREE.LineBasicMaterial({
		color: COLORS.lav,
		transparent: true,
		opacity: 0.16,
		depthWrite: false,
	});
	group.add(new THREE.LineSegments(linkGeo, linkMat));

	/* sizing */
	function resize() {
		const w = canvas.clientWidth || canvas.parentElement.clientWidth;
		const h = canvas.clientHeight || canvas.parentElement.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	}

	/* pointer parallax, desktop only */
	let targetX = 0;
	let targetY = 0;
	if (FINE_POINTER && !REDUCED) {
		window.addEventListener(
			"pointermove",
			(e) => {
				targetX = (e.clientX / window.innerWidth - 0.5) * 2;
				targetY = (e.clientY / window.innerHeight - 0.5) * 2;
			},
			{ passive: true }
		);
	}

	let visible = true;
	let raf = null;
	const timer = new THREE.Timer();
	timer.connect(document);

	function frame() {
		if (!visible) { raf = null; return; }
		timer.update();
		const dt = Math.min(timer.getDelta(), 0.05);
		const t = timer.getElapsed();

		group.rotation.y += dt * 0.035;
		group.rotation.x = Math.sin(t * 0.12) * 0.05;
		group.rotation.z = Math.cos(t * 0.09) * 0.03;

		camera.position.x += (targetX * 1.4 - camera.position.x) * 0.028;
		camera.position.y += (-targetY * 0.9 - camera.position.y) * 0.028;
		camera.lookAt(0, 0, 0);

		renderer.render(scene, camera);
		raf = requestAnimationFrame(frame);
	}

	function start() {
		if (visible && !raf) { visible = true; frame(); }
		visible = true;
	}
	function stop() {
		visible = false;
		if (raf) { cancelAnimationFrame(raf); raf = null; }
	}

	resize();
	window.addEventListener("resize", resize, { passive: true });

	if (REDUCED) {
		group.rotation.set(0.1, 0.5, 0);
		renderer.render(scene, camera);
	} else {
		watchVisibility(canvas, start, stop);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) stop();
			else start();
		});
		start();
	}
}

/* --------------------------------------------------------------------------
   2. Handoff network — requirements flow in, converge on the analyst, ship out
   -------------------------------------------------------------------------- */
function initHandoff(canvas) {
	const renderer = new THREE.WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
	camera.position.set(0, 0, 20);

	const root = new THREE.Group();
	scene.add(root);

	const LEFT_X = -7.4;
	const RIGHT_X = 7.4;
	const COUNT_SIDE = 5;
	const SPREAD_Y = 4.4;

	const leftNodes = [];
	const rightNodes = [];

	const nodeGeo = new THREE.SphereGeometry(0.15, 8, 6);

	// the analyst node
	const centre = new THREE.Mesh(
		new THREE.SphereGeometry(0.34, 12, 10),
		new THREE.MeshBasicMaterial({ color: COLORS.copper, transparent: true, opacity: 0.95 })
	);
	root.add(centre);

	// a soft halo ring around the analyst node
	const ringGeo = new THREE.RingGeometry(0.62, 0.66, 48);
	const ringMat = new THREE.MeshBasicMaterial({
		color: COLORS.copperSoft,
		transparent: true,
		opacity: 0.35,
		side: THREE.DoubleSide,
		depthWrite: false,
	});
	const ring = new THREE.Mesh(ringGeo, ringMat);
	root.add(ring);

	for (let i = 0; i < COUNT_SIDE; i++) {
		const t = COUNT_SIDE === 1 ? 0 : i / (COUNT_SIDE - 1) - 0.5;
		const y = t * SPREAD_Y;
		const z = Math.sin(t * Math.PI) * -1.6;

		const l = new THREE.Mesh(
			nodeGeo,
			new THREE.MeshBasicMaterial({ color: COLORS.copperSoft, transparent: true, opacity: 0.7 })
		);
		l.position.set(LEFT_X, y, z);
		root.add(l);
		leftNodes.push(l);

		const r = new THREE.Mesh(
			nodeGeo,
			new THREE.MeshBasicMaterial({ color: COLORS.lavSoft, transparent: true, opacity: 0.7 })
		);
		r.position.set(RIGHT_X, y, z);
		root.add(r);
		rightNodes.push(r);
	}

	/* links: every outer node to the centre */
	const lineVerts = [];
	leftNodes.forEach((n) => {
		lineVerts.push(LEFT_X, n.position.y, n.position.z, 0, 0, 0);
	});
	rightNodes.forEach((n) => {
		lineVerts.push(0, 0, 0, RIGHT_X, n.position.y, n.position.z);
	});

	const lineGeo = new THREE.BufferGeometry();
	lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));
	const lineMat = new THREE.LineBasicMaterial({
		color: COLORS.lav,
		transparent: true,
		opacity: 0.22,
		depthWrite: false,
	});
	root.add(new THREE.LineSegments(lineGeo, lineMat));

	/* pulses: small dots travelling in, then out */
	const PULSES_PER_SIDE = 3;
	const pulses = [];
	const pulseGeo = new THREE.SphereGeometry(0.07, 6, 5);

	function makePulse(from, to) {
		const m = new THREE.Mesh(
			pulseGeo,
			new THREE.MeshBasicMaterial({
				color: COLORS.paper,
				transparent: true,
				opacity: 0.85,
				depthWrite: false,
			})
		);
		root.add(m);
		return { mesh: m, from, to };
	}

	leftNodes.forEach((n, i) => {
		if (i >= PULSES_PER_SIDE) return;
		const from = new THREE.Vector3(LEFT_X, n.position.y, n.position.z);
		pulses.push(makePulse(from, new THREE.Vector3(0, 0, 0)));
	});
	rightNodes.forEach((n, i) => {
		if (i >= PULSES_PER_SIDE) return;
		const to = new THREE.Vector3(RIGHT_X, n.position.y, n.position.z);
		pulses.push(makePulse(new THREE.Vector3(0, 0, 0), to));
	});

	function resize() {
		const w = canvas.clientWidth || canvas.parentElement.clientWidth;
		const h = canvas.clientHeight || canvas.parentElement.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		const aspect = w / h;
		camera.aspect = aspect;
		// frame the nodes so the outer clusters reach the labels
		camera.position.z = aspect >= 3 ? 9.6 : aspect >= 2.2 ? 11.8 : aspect >= 1.6 ? 15 : 18.5;
		camera.updateProjectionMatrix();
	}

	let visible = true;
	let raf = null;
	const timer = new THREE.Timer();
	timer.connect(document);

	function frame() {
		if (!visible) { raf = null; return; }
		timer.update();
		const t = timer.getElapsed();
		const dt = Math.min(timer.getDelta(), 0.05);

		// breathing
		centre.scale.setScalar(1 + Math.sin(t * 1.1) * 0.08);
		ring.scale.setScalar(1 + Math.sin(t * 1.1) * 0.16);
		ring.rotation.z += dt * 0.35;

		// pulses travel in then out on a repeating cycle
		pulses.forEach((p, i) => {
			const offset = i * 0.42;
			const cycle = (t * 0.42 + offset) % 3.2;
			const p01 = Math.min(cycle / 1.6, 1);
			// ease
			const e = p01 < 0.5 ? 2 * p01 * p01 : 1 - Math.pow(-2 * p01 + 2, 2) / 2;
			p.mesh.position.lerpVectors(p.from, p.to, e);
			p.mesh.material.opacity = Math.sin(p01 * Math.PI) * 0.85;
			const fadeOut = cycle > 1.6 ? 0 : 1;
			p.mesh.material.opacity *= fadeOut;
		});

		// gentle sway
		root.rotation.y = Math.sin(t * 0.18) * 0.09;
		root.rotation.x = Math.cos(t * 0.14) * 0.035;

		renderer.render(scene, camera);
		raf = requestAnimationFrame(frame);
	}

	function start() {
		visible = true;
		if (!raf) frame();
	}
	function stop() {
		visible = false;
		if (raf) { cancelAnimationFrame(raf); raf = null; }
	}

	resize();
	window.addEventListener("resize", resize, { passive: true });

	if (REDUCED) {
		// one static frame, pulses parked at their midpoint
		pulses.forEach((p) => {
			p.mesh.position.lerpVectors(p.from, p.to, 0.5);
			p.mesh.material.opacity = 0.5;
		});
		renderer.render(scene, camera);
	} else {
		watchVisibility(canvas, start, stop);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) stop();
			else start();
		});
		start();
	}
}

/* --------------------------------------------------------------------------
   3. Module constellation — twelve modules orbiting one requirements core
   -------------------------------------------------------------------------- */
function initModules(canvas) {
	const renderer = new THREE.WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);

	const root = new THREE.Group();
	scene.add(root);

	const COUNT = 12;
	const RADIUS = 8.4;
	const FLATTEN = 0.62;

	const core = new THREE.Mesh(
		new THREE.SphereGeometry(0.36, 14, 12),
		new THREE.MeshBasicMaterial({ color: COLORS.copper, transparent: true, opacity: 0.95 })
	);
	root.add(core);

	const halo = new THREE.Mesh(
		new THREE.RingGeometry(0.66, 0.7, 48),
		new THREE.MeshBasicMaterial({
			color: COLORS.copperSoft,
			transparent: true,
			opacity: 0.32,
			side: THREE.DoubleSide,
			depthWrite: false,
		})
	);
	root.add(halo);

	const nodeGeo = new THREE.SphereGeometry(0.19, 8, 6);
	const nodes = [];
	const lineVerts = [];

	for (let i = 0; i < COUNT; i++) {
		const a = (i / COUNT) * Math.PI * 2;
		const x = Math.cos(a) * RADIUS;
		const y = Math.sin(a) * RADIUS * FLATTEN;
		const z = Math.sin(a * 2) * 0.9;
		const accent = i % 3 === 0;

		const node = new THREE.Mesh(
			nodeGeo,
			new THREE.MeshBasicMaterial({
				color: accent ? COLORS.copperSoft : COLORS.lavSoft,
				transparent: true,
				opacity: accent ? 0.8 : 0.55,
			})
		);
		node.position.set(x, y, z);
		if (accent) node.scale.setScalar(1.4);
		root.add(node);
		nodes.push(node);

		lineVerts.push(x, y, z, 0, 0, 0);
	}

	const linkGeo = new THREE.BufferGeometry();
	linkGeo.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));
	root.add(
		new THREE.LineSegments(
			linkGeo,
			new THREE.LineBasicMaterial({
				color: COLORS.lav,
				transparent: true,
				opacity: 0.18,
				depthWrite: false,
			})
		)
	);

	/* three requests leaving the core for a module */
	const pulses = [];
	const pulseGeo = new THREE.SphereGeometry(0.08, 6, 5);
	[3, 7, 11].forEach((index) => {
		const mesh = new THREE.Mesh(
			pulseGeo,
			new THREE.MeshBasicMaterial({
				color: COLORS.paper,
				transparent: true,
				opacity: 0.85,
				depthWrite: false,
			})
		);
		root.add(mesh);
		pulses.push({ mesh, to: nodes[index].position.clone() });
	});

	function resize() {
		const w = canvas.clientWidth || canvas.parentElement.clientWidth;
		const h = canvas.clientHeight || canvas.parentElement.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		const aspect = w / h;
		camera.aspect = aspect;
		const tan = Math.tan((45 / 2) * (Math.PI / 180));
		const fitH = RADIUS * FLATTEN * 1.15;
		const fitW = RADIUS * 1.15;
		camera.position.z = Math.max(fitH / tan, fitW / (tan * aspect));
		camera.updateProjectionMatrix();
	}

	let visible = true;
	let raf = null;
	const timer = new THREE.Timer();
	timer.connect(document);

	function frame() {
		if (!visible) { raf = null; return; }
		timer.update();
		const t = timer.getElapsed();
		const dt = Math.min(timer.getDelta(), 0.05);

		core.scale.setScalar(1 + Math.sin(t * 0.9) * 0.07);
		halo.scale.setScalar(1 + Math.sin(t * 0.9) * 0.14);
		halo.rotation.z += dt * 0.22;

		pulses.forEach((p, i) => {
			const cycle = (t * 0.3 + i * 1.1) % 3.3;
			const p01 = Math.min(cycle / 1.65, 1);
			const e = p01 < 0.5 ? 2 * p01 * p01 : 1 - Math.pow(-2 * p01 + 2, 2) / 2;
			p.mesh.position.copy(p.to).multiplyScalar(e);
			p.mesh.material.opacity = Math.sin(p01 * Math.PI) * 0.8;
		});

		root.rotation.y = Math.sin(t * 0.14) * 0.2;
		root.rotation.z = Math.sin(t * 0.1) * 0.05;

		renderer.render(scene, camera);
		raf = requestAnimationFrame(frame);
	}

	function start() {
		visible = true;
		if (!raf) frame();
	}
	function stop() {
		visible = false;
		if (raf) { cancelAnimationFrame(raf); raf = null; }
	}

	resize();
	window.addEventListener("resize", resize, { passive: true });

	if (REDUCED) {
		root.rotation.set(0, 0.18, 0.03);
		renderer.render(scene, camera);
	} else {
		watchVisibility(canvas, start, stop);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) stop();
			else start();
		});
		start();
	}
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
function boot() {
	const heroCanvas = document.getElementById("hero-canvas");
	const handoffCanvas = document.getElementById("handoff-canvas");
	const moduleCanvas = document.getElementById("module-canvas");

	// hero scene is desktop-and-tablet only; small screens keep the portrait clean
	const wide = window.matchMedia("(min-width: 821px)");

	if (heroCanvas && wide.matches) {
		try { initHero(heroCanvas); } catch (err) { console.warn("hero scene skipped", err); }
	}
	if (handoffCanvas) {
		try {
			initHandoff(handoffCanvas);
		} catch (err) {
			// No WebGL: drop the empty canvas and let the labels stand as the diagram
			console.warn("handoff scene skipped", err);
			const handoff = handoffCanvas.closest(".handoff");
			if (handoff) handoff.classList.add("is-static");
		}
	}
	if (moduleCanvas) {
		try {
			initModules(moduleCanvas);
		} catch (err) {
			console.warn("module scene skipped", err);
			const figure = moduleCanvas.closest(".cs-visual");
			if (figure) figure.classList.add("is-static");
		}
	}
}

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", boot);
} else {
	boot();
}
