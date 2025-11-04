function changeGreeting() {
  const el = document.getElementById('greeting');
  if (!el) return;
  el.textContent = el.textContent === 'Hello!' ? 'Hello, World!' : 'Hello!';
}

function changeColor() {
  // Target the greeting button's text color instead of the printed greeting
  const el = document.getElementById('greetBtn');
  if (!el) return;
  // Toggle between red and default color on the button's text
  const current = window.getComputedStyle(el).color;
  if (current === 'rgb(255, 0, 0)') {
    el.style.color = '';
  } else {
    el.style.color = 'red';
  }
}

/* Draggable notepad implementation */
let _notepadZ = 1000;
let _allTooltipsVisible = false;
let _editingTitleEdited = false;
let _editingTitleEnabled = false;
// Remember which tooltips were visible when a global hide was performed.
// Map<noteId, { pinned: boolean }>
let _tooltipsPreviouslyVisible = new Map();
function initNotepad() {
  const notepad = document.getElementById('notepad');
  if (!notepad) return;
  const header = notepad.querySelector('.notepad-header');
  const textarea = document.getElementById('notepad-text');
  const notepadTitle = document.getElementById('notepad-title');
  const closeBtn = document.getElementById('notepad-close');

  // Load saved content
  textarea.value = localStorage.getItem('notepadContent') || '';

  // Save on input
  textarea.addEventListener('input', () => {
    localStorage.setItem('notepadContent', textarea.value);
  });

  // Close button hides the notepad
  closeBtn.addEventListener('click', () => {
    notepad.style.display = 'none';
  });

  // Notepad title click: allow editing only when in edit/new mode
  if (notepadTitle) {
    notepadTitle.addEventListener('click', () => {
      // Enable editing of title when user is actively editing a note or has pressed New
      if (_editingNoteId || _editingTitleEnabled) {
        notepadTitle.contentEditable = 'true';
        notepadTitle.focus();
        // flag to store title on save
        _editingTitleEdited = true;
      }
    });

    // When the title loses focus, disable editing
    notepadTitle.addEventListener('blur', () => {
      if (notepadTitle.contentEditable === 'true') {
        notepadTitle.contentEditable = 'false';
      }
    });
  }

  // Save button saves current notepad content into sidebar notes
  const saveBtn = document.getElementById('notepad-save');
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      saveNoteFromNotepad();
    });
  }

  // New button clears editing state so subsequent save creates a new note
  const newBtn = document.getElementById('notepad-new');
  if (newBtn) {
    newBtn.addEventListener('click', () => {
      _editingNoteId = null; // stop editing any existing note
      textarea.value = '';
      // also clear autosaved notepadContent to avoid confusion
      try { localStorage.setItem('notepadContent', ''); } catch(e) {}
      // prepare title editing for new note
      _editingTitleEdited = false;
      _editingTitleEnabled = true;
      if (notepadTitle) { notepadTitle.textContent = 'Notepad'; }
      bringToFront(notepad);
      textarea.focus();
    });
  }

  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  header.addEventListener('mousedown', (e) => {
    dragging = true;
    const rect = notepad.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    bringToFront(notepad);
    document.body.style.userSelect = 'none';
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    notepad.style.left = (e.clientX - offsetX) + 'px';
    notepad.style.top = (e.clientY - offsetY) + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (dragging) {
      dragging = false;
      document.body.style.userSelect = '';
    }
  });

  // Touch support (basic)
  header.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    dragging = true;
    const rect = notepad.getBoundingClientRect();
    offsetX = t.clientX - rect.left;
    offsetY = t.clientY - rect.top;
    bringToFront(notepad);
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    const t = e.touches[0];
    notepad.style.left = (t.clientX - offsetX) + 'px';
    notepad.style.top = (t.clientY - offsetY) + 'px';
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchend', () => {
    dragging = false;
  });

  // Ensure notepad appears above other UI
  bringToFront(notepad);
}

function bringToFront(el) {
  _notepadZ += 1;
  el.style.zIndex = _notepadZ;
}

// Initialize notepad when script loads (script is included at end of body)
initNotepad();

/* Sidebar + notes management */
function getSavedNotes() {
  try {
    return JSON.parse(localStorage.getItem('savedNotes') || '[]');
  } catch (e) { return []; }
}

function setSavedNotes(notes) {
  localStorage.setItem('savedNotes', JSON.stringify(notes));
}

