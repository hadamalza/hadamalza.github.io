const demo = document.querySelector('#demo');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const description = demo.getAttribute('aria-label');

function updateLabel() {
  const action = demo.paused ? '영상 재생' : '영상 일시 정지';
  demo.setAttribute('aria-label', action + '. ' + description);
}

function toggleVideo() {
  if (demo.paused) demo.play().catch(updateLabel);
  else demo.pause();
}

demo.controls = false;
demo.tabIndex = 0;
demo.setAttribute('role', 'button');
demo.addEventListener('play', updateLabel);
demo.addEventListener('pause', updateLabel);
demo.addEventListener('click', toggleVideo);
demo.addEventListener('keydown', event => {
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    if (!event.repeat) toggleVideo();
  }
});
motion.addEventListener('change', () => { if (motion.matches) demo.pause(); });
updateLabel();
if (!motion.matches && !location.hash) demo.play().catch(updateLabel);

const gallery = document.querySelector('#gallery');
const previous = document.querySelector('#screens .previous');
const next = document.querySelector('#screens .next');
const [first, second] = gallery.children;

function updateArrows() {
  previous.disabled = gallery.scrollLeft <= 1;
  next.disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 1;
}

function moveGallery(direction) {
  const step = second.offsetLeft - first.offsetLeft;
  const index = Math.round(gallery.scrollLeft / step) + direction;
  gallery.scrollTo({ left: index * step, behavior: motion.matches ? 'instant' : 'smooth' });
}

previous.hidden = next.hidden = false;
previous.addEventListener('click', () => moveGallery(-1));
next.addEventListener('click', () => moveGallery(1));
gallery.addEventListener('scroll', updateArrows, {passive: true});
new ResizeObserver(updateArrows).observe(gallery);
gallery.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  moveGallery(event.key === 'ArrowLeft' ? -1 : 1);
});

// Touch and trackpads scroll natively. Allow a mouse to drag a screenshot too.
let drag;
gallery.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || !event.target.matches('img')) return;
  drag = { x: event.clientX, left: gallery.scrollLeft };
  gallery.setPointerCapture(event.pointerId);
  gallery.classList.add('dragging');
});
gallery.addEventListener('pointermove', event => {
  if (drag && gallery.hasPointerCapture(event.pointerId)) {
    gallery.scrollLeft = drag.left + drag.x - event.clientX;
  }
});
gallery.addEventListener('lostpointercapture', () => {
  if (!drag) return;
  drag = null;
  gallery.classList.remove('dragging');
  moveGallery(0);
});
