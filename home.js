// Homepage demo. Kept out of the page so that the site can refuse all inline scripts.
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
