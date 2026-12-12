const slides = [...document.querySelectorAll(".slide")];
const count = document.querySelector("#count");
const bar = document.querySelector("#progress span");
const dots = document.querySelector("#dots");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let current = 0;

slides.forEach((slide, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", slide.dataset.title || `Slide ${index + 1}`);
  button.addEventListener("click", () => go(index));
  dots.append(button);
});

function play(index) {
  const slide = slides[index];
  slide.querySelectorAll(".rise").forEach((node) => {
    node.style.animation = "none";
    void node.offsetWidth;
    node.style.animation = "";
  });
  slide.querySelectorAll("[data-from]").forEach((node) => {
    const from = Number(node.dataset.from);
    const to = Number(node.dataset.to);
    if (reduce) {
      node.textContent = String(to);
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 900);
      const eased = 1 - Math.pow(1 - t, 3);
      node.textContent = String(Math.round(from + (to - from) * eased));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => {
      node.textContent = String(to);
    }, 980);
  });
}

function mark(index) {
  current = index;
  slides.forEach((slide, i) => slide.classList.toggle("on", i === index));
  count.textContent = `${String(index + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
  bar.style.width = `${((index + 1) / slides.length) * 100}%`;
  [...dots.children].forEach((dot, i) => dot.setAttribute("aria-current", i === index ? "true" : "false"));
  play(index);
}

function go(index) {
  const next = Math.max(0, Math.min(slides.length - 1, index));
  slides[next].scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
}

const watcher = new IntersectionObserver(
  (entries) => {
    const visible = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    const index = slides.indexOf(visible.target);
    if (index !== current) mark(index);
  },
  { threshold: 0.6 },
);
slides.forEach((slide) => watcher.observe(slide));

document.querySelector("#next").addEventListener("click", () => go(current + 1));
document.querySelector("#prev").addEventListener("click", () => go(current - 1));

document.addEventListener("keydown", (event) => {
  const nextKeys = ["ArrowDown", "ArrowRight", "PageDown", " "];
  const prevKeys = ["ArrowUp", "ArrowLeft", "PageUp"];
  if (nextKeys.includes(event.key)) {
    event.preventDefault();
    go(current + 1);
  } else if (prevKeys.includes(event.key)) {
    event.preventDefault();
    go(current - 1);
  } else if (event.key === "Home") go(0);
  else if (event.key === "End") go(slides.length - 1);
});

let touchX = 0;
document.addEventListener("touchstart", (event) => {
  touchX = event.changedTouches[0].clientX;
}, { passive: true });
document.addEventListener("touchend", (event) => {
  const delta = event.changedTouches[0].clientX - touchX;
  if (Math.abs(delta) > 48) go(current + (delta < 0 ? 1 : -1));
});

mark(0);
