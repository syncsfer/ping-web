// Homepage demo and counters. Kept out of the page so that the site can refuse all inline scripts.
// Contact selection
function selectContact(name, addr) {
  document.getElementById('toField').value = addr;
  const sel = document.querySelectorAll('.card-selector')[1];
  if (sel) {
    sel.classList.remove('card-selector-empty');
    const initials = name.substring(0, 2).toUpperCase();
    sel.innerHTML = `
      <div class="card-selector-icon" style="background:linear-gradient(135deg,var(--accent),var(--accent-dark));font-size:11px">${initials}</div>
      <span class="card-selector-name">${name}</span>
      <svg class="card-selector-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>`;
  }
  document.getElementById('toField').dispatchEvent(new Event('input'));
  document.getElementById('msgField').focus();
}
// Divider button animation
document.getElementById('dividerBtn').addEventListener('click', function() {
  this.style.transform = 'rotate(180deg)';
  setTimeout(() => this.style.transform = '', 300);
});
// Counter animation
function animCount(el, target, suffix='') {
  let cur = 0; const step = target / 45;
  const timer = setInterval(() => {
    cur += step; if (cur >= target) { cur = target; clearInterval(timer); }
    if (target >= 1e6) el.textContent = (cur/1e6).toFixed(1) + 'M' + suffix;
    else if (target >= 1e3) el.textContent = (cur/1e3).toFixed(1) + 'K' + suffix;
    else el.textContent = Math.floor(cur) + suffix;
  }, 30);
}
const sObs = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) {
    animCount(document.getElementById('sv1'), 47500, '+');
    animCount(document.getElementById('sv2'), 2400000, '+');
    animCount(document.getElementById('sv4'), 5, '');
    sObs.unobserve(e.target);
  }});
}, { threshold: .3 });
sObs.observe(document.querySelector('.stats'));