function saveNoteFromNotepad() {
  const ta = document.getElementById('notepad-text');
  if (!ta) return;
  const content = ta.value || '';
  const trimmed = content.trim();
  if (!trimmed) return alert('Cannot save empty note');
  const notepadTitleEl = document.getElementById('notepad-title');
  let headerTitle = '';
  if (notepadTitleEl && _editingTitleEdited) {
    headerTitle = (notepadTitleEl.textContent || '').trim();
  }
  const notes = getSavedNotes();
  const title = headerTitle || (trimmed.split('\n')[0] || '').slice(0, 60);
  if (_editingNoteId) {
    // update existing
    const idx = notes.findIndex(n => n.id === _editingNoteId);
    if (idx !== -1) {
      const editedId = _editingNoteId;
      notes[idx].content = content;
      notes[idx].title = title;
      setSavedNotes(notes);
      renderSidebarNotes();
      // Update any visible tooltip for this note in-place
      const tooltipInfo = _tooltips.get(editedId);
      if (tooltipInfo) {
        const t = tooltipInfo.element;
        const titleEl = t.querySelector('.tooltip-title');
        const bodyEl = t.querySelector('.tooltip-body');
        if (titleEl) titleEl.textContent = title || '(note)';
        if (bodyEl) bodyEl.textContent = content || '';
      }
      _editingNoteId = null;
      ta.value = ''; // Clear notepad after saving edit
      // Reset notepad header title back to default
      if (notepadTitleEl) notepadTitleEl.textContent = 'Notepad';
      // reset title editing flags
      _editingTitleEdited = false;
      _editingTitleEnabled = false;
      return;
    }
  }
  const id = Date.now();
  notes.unshift({ id, title, content });
  setSavedNotes(notes);
  renderSidebarNotes();
  ta.value = ''; // Clear notepad after saving new note
  // Reset notepad header title back to default
  if (notepadTitleEl) notepadTitleEl.textContent = 'Notepad';
  // reset title editing flags
  _editingTitleEdited = false;
  _editingTitleEnabled = false;
}

function renderSidebarNotes() {
  const list = document.getElementById('sidebar-list');
  if (!list) return;
  list.innerHTML = '';
  const notes = getSavedNotes();
  notes.forEach(note => {
    const item = document.createElement('div');
    item.className = 'sidebar-item';
    item.setAttribute('data-id', note.id);
    // Create delete button for sidebar item
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = note.title || note.content.slice(0, 60) || '(empty)';
    const actions = document.createElement('div');
    actions.className = 'actions';

    const delBtn = document.createElement('button');
    delBtn.title = 'Delete';
    delBtn.innerHTML = '🗑️';
    delBtn.addEventListener('click', (ev) => { ev.stopPropagation(); deleteNote(note.id); });

    actions.appendChild(delBtn);
    item.appendChild(title);
    item.appendChild(actions);

    // Hover shows temporary tooltip preview
    item.addEventListener('mouseenter', (e) => {
      showNoteTooltip(note, e.currentTarget, false);
    });
    item.addEventListener('mouseleave', () => {
      const tooltipInfo = _tooltips.get(note.id);
      if (tooltipInfo && !tooltipInfo.element.classList.contains('pinned')) {
        hideTooltip(note.id);
        // Clear saved position for unpinned tooltips
        tooltipInfo.position = null;
      }
    });
    // Click pins/unpins tooltip
    item.addEventListener('click', (e) => {
      togglePinTooltip(note, e);
    });

    list.appendChild(item);
  });
}

// Edit and delete
let _editingNoteId = null;
function editNote(id) {
  const notes = getSavedNotes();
  const note = notes.find(n => n.id === id);
  if (!note) return;
  const ta = document.getElementById('notepad-text');
  if (!ta) return;
  ta.value = note.content;
  _editingNoteId = id;
  // Load note title into the notepad header so user can edit it if desired
  const notepadTitleEl = document.getElementById('notepad-title');
  if (notepadTitleEl) {
    notepadTitleEl.textContent = note.title || 'Notepad';
  }
  // enable title editing while editing this note
  _editingTitleEdited = false;
  _editingTitleEnabled = true;
  toggleNotepad(true);
  bringToFront(document.getElementById('notepad'));
  // Don't hide tooltip - it will update when note is saved
}

function deleteNote(id) {
  if (!confirm('Delete this note?')) return;
  let notes = getSavedNotes();
  notes = notes.filter(n => n.id !== id);
  setSavedNotes(notes);
  renderSidebarNotes();
  
  // Remove tooltip if it exists
  const tooltipInfo = _tooltips.get(id);
  if (tooltipInfo) {
    tooltipInfo.element.remove();
    _tooltips.delete(id);
  }
}

