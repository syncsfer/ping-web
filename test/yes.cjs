// Says yes to the app's own questions, as soon as they appear. Set window.wait to answer by hand.
module.exports = p => {
  p.on('dialog', d => d.accept()); // leaving the page during a call
  const ready = p.addInitScript(() => { new MutationObserver(() => { const yes = !window.wait && document.querySelector('.ask[open] .yes'); if (yes) yes.click(); }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] }); }).catch(() => {}), open = p.goto.bind(p);
  p.goto = async (...a) => { await ready; return open(...a); }; // or the page could load first
};
