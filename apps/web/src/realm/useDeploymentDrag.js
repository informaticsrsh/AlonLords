import { useRef, useState } from 'react';
import { deploymentAnchor } from './deployment';
import { actorArt } from './art';

function fieldAt(x, y) {
  return document.elementFromPoint(x, y)?.closest('button[data-lane]');
}

export function useDeploymentDrag({ grid, ready, select, place }) {
  const gesture = useRef(null);
  const preview = useRef(null);
  const ignoreClick = useRef(false);
  const [dragging, setDragging] = useState(false);

  function begin(e) {
    if (!e.isPrimary || e.button !== 0) return;
    ignoreClick.current = false;
    const source = e.target.closest('button[data-soldier]');
    if (!source) return;
    const member = ready.find(m => m.instanceId === source.dataset.soldier);
    if (!member) return;
    source.setPointerCapture(e.pointerId);
    gesture.current = { source, member, pointer: e.pointerId, x: e.clientX, y: e.clientY };
  }

  function move(e) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const { clientX: x, clientY: y } = e;
    if (!g.moving) {
      if (Math.hypot(x - g.x, y - g.y) < 7) return;
      g.moving = true;
      ignoreClick.current = true;
      select(g.member.instanceId);
      preview.current.src = actorArt(g.member.unitId);
      setDragging(true);
    }
    preview.current.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-76%)';
    const field = fieldAt(x, y);
    if (field === g.hover) return;
    g.hover?.removeAttribute('data-drop');
    g.hover = field;
    if (field) field.setAttribute('data-drop', '');
  }

  function end(e, cancel = false) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    if (!g.moving) return;
    g.hover?.removeAttribute('data-drop');
    setDragging(false);
    if (cancel) return;
    const field = fieldAt(e.clientX, e.clientY);
    if (!field || field.dataset.soldier === g.member.instanceId) return;
    const row = Number(field.dataset.rank),
      column = Number(field.dataset.lane);
    const anchor = deploymentAnchor(grid, g.member, row, column);
    // Keep the usual leadership and occupied-position checks in selectCell.
    place(anchor?.row ?? row, column, g.member.instanceId);
  }

  return {
    dragging,
    preview,
    handlers: {
      onPointerDown: begin,
      onPointerMove: move,
      onPointerUp: e => end(e),
      onPointerCancel: e => end(e, true),
      onLostPointerCapture: e => end(e, true),
      onDragStart: e => e.preventDefault(),
      onKeyDown: e => {
        if (e.key === 'Escape' && gesture.current?.moving) {
          e.preventDefault();
          end({ pointerId: gesture.current.pointer }, true);
        }
      },
      onClickCapture: e => {
        if (!ignoreClick.current || e.detail === 0) return;
        ignoreClick.current = false;
        e.stopPropagation();
        e.preventDefault();
      }
    }
  };
}
