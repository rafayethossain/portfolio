/* ==========================================================================
   Rafayet Hossain — Three.js scenes
   Three scenes that feel alive without shouting: hero constellation,
   handoff network, module constellation.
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

const mod = (x, m) => ((x % m) + m) % m;
const easeInOut = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

/* Soft radial glow texture, tinted per sprite material. */
let glowTexture = null;
function getGlowTexture() {
	if (glowTexture) return glowTexture;
	const size = 64;
	const cv = document.createElement("canvas");
	cv.width = size;
	cv.height = size;
	const ctx = cv.getContext("2d");
	const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
	g.addColorStop(0, "rgba(255, 255, 255, 1)");
	g.addColorStop(0.3, "rgba(255, 255, 255, 0.62)");
	g.addColorStop(0.62, "rgba(255, 255, 255, 0.2)");
	g.addColorStop(1, "rgba(255, 255, 255, 0)");
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, size, size);
	glowTexture = new THREE.CanvasTexture(cv);
	glowTexture.colorSpace = THREE.SRGBColorSpace;
	return glowTexture;
}

function makeGlow(color, size, opacity) {
	const sprite = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map: getGlowTexture(),
			color,
			transparent: true,
			opacity,
			depthWrite: false,
		})
	);
	sprite.scale.setScalar(size);
	sprite.renderOrder = 0;
	return sprite;
}

/* Small orbiting dots around a hub. */
function makeOrbiters(defs, parent, geo) {
	const list = defs.map((def) => {
		const mesh = new THREE.Mesh(
			geo,
			new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85 })
		);
		mesh.renderOrder = 2;
		mesh.scale.setScalar(def.size);
		parent.add(mesh);
		return Object.assign({}, def, { mesh });
	});
	return {
		update(t, isStatic) {
			list.forEach((s) => {
				const a = isStatic ? s.phase : t * s.speed + s.phase;
				const x = Math.cos(a) * s.rx;
				const y = Math.sin(a) * s.ry;
				const c = Math.cos(s.tilt);
				const sn = Math.sin(s.tilt);
				s.mesh.position.set(x * c - y * sn, x * sn + y * c, Math.sin(a * 1.6 + s.phase) * 0.26);
				s.mesh.scale.setScalar(s.size * (isStatic ? 1 : 0.88 + 0.22 * Math.sin(a * 2 + s.phase)));
			});
		},
	};
}

/* A travelling pulse: bright head, soft glow, short fading trail. */
function makePacket(parent, opts) {
	const { color, pulseGeo, trailSize } = opts;
	const group = new THREE.Group();
	group.visible = false;

	const trails = [];
	for (let j = 0; j < opts.trailCount; j++) {
		const sprite = new THREE.Sprite(
			new THREE.SpriteMaterial({
				map: getGlowTexture(),
				color,
				transparent: true,
				opacity: 0,
				depthWrite: false,
			})
		);
		sprite.scale.setScalar(trailSize - j * 0.08);
		sprite.renderOrder = 1;
		group.add(sprite);
		trails.push(sprite);
	}

	const glow = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map: getGlowTexture(),
			color,
			transparent: true,
			opacity: 0,
			depthWrite: false,
		})
	);
	glow.renderOrder = 2;
	group.add(glow);

	const head = new THREE.Mesh(
		pulseGeo,
		new THREE.MeshBasicMaterial({
			color: COLORS.paper,
			transparent: true,
			opacity: 0,
			depthWrite: false,
		})
	);
	head.renderOrder = 3;
	group.add(head);

	parent.add(group);
	return { group, head, glow, trails };
}

/* Pointer tilt target for a host element (desktop pointers only). */
function trackPointer(host, target) {
	if (!host || !FINE_POINTER || REDUCED) return;
	host.addEventListener(
		"pointermove",
		(e) => {
			const r = host.getBoundingClientRect();
			if (!r.width || !r.height) return;
			target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
			target.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
		},
		{ passive: true }
	);
	host.addEventListener(
		"pointerleave",
		() => {
			target.x = 0;
			target.y = 0;
		},
		{ passive: true }
	);
}

