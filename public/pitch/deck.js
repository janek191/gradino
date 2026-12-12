const slides = [...document.querySelectorAll(".slide")];
const count = document.querySelector("#count");
const progress = document.querySelector("#progress");
const dots = document.querySelector("#dots");
let current = 0;

slides.forEach((slide, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", slide.dataset.title || `Slide ${index + 1}`);
  button.addEventListener("click", () => go(index));
  dots.append(button);
});

const observer = new IntersectionObserver(
  (entries) => {
    const visible = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    current = slides.indexOf(visible.target);
    mark(current);
  },
  { threshold: [0.55] },
);

slides.forEach((slide) => observer.observe(slide));

function mark(index) {
  slides.forEach((slide, i) => slide.classList.toggle("on", i === index));
  count.textContent = `${String(index + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
  progress.style.width = `${((index + 1) / slides.length) * 100}%`;
  [...dots.children].forEach((dot, i) => dot.setAttribute("aria-current", i === index ? "true" : "false"));
  const active = slides[index];
  active.querySelectorAll("[data-count]").forEach((node) => {
    if (node.dataset.done) return;
    node.dataset.done = "1";
    const target = Number(node.dataset.count);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 700);
      node.textContent = Math.round(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(tick);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) node.textContent = String(target);
    else requestAnimationFrame(tick);
  });
}

function go(index) {
  const next = Math.max(0, Math.min(slides.length - 1, index));
  slides[next].scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

document.querySelector("#next").addEventListener("click", () => go(current + 1));
document.querySelector("#prev").addEventListener("click", () => go(current - 1));

document.addEventListener("keydown", (event) => {
  if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(event.key)) {
    event.preventDefault();
    go(current + 1);
  }
  if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) {
    event.preventDefault();
    go(current - 1);
  }
  if (event.key === "Home") go(0);
  if (event.key === "End") go(slides.length - 1);
});

let touchX = 0;
document.addEventListener("touchstart", (event) => {
  touchX = event.changedTouches[0].clientX;
}, { passive: true });
document.addEventListener("touchend", (event) => {
  const delta = event.changedTouches[0].clientX - touchX;
  if (Math.abs(delta) < 50) return;
  go(current + (delta < 0 ? 1 : -1));
});

mark(0);