/* Tooltip handling */
const _tooltips = new Map(); // Map<noteId, {element, position}>
let _tooltipDrag = { dragging: false, offsetX: 0, offsetY: 0, element: null };

function createTooltip(noteId) {
  // Return existing if available
  if (_tooltips.has(noteId)) {
    const tooltip = _tooltips.get(noteId);
    tooltip.element.style.display = 'block';
    return tooltip.element;
  }

  const t = document.createElement('div');
  t.className = 'note-tooltip';
  t.setAttribute('data-note-id', noteId);
  t.style.display = 'none';
  t.innerHTML = `
    <div class="note-tooltip-header">
      <strong class="tooltip-title"></strong>
      <div class="actions">
        <button class="tooltip-edit" title="Edit note">✏️</button>
        <button class="tooltip-close" title="Close">×</button>
      </div>
    </div>
    <div class="tooltip-body note-tooltip-body"></div>
  `;
  document.body.appendChild(t);

  _tooltips.set(noteId, { 
    element: t,
    position: null // Will store {left, top} when positioned
  });

  // Wire tooltip buttons
  t.querySelector('.tooltip-close').addEventListener('click', () => {
    // When closed from the tooltip UI, unpin and clear saved position so
    // subsequent hovers don't treat it as pinned. Only clicking the sidebar
    // should pin a tooltip.
    const info = _tooltips.get(noteId);
    if (info) {
      info.element.classList.remove('pinned');
      info.position = null;
    }
    hideTooltip(noteId);
  });

  // Edit button opens note in notepad
  t.querySelector('.tooltip-edit').addEventListener('click', () => {
    editNote(noteId);
  });

  // Make tooltip draggable by header
  const header = t.querySelector('.note-tooltip-header');
  header.style.cursor = 'move';
  header.addEventListener('mousedown', (e) => {
    _tooltipDrag.dragging = true;
    _tooltipDrag.element = t;
    const rect = t.getBoundingClientRect();
    _tooltipDrag.offsetX = e.clientX - rect.left;
    _tooltipDrag.offsetY = e.clientY - rect.top;
    document.body.style.userSelect = 'none';
    bringToFront(t);
  });

  return t;
}

// Global handlers for tooltip dragging
document.addEventListener('mousemove', (e) => {
  if (!_tooltipDrag.dragging || !_tooltipDrag.element) return;
  const t = _tooltipDrag.element;
  const noteId = t.getAttribute('data-note-id');
  const left = e.clientX - _tooltipDrag.offsetX;
  const top = e.clientY - _tooltipDrag.offsetY;
  t.style.left = left + 'px';
  t.style.top = top + 'px';
  // Save position
  if (_tooltips.has(noteId)) {
    _tooltips.get(noteId).position = { left, top };
  }
});

document.addEventListener('mouseup', () => {
  if (_tooltipDrag.dragging) {
    _tooltipDrag.dragging = false;
    _tooltipDrag.element = null;
    document.body.style.userSelect = '';
  }
});

function showNoteTooltip(note, source, shouldPin = false) {
  const t = createTooltip(note.id);
  const titleEl = t.querySelector('.tooltip-title');
  const bodyEl = t.querySelector('.tooltip-body');
  titleEl.textContent = note.title || '(note)';
  bodyEl.textContent = note.content || '';

  const tooltipInfo = _tooltips.get(note.id);
  // If tooltip already visible, do not reposition it on hover. If we're pinning, ensure position is saved.
  if (tooltipInfo && tooltipInfo.element.style.display !== 'none') {
    // If pinning and position not saved, save current coords
    if (shouldPin && (!tooltipInfo.position || tooltipInfo.position == null)) {
      const rect = tooltipInfo.element.getBoundingClientRect();
      tooltipInfo.position = { left: rect.left, top: rect.top };
    }
    bringToFront(tooltipInfo.element);
    return;
  }

  // show temporarily so we can measure if needed
  t.style.display = 'block';

  // Determine bounding rect to position tooltip: prefer to the right of the sidebar if open
  let rect = null;
  if (source && source.currentTarget && source.currentTarget.getBoundingClientRect) rect = source.currentTarget.getBoundingClientRect();
  else if (source && source.getBoundingClientRect) rect = source.getBoundingClientRect();
  else if (source && source.clientX != null) rect = { left: source.clientX, right: source.clientX, top: source.clientY, bottom: source.clientY };

  const tRect = t.getBoundingClientRect();
  const sb = document.getElementById('sidebar');
  let desiredLeft = (rect ? rect.right + 12 : (window.innerWidth/2 - tRect.width/2));
  // if sidebar is open, prefer placing tooltip to the right of sidebar
  if (sb && sb.classList.contains('open')) {
    const sbRect = sb.getBoundingClientRect();
    desiredLeft = Math.max(desiredLeft, sbRect.right + 12);
  }
  // if tooltip would be off-screen to the right, try placing it to the left of the source
  if (desiredLeft + tRect.width > window.innerWidth - 8 && rect) {
    desiredLeft = rect.left - tRect.width - 12;
  }
  // final clamp
  desiredLeft = Math.min(Math.max(8, desiredLeft), Math.max(8, window.innerWidth - tRect.width - 8));

  // vertical placement: try to align to top of source, but clamp
  let desiredTop = (rect ? rect.top : window.innerHeight/2 - tRect.height/2) + 0;
  desiredTop = Math.min(Math.max(8, desiredTop), Math.max(8, window.innerHeight - tRect.height - 8));

  t.style.left = desiredLeft + 'px';
  t.style.top = desiredTop + 'px';
  bringToFront(t);
  // Save position only if pinning; temporary tooltips won't persist
  if (shouldPin) {
    if (tooltipInfo) tooltipInfo.position = { left: desiredLeft, top: desiredTop };
  }
}

