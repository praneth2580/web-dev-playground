/** Sidebar UX: collapsible sections, feature blocks, sticky scan bar */

const SECTION_STATE_KEY = 'netatlas_sidebar_sections';

/**
 * @param {string} id
 * @param {boolean} open
 */
function saveSectionState(id, open) {
  try {
    const state = JSON.parse(localStorage.getItem(SECTION_STATE_KEY) || '{}');
    state[id] = open;
    localStorage.setItem(SECTION_STATE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

function loadSectionState() {
  try {
    return JSON.parse(localStorage.getItem(SECTION_STATE_KEY) || '{}');
  } catch {
    return {};
  }
}

/**
 * @param {string} featureId e.g. check-port-scan
 * @param {string} blockId e.g. port-scan-block
 */
export function bindFeatureBlock(featureId, blockId) {
  const checkbox = document.getElementById(featureId);
  const block = document.getElementById(blockId);
  if (!checkbox || !block) return;

  const sync = () => {
    block.classList.toggle('is-enabled', checkbox.checked);
    block.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.closest('.feature-toggle')) return;
      el.disabled = !checkbox.checked;
    });
  };

  checkbox.addEventListener('change', sync);
  sync();
}

export function initSidebar() {
  const saved = loadSectionState();

  document.querySelectorAll('.sidebar-section').forEach((section) => {
    const id = section.dataset.section;
    if (id && saved[id] !== undefined) {
      section.open = saved[id];
    }

    section.addEventListener('toggle', () => {
      if (id) saveSectionState(id, section.open);
      updateDiscoveryBadge();
    });
  });

  bindFeatureBlock('check-subnet-enum', 'subnet-enum-block');
  bindFeatureBlock('check-path-enum', 'path-enum-block');
  bindFeatureBlock('check-port-scan', 'port-scan-block');

  document.querySelectorAll('[data-collapse-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.collapseTarget);
      if (target) {
        target.classList.toggle('is-collapsed');
        btn.setAttribute('aria-expanded', String(!target.classList.contains('is-collapsed')));
      }
    });
  });

  updateDiscoveryBadge();
}

/**
 * Count active discovery features for sidebar badge.
 */
export function updateDiscoveryBadge() {
  const badge = document.getElementById('discovery-badge');
  if (!badge) return;

  let count = 0;
  if (document.getElementById('check-subnet-enum')?.checked) count++;
  if (document.getElementById('check-path-enum')?.checked) count++;
  if (document.getElementById('check-port-scan')?.checked) count++;

  badge.textContent = String(count);
  badge.hidden = count === 0;
}