/* --------------------------------------------------------------------------
   1. Hero constellation — drifting, twinkling nodes with live links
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
	const nodes = [];

	const dotGeo = new THREE.SphereGeometry(0.09, 6, 5);
	for (let i = 0; i < COUNT; i++) {
		const base = new THREE.Vector3(
			(Math.random() - 0.5) * SPREAD.x,
			(Math.random() - 0.5) * SPREAD.y,
			(Math.random() - 0.5) * SPREAD.z
		);
		const accent = i % 9 === 0;
		const mat = new THREE.MeshBasicMaterial({
			color: accent ? COLORS.copperSoft : COLORS.lavSoft,
			transparent: true,
			opacity: accent ? 0.72 : 0.55,
			depthWrite: false,
		});
		const mesh = new THREE.Mesh(dotGeo, mat);
		mesh.position.copy(base);
		if (accent) mesh.scale.setScalar(1.9);
		mesh.renderOrder = 1;
		group.add(mesh);

		const node = {
			mesh,
			mat,
			base,
			baseScale: accent ? 1.9 : 1,
			baseOpacity: accent ? 0.72 : 0.55,
			phase: Math.random() * Math.PI * 2,
			speed: 0.22 + Math.random() * 0.4,
			drift: 0.3 + Math.random() * 0.5,
			twinkle: 0.7 + Math.random() * 1.1,
			glow: null,
		};
		if (accent) {
			node.glow = makeGlow(COLORS.copperSoft, 1.5, 0.34);
			node.glow.position.copy(base);
			group.add(node.glow);
		}
		nodes.push(node);
	}

	// fireflies: a few larger glows wandering the field
	const fireflies = [];
	[
		{ color: COLORS.copperSoft, size: 0.85, opacity: 0.36, seed: 0.3 },
		{ color: COLORS.lavSoft, size: 0.95, opacity: 0.34, seed: 1.9 },
		{ color: COLORS.copperSoft, size: 0.7, opacity: 0.3, seed: 3.4 },
		{ color: COLORS.lavSoft, size: 0.8, opacity: 0.3, seed: 4.7 },
		{ color: COLORS.copperSoft, size: 0.65, opacity: 0.28, seed: 5.6 },
	].forEach((f, i) => {
		const sprite = makeGlow(f.color, f.size, f.opacity);
		group.add(sprite);
		fireflies.push(
			Object.assign({}, f, {
				sprite,
				amp: 3 + (i % 3) * 1.1,
				speed: 0.16 + (i % 2) * 0.07,
			})
		);
	});

	// links only between near neighbours, so the field stays sparse
	const MAX_DIST = 7.5;
	const links = [];
	for (let i = 0; i < nodes.length; i++) {
		for (let j = i + 1; j < nodes.length; j++) {
			if (nodes[i].base.distanceTo(nodes[j].base) < MAX_DIST) links.push([i, j]);
		}
	}

	const linkPositions = new Float32Array(links.length * 6);
	const linkGeo = new THREE.BufferGeometry();
	const linkAttr = new THREE.BufferAttribute(linkPositions, 3);
	linkAttr.setUsage(THREE.DynamicDrawUsage);
	linkGeo.setAttribute("position", linkAttr);
	const linkMat = new THREE.LineBasicMaterial({
		color: COLORS.lav,
		transparent: true,
		opacity: 0.2,
		depthWrite: false,
	});
	const linkLines = new THREE.LineSegments(linkGeo, linkMat);
	linkLines.frustumCulled = false;
	group.add(linkLines);

	function updateNodes(t, isStatic) {
		nodes.forEach((n) => {
			const m = n.mesh;
			if (isStatic) {
				m.position.copy(n.base);
				m.scale.setScalar(n.baseScale);
				n.mat.opacity = n.baseOpacity;
				if (n.glow) {
					n.glow.position.copy(n.base);
					n.glow.material.opacity = 0.34;
					n.glow.scale.setScalar(1.5);
				}
				return;
			}
			m.position.set(
				n.base.x + Math.sin(t * n.speed + n.phase) * n.drift,
				n.base.y + Math.cos(t * n.speed * 0.8 + n.phase * 1.6) * n.drift * 0.85,
				n.base.z + Math.sin(t * n.speed * 0.6 + n.phase * 0.7) * n.drift * 0.6
			);
			const tw = 0.5 + 0.5 * Math.sin(t * n.twinkle + n.phase * 2.3);
			m.scale.setScalar(n.baseScale * (0.88 + tw * 0.26));
			n.mat.opacity = n.baseOpacity * (0.62 + tw * 0.5);
			if (n.glow) {
				n.glow.position.copy(m.position);
				n.glow.material.opacity = 0.24 + tw * 0.26;
				n.glow.scale.setScalar(1.3 + tw * 0.5);
			}
		});
	}

	function updateFireflies(t, isStatic) {
		fireflies.forEach((f) => {
			if (isStatic) {
				f.sprite.position.set(Math.sin(f.seed) * f.amp, Math.cos(f.seed * 1.7) * f.amp * 0.6, Math.sin(f.seed * 2.1) * 3);
				f.sprite.material.opacity = f.opacity;
				return;
			}
			f.sprite.position.set(
				Math.sin(t * f.speed + f.seed) * f.amp + Math.sin(t * f.speed * 2.3 + f.seed * 2) * 0.9,
				Math.cos(t * f.speed * 0.8 + f.seed * 1.7) * f.amp * 0.6,
				Math.sin(t * f.speed * 1.3 + f.seed * 3) * 3.2
			);
			f.sprite.material.opacity = f.opacity * (0.62 + 0.38 * Math.sin(t * 0.9 + f.seed));
		});
	}

	function updateLinks() {
		let idx = 0;
		for (let k = 0; k < links.length; k++) {
			const a = nodes[links[k][0]].mesh.position;
			const b = nodes[links[k][1]].mesh.position;
			linkPositions[idx++] = a.x;
			linkPositions[idx++] = a.y;
			linkPositions[idx++] = a.z;
			linkPositions[idx++] = b.x;
			linkPositions[idx++] = b.y;
			linkPositions[idx++] = b.z;
		}
		linkAttr.needsUpdate = true;
	}

	function drawStatic() {
		updateNodes(0, true);
		updateFireflies(0, true);
		updateLinks();
		linkMat.opacity = 0.2;
		group.rotation.set(0.1, 0.5, 0);
		renderer.render(scene, camera);
	}

	/* sizing */
	function resize() {
		const w = canvas.clientWidth || canvas.parentElement.clientWidth;
		const h = canvas.clientHeight || canvas.parentElement.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		if (REDUCED) drawStatic();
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

		group.rotation.y += dt * 0.05;
		group.rotation.x = Math.sin(t * 0.16) * 0.06;
		group.rotation.z = Math.cos(t * 0.11) * 0.035;

		const ease = 1 - Math.exp(-dt * 2.4);
		camera.position.x += (targetX * 1.9 - camera.position.x) * ease;
		camera.position.y += (-targetY * 1.3 - camera.position.y) * ease;
		camera.lookAt(0, 0, 0);

		updateNodes(t, false);
		updateFireflies(t, false);
		updateLinks();
		linkMat.opacity = 0.16 + 0.045 * Math.sin(t * 0.5);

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
		drawStatic();
	} else {
		let inView = true;
		watchVisibility(
			canvas,
			() => { inView = true; if (!document.hidden) start(); },
			() => { inView = false; stop(); }
		);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) stop();
			else if (inView) start();
		});
		start();
	}
}