function hideNoteTooltipUnlessPinned(noteId) {
  const tooltipInfo = _tooltips.get(noteId);
  if (!tooltipInfo) return;
  const t = tooltipInfo.element;
  if (t.classList.contains('pinned')) return;
  hideTooltip(noteId);
}

function hideTooltip(noteId) {
  const tooltipInfo = _tooltips.get(noteId);
  if (!tooltipInfo) return;
  tooltipInfo.element.style.display = 'none';
}

function togglePinTooltip(note, event) {
  let tooltipInfo = _tooltips.get(note.id);
  if (!tooltipInfo) {
    // Show and pin new tooltip
    showNoteTooltip(note, event.currentTarget || event, true);
    tooltipInfo = _tooltips.get(note.id);
    if (tooltipInfo) tooltipInfo.element.classList.add('pinned');
  } else {
    const t = tooltipInfo.element;
    if (t.classList.contains('pinned')) {
      // Unpin and hide
      t.classList.remove('pinned');
      tooltipInfo.position = null; // Clear saved position
      hideTooltip(note.id);
    } else {
      // Show and pin existing
      showNoteTooltip(note, event.currentTarget || event, true);
      t.classList.add('pinned');
    }
  }
}

/* Sidebar open/close and keyboard shortcuts */
function toggleSidebar(force) {
  const sb = document.getElementById('sidebar');
  if (!sb) return;
  const shouldOpen = typeof force === 'boolean' ? force : !sb.classList.contains('open');
  sb.classList.toggle('open', shouldOpen);
  sb.setAttribute('aria-hidden', !shouldOpen);
  // If sidebar just opened, ensure notepad is not hidden behind it
  if (shouldOpen) {
    const np = document.getElementById('notepad');
    if (np) {
      // get sidebar right edge and notepad rect
      const sbRect = sb.getBoundingClientRect();
      const npRect = np.getBoundingClientRect();
      // if notepad is overlapping the sidebar, move it to the right of the sidebar
      if (npRect.left < sbRect.right + 8) {
        np.style.left = (sbRect.right + 12) + 'px';
        bringToFront(np);
      }
    }
  }
}

function toggleNotepad(force) {
  const np = document.getElementById('notepad');
  if (!np) return;
  const isHidden = np.style.display === 'none';
  const shouldShow = typeof force === 'boolean' ? force : isHidden;
  np.style.display = shouldShow ? '' : 'none';
  if (shouldShow) {
    // Ensure notepad is visible above sidebar and not hidden behind it
    const sb = document.getElementById('sidebar');
    if (sb && sb.classList.contains('open')) {
      const sbRect = sb.getBoundingClientRect();
      const npRect = np.getBoundingClientRect();
      if (npRect.left < sbRect.right + 8) {
        np.style.left = (sbRect.right + 12) + 'px';
      }
    }
    bringToFront(np);
  }
}

// Wire sidebar controls
document.addEventListener('DOMContentLoaded', () => {
  renderSidebarNotes();
  const sbClose = document.getElementById('sidebar-close');
  if (sbClose) sbClose.addEventListener('click', () => toggleSidebar(false));
  const sbClear = document.getElementById('sidebar-clear');
  if (sbClear) sbClear.addEventListener('click', () => { if(confirm('Clear all saved notes?')){ setSavedNotes([]); renderSidebarNotes(); } });
  const sbToggleTooltips = document.getElementById('sidebar-toggle-tooltips');
  if (sbToggleTooltips) sbToggleTooltips.addEventListener('click', () => toggleAllTooltips());
});

