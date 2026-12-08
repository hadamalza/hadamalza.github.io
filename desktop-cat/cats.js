(() => {
  const floor = document.querySelector('.cat-floor');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scene = document.querySelector('.desktop-window');
  const teaser = window.DesktopCatTeaser ? new window.DesktopCatTeaser(scene) : null;
  const frameEnds = [0.24, 0.45, 0.54, 0.63, 0.75, 1];
  const configs = [
    { start: 0.08, speed: 26, direction: 1 },
    { start: 0.34, speed: 21, direction: -1 },
    { start: 0.61, speed: 29, direction: 1 },
    { start: 0.86, speed: 23, direction: -1 }
  ];
  const cats = [...floor.querySelectorAll('.walker')].map((element, index) => ({
    element, sprite: element.firstElementChild, ...configs[index],
    id: index, x: 0, y: 0, phase: index * 0.19, state: 'walk',
    since: 0, nextUse: 0, item: null, tier: 0
  }));
  const furniture = ['tower', 'scratcher'].map(kind => ({
    kind, element: floor.querySelector(`.${kind}`), owner: null,
    readyAt: kind === 'tower' ? 1 : 5, x: 0, width: 0, perch: 0
  }));
  const spriteWidth = cats[0].element.offsetWidth;
  let limit = 0, previous = null, animation = null, clock = 0, wasPlaying = false;
  const gap = () => Math.min(spriteWidth + 16, (limit - 8) / 3);

  function paint(cat) {
    let pose = 'walk', frame = 0;
    const frameWidth = 46;
    if (cat.state === 'up' || cat.state === 'down' || cat.state === 'pounce') { pose = 'jump'; frame = 7; }
    else if (cat.state === 'rest' || cat.state === 'pause1') { pose = 'sit'; frame = 6; }
    else if (cat.state === 'play' && !cat.playMoving) { pose = 'sit'; frame = 6; }
    else if (cat.state === 'disperse' && !cat.scatterMoving) { pose = 'sit'; frame = 6; }
    else if (cat.state === 'scratch') {
      pose = 'scratch'; frame = 8 + Math.floor((clock - cat.since) * 7) % 4;
    } else if (!motion.matches) frame = frameEnds.findIndex(end => cat.phase % 1 < end);
    cat.element.dataset.state = cat.state;
    cat.element.dataset.tier = String(cat.tier);
    cat.element.style.transform = `translate3d(${Math.round(cat.x)}px,${-Math.round(cat.y)}px,0)`;
    cat.sprite.dataset.pose = pose;
    cat.sprite.style.transform = `translateX(-50%) scaleX(${cat.direction})`;
    cat.sprite.style.backgroundPosition = `${-frame * frameWidth}px 0`;
  }

  function release(cat, reverse = true) {
    if (cat.item) {
      cat.item.owner = null;
      cat.item.readyAt = clock + (cat.item.kind === 'tower' ? 3 + Math.random() * 3 : 9 + Math.random() * 7);
      delete cat.item.element.dataset.owner;
    }
    cat.item = null; cat.state = 'walk'; cat.y = 0; cat.tier = 0;
    cat.nextUse = clock + 14 + Math.random() * 10;
    if (reverse) cat.direction *= -1;
  }

  function resize(initial = false) {
    limit = Math.max(8, floor.clientWidth - spriteWidth - 8);
    furniture.forEach(item => {
      const box = item.element.getBoundingClientRect();
      item.x = item.element.offsetLeft;
      item.width = box.width;
      item.perch = box.height * 176 / 208;
    });
    // Rebuild evenly spaced positions on resize, releasing reservations first.
    const ordered = initial ? cats : [...cats].sort((a, b) => a.x - b.x);
    ordered.forEach((cat, i) => {
      if (cat.item) release(cat);
      delete cat.scatterTarget;
      if (cat.state === 'disperse') cat.state = 'walk';
      cat.x = 8 + (limit - 8) * (initial ? cat.start : configs[i].start);
      paint(cat);
    });
  }

  function tryUse(cat) {
    if (clock < cat.nextUse) return;
    for (const item of furniture) {
      if (item.owner !== null || clock < item.readyAt) continue;
      let facing = cat.direction;
      if (item.kind === 'tower') continue;
      const left = item.x - 16, right = item.x + 40;
      if (Math.abs(cat.x - left) < 3) facing = 1;
      else if (Math.abs(cat.x - right) < 3) facing = -1;
      else continue;
      if (cats.some(other => other !== cat &&
          (Math.abs(other.x - cat.x) < gap() + 2 ||
           (groundBlock(other) !== null && Math.abs(groundBlock(other) - cat.x) < gap() + 2)))) continue;
      item.owner = cat.id; item.element.dataset.owner = String(cat.id);
      cat.item = item; cat.direction = facing; cat.since = clock;
      cat.state = 'scratch';
      cat.duration = 3 + Math.random() * 2;
      return;
    }
  }

  function towerPoint(tower, tier, center) {
    const scale = tower.width / 148;
    const left = tier === 1 ? 8 : 24, right = tier === 1 ? 116 : 132;
    return {
      x: Math.max(tower.x + left * scale + 2,
        Math.min(tower.x + right * scale - spriteWidth - 2,
          tower.x + center * scale - spriteWidth / 2)),
      y: tower.element.getBoundingClientRect().height * (tier === 1 ? 80 : 176) / 208
    };
  }

  function exits(tower) {
    return [tower.x - spriteWidth - 12, tower.x + tower.width + 12]
      .filter(x => x >= 8 && x <= limit).map(x => ({ x, y: 0 }));
  }

  function groundBlock(cat) {
    if (cat.state === 'scratch') return cat.x;
    if (cat.state === 'down') return cat.jump.to.x;
    return null;
  }

  function startJump(cat, state, to, seconds, lift) {
    cat.jump = { from: { x: cat.x, y: cat.y }, to, seconds, lift };
    cat.state = state; cat.since = clock;
    if (Math.abs(to.x - cat.x) > 0.5) cat.direction = Math.sign(to.x - cat.x);
  }

  function inviteToTower() {
    if (teaser?.active) return;
    const tower = furniture[0];
    if (tower.owner !== null || clock < tower.readyAt) return;
    const choices = cats.filter(cat => cat.state === 'walk' && clock >= cat.nextUse)
      .flatMap(cat => exits(tower).map(launch => ({ cat, launch, distance: Math.abs(cat.x - launch.x) })));
    choices.sort((a, b) => a.distance - b.distance);
    const choice = choices[0];
    if (!choice) return;
    const { cat, launch } = choice;
    const fromLeft = launch.x < tower.x;
    tower.owner = cat.id; tower.element.dataset.owner = String(cat.id);
    cat.item = tower; cat.target = launch.x; cat.state = 'approach'; cat.since = clock;
    cat.route = [towerPoint(tower, 1, fromLeft ? 52 : 88), towerPoint(tower, 2, fromLeft ? 92 : 52)];
    cat.leg = 0; cat.tier = 0;
    cat.duration = 6 + Math.random() * 4;
  }

  function useFurniture(cat, dt) {
    const elapsed = clock - cat.since;
    if (cat.state === 'approach') {
      const distance = cat.target - cat.x;
      if (Math.abs(distance) > 0.5) {
        cat.direction = Math.sign(distance);
        let next = cat.x + cat.direction * Math.min(Math.abs(distance), Math.max(36, cat.speed) * dt);
        cats.forEach(other => {
          if (other === cat) return;
          const block = groundBlock(other);
          if (block === null) return;
          if (cat.direction > 0 && block > cat.x) next = Math.min(next, block - gap());
          if (cat.direction < 0 && block < cat.x) next = Math.max(next, block + gap());
        });
        cat.x = next;
        cat.phase += dt / 0.6;
      }
      if (Math.abs(cat.target - cat.x) <= 0.5) {
        cat.x = cat.target;
        startJump(cat, 'up', cat.route[0], 0.65, 26);
      }
    } else if (cat.state === 'up' || cat.state === 'down') {
      const { from, to, seconds, lift } = cat.jump;
      const t = Math.min(1, elapsed / seconds);
      cat.x = from.x + (to.x - from.x) * t;
      cat.y = from.y + (to.y - from.y) * t + 4 * lift * t * (1 - t);
      if (t === 1) {
        cat.x = to.x; cat.y = to.y;
        if (cat.state === 'down') release(cat, false);
        else {
          cat.tier = cat.leg + 1;
          cat.state = cat.leg === 0 ? 'pause1' : 'rest'; cat.since = clock;
        }
      }
    } else if (cat.state === 'pause1' && elapsed >= 0.75) {
      cat.leg = 1;
      startJump(cat, 'up', cat.route[1], 0.65, 30);
    } else if (cat.state === 'rest' && elapsed >= cat.duration) {
      const landing = exits(cat.item).filter(point => !cats.some(other => other !== cat &&
        ((other.y < 46 && Math.abs(other.x - point.x) < gap() + 6) ||
         (groundBlock(other) !== null && Math.abs(groundBlock(other) - point.x) < gap() + 6))))
        .sort((a, b) => Math.abs(a.x - cat.x) - Math.abs(b.x - cat.x))[0];
      if (landing) startJump(cat, 'down', landing, 0.8, Math.max(34, cat.y * 0.35));
    } else if (cat.state === 'scratch' && elapsed >= cat.duration) release(cat);
  }

  function toyTarget(dt) {
    if (!teaser?.active) return null;
    const box = scene.getBoundingClientRect(), floorBox = floor.getBoundingClientRect();
    const nearest = [...cats].sort((a, b) => Math.abs(a.x + spriteWidth / 2 - teaser.pointer.x) - Math.abs(b.x + spriteWidth / 2 - teaser.pointer.x))[0];
    teaser.step(dt, nearest.x + spriteWidth / 2);
    const groundHeight = parseFloat(getComputedStyle(floor, '::before').height);
    return {
      x: Math.max(8, Math.min(limit, teaser.tip.x + box.left - floorBox.left - spriteWidth / 2)),
      y: floorBox.bottom - groundHeight - box.top - teaser.tip.y
    };
  }

  function disperseAfterPlay() {
    // Keep everyone's left-to-right order, using landing positions for cats
    // still in the air. A short spread avoids leaving the whole group in a pile.
    const group = cats.filter(cat => ['play', 'pounce'].includes(cat.state));
    const landingX = cat => cat.state === 'pounce' ? cat.jump.to.x : cat.x;
    group.sort((a, b) => landingX(a) - landingX(b) || a.id - b.id);
    if (!group.length) return;
    const spacing = Math.min(70, (limit - 8) / Math.max(1, group.length - 1));
    const average = group.reduce((sum, cat) => sum + landingX(cat), 0) / group.length;
    const destinations = group.map(landingX);
    for (let i = 1; i < destinations.length; i++) destinations[i] = Math.max(destinations[i], destinations[i - 1] + spacing);
    destinations[destinations.length - 1] = Math.min(limit, destinations[destinations.length - 1]);
    for (let i = destinations.length - 2; i >= 0; i--) destinations[i] = Math.min(destinations[i], destinations[i + 1] - spacing);
    const drift = average - destinations.reduce((sum, x) => sum + x, 0) / destinations.length;
    const shift = Math.max(8 - destinations[0], Math.min(limit - destinations[destinations.length - 1], drift));
    group.forEach((cat, index) => {
      cat.scatterTarget = destinations[index] + shift;
      cat.scatterStart = clock + Math.random() * 0.3;
      cat.scatterEnd = clock + 4.5 + Math.random() * 0.8;
      cat.scatterDirection = index < group.length / 2 ? -1 : 1;
      cat.nextUse = clock + 8;
      cat.scatterMoving = false;
      if (cat.state === 'play') cat.state = 'disperse';
    });
  }

  function disperse(cat, dt) {
    if (cat.state !== 'disperse') return false;
    const distance = cat.scatterTarget - cat.x;
    cat.scatterMoving = clock >= cat.scatterStart && Math.abs(distance) > 1;
    if (cat.scatterMoving) {
      cat.direction = Math.sign(distance);
      let next = cat.x + cat.direction * Math.min(Math.abs(distance), cat.speed * 1.45 * dt);
      cats.forEach(other => {
        if (other === cat) return;
        const block = groundBlock(other);
        if (block === null) return;
        if (cat.direction > 0 && block > cat.x) next = Math.min(next, block - gap());
        if (cat.direction < 0 && block < cat.x) next = Math.max(next, block + gap());
      });
      cat.x = Math.max(8, Math.min(limit, next)); cat.phase += dt / 0.62;
    }
    if (clock >= cat.scatterEnd) {
      cat.state = 'walk'; cat.direction = cat.scatterDirection;
      delete cat.scatterTarget;
    }
    return true;
  }

  function play(cat, dt, target) {
    // Always finish a leap, including when the pointer leaves the window.
    if (cat.state === 'pounce') {
      const { from, to, seconds, lift } = cat.jump;
      const t = Math.min(1, (clock - cat.since) / seconds);
      cat.x = from.x + (to.x - from.x) * t;
      cat.y = 4 * lift * t * (1 - t);
      if (target && !cat.swatted && Math.abs(cat.x - target.x) < 30 && Math.abs(cat.y + 28 - target.y) < 24) {
        teaser.swat(cat.direction > 0); cat.swatted = true;
      }
      if (t === 1) {
        cat.y = 0; cat.state = target ? 'play' : cat.scatterTarget !== undefined ? 'disperse' : 'walk';
        cat.playAt = clock + 0.7 + Math.random() * 1.3;
        cat.nextUse = clock + 6;
      }
      return true;
    }
    if (!target) {
      if (cat.state === 'play') { cat.state = 'walk'; cat.nextUse = clock + 6; }
      return false;
    }
    if (cat.state === 'rest') cat.duration = Math.min(cat.duration, 0.7);
    if (cat.state === 'approach' || cat.state === 'scratch') release(cat, false);
    if (cat.state !== 'walk' && cat.state !== 'play') return false;
    if (cat.playSlot === undefined) {
      const used = new Set(cats.filter(other => other !== cat && ['play', 'pounce'].includes(other.state)).map(other => other.playSlot));
      cat.playSlot = [0, 1, 2, 3].find(slot => !used.has(slot)) ?? cat.id;
    }
    cat.state = 'play';
    const spots = [0, -42, 42, -84, 84, -126, 126].map(offset => target.x + offset).filter(x => x >= 8 && x <= limit);
    const destination = spots[cat.playSlot] ?? spots[0];
    const distance = destination - cat.x;
    cat.playMoving = Math.abs(distance) > 3;
    if (cat.playMoving) {
      cat.direction = Math.sign(distance);
      let next = cat.x + cat.direction * Math.min(Math.abs(distance), (74 + cat.id * 5) * dt);
      cats.forEach(other => {
        if (other === cat) return;
        const block = groundBlock(other);
        if (block === null) return;
        if (cat.direction > 0 && block > cat.x) next = Math.min(next, block - gap());
        if (cat.direction < 0 && block < cat.x) next = Math.max(next, block + gap());
      });
      cat.x = Math.max(8, Math.min(limit, next)); cat.phase += dt / 0.48;
    } else if (Math.abs(target.x - cat.x) > 2) cat.direction = Math.sign(target.x - cat.x);
    if (Math.abs(target.x - cat.x) < 48 && target.y > -10 && target.y < 150 && clock >= (cat.playAt || 0)) {
      const landing = Math.max(8, Math.min(limit, cat.x + (target.x - cat.x) * 0.5));
      const safe = !cats.some(other => other !== cat && groundBlock(other) !== null && Math.abs(groundBlock(other) - landing) < gap());
      if (safe) {
        cat.swatted = false;
        startJump(cat, 'pounce', { x: landing, y: 0 }, 0.65 + Math.random() * 0.18, Math.max(20, Math.min(92, target.y - 20)));
      }
    }
    return true;
  }

  function tick(time) {
    const dt = previous === null ? 0 : Math.min((time - previous) / 1000, 0.05);
    previous = time; clock += dt;
    const target = toyTarget(dt);
    if (target && !wasPlaying) {
      cats.forEach(cat => {
        cat.playSlot = undefined; cat.playAt = clock + Math.random() * 0.7;
        delete cat.scatterTarget;
        if (cat.state === 'disperse') cat.state = 'walk';
      });
      [...cats].filter(cat => ['walk', 'approach', 'scratch', 'play'].includes(cat.state))
        .sort((a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x))
        .forEach((cat, index) => { cat.playSlot = index; });
    }
    if (!target && wasPlaying) disperseAfterPlay();
    wasPlaying = !!target;
    inviteToTower();
    // Walkers pass each other and go beneath the tower. Keep clear of a
    // scratching cat or a cat descending to its reserved landing spot.
    cats.forEach(cat => {
      if (play(cat, dt, target)) return;
      if (disperse(cat, dt)) return;
      if (cat.state !== 'walk') { useFurniture(cat, dt); return; }
      let next = cat.x + cat.direction * cat.speed * dt;
      let low = 8, high = limit;
      cats.forEach(other => {
        if (other === cat) return;
        const block = groundBlock(other);
        if (block === null) return;
        if (block > cat.x) high = Math.min(high, block - gap());
        else low = Math.max(low, block + gap());
      });
      if (next >= high) { next = high; cat.direction = -1; }
      if (next <= low) { next = low; cat.direction = 1; }
      cat.x = Math.max(8, Math.min(limit, next));
      cat.phase += dt / 0.72;
      tryUse(cat);
    });
    cats.forEach(paint);
    animation = requestAnimationFrame(tick);
  }

  function updateMotion() {
    cancelAnimationFrame(animation); previous = null;
    if (motion.matches) cats.forEach(cat => { if (cat.item) release(cat); });
    cats.forEach(paint);
    if (!motion.matches && !document.hidden) animation = requestAnimationFrame(tick);
  }
  resize(true);
  window.addEventListener('resize', () => { teaser?.hide(); resize(); });
  document.addEventListener('visibilitychange', updateMotion);
  motion.addEventListener('change', updateMotion);
  updateMotion();
})();