/* --------------------------------------------------------------------------
   2. Handoff network — needs flow in, converge on the analyst, ship out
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

	/* flow rhythm: five gifts in, then five builds out, on a loop */
	const CYCLE = 6.4;
	const STEP = 0.5;
	const DUR_IN = 1.6;
	const OUT_DELAY = 0.2;
	const DUR_OUT = 1.65;
	const SEG = 32;
	const TRAIL = 3;
	const TRAIL_GAP = 0.055;

	const v = new THREE.Vector3();
	const nodeGeo = new THREE.SphereGeometry(0.17, 10, 8);
	const pulseGeo = new THREE.SphereGeometry(0.085, 8, 6);
	const rippleGeo = new THREE.RingGeometry(0.92, 1.0, 56);
	const satGeo = new THREE.SphereGeometry(0.075, 8, 6);

	/* outer nodes: copper in (business), lavender out (build) */
	const leftNodes = [];
	const rightNodes = [];
	for (let i = 0; i < COUNT_SIDE; i++) {
		const f = COUNT_SIDE === 1 ? 0 : i / (COUNT_SIDE - 1) - 0.5;
		const y = f * SPREAD_Y;
		const z = Math.sin((f + 0.5) * Math.PI) * -1.6;

		const lMat = new THREE.MeshBasicMaterial({ color: COLORS.copperSoft, transparent: true, opacity: 0.82 });
		const l = new THREE.Mesh(nodeGeo, lMat);
		l.position.set(LEFT_X, y, z);
		l.renderOrder = 1;
		root.add(l);
		const lGlow = makeGlow(COLORS.copperSoft, 0.9, 0.32);
		lGlow.position.set(LEFT_X, y, z);
		root.add(lGlow);
		leftNodes.push({ mesh: l, mat: lMat, glow: lGlow, base: new THREE.Vector3(LEFT_X, y, z), phase: 0.4 + i * 1.37 });

		const rMat = new THREE.MeshBasicMaterial({ color: COLORS.lavSoft, transparent: true, opacity: 0.82 });
		const r = new THREE.Mesh(nodeGeo, rMat);
		r.position.set(RIGHT_X, y, z);
		r.renderOrder = 1;
		root.add(r);
		const rGlow = makeGlow(COLORS.lavSoft, 0.9, 0.32);
		rGlow.position.set(RIGHT_X, y, z);
		root.add(rGlow);
		rightNodes.push({ mesh: r, mat: rMat, glow: rGlow, base: new THREE.Vector3(RIGHT_X, y, z), phase: 1.1 + i * 1.37 });
	}

	/* the analyst node: copper core, soft glow, thin halo, orbiting satellites */
	const centre = new THREE.Mesh(
		new THREE.SphereGeometry(0.34, 14, 12),
		new THREE.MeshBasicMaterial({ color: COLORS.copper, transparent: true, opacity: 0.95 })
	);
	centre.renderOrder = 2;
	root.add(centre);

	const centreGlow = makeGlow(COLORS.copperSoft, 2.3, 0.34);
	root.add(centreGlow);

	const ring = new THREE.Mesh(
		new THREE.RingGeometry(0.62, 0.66, 60),
		new THREE.MeshBasicMaterial({
			color: COLORS.copperSoft,
			transparent: true,
			opacity: 0.34,
			side: THREE.DoubleSide,
			depthWrite: false,
		})
	);
	ring.renderOrder = 1;
	root.add(ring);

	const orbiters = makeOrbiters(
		[
			{ rx: 1.12, ry: 0.4, tilt: -0.35, speed: 0.95, phase: 0.3, color: COLORS.copper, size: 1 },
			{ rx: 1.48, ry: 0.52, tilt: 0.42, speed: -0.7, phase: 2.2, color: COLORS.copperSoft, size: 0.85 },
			{ rx: 1.78, ry: 0.6, tilt: -0.12, speed: 0.52, phase: 4.1, color: COLORS.copper, size: 0.72 },
		],
		root,
		satGeo
	);

	/* ripples: one ring per inbound arrival at the hub */
	const ripples = [];
	for (let i = 0; i < COUNT_SIDE; i++) {
		const mesh = new THREE.Mesh(
			rippleGeo,
			new THREE.MeshBasicMaterial({
				color: COLORS.copperSoft,
				transparent: true,
				opacity: 0,
				side: THREE.DoubleSide,
				depthWrite: false,
			})
		);
		mesh.renderOrder = 1;
		mesh.visible = false;
		root.add(mesh);
		ripples.push(mesh);
	}

	/* links: slightly bowed spokes that follow the bobbing nodes */
	const links = [];

	function addLink(aPos, bPos, side, index, color, bow, lift, baseOpacity) {
		const pts = new Float32Array((SEG + 1) * 3);
		const geo = new THREE.BufferGeometry();
		const attr = new THREE.BufferAttribute(pts, 3);
		attr.setUsage(THREE.DynamicDrawUsage);
		geo.setAttribute("position", attr);
		const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: baseOpacity, depthWrite: false });
		const line = new THREE.Line(geo, mat);
		line.frustumCulled = false;
		root.add(line);
		const link = { pts, attr, mat, aPos, bPos, bow, lift, side, index, base: baseOpacity, phase: index * 1.13 };
		links.push(link);
		return link;
	}

	const inLinks = [];
	const outLinks = [];
	for (let k = 0; k < COUNT_SIDE; k++) {
		const bow = k % 2 === 0 ? 0.34 : -0.34;
		const lift = k % 2 === 0 ? 0.3 : -0.25;
		inLinks.push(addLink(leftNodes[k].mesh.position, centre.position, "in", k, COLORS.copperSoft, bow, lift, 0.44));
		outLinks.push(addLink(centre.position, rightNodes[k].mesh.position, "out", k, COLORS.lavSoft, -bow * 0.85, lift * 0.8, 0.48));
	}

	/* point on a link's quadratic curve at u (0 = start, 1 = end) */
	function linkPos(link, u, out) {
		const a = link.aPos;
		const b = link.bPos;
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const len = Math.hypot(dx, dy) || 1;
		const k = link.bow / len;
		const cx = (a.x + b.x) * 0.5 - dy * k;
		const cy = (a.y + b.y) * 0.5 + dx * k;
		const cz = (a.z + b.z) * 0.5 + link.lift;
		const w = 1 - u;
		out.set(
			w * w * a.x + 2 * w * u * cx + u * u * b.x,
			w * w * a.y + 2 * w * u * cy + u * u * b.y,
			w * w * a.z + 2 * w * u * cz + u * u * b.z
		);
		return out;
	}

	function updateLinks() {
		links.forEach((link) => {
			let idx = 0;
			for (let s = 0; s <= SEG; s++) {
				linkPos(link, s / SEG, v);
				link.pts[idx++] = v.x;
				link.pts[idx++] = v.y;
				link.pts[idx++] = v.z;
			}
			link.attr.needsUpdate = true;
		});
	}

	/* packets: one per link per cycle, timed in on the left and out on the right */
	const packets = [];
	for (let k = 0; k < COUNT_SIDE; k++) {
		const inbound = makePacket(root, {
			color: COLORS.copperSoft,
			pulseGeo,
			trailCount: TRAIL,
			trailSize: 0.34,
		});
		inbound.start = k * STEP;
		inbound.dur = DUR_IN;
		inbound.link = inLinks[k];
		packets.push(inbound);

		const outbound = makePacket(root, {
			color: COLORS.lavSoft,
			pulseGeo,
			trailCount: TRAIL,
			trailSize: 0.34,
		});
		outbound.start = k * STEP + DUR_IN + OUT_DELAY;
		outbound.dur = DUR_OUT;
		outbound.link = outLinks[k];
		packets.push(outbound);
	}

	function placePacket(p, u01, fade, trailAlpha) {
		const u = easeInOut(u01);
		const ta = trailAlpha === undefined ? 1 : trailAlpha;
		linkPos(p.link, u, v);
		p.head.position.copy(v);
		p.glow.position.copy(v);
		p.head.material.opacity = 0.95 * fade;
		p.glow.material.opacity = 0.75 * fade;
		p.glow.scale.setScalar(0.58 + 0.24 * Math.sin(u * Math.PI));
		for (let j = 0; j < p.trails.length; j++) {
			const sprite = p.trails[j];
			const tu = u - (j + 1) * TRAIL_GAP;
			if (tu <= 0) {
				sprite.material.opacity = 0;
				continue;
			}
			linkPos(p.link, tu, v);
			sprite.position.copy(v);
			sprite.material.opacity = fade * ta * (0.5 - j * 0.12) * (1 - tu * 0.35) * Math.min(1, tu * 5);
		}
	}

	function updateNode(n, t, bump, isStatic) {
		if (isStatic) {
			n.mesh.position.copy(n.base);
			n.mesh.scale.setScalar(1);
			n.mat.opacity = 0.82;
			n.glow.position.copy(n.base);
			n.glow.material.opacity = 0.34;
			n.glow.scale.setScalar(0.92);
			return;
		}
		n.mesh.position.set(
			n.base.x,
			n.base.y + Math.sin(t * 0.85 + n.phase) * 0.12,
			n.base.z + Math.cos(t * 0.6 + n.phase * 1.4) * 0.3
		);
		const tw = 0.5 + 0.5 * Math.sin(t * 1.4 + n.phase * 2.1);
		n.mesh.scale.setScalar(1 + bump * 0.62 + tw * 0.09);
		n.mat.opacity = Math.min(1, 0.78 + bump * 0.22);
		n.glow.position.copy(n.mesh.position);
		n.glow.material.opacity = 0.28 + bump * 0.5 + tw * 0.09;
		n.glow.scale.setScalar(0.86 + bump * 0.6 + tw * 0.14);
	}

	const pointer = { x: 0, y: 0 };
	let px = 0;
	let py = 0;
	trackPointer(canvas.closest(".handoff") || canvas.parentElement, pointer);

	function drawStatic() {
		leftNodes.forEach((n) => updateNode(n, 0, 0, true));
		rightNodes.forEach((n) => updateNode(n, 0, 0, true));
		centre.scale.setScalar(1);
		centreGlow.scale.setScalar(2.3);
		centreGlow.material.opacity = 0.36;
		ring.scale.setScalar(1);
		ring.material.opacity = 0.34;
		orbiters.update(0, true);
		ripples.forEach((r) => { r.visible = false; });
		updateLinks();
		// a calm frozen moment: pulses parked mid-flight on alternating links
		packets.forEach((p, i) => {
			const show = Math.floor(i / 2) % 2 === 0;
			p.group.visible = show;
			if (show) {
				placePacket(p, 0.5, 1, 0);
				p.link.mat.opacity = p.link.base + 0.22;
			} else {
				p.link.mat.opacity = p.link.base;
			}
		});
		root.rotation.set(0.02, 0.04, 0);
		renderer.render(scene, camera);
	}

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
		if (REDUCED) drawStatic();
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

		const ease = 1 - Math.exp(-dt * 2.4);
		px += (pointer.x - px) * ease;
		py += (pointer.y - py) * ease;

		// inbound arrivals: energy at the hub + expanding ripple
		let energy = 0;
		for (let k = 0; k < COUNT_SIDE; k++) {
			const age = mod(t - (k * STEP + DUR_IN), CYCLE);
			if (age < 0.9) energy += Math.exp(-age * 4.4);
			const r = ripples[k];
			if (age < 1.05) {
				const u = age / 1.05;
				r.visible = true;
				r.scale.setScalar(0.66 + u * 1.9);
				r.material.opacity = Math.pow(1 - u, 2) * 0.55;
			} else {
				r.visible = false;
			}
		}

		// outer nodes: bob, twinkle, and flash as packets leave or land
		leftNodes.forEach((n, k) => {
			const age = mod(t - k * STEP, CYCLE);
			updateNode(n, t, age < 0.7 ? Math.exp(-age * 6) : 0, false);
		});
		rightNodes.forEach((n, k) => {
			const age = mod(t - (k * STEP + DUR_IN + OUT_DELAY + DUR_OUT), CYCLE);
			updateNode(n, t, age < 0.7 ? Math.exp(-age * 6) : 0, false);
		});

		// hub pulse
		const breathe = Math.sin(t * 1.15) * 0.06;
		centre.scale.setScalar(1 + breathe + energy * 0.22);
		centreGlow.scale.setScalar(2.1 + energy * 0.9);
		centreGlow.material.opacity = 0.3 + energy * 0.4 + 0.04 * Math.sin(t * 1.15);
		ring.scale.setScalar(1 + Math.sin(t * 1.15) * 0.12 + energy * 0.3);
		ring.material.opacity = 0.28 + energy * 0.25;
		orbiters.update(t, false);

		// links follow the nodes, then brighten under their packet
		updateLinks();
		packets.forEach((p) => {
			const local = mod(t - p.start, CYCLE);
			if (local > p.dur) {
				p.group.visible = false;
				p.link.mat.opacity = p.link.base + Math.sin(t * 0.7 + p.link.phase) * 0.035;
				return;
			}
			p.group.visible = true;
			const u01 = local / p.dur;
			const fade = Math.min(1, u01 / 0.08, (1 - u01) / 0.1);
			placePacket(p, u01, fade);
			p.link.mat.opacity = p.link.base + 0.34 * Math.sin(Math.PI * u01);
		});

		// slow sway + pointer tilt
		root.rotation.y = Math.sin(t * 0.2) * 0.075 + px * 0.11;
		root.rotation.x = Math.cos(t * 0.16) * 0.028 + py * 0.075;
		root.rotation.z = Math.sin(t * 0.11) * 0.012;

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
		drawStatic();
	} else {
		let inView = true;
		watchVisibility(
			canvas,
			() => { inView = true; if (!document.hidden) start(); },
			() => { inView = false; stop(); }
		);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) stop();
			else if (inView) start();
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
	const ORBIT_SPEED = 0.1;
	const CYCLE = 9.6;
	const STEP = CYCLE / COUNT;
	const DUR = 1.75;
	const TRAIL = 3;
	const TRAIL_GAP = 0.055;

	const v = new THREE.Vector3();
	const pulseGeo = new THREE.SphereGeometry(0.085, 8, 6);
	const rippleGeo = new THREE.RingGeometry(0.9, 1.0, 44);
	const satGeo = new THREE.SphereGeometry(0.075, 8, 6);

	/* core: copper sphere, glow, and a slowly turning segmented halo */
	const core = new THREE.Mesh(
		new THREE.SphereGeometry(0.36, 14, 12),
		new THREE.MeshBasicMaterial({ color: COLORS.copper, transparent: true, opacity: 0.95 })
	);
	core.renderOrder = 2;
	root.add(core);

	const coreGlow = makeGlow(COLORS.copperSoft, 2.4, 0.34);
	root.add(coreGlow);

	const halo = new THREE.Group();
	const arcMat = new THREE.MeshBasicMaterial({
		color: COLORS.copperSoft,
		transparent: true,
		opacity: 0.42,
		side: THREE.DoubleSide,
		depthWrite: false,
	});
	for (let a = 0; a < 4; a++) {
		const arc = new THREE.Mesh(
			new THREE.RingGeometry(0.63, 0.67, 18, 1, (a * Math.PI) / 2 + 0.16, Math.PI / 2 - 0.32),
			arcMat
		);
		arc.renderOrder = 1;
		halo.add(arc);
	}
	root.add(halo);

	const orbiters = makeOrbiters(
		[
			{ rx: 1.15, ry: 0.42, tilt: -0.4, speed: 0.9, phase: 0.5, color: COLORS.copper, size: 1 },
			{ rx: 1.55, ry: 0.55, tilt: 0.35, speed: -0.65, phase: 2.4, color: COLORS.copperSoft, size: 0.85 },
			{ rx: 1.9, ry: 0.62, tilt: -0.1, speed: 0.48, phase: 4.6, color: COLORS.copper, size: 0.72 },
		],
		root,
		satGeo
	);

	/* twelve modules on a flattened orbit, each with its own spoke and packet */
	const nodeGeo = new THREE.SphereGeometry(0.19, 8, 6);
	const nodes = [];
	for (let i = 0; i < COUNT; i++) {
		const accent = i % 3 === 0;
		const color = accent ? COLORS.copperSoft : COLORS.lavSoft;
		const mat = new THREE.MeshBasicMaterial({
			color,
			transparent: true,
			opacity: accent ? 0.85 : 0.62,
		});
		const mesh = new THREE.Mesh(nodeGeo, mat);
		mesh.renderOrder = 1;
		root.add(mesh);

		const glow = makeGlow(color, accent ? 1.3 : 1.0, 0.3);
		root.add(glow);

		const pts = new Float32Array([0, 0, 0, 0, 0, 0]);
		const geo = new THREE.BufferGeometry();
		const attr = new THREE.BufferAttribute(pts, 3);
		attr.setUsage(THREE.DynamicDrawUsage);
		geo.setAttribute("position", attr);
		const lineMat = new THREE.LineBasicMaterial({
			color: COLORS.lav,
			transparent: true,
			opacity: 0.22,
			depthWrite: false,
		});
		const line = new THREE.Line(geo, lineMat);
		line.frustumCulled = false;
		root.add(line);

		nodes.push({
			mesh,
			mat,
			glow,
			pts,
			attr,
			line,
			lineMat,
			lineBase: 0.22,
			accent,
			baseAngle: (i / COUNT) * Math.PI * 2,
			phase: i * 0.83,
			baseOpacity: accent ? 0.85 : 0.62,
			baseScale: accent ? 1.4 : 1,
			baseGlow: accent ? 1.3 : 1.0,
		});
	}

	/* arrival ripples at the module nodes */
	const ripples = [];
	for (let i = 0; i < COUNT; i++) {
		const mesh = new THREE.Mesh(
			rippleGeo,
			new THREE.MeshBasicMaterial({
				color: nodes[i].accent ? COLORS.copperSoft : COLORS.lavSoft,
				transparent: true,
				opacity: 0,
				side: THREE.DoubleSide,
				depthWrite: false,
			})
		);
		mesh.renderOrder = 1;
		mesh.visible = false;
		root.add(mesh);
		ripples.push(mesh);
	}

	/* packets: one request leaves the core for each module on a rolling beat */
	const packets = [];
	for (let i = 0; i < COUNT; i++) {
		const n = nodes[i];
		const p = makePacket(root, {
			color: n.accent ? COLORS.copperSoft : COLORS.lavSoft,
			pulseGeo,
			trailCount: TRAIL,
			trailSize: 0.34,
		});
		p.start = i * STEP;
		p.dur = DUR;
		p.node = n;
		packets.push(p);
	}

	function placeNode(n, t, bump, isStatic) {
		const a = isStatic ? n.baseAngle : n.baseAngle + t * ORBIT_SPEED + Math.sin(t * 0.34 + n.phase) * 0.05;
		const r = isStatic ? RADIUS : RADIUS + Math.sin(t * 0.8 + n.phase) * 0.38;
		const x = Math.cos(a) * r;
		const y = Math.sin(a) * r * FLATTEN;
		const z = Math.sin(a * 2) * 0.9 + (isStatic ? 0 : Math.cos(t * 0.6 + n.phase) * 0.3);
		n.mesh.position.set(x, y, z);

		const tw = isStatic ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.35 + n.phase * 1.9);
		n.mesh.scale.setScalar(n.baseScale * (1 + bump * 0.6 + (isStatic ? 0 : tw * 0.08)));
		n.mat.opacity = Math.min(1, n.baseOpacity + bump * (1 - n.baseOpacity) + (isStatic ? 0 : tw * 0.06));
		n.glow.position.copy(n.mesh.position);
		n.glow.material.opacity = 0.24 + bump * 0.5 + (isStatic ? 0.06 : tw * 0.1);
		n.glow.scale.setScalar(n.baseGlow * (1 + bump * 0.55 + (isStatic ? 0 : tw * 0.12)));

		n.pts[3] = x;
		n.pts[4] = y;
		n.pts[5] = z;
		n.attr.needsUpdate = true;
	}

	function placePacket(p, u01, fade) {
		const u = easeInOut(u01);
		const n = p.node.mesh.position;
		p.head.position.copy(n).multiplyScalar(u);
		p.glow.position.copy(n).multiplyScalar(u);
		p.head.material.opacity = 0.95 * fade;
		p.glow.material.opacity = 0.75 * fade;
		p.glow.scale.setScalar(0.58 + 0.24 * Math.sin(u * Math.PI));
		for (let j = 0; j < p.trails.length; j++) {
			const sprite = p.trails[j];
			const tu = u - (j + 1) * TRAIL_GAP;
			if (tu <= 0) {
				sprite.material.opacity = 0;
				continue;
			}
			sprite.position.copy(n).multiplyScalar(tu);
			sprite.material.opacity = fade * (0.5 - j * 0.12) * (1 - tu * 0.35) * Math.min(1, tu * 5);
		}
	}

	const pointer = { x: 0, y: 0 };
	let px = 0;
	let py = 0;
	trackPointer(canvas.closest(".cs-visual") || canvas.parentElement, pointer);

	function drawStatic() {
		core.scale.setScalar(1);
		coreGlow.scale.setScalar(2.3);
		coreGlow.material.opacity = 0.36;
		halo.scale.setScalar(1);
		halo.rotation.z = 0.32;
		orbiters.update(0, true);
		ripples.forEach((r) => { r.visible = false; });
		nodes.forEach((n) => placeNode(n, 0, 0, true));
		packets.forEach((p, i) => {
			if (i % 2 === 0) {
				p.group.visible = true;
				placePacket(p, 0.55, 1);
				p.node.lineMat.opacity = p.node.lineBase + 0.22;
			} else {
				p.group.visible = false;
				p.node.lineMat.opacity = p.node.lineBase;
			}
		});
		root.rotation.set(0, 0.18, 0.03);
		renderer.render(scene, camera);
	}

	function resize() {
		const w = canvas.clientWidth || canvas.parentElement.clientWidth;
		const h = canvas.clientHeight || canvas.parentElement.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		const aspect = w / h;
		camera.aspect = aspect;
		const tan = Math.tan((45 / 2) * (Math.PI / 180));
		// extra vertical headroom: nodes bob and the ring tilts with the pointer
		const fitH = RADIUS * FLATTEN * 1.23;
		const fitW = RADIUS * 1.15;
		camera.position.z = Math.max(fitH / tan, fitW / (tan * aspect));
		camera.updateProjectionMatrix();
		if (REDUCED) drawStatic();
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

		const ease = 1 - Math.exp(-dt * 2.4);
		px += (pointer.x - px) * ease;
		py += (pointer.y - py) * ease;

		// core energy from departing requests
		let energy = 0;
		for (let i = 0; i < COUNT; i++) {
			const age = mod(t - i * STEP, CYCLE);
			if (age < 0.8) energy += Math.exp(-age * 5.5);
		}
		const breathe = Math.sin(t * 1.0) * 0.06;
		core.scale.setScalar(1 + breathe + energy * 0.16);
		coreGlow.scale.setScalar(2.2 + energy * 0.85 + 0.05 * Math.sin(t * 1.0));
		coreGlow.material.opacity = 0.3 + energy * 0.36;
		halo.scale.setScalar(1 + Math.sin(t * 1.0) * 0.12 + energy * 0.22);
		halo.rotation.z += dt * 0.45;
		orbiters.update(t, false);

		// modules orbit, twinkle and flash when a request lands
		nodes.forEach((n, i) => {
			const age = mod(t - (i * STEP + DUR), CYCLE);
			const bump = age < 0.75 ? Math.exp(-age * 5.5) : 0;
			placeNode(n, t, bump, false);
			const r = ripples[i];
			if (age < 0.85) {
				const u = age / 0.85;
				r.visible = true;
				r.position.copy(n.mesh.position);
				r.position.z += 0.05;
				r.scale.setScalar(0.36 + u * 1.0);
				r.material.opacity = Math.pow(1 - u, 2) * 0.5;
			} else {
				r.visible = false;
			}
		});

		// spokes brighten under the packets
		packets.forEach((p, i) => {
			const local = mod(t - p.start, CYCLE);
			if (local > DUR) {
				p.group.visible = false;
				p.node.lineMat.opacity = p.node.lineBase + Math.sin(t * 0.7 + i * 0.9) * 0.03;
				return;
			}
			p.group.visible = true;
			const u01 = local / DUR;
			const fade = Math.min(1, u01 / 0.08, (1 - u01) / 0.1);
			placePacket(p, u01, fade);
			p.node.lineMat.opacity = p.node.lineBase + 0.4 * Math.sin(Math.PI * u01);
		});

		root.rotation.y = Math.sin(t * 0.17) * 0.17 + px * 0.14;
		root.rotation.x = Math.cos(t * 0.13) * 0.04 + py * 0.08;
		root.rotation.z = Math.sin(t * 0.1) * 0.045;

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
		drawStatic();
	} else {
		let inView = true;
		watchVisibility(
			canvas,
			() => { inView = true; if (!document.hidden) start(); },
			() => { inView = false; stop(); }
		);
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) stop();
			else if (inView) start();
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