// Keyboard shortcuts: left-hand friendly
// q => toggle sidebar, w => toggle notepad
document.addEventListener('keydown', (e) => {
  const target = e.target;
  const tag = target && target.tagName;
  // ignore when typing in inputs or textareas or contentEditable
  if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return;
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault();
      toggleSidebar();
    } else if (e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      toggleNotepad();
    } else if (e.key === 'e' || e.key === 'E') {
      // Toggle all tooltips (left-hand friendly)
      e.preventDefault();
      toggleAllTooltips();
    }
  }
});

function toggleAllTooltips(force) {
  // Decide whether to show or hide based on explicit force, or actual
  // current tooltip visibility. This avoids desync when tooltips are shown
  // individually (pinned) but the global flag isn't in sync.
  const anyTooltipVisible = Array.from(_tooltips.values()).some(info => info.element && info.element.style.display !== 'none');
  const shouldShow = typeof force === 'boolean' ? force : !anyTooltipVisible;
  const notes = getSavedNotes();
  const sb = document.getElementById('sidebar');
  const sbRect = sb ? sb.getBoundingClientRect() : { right: 0, top: 0 };

  if (shouldShow) {
    // Restore only the tooltips that were visible when hide was invoked.
    // If there is no recorded set, do nothing (avoid showing all tooltips unexpectedly).
    if (_tooltipsPreviouslyVisible.size === 0) {
      // nothing was hidden previously — nothing to restore
      _allTooltipsVisible = true;
      return;
    }
    const idsToShow = Array.from(_tooltipsPreviouslyVisible.keys()).map(id => Number(id));

    const startLeft = (sbRect.right || 0) + 12;
    let top = (sbRect.top || 12) + 12;
    const gap = 12;

    idsToShow.forEach(id => {
      const note = notes.find(n => n.id === id);
      if (!note) return; // might have been deleted
      const t = createTooltip(note.id);
      const titleEl = t.querySelector('.tooltip-title');
      const bodyEl = t.querySelector('.tooltip-body');
      titleEl.textContent = note.title || '(note)';
      bodyEl.textContent = note.content || '';

      const recorded = _tooltipsPreviouslyVisible.get(id) || {};
      const recordedPos = recorded.position || null;
      const info = _tooltips.get(note.id);
      if (recordedPos) {
        t.style.left = recordedPos.left + 'px';
        t.style.top = recordedPos.top + 'px';
        t.style.display = 'block';
        if (info) info.position = { left: recordedPos.left, top: recordedPos.top };
      } else if (info && info.position) {
        t.style.left = info.position.left + 'px';
        t.style.top = info.position.top + 'px';
        t.style.display = 'block';
      } else {
        t.style.left = startLeft + 'px';
        t.style.top = top + 'px';
        t.style.display = 'block';
        if (info) info.position = { left: startLeft, top };
      }

      // Restore pinned state if it was pinned before hiding
      const wasPinned = recorded && recorded.pinned;
      if (wasPinned) t.classList.add('pinned');

      bringToFront(t);
      top += (t.getBoundingClientRect().height || 120) + gap;
    });

    // Clear the record — next hide will record anew
    _tooltipsPreviouslyVisible.clear();
    _allTooltipsVisible = true;
  } else {
    // Record which tooltips are currently visible (and whether they are pinned),
    // then hide only those. Keep saved positions intact so restore will reuse them.
  _tooltipsPreviouslyVisible.clear();
    _tooltips.forEach((info, id) => {
      const isVisible = info.element && info.element.style.display !== 'none';
      if (isVisible) {
        const pinned = info.element.classList.contains('pinned');
        // capture the element's current on-screen position (preferred) so we
        // restore exactly where it was. Fall back to info.position if getBoundingClientRect fails.
        let pos = null;
        try {
          if (info.element) {
            const r = info.element.getBoundingClientRect();
            pos = { left: r.left, top: r.top };
          }
        } catch (e) {
          pos = info.position || null;
        }
        if (!pos) pos = info.position || null;
        _tooltipsPreviouslyVisible.set(id, { pinned, position: pos });
        info.element.style.display = 'none';
      }
    });
    _allTooltipsVisible = false;
  }
}

// Export for module environments (no-op in browser) — keeps functions accessible when testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { changeGreeting, changeColor };
}
